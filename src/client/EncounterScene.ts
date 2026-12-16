/**
 * The encounter screen: the cockpit viewport on top, your ship below, the log on the right
 * (SPEC, Screen). It draws only what the player's PlayerView contains, so the fog of war on
 * screen is the same one the rules enforce, and it animates and plays sound from the events
 * the driver hands over (GameEvent), never by comparing views.
 * Add ?watch to the URL to watch two AI captains play each other.
 */
import * as Phaser from 'phaser';
import { npcCaptain } from '../ai/captain';
import {
  CARDS,
  CARD_ORDER,
  HULLS,
  PERSONAS,
  RANGE_NAMES,
  TUNING,
  UI_TIMING,
  WEAPON_KINDS,
  type CardId,
  type HullClassId,
  type RangeIndex,
  type WeaponKind,
} from '../data/tuning';
import { damageAt, firesAt, rangesOf } from '../rules/cards';
import { cardText, describePilot, describePlayed } from '../rules/describe';
import { runEncounter } from '../rules/driver';
import { commitCost, newEncounter, rollBuild, rollNpc, validateCommit, type Combatant } from '../rules/encounter';
import { mulberry32, pick } from '../rules/rng';
import {
  other,
  type Commit,
  type DisengageBlock,
  type GameEvent,
  type Pilot,
  type PlayerView,
  type CardCount,
  type ShotView,
  type TackleEffect,
} from '../rules/types';
import { countCards } from '../rules/view';
import { LocalController, type Pending } from './LocalController';
import { cyclePalette, hex, mix, P, paletteName } from './palette';
import { Sfx } from './sfx';

const FONT = 'ui-monospace, Menlo, Consolas, "DejaVu Sans Mono", monospace';
const REVEALS = ['hull class', 'deck list', 'hand and pilot', 'stored energy'];
const BLOCKED: Record<DisengageBlock, string> = {
  range: 'You cannot disengage this close.',
  hull: 'Not enough hull to pay the disengage toll.',
  scrambled: 'Scrambled: you cannot disengage this turn.',
};
/** The pilot on the contact line: an NPC persona's name, or HUMAN. */
const pilotTag = (p: Pilot) => (p.kind === 'npc' ? PERSONAS[p.persona].name.toUpperCase() : 'HUMAN');

// Layout (1280 × 720).
const VIEW = { x: 12, y: 8, w: 936, h: 400 };
const PANEL = { x: 12, y: 416, w: 936, h: 296 };
const LOG = { x: 956, y: 8, w: 312, h: 704 };
const CX = VIEW.x + VIEW.w / 2;
const HORIZON = 72; // the vanishing point's height
const GRID_BOTTOM = 346;
const RAIL_SPREAD = 450; // half the grid's width at its bottom edge
/** Each range band's grid line, far to near: Long, Medium, Close. */
const BAND_Y = [124, 204, 300] as const;
/** Where the enemy sits at each range, and how large: small near the horizon at Long, low and large at Close. */
const SHIP_AT = [
  { y: 106, scale: 0.42 },
  { y: 176, scale: 0.75 },
  { y: 258, scale: 1.25 },
] as const;
/**
 * The starfield behind the viewport: how many stars, the share drawn large and bright, and its
 * fixed seed. Each star drifts at a share of UI_TIMING.ambient.starDrift by its depth, from
 * `farthest` to 1 (the bright ones are the nearest), wrapping round inside the viewport.
 */
const STARS = { count: 160, brightShare: 0.07, seed: 1977, farthest: 0.25 };
/** Where the viewport has text (the HUD, the band labels, their hand), stars stay faint, so none reads as punctuation. */
const STAR_QUIET = { top: 58, right: 180, fade: 30 };
/** How far the enemy ship bobs and rolls at full size, in pixels and degrees: it shrinks with the ship at Long. */
const BOB = { px: 4, rollDeg: 1.2 };
const halfWidth = (y: number) => ((y - HORIZON) / (GRID_BOTTOM - HORIZON)) * RAIL_SPREAD;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** 0 → 1 → 0 once every `ms`, smoothly. */
const wave = (now: number, ms: number, phase = 0) => 0.5 - 0.5 * Math.cos(((now / ms + phase) % 1) * Math.PI * 2);

interface Star {
  x: number; // where it started, before drifting
  y: number;
  r: number;
  alpha: number;
  color: number;
  depth: number; // its share of the drift speed
  bright: boolean;
  phase: number; // where in its twinkle it starts
}

/** A patch of sensor static, redrawn as it crawls. Its Graphics lives in `layer`, so the next render replaces it. */
interface StaticPatch {
  g: Phaser.GameObjects.Graphics;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Focusable {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  act: () => void;
}

/** 'main': the turn's main action (Commit), drawn in your color so the eye finds it. */
type ButtonState = 'idle' | 'on' | 'off' | 'main';

/** A shot in flight toward you, drawn on the grid: it steps one band nearer each turn. */
interface ShotMark {
  obj: Phaser.GameObjects.Container;
  x: number;
  y: number;
}

export class EncounterScene extends Phaser.Scene {
  private backdrop!: Phaser.GameObjects.Container; // space, under everything: redrawn when the palette changes
  private starfield!: Phaser.GameObjects.Graphics; // the stars, redrawn every frame as they drift
  private stars: Star[] = [];
  private layer!: Phaser.GameObjects.Container; // redrawn on every change
  private ambient!: Phaser.GameObjects.Graphics; // the active band's pulse, redrawn every frame
  private activeBand: { y: number; color: string } | null = null; // set by each render
  private statics: StaticPatch[] = []; // the static in `layer`, set by each render
  private staticStep = -1;
  private ship!: Phaser.GameObjects.Container; // the enemy: kept, so it can slide between bands
  private shipBody!: Phaser.GameObjects.Container; // inside `ship`: the silhouette, bobbing on its own
  private shotLayer!: Phaser.GameObjects.Container;
  private fx!: Phaser.GameObjects.Container; // effects that play once and remove themselves
  private overlay!: Phaser.GameObjects.Container; // the result box and the focus ring, over everything
  private shipLook = ''; // the hull class and color the silhouette was drawn with: redrawn when either changes
  private shipRange: RangeIndex | null = null;
  private shipGone = false;
  private shots = new Map<string, ShotMark>();
  private resultReady = false;
  private banners = 0; // banners on screen now
  private floats = new Map<string, number>(); // floating texts on screen now, by where they started
  private readonly sfx = new Sfx();

  private view: PlayerView | null = null;
  private pending: Pending | null = null;
  private picked = new Set<number>(); // hand indices: cards to commit
  private thrust: -1 | 0 | 1 = 0;
  private brace = false;
  private disengaging = false;
  private inspecting = false; // the deck inspector is open
  private flash = '';
  private focusId: string | null = null;
  private focusables: Focusable[] = [];
  private keyboardNav = false;
  private encounterId = 0;
  private readonly watch = new URLSearchParams(location.search).has('watch');

  constructor() {
    super('encounter');
  }

  create() {
    this.backdrop = this.add.container(0, 0).setDepth(-1);
    this.starfield = this.add.graphics().setDepth(-1);
    this.drawBackdrop();
    this.layer = this.add.container(0, 0).setDepth(0);
    this.ambient = this.add.graphics().setDepth(0.5);
    this.ship = this.add.container(CX, SHIP_AT[0].y).setDepth(1);
    this.shipBody = this.add.container(0, 0);
    this.ship.add(this.shipBody);
    this.shotLayer = this.add.container(0, 0).setDepth(2);
    this.fx = this.add.container(0, 0).setDepth(3);
    this.overlay = this.add.container(0, 0).setDepth(4);
    const onKey = (ev: KeyboardEvent) => this.onKey(ev);
    const unlock = () => this.sfx.unlock();
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', unlock);
    this.events.once('shutdown', () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', unlock);
    });
    this.startEncounter();
  }

  // ── Encounter flow ────────────────────────────────────────────────

  private startEncounter() {
    const id = ++this.encounterId;
    this.pending = null;
    this.view = null;
    this.resultReady = false;
    this.resetDraft();
    this.resetViewport();
    const rng = mulberry32((Math.random() * 2 ** 32) >>> 0);
    const npc = this.watch ? rollNpc(rng) : null;
    const you: Combatant = npc ?? { build: rollBuild(rng), pilot: { kind: 'human' } };
    const them = rollNpc(rng);
    const e = newEncounter([you, them], rng);
    const me = npc ? npcCaptain(npc.pilot.persona, rng) : new LocalController((p) => this.onPending(p));
    const enemy = npcCaptain(them.pilot.persona, rng);

    void runEncounter(e, [me, enemy], rng, {
      onEvent: async (step, view, events) => {
        if (id !== this.encounterId) return;
        this.view = view(0);
        if (step === 'over') this.resultReady = true;
        this.render();
        if (step === 'resolved') {
          await this.playEffects(events(0), id);
          await wait(UI_TIMING.resolvePauseMs);
        } else if (step === 'committed') {
          for (const ev of events(0)) if (ev.type === 'commitRejected' && ev.side === 0) this.float(CX, 330, 'COMMIT REJECTED');
        }
        if (this.watch && step !== 'over') await wait(UI_TIMING.watchPauseMs);
      },
    }).then(() => {
      if (this.watch && id === this.encounterId) setTimeout(() => this.startEncounter(), UI_TIMING.watchRestartMs);
    });
  }

  private resetViewport() {
    this.tweens.killTweensOf(this.ship);
    this.shipBody.removeAll(true);
    this.ship.setPosition(CX, SHIP_AT[0].y).setScale(SHIP_AT[0].scale).setAlpha(1).setVisible(true);
    this.shipLook = '';
    this.shipRange = null;
    this.shipGone = false;
    for (const s of this.shots.values()) s.obj.destroy();
    this.shots.clear();
    this.tweens.killTweensOf(this.fx.list);
    this.fx.removeAll(true);
    this.banners = 0;
    this.floats.clear();
  }

  private onPending(p: Pending) {
    this.pending = p;
    this.view = p.view;
    this.resetDraft();
    this.focusId = p.view.me.hand.length === 0 ? 'btn:primary' : 'card:0';
    this.render();
  }

  private resetDraft() {
    this.picked.clear();
    this.thrust = 0;
    this.brace = false;
    this.disengaging = false;
    this.flash = '';
  }

  private draft(): Commit {
    return { cards: [...this.picked], thrust: this.thrust, brace: this.brace, disengage: this.disengaging };
  }

  /** Accept a change to the face-down commit only if the rules allow it. */
  private tryDraft(next: Commit) {
    const v = this.view!;
    const error = validateCommit(v.me, next, v.disengage.blocked);
    if (error) {
      this.flash = `Can't: ${error}.`;
      return;
    }
    this.picked = new Set(next.cards);
    this.thrust = next.thrust;
    this.brace = next.brace;
    this.disengaging = next.disengage;
    this.flash = '';
  }

  // ── Player actions (mouse and keyboard both land here) ────────────

  /** Picking a card or an action takes a planned disengage back out of the commit. */
  private toggleCard(i: number) {
    const v = this.view;
    if (!this.pending || !v || i >= v.me.hand.length) return;
    const cards = this.picked.has(i) ? [...this.picked].filter((x) => x !== i) : [...this.picked, i];
    this.tryDraft({ ...this.draft(), cards, disengage: false });
    this.render();
  }

  private setThrust(dir: -1 | 1) {
    if (!this.pending) return;
    this.tryDraft({ ...this.draft(), thrust: this.thrust === dir ? 0 : dir, disengage: false });
    this.render();
  }

  private toggleBrace() {
    if (!this.pending) return;
    this.tryDraft({ ...this.draft(), brace: !this.brace, disengage: false });
    this.render();
  }

  /** D: put a disengage in the commit (it drops everything else), or take it back out. */
  private toggleDisengage() {
    const v = this.view;
    if (!this.pending || !v) return;
    if (!this.disengaging && v.disengage.blocked) {
      this.flash = BLOCKED[v.disengage.blocked];
    } else if (this.disengaging) {
      this.disengaging = false;
      this.flash = '';
    } else {
      this.picked.clear();
      this.thrust = 0;
      this.brace = false;
      this.disengaging = true;
      this.flash = '';
    }
    this.render();
  }

  /** R: redraw the hand. It happens at once: the rules draw a new hand, and the prompt comes back with it. */
  private useRedraw() {
    const p = this.pending;
    const v = this.view;
    if (!p || !v) return;
    const rr = v.me.redraw;
    if (rr.used || v.me.energy < rr.cost) {
      this.flash = rr.used ? 'You can redraw once a turn.' : `A redraw costs ${rr.cost} energy.`;
      this.render();
      return;
    }
    this.pending = null;
    this.sfx.play('redraw');
    p.resolve({ redraw: true });
  }

  /** Space: commit, or start a new encounter. */
  private primary() {
    const p = this.pending;
    if (!p) {
      if (this.view?.result && this.resultReady && !this.watch) this.startEncounter();
      return;
    }
    this.pending = null;
    this.sfx.play('commit');
    p.resolve(this.draft());
    this.resetDraft();
    this.render();
  }

  /** I: open or close the deck inspector. */
  private toggleInspector() {
    if (!this.view) return;
    this.inspecting = !this.inspecting;
    this.render();
  }

  private toggleMute() {
    this.sfx.toggleMute();
    this.render();
  }

  /** P (under `npm run dev`): switch to the next candidate palette. */
  private nextPalette() {
    const name = cyclePalette();
    this.shipLook = '';
    this.drawBackdrop();
    this.render();
    this.banner(`PALETTE · ${name.toUpperCase()}`);
  }

  private onKey(ev: KeyboardEvent) {
    // Keys typed into a page control (the dev panel's number boxes, say) are not game input.
    if (ev.target instanceof HTMLElement && ev.target.closest('input, textarea, select, button')) return;
    this.sfx.unlock();
    const k = ev.key;
    if ([' ', 'Tab', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(k)) ev.preventDefault();
    if (ev.repeat) return;
    if (k.toLowerCase() === 'm') return this.toggleMute();
    if (k.toLowerCase() === 'p' && import.meta.env.DEV) return this.nextPalette();
    if (k.toLowerCase() === 'i' || (k === 'Escape' && this.inspecting)) return this.toggleInspector();
    if (this.watch) return;
    if (/^[1-9]$/.test(k)) return this.toggleCard(Number(k) - 1);
    switch (k.toLowerCase()) {
      case ' ':
        return this.primary();
      case 'enter':
        return this.focusables.find((f) => f.id === this.focusId)?.act();
      case 'd':
        return this.toggleDisengage();
      case 'r':
        return this.useRedraw();
      case 'q':
        return this.setThrust(-1);
      case 'e':
        return this.setThrust(1);
      case 'b':
        return this.toggleBrace();
      case 'tab':
        return this.moveFocus(ev.shiftKey ? -1 : 1);
      case 'arrowright':
        return this.moveFocus(1);
      case 'arrowleft':
        return this.moveFocus(-1);
      case 'arrowup':
        return this.focusRow('card');
      case 'arrowdown':
        return this.focusRow('btn');
    }
  }

  private moveFocus(d: number) {
    this.keyboardNav = true;
    const n = this.focusables.length;
    if (n === 0) return;
    const i = this.focusables.findIndex((f) => f.id === this.focusId);
    this.focusId = this.focusables[i < 0 ? 0 : (i + d + n) % n].id;
    this.render();
  }

  /** Up and down jump between the card row and the button row, keeping roughly the same column. */
  private focusRow(prefix: 'card' | 'btn') {
    this.keyboardNav = true;
    const row = this.focusables.filter((f) => f.id.startsWith(prefix));
    if (row.length === 0) return;
    const cur = this.focusables.find((f) => f.id === this.focusId);
    const near = cur ? row.reduce((a, b) => (Math.abs(b.x - cur.x) < Math.abs(a.x - cur.x) ? b : a)) : row[0];
    this.focusId = near.id;
    this.render();
  }

  // ── Drawing ───────────────────────────────────────────────────────

  /**
   * Space out of the cockpit: the viewport's fill, and a starfield in the palette's star colors.
   * The stars come from a fixed seed, so they are the same between palettes and encounters.
   */
  private drawBackdrop() {
    this.backdrop.removeAll(true);
    const g = this.add.graphics();
    this.backdrop.add(g);
    g.fillStyle(hex(P.space));
    g.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
    const rng = mulberry32(STARS.seed);
    this.stars = !P.stars.length
      ? []
      : Array.from({ length: STARS.count }, () => {
          const bright = rng() < STARS.brightShare;
          const depth = bright ? 1 : STARS.farthest + rng() * (0.7 - STARS.farthest);
          return {
            x: VIEW.x + rng() * VIEW.w,
            y: VIEW.y + rng() * VIEW.h,
            r: bright ? 1.2 + rng() * 0.8 : 0.5 + rng() * 0.6,
            alpha: bright ? 0.7 + rng() * 0.3 : 0.15 + rng() * 0.45,
            color: hex(pick(P.stars, rng)),
            depth,
            bright,
            phase: rng(),
          };
        });
    this.drawStars(this.time.now);
  }

  /** The stars where their drift has taken them, wrapping round inside the viewport. */
  private drawStars(now: number) {
    const g = this.starfield;
    g.clear();
    const left = VIEW.x + 3;
    const span = VIEW.w - 6;
    const drift = (now / 1000) * UI_TIMING.ambient.starDrift;
    const quietX = VIEW.x + VIEW.w - STAR_QUIET.right;
    for (const s of this.stars) {
      const x = left + ((((s.x - left - drift * s.depth) % span) + span) % span);
      // 1 in the open, 0 where the viewport has text: there a star dims to half and shrinks to a plain dot.
      const open = s.y < STAR_QUIET.top || s.y > GRID_BOTTOM ? 0 : Math.min(1, Math.max(0, (quietX - x) / STAR_QUIET.fade));
      const twinkle = s.bright ? 0.75 + 0.25 * wave(now, UI_TIMING.ambient.twinkleMs, s.phase) : 1;
      const r = s.bright ? 0.8 + (s.r - 0.8) * open : s.r;
      g.fillStyle(s.color, s.alpha * twinkle * (0.5 + 0.5 * open));
      g.fillCircle(x, s.y, r);
    }
  }

  /** Motion that never stops: drifting stars, the bobbing ship, the active band's pulse and crawling static. */
  update() {
    const now = this.time.now;
    const a = UI_TIMING.ambient;
    this.drawStars(now);
    this.shipBody.y = (wave(now, a.bobMs) - 0.5) * 2 * BOB.px;
    this.shipBody.angle = (wave(now, a.bobMs * 1.618, 0.3) - 0.5) * 2 * BOB.rollDeg;
    this.drawPulse(now);
    const step = Math.floor(now / a.staticStepMs);
    if (step !== this.staticStep) {
      this.staticStep = step;
      for (const patch of this.statics) this.drawStatic(patch, now);
    }
  }

  /** The active band's line breathes, and a ping runs out from the middle to the rails. */
  private drawPulse(now: number) {
    const g = this.ambient;
    g.clear();
    const band = this.activeBand;
    if (!band) return;
    const color = hex(band.color);
    const hw = halfWidth(band.y);
    const breath = wave(now, UI_TIMING.ambient.pulseMs);
    g.lineStyle(7, color, 0.06 + 0.1 * breath);
    g.lineBetween(CX - hw, band.y, CX + hw, band.y);
    const p = (now % UI_TIMING.ambient.pulseMs) / UI_TIMING.ambient.pulseMs;
    const reach = hw * Math.sin((p * Math.PI) / 2);
    const len = 46 * (1 - p * 0.5);
    for (const side of [-1, 1]) {
      const head = CX + side * reach;
      const tail = CX + side * Math.max(0, reach - len);
      g.lineStyle(5, color, 0.22 * (1 - p));
      g.lineBetween(tail, band.y, head, band.y);
      g.lineStyle(2, hex(P.bright), 0.85 * (1 - p));
      g.lineBetween(CX + side * Math.max(0, reach - len * 0.35), band.y, head, band.y);
    }
  }

  private render() {
    this.layer.removeAll(true);
    this.overlay.removeAll(true);
    this.focusables = [];
    this.statics = [];
    this.activeBand = null;
    this.cameras.main.setBackgroundColor(P.page);
    const v = this.view;
    if (!v) return;
    this.drawViewport(v);
    this.placeShip(v);
    this.placeShots(v);
    this.drawPlayer(v);
    this.drawLog(v);
    if (v.result && this.resultReady) this.drawResult(v);
    if (this.inspecting) this.drawInspector(v);
    this.drawFocus();
  }

  /** The view out of the cockpit: perspective grid, range bands, HUD and what the sensors reveal. */
  private drawViewport(v: PlayerView) {
    const e = v.enemy;
    const them = P.enemy;
    this.rect(VIEW.x, VIEW.y, VIEW.w, VIEW.h, hex(P.space), hex(P.edge), 1, 0); // the frame only: the backdrop is space
    const g = this.graphics();

    // The grid: rails converging on the horizon, and a faint line every half band.
    g.lineStyle(1, hex(P.grid));
    g.lineBetween(VIEW.x + 8, HORIZON, VIEW.x + VIEW.w - 8, HORIZON);
    for (const f of [-1, -0.5, -0.2, 0.2, 0.5, 1]) {
      g.lineStyle(1, hex(Math.abs(f) === 1 ? P.rail : P.grid));
      g.lineBetween(CX, HORIZON, CX + f * RAIL_SPREAD, GRID_BOTTOM);
    }
    for (let i = 0; i < BAND_Y.length - 1; i++) {
      const y = (BAND_Y[i] + BAND_Y[i + 1]) / 2;
      g.lineStyle(1, hex(P.grid));
      g.lineBetween(CX - halfWidth(y), y, CX + halfWidth(y), y);
    }
    // Each band's line in the color of the weapon kind that fires there: bright where the ships are.
    BAND_Y.forEach((y, r) => {
      const on = r === v.range;
      const kind = bandKind(r as RangeIndex);
      const color = kind ? P.kind[kind] : P.bright;
      g.lineStyle(on ? 2 : 1, on ? hex(color) : mix(P.space, color, 0.35));
      g.lineBetween(CX - halfWidth(y), y, CX + halfWidth(y), y);
      if (on) this.activeBand = { y, color };
      const [name, detail] = bandLabel(r as RangeIndex);
      const t = this.label(0, y - 30, name, 13, on ? color : P.dim);
      t.setX(VIEW.x + VIEW.w - 10 - t.width);
      const d = this.label(0, y - 15, detail, 11, on ? P.text : P.dim);
      d.setX(VIEW.x + VIEW.w - 10 - d.width);
    });

    // HUD: who it is, its hull, the threat, in the enemy's color: it is hostile from the first turn,
    // so identifying the pilot changes only the words. Pink is for what the sensors show.
    const hull = e.hullClass ? HULLS[e.hullClass] : null;
    this.label(24, 16, `CONTACT: ${e.pilot ? pilotTag(e.pilot) : 'UNKNOWN'} · ${hull ? hull.name.toUpperCase() : 'UNKNOWN HULL'}`, 16, them);
    this.label(560, 18, 'HULL', 13, P.dim);
    this.bar(602, 18, 150, 14, e.hp, e.maxHp, them);
    this.label(758, 17, `${e.hp}/${e.maxHp}`, 13);
    this.label(826, 18, 'THREAT', 13, P.dim);
    this.label(886, 14, e.threat === null ? '?' : String(e.threat), 20, e.threat === null ? P.dim : them);
    const seen = REVEALS.slice(0, v.revealLevel).join(', ');
    this.label(24, 40, `Sensors ${v.revealLevel}/${TUNING.reveal.max} at ${RANGE_NAMES[v.range]}: ${seen}.`, 12, P.intel);
    const held = tackleText(e.tackle);
    if (held) this.label(560, 40, `On them: ${held}`, 12, P.you, 380);

    // Their deck list, left: framed in intel pink once the sensors show it.
    this.rect(20, 62, 196, 280, hex(P.space), e.deckList ? mix(P.space, P.intel, 0.45) : hex(P.grid), 1, 0.85);
    this.label(28, 68, 'DECK LIST', 12, e.deckList ? P.intel : P.dim);
    if (e.deckList) {
      countLines(e.deckList).forEach(({ id, line }, i) => this.label(28, 88 + i * 17, line, 12, kindColor(id) ?? P.text));
    } else {
      this.staticBlock(28, 88, 180, 244, 'needs Medium');
    }

    // Their hand and energy, along the bottom.
    this.label(24, 368, 'HAND', 12, e.hand ? P.intel : P.dim);
    for (let i = 0; i < e.handCount; i++) {
      const x = 70 + i * 112;
      if (e.hand) this.miniCard(e.hand[i], x, 354, 104, 46);
      else this.staticBlock(x, 354, 104, 46, i === 0 ? 'needs Close' : undefined);
    }
    this.label(690, 352, 'ENERGY', 12, e.energy === null ? P.dim : P.intel);
    if (e.energy === null) this.staticBlock(690, 370, 100, 22, undefined);
    else this.pips(690, 372, Array.from({ length: TUNING.energyMax }, (_, i) => (i < e.energy! ? 'full' : 'empty')), 6, them);
    if (v.outgoing.length) this.label(800, 352, `YOUR SHOTS\n${shotList(v.outgoing)}`, 11, P.you, 140);
  }

  /** Put the enemy silhouette at its band, sliding there if the range just changed. */
  private placeShip(v: PlayerView) {
    if (this.shipGone) return;
    const hull = v.enemy.hullClass;
    const look = `${hull}:${P.enemy}`;
    if (look !== this.shipLook) {
      this.shipBody.removeAll(true);
      this.shipBody.add(silhouette(this, hull, P.enemy));
      this.shipLook = look;
    }
    const at = SHIP_AT[v.range];
    if (this.shipRange === null) this.ship.setPosition(CX, at.y).setScale(at.scale);
    else if (this.shipRange !== v.range) {
      this.tweens.add({ targets: this.ship, y: at.y, scale: at.scale, duration: UI_TIMING.moveMs, ease: 'Sine.easeInOut' });
    }
    this.shipRange = v.range;
  }

  /**
   * Shots in flight toward you, on the grid line of the turn they land: two turns out on the
   * Long line, one on Medium, this turn on Close. New ones fly out of the enemy, waiting ones
   * step one line nearer each turn, and landed ones drop out of sight.
   */
  private placeShots(v: PlayerView) {
    const want = new Map<string, { shot: ShotView; x: number; y: number; lane: number }>();
    const seen = new Map<string, number>();
    const lanes = [0, 0, 0];
    for (const shot of v.incoming) {
      const base = `${shot.card}:${shot.damage}:${v.turn + shot.landsIn}`;
      const n = (seen.get(base) ?? 0) + 1;
      seen.set(base, n);
      const line = 2 - Math.min(2, Math.max(0, shot.landsIn));
      const y = BAND_Y[line];
      const hw = halfWidth(y);
      const lane = lanes[line]++;
      want.set(`${base}#${n}`, { shot, x: CX + 50 + 0.3 * hw, y: y + lane * 30, lane });
    }
    for (const [key, mark] of this.shots) {
      if (want.has(key)) continue;
      this.shots.delete(key);
      this.tweens.add({
        targets: mark.obj,
        y: GRID_BOTTOM + 30,
        alpha: 0,
        scale: 1.6,
        duration: UI_TIMING.moveMs,
        onComplete: () => mark.obj.destroy(),
      });
    }
    for (const [key, w] of want) {
      const old = this.shots.get(key);
      if (old) {
        old.obj.removeAll(true);
        drawShotMark(this, old.obj, w.shot);
        if (old.x !== w.x || old.y !== w.y) {
          this.tweens.add({ targets: old.obj, x: w.x, y: w.y, duration: UI_TIMING.moveMs, ease: 'Sine.easeInOut' });
          old.x = w.x;
          old.y = w.y;
        }
        continue;
      }
      const obj = this.add.container(this.ship.x, this.ship.y);
      drawShotMark(this, obj, w.shot);
      this.shotLayer.add(obj);
      this.tweens.add({ targets: obj, x: w.x, y: w.y, duration: UI_TIMING.moveMs, ease: 'Sine.easeOut' });
      this.shots.set(key, { obj, x: w.x, y: w.y });
    }
  }

  private drawPlayer(v: PlayerView) {
    const me = v.me;
    const p = this.pending;
    const hull = HULLS[me.hullClass];
    const top = PANEL.y;
    this.rect(PANEL.x, PANEL.y, PANEL.w, PANEL.h, hex(P.panel), hex(P.edge));
    this.label(24, top + 8, `YOU · ${hull.name.toUpperCase()}`, 17, P.you);
    // Room after the name for the longest hull class name (INTERDICTOR).
    this.label(232, top + 11, 'HULL', 13, P.dim);
    this.bar(274, top + 11, 160, 14, me.hp, me.maxHp, P.you);
    this.label(442, top + 10, `${me.hp}/${me.maxHp}`, 13);

    const spend = p ? commitCost(me.hand, this.draft(), me.tackle) : 0;
    this.label(520, top + 11, 'ENERGY', 13, P.dim);
    const states = Array.from({ length: TUNING.energyMax }, (_, i) =>
      i < me.energy - spend ? 'full' : i < me.energy ? 'spend' : 'empty',
    ) as PipState[];
    this.pips(584, top + 11, states, 7, P.you);
    this.button('btn:deck', 744, top + 5, 192, `DECK ${me.deckCount} · DISCARD ${me.discardCount}  I`, this.inspecting ? 'on' : 'idle', () =>
      this.toggleInspector(), 26, 12);

    this.label(24, top + 34, this.statusText(v), 13, P.bright, 910);

    const cardW = 160;
    const cardH = 146;
    const y0 = top + 62;
    me.hand.forEach((id, i) => {
      const x = 24 + i * (cardW + 12);
      const picked = !!p && this.picked.has(i);
      const dim = !!p && !picked && (this.disengaging || CARDS[id].cost > me.energy - spend);
      const fires = rangesOf(CARDS[id]).length > 0;
      const tag = picked ? 'COMMIT' : fires && !firesAt(CARDS[id], v.range) ? 'not here' : '';
      const r = this.card(id, x, picked ? y0 - 12 : y0, cardW, cardH, { picked, tag, dim, key: String(i + 1), range: v.range });
      if (p) this.clickable(r, `card:${i}`, () => this.toggleCard(i));
    });
    if (me.hand.length === 0) this.label(24, y0 + 60, 'No cards in hand.', 15, P.dim);

    const held = tackleText(me.tackle);
    const when = v.phase === 'commit' ? 'this turn' : 'next turn';
    if (this.flash) this.label(24, top + 214, this.flash, 13, P.bright);
    else if (held) this.label(24, top + 214, `Tackle on you ${when}: ${held} (a Jammer breaks it)`, 13, P.enemy);

    const by = top + 240;
    if (v.result) {
      if (!this.watch && this.resultReady) this.button('btn:primary', 700, by, 236, 'NEW ENCOUNTER  Space', 'main', () => this.primary());
    } else if (p) {
      const web = me.tackle.web ? ` +${me.tackle.web}` : '';
      this.button('btn:out', 24, by, 118, `◀ OUT${web}  Q`, this.thrust === -1 ? 'on' : 'idle', () => this.setThrust(-1));
      this.button('btn:in', 148, by, 118, `IN${web} ▶  E`, this.thrust === 1 ? 'on' : 'idle', () => this.setThrust(1));
      this.button('btn:brace', 272, by, 118, `BRACE +${TUNING.brace.shield}  B`, this.brace ? 'on' : 'idle', () =>
        this.toggleBrace(),
      );
      const rr = me.redraw;
      const redrawOpen = !rr.used && me.energy >= rr.cost && !this.disengaging;
      this.button('btn:redraw', 396, by, 162, rr.used ? 'REDRAW used' : `REDRAW ${'●'.repeat(rr.cost)}  R`, redrawOpen ? 'idle' : 'off', () =>
        this.useRedraw(),
      );
      const runLabel = {
        range: 'NO DISENGAGE',
        scrambled: 'SCRAMBLED',
        hull: `CAN'T PAY −${v.disengage.toll}`,
        none: `DISENGAGE −${v.disengage.toll}  D`,
      }[v.disengage.blocked ?? 'none'];
      const runState = this.disengaging ? 'on' : v.disengage.blocked ? 'off' : 'idle';
      this.button('btn:disengage', 564, by, 168, runLabel, runState, () => this.toggleDisengage());
      this.button('btn:primary', 738, by, 198, this.disengaging ? 'DISENGAGE  Space' : 'COMMIT  Space', 'main', () =>
        this.primary(),
      );
    }
  }

  private statusText(v: PlayerView): string {
    const p = this.pending;
    if (this.watch) return `WATCH MODE · AI vs AI · turn ${v.turn}. Reload without ?watch to play.`;
    if (v.result) return 'Encounter over.';
    if (!p) {
      if (v.phase === 'commit') return 'Waiting for the enemy to commit…';
      return 'Resolving: disengage, maneuvers, sensors, shields, weapons…';
    }
    const landing = v.incoming.filter((s) => s.landsIn === 0);
    const warn = landing.length ? `  ${landing.reduce((a, s) => a + s.damage, 0)} damage lands this turn.` : '';
    if (this.disengaging)
      return `TURN ${v.turn} · DISENGAGE: you leave before anything else resolves, paying ${v.disengage.toll} hull. Space commits; D takes it back.`;
    return `TURN ${v.turn} · Pick cards (1–5) and actions, or D to disengage, then Space.${warn}`;
  }

  private drawLog(v: PlayerView) {
    this.rect(LOG.x, LOG.y, LOG.w, LOG.h, hex(P.panel), hex(P.edge));
    this.label(968, 17, 'LOG', 15, P.bright);
    const keys = `${import.meta.env.DEV ? `palette ${paletteName()} · P   ` : ''}sound ${this.sfx.muted ? 'off' : 'on'} · M`;
    const sound = this.label(0, 19, keys, 11, P.dim);
    sound.setX(LOG.x + LOG.w - 12 - sound.width);
    let y = LOG.y + LOG.h - 10;
    for (let i = v.log.length - 1; i >= 0; i--) {
      const line = v.log[i];
      const who = line.actor === null ? '' : line.actor === v.side ? 'YOU ' : 'ENEMY ';
      const color = line.actor === v.side ? P.you : line.actor === null ? P.dim : P.enemy;
      const t = this.label(968, 0, `T${line.turn} ${who}${line.text}`, 12, color, 290);
      y -= t.height + 3;
      if (y < 44) {
        t.destroy();
        break;
      }
      t.setY(y);
    }
  }

  private drawResult(v: PlayerView) {
    const r = v.result!;
    const me = v.side;
    const them = other(me);
    let title: string;
    const lines: string[] = [];
    if (r.how === 'hull') {
      title = r.winner === null ? 'MUTUAL DESTRUCTION' : r.winner === me ? 'ENEMY DESTROYED' : 'YOUR HULL IS GONE';
      lines.push(r.winner === me ? 'You win.' : r.winner === null ? 'Both hulls hit 0 in the same exchange.' : 'You were destroyed.');
    } else if (r.how === 'disengage') {
      const leaver = r.winner === me ? them : me;
      title = leaver === me ? 'YOU DISENGAGED' : 'ENEMY DISENGAGED';
      lines.push(leaver === me ? `You got away for ${r.toll[me]} hull. The enemy wins.` : `They paid ${r.toll[them]} hull to get away. You win.`);
    } else {
      title = 'BOTH DISENGAGED';
      lines.push(`Both ships leave, and nobody wins. You paid ${r.toll[me]} hull.`);
    }
    lines.push(v.enemy.pilot ? `The pilot was ${describePilot(v.enemy.pilot)}.` : 'You never identified the pilot.');
    lines.push(this.watch ? 'Next encounter in a moment.' : 'Space or click for a new encounter.');

    // The box and its title in the winner's color: yours, theirs, or neither.
    const tone = r.winner === null ? P.bright : r.winner === me ? P.you : P.enemy;
    const box = this.rect(170, 120, 620, 200, hex(P.overlay), hex(tone), 2, 0.96, this.overlay);
    if (!this.watch) {
      box.setInteractive({ useHandCursor: true });
      box.on('pointerdown', () => queueMicrotask(() => this.primary()));
    }
    this.label(194, 140, title, 26, tone, undefined, undefined, this.overlay);
    let y = 188;
    for (const [i, s] of lines.entries()) {
      const t = this.label(194, y, s, 15, i === lines.length - 1 ? P.dim : P.text, 572, undefined, this.overlay);
      y += t.height + 8;
    }
  }

  /**
   * The deck inspector: your whole deck, your hand, your draw pile and your discard, each
   * grouped by card, so you can count what is left to draw without seeing its order.
   */
  private drawInspector(v: PlayerView) {
    const me = v.me;
    const o = this.overlay;
    const box = this.rect(VIEW.x + 20, VIEW.y + 20, VIEW.w - 40, VIEW.h - 30, hex(P.overlay), hex(P.you), 2, 0.97, o);
    box.setInteractive({ useHandCursor: true });
    box.on('pointerdown', () => queueMicrotask(() => this.toggleInspector()));
    this.label(VIEW.x + 40, VIEW.y + 34, 'DECK INSPECTOR', 18, P.bright, undefined, undefined, o);
    this.label(VIEW.x + 40, VIEW.y + 60, 'Piles are grouped by card: the draw order stays hidden. I or Esc closes.', 12, P.dim, undefined, undefined, o);
    const columns: [string, CardCount[]][] = [
      [`YOUR DECK · ${me.build.length}`, countCards(me.build)],
      [`IN HAND · ${me.hand.length}`, countCards(me.hand)],
      [`DRAW PILE · ${me.deckCount}`, me.drawPile],
      [`DISCARD · ${me.discardCount}`, me.discardPile],
    ];
    const colW = (VIEW.w - 80) / columns.length;
    columns.forEach(([title, cards], i) => {
      const x = VIEW.x + 40 + i * colW;
      this.label(x, VIEW.y + 92, title, 13, P.bright, undefined, undefined, o);
      if (!cards.length) this.label(x, VIEW.y + 116, 'empty', 12, P.dim, undefined, undefined, o);
      cards.forEach(({ card, count }, j) => {
        const y = VIEW.y + 116 + j * 30;
        this.label(x, y, `${count} × ${CARDS[card].name}`, 13, P.text, colW - 12, undefined, o);
        this.label(x + 22, y + 15, kindLine(card), 10, kindColor(card) ?? P.dim, colW - 30, undefined, o);
      });
    });
  }

  private drawFocus() {
    if (!this.keyboardNav || this.watch) return;
    const f = this.focusables.find((x) => x.id === this.focusId);
    if (!f) return;
    const g = this.add.graphics();
    this.overlay.add(g);
    g.lineStyle(3, hex(P.bright));
    g.strokeRect(f.x - 5, f.y - 5, f.w + 10, f.h + 10);
  }

  // ── Effects, from the events of a resolved turn ───────────────────

  /** Play each event's effect in order, a beat apart. Stops early if a new encounter has begun. */
  private async playEffects(events: GameEvent[], id: number) {
    for (const ev of events) {
      if (id !== this.encounterId) return;
      if (this.effect(ev)) await wait(UI_TIMING.effectGapMs);
    }
  }

  /** The effect for one event. Returns whether it is worth a beat before the next. */
  private effect(ev: GameEvent): boolean {
    const me = this.view?.side ?? 0;
    // Each effect in the color of the side that caused it.
    const them = P.enemy;
    const by = (side: number) => (side === me ? P.you : them);
    const shipY = () => this.ship.y;
    switch (ev.type) {
      case 'revealed':
        if (ev.side !== me) this.banner(`ENEMY · ${describePlayed(ev.played)}`, them);
        return false;
      case 'disengaged':
        this.sfx.play('disengage');
        if (ev.side === me) this.banner('YOU DISENGAGE', P.you);
        else this.shipLeaves();
        return true;
      case 'rangeChanged':
        this.sfx.play('move');
        return true;
      case 'redraw':
        if (ev.side !== me) this.banner('ENEMY · Redraw: a new hand', them);
        return false;
      case 'pulled':
        this.float(CX, ev.side === me ? 330 : shipY() - 40, ev.side === me ? 'TRACTOR PULLS YOU IN' : 'PULLED IN', 15, by(other(ev.side)));
        return true;
      case 'tackleBroken':
        this.float(CX, ev.side === me ? 330 : shipY() - 40, 'TACKLE BROKEN', 15, by(ev.side));
        return true;
      case 'shieldsUp':
        this.sfx.play('shield');
        if (ev.side === me) this.shieldArc(P.you);
        else this.ring(this.ship.x, shipY(), 90 * this.ship.scale, 50 * this.ship.scale, them);
        return true;
      case 'launched':
        this.sfx.play('launch');
        if (ev.side === me) this.streak(CX, VIEW.y + VIEW.h, this.ship.x, shipY(), kindColor(ev.card) ?? P.you);
        return true;
      case 'tackled':
        this.sfx.play('tackle');
        if (ev.target === me) this.banner(`${CARDS[ev.card].name.toUpperCase()} ON YOU · next turn: ${tackleOf(ev.card)}`, them);
        else this.ring(this.ship.x, shipY(), 110 * this.ship.scale, 70 * this.ship.scale, P.you, 4);
        return true;
      case 'shotDown':
        this.sfx.play('intercept');
        this.float(ev.target === me ? CX + 160 : this.ship.x, ev.target === me ? GRID_BOTTOM - 20 : shipY() - 40, 'INTERCEPTED', 15, by(ev.target));
        return true;
      case 'dodged':
        this.sfx.play('dodge');
        this.float(ev.target === me ? CX + 160 : this.ship.x, ev.target === me ? GRID_BOTTOM - 20 : shipY() - 40, 'DODGED', 15, by(ev.target));
        return true;
      case 'hit': {
        const through = ev.damage - ev.blocked;
        const text = through > 0 ? `−${through}` : 'BLOCKED';
        if (ev.target === me) {
          this.sfx.play('hit');
          if (through > 0) {
            this.cameras.main.shake(UI_TIMING.shakeMs, 0.006);
            this.flashRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h, 0.25, them);
          }
          this.float(CX, 330, `${CARDS[ev.card].name} ${text}`, 22, through > 0 ? them : P.you);
        } else {
          this.sfx.play('hitEnemy');
          this.tweens.add({ targets: this.ship, alpha: 0.25, duration: UI_TIMING.flashMs / 4, yoyo: true, repeat: 1 });
          this.float(this.ship.x, shipY() - 50, text, 20, through > 0 ? P.you : them);
        }
        return true;
      }
      case 'identified':
        if (ev.side === me) {
          this.sfx.play('identify');
          this.float(CX, 96, `PILOT IDENTIFIED: ${pilotTag(ev.pilot)}`, 15, P.intel);
        }
        return false;
      case 'destroyed':
        this.sfx.play('destroyed');
        if (ev.side === me) {
          this.cameras.main.shake(UI_TIMING.shakeMs * 3, 0.012);
          this.flashRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h, 0.6, them);
        } else this.shipExplodes(them);
        return true;
      case 'commitRejected':
      case 'turnStarted':
      case 'committed':
      case 'rangeHeld':
      case 'sensorsJammed':
      case 'outOfRange':
      case 'revealLevelChanged':
      case 'encounterOver':
        return false;
    }
  }

  /** A line of text across the viewport. Banners shown together stack downward. */
  private banner(text: string, color = P.bright) {
    const y = 222 + this.banners * 34;
    this.banners++;
    const t = this.add.text(0, y, text, { fontFamily: FONT, fontSize: '16px', color, backgroundColor: `${P.overlay}cc`, padding: { x: 10, y: 6 } });
    t.setX(CX - t.width / 2);
    this.fx.add(t);
    this.tweens.add({
      targets: t,
      alpha: 0,
      delay: UI_TIMING.bannerMs * 0.7,
      duration: UI_TIMING.bannerMs * 0.3,
      onComplete: () => {
        t.destroy();
        this.banners--;
      },
    });
  }

  /** Text that rises and fades. Floats at the same spot stack upward. */
  private float(x: number, y: number, text: string, size = 15, color = P.bright) {
    const key = `${Math.round(x)},${Math.round(y)}`;
    const n = this.floats.get(key) ?? 0;
    this.floats.set(key, n + 1);
    const y0 = y - n * (size + 8);
    const t = this.add.text(x, y0, text, { fontFamily: FONT, fontSize: `${size}px`, color, stroke: P.page, strokeThickness: 4 });
    t.setOrigin(0.5, 0.5);
    this.fx.add(t);
    this.tweens.add({
      targets: t,
      y: y0 - 36,
      alpha: 0,
      duration: UI_TIMING.floatMs,
      ease: 'Sine.easeOut',
      onComplete: () => {
        t.destroy();
        this.floats.set(key, (this.floats.get(key) ?? 1) - 1);
      },
    });
  }

  private flashRect(x: number, y: number, w: number, h: number, alpha: number, color = P.bright) {
    const r = this.add.rectangle(x, y, w, h, hex(color), alpha).setOrigin(0, 0);
    this.fx.add(r);
    this.tweens.add({ targets: r, alpha: 0, duration: UI_TIMING.flashMs, onComplete: () => r.destroy() });
  }

  /** Your shields: an arc across the bottom of the canopy. */
  private shieldArc(color: string) {
    const g = this.add.graphics();
    g.lineStyle(3, hex(color), 0.9);
    g.beginPath();
    g.arc(CX, GRID_BOTTOM + 260, 330, Math.PI * 1.22, Math.PI * 1.78);
    g.strokePath();
    this.fx.add(g);
    this.tweens.add({ targets: g, alpha: 0, duration: UI_TIMING.flashMs * 2, onComplete: () => g.destroy() });
  }

  /** A ring around the enemy: its shields, or Tackle closing on it. */
  private ring(x: number, y: number, rx: number, ry: number, color: string, rings = 1) {
    const g = this.add.graphics();
    for (let i = 0; i < rings; i++) {
      g.lineStyle(2, hex(color), 0.9 - i * 0.18);
      g.strokeEllipse(x, y, (rx - i * 8) * 2, (ry - i * 5) * 2);
    }
    this.fx.add(g);
    this.tweens.add({ targets: g, alpha: 0, duration: UI_TIMING.flashMs * 2, onComplete: () => g.destroy() });
  }

  /** Your shot leaving for the enemy. */
  private streak(x0: number, y0: number, x1: number, y1: number, color: string) {
    const g = this.add.graphics();
    g.lineStyle(2, hex(color), 1);
    g.lineBetween(x0, y0, x1, y1);
    this.fx.add(g);
    this.tweens.add({ targets: g, alpha: 0, duration: UI_TIMING.flashMs, onComplete: () => g.destroy() });
  }

  private shipLeaves() {
    this.shipGone = true;
    this.tweens.killTweensOf(this.ship);
    this.ship.setAlpha(1);
    this.tweens.add({ targets: this.ship, y: HORIZON, scale: 0.05, alpha: 0, duration: UI_TIMING.moveMs * 2, ease: 'Sine.easeIn' });
  }

  private shipExplodes(color: string) {
    this.shipGone = true;
    this.tweens.killTweensOf(this.ship);
    const { x, y, scale } = this.ship;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const bit = this.add.rectangle(x, y, 6 * scale, 6 * scale, hex(i % 2 ? color : P.bright));
      this.fx.add(bit);
      this.tweens.add({
        targets: bit,
        x: x + Math.cos(a) * 140 * scale,
        y: y + Math.sin(a) * 90 * scale,
        angle: 180,
        alpha: 0,
        duration: UI_TIMING.floatMs,
        ease: 'Sine.easeOut',
        onComplete: () => bit.destroy(),
      });
    }
    this.flashRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h, 0.35);
    this.tweens.add({ targets: this.ship, scale: scale * 1.5, alpha: 0, duration: UI_TIMING.flashMs });
  }

  // ── Shape helpers ─────────────────────────────────────────────────

  private graphics() {
    const g = this.add.graphics();
    this.layer.add(g);
    return g;
  }

  private rect(
    x: number,
    y: number,
    w: number,
    h: number,
    fill: number,
    edge?: number,
    lineWidth = 1,
    alpha = 1,
    into: Phaser.GameObjects.Container = this.layer,
  ) {
    const r = this.add.rectangle(x, y, w, h, fill, alpha).setOrigin(0, 0);
    if (edge !== undefined) r.setStrokeStyle(lineWidth, edge);
    into.add(r);
    return r;
  }

  private label(
    x: number,
    y: number,
    s: string,
    size = 15,
    color = P.text,
    wrap?: number,
    bg?: string,
    into: Phaser.GameObjects.Container = this.layer,
  ) {
    const t = this.add.text(x, y, s, {
      fontFamily: FONT,
      fontSize: `${size}px`,
      color,
      ...(wrap ? { wordWrap: { width: wrap } } : {}),
      ...(bg ? { backgroundColor: bg, padding: { x: 4, y: 2 } } : {}),
    });
    into.add(t);
    return t;
  }

  /** Make a shape clickable and reachable by Tab and arrow keys. */
  private clickable(obj: Phaser.GameObjects.Rectangle, id: string, act: () => void) {
    this.focusables.push({ id, x: obj.x, y: obj.y, w: obj.width, h: obj.height, act });
    obj.setInteractive({ useHandCursor: true });
    obj.on('pointerdown', () => {
      this.focusId = id;
      this.keyboardNav = false;
      queueMicrotask(act); // after Phaser finishes the input event, since act() redraws
    });
  }

  private button(id: string, x: number, y: number, w: number, text: string, state: ButtonState, act: () => void, h = 44, size = 15) {
    const look = {
      idle: { fill: hex(P.button), edge: hex(P.buttonEdge), line: 1, text: P.bright },
      on: { fill: hex(P.you), edge: hex(P.you), line: 1, text: P.ink },
      off: { fill: hex(P.buttonOff), edge: hex(P.edge), line: 1, text: P.off },
      main: { fill: mix(P.button, P.you, 0.25), edge: hex(P.you), line: 2, text: P.bright },
    }[state];
    const r = this.rect(x, y, w, h, look.fill, look.edge, look.line);
    const t = this.label(0, 0, text, size, look.text);
    t.setPosition(x + (w - t.width) / 2, y + (h - t.height) / 2);
    if (state !== 'off') this.clickable(r, id, act);
  }

  private bar(x: number, y: number, w: number, h: number, value: number, max: number, color: string) {
    this.rect(x, y, w, h, hex(P.barBack), hex(P.edge));
    if (value > 0) this.rect(x, y, (Math.min(value, max) / Math.max(1, max)) * w, h, hex(color));
  }

  /** Energy pips in a side's color: 'spend' is energy the commit being drafted will use. */
  private pips(x: number, y: number, states: PipState[], r: number, color: string) {
    const g = this.graphics();
    states.forEach((s, i) => {
      const cx = x + r + i * (2 * r + 5);
      const cy = y + r;
      if (s === 'full') {
        g.fillStyle(hex(color));
        g.fillCircle(cx, cy, r);
      } else if (s === 'spend') {
        g.fillStyle(mix(P.panel, color, 0.35));
        g.fillCircle(cx, cy, r);
      } else {
        g.lineStyle(1.5, hex(P.off));
        g.strokeCircle(cx, cy, r - 1);
      }
    });
  }

  /** Hidden information: sensor static, crawling (update() redraws it). Its caption sits on top. */
  private staticBlock(x: number, y: number, w: number, h: number, caption?: string) {
    const patch = { g: this.graphics(), x, y, w, h };
    this.statics.push(patch);
    this.drawStatic(patch, this.time.now);
    if (caption) this.label(x + 8, y + h / 2 - 9, caption, 12, P.dim, undefined, P.panel);
  }

  /**
   * One patch of static at a moment: rows of dashes, each row's pattern fixed by its place and
   * sliding sideways at its own speed and direction, with a brighter scan line rolling down.
   */
  private drawStatic({ g, x, y, w, h }: StaticPatch, now: number) {
    g.clear();
    g.fillStyle(hex(P.static));
    g.fillRect(x, y, w, h);
    let seed = (x * 7919 + y * 104729) & 0x7fffffff;
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    const t = now / 1000;
    const inner = w - 4; // the pattern repeats across the patch's inside, so it wraps without a seam
    const scan = y + ((t * UI_TIMING.ambient.staticCrawl * 1.5) % (h + 24)) - 12;
    for (let yy = y + 2; yy < y + h - 1; yy += 3) {
      const speed = (0.4 + rnd() * 0.9) * (rnd() < 0.5 ? -1 : 1);
      const shift = (((t * UI_TIMING.ambient.staticCrawl * speed) % inner) + inner) % inner;
      const lit = Math.max(0, 1 - Math.abs(yy - scan) / 10);
      g.lineStyle(1, lit > 0 ? mix(P.staticLine, P.dim, lit * 0.45) : hex(P.staticLine));
      let at = rnd() * 12;
      while (at < inner) {
        const len = 3 + rnd() * 18;
        const gap = 4 + rnd() * 16;
        // A dash, slid along and wrapped round: it may come out in two pieces.
        const a = (at + shift) % inner;
        const b = a + Math.min(len, inner - at);
        g.lineBetween(x + 2 + a, yy, x + 2 + Math.min(b, inner), yy);
        if (b > inner) g.lineBetween(x + 2, yy, x + 2 + (b - inner), yy);
        at += len + gap;
      }
    }
  }

  private card(
    id: CardId,
    x: number,
    y: number,
    w: number,
    h: number,
    o: { picked: boolean; tag: string; dim: boolean; key: string; range: RangeIndex },
  ) {
    const c = CARDS[id];
    // A weapon wears its kind's color: a stripe along the top, its kind line and the bands it fires at.
    const kind = kindColor(id);
    const fill = o.picked ? mix(P.card, P.you, 0.18) : hex(P.card);
    const edge = o.picked ? hex(P.you) : kind ? mix(P.card, kind, 0.55) : hex(P.cardEdge);
    const r = this.rect(x, y, w, h, fill, edge, o.picked ? 2 : 1);
    if (kind) this.rect(x + 1, y + 1, w - 2, 3, o.dim ? mix(P.card, kind, 0.35) : hex(kind));
    this.label(x + 8, y + 5, o.key, 12, P.dim);
    if (c.cost > 0) this.pips(x + w - 8 - (c.cost * 15 - 5), y + 7, Array(c.cost).fill('full'), 5, o.dim ? P.off : P.you);
    else this.label(x + w - 20, y + 4, '0', 12, P.dim);
    this.label(x + 8, y + 22, c.name, 15, o.dim ? P.off : P.bright, w - 16);
    this.label(x + 8, y + 42, kindLine(id), 11, o.dim ? P.off : (kind ?? P.dim));
    this.label(x + 8, y + 60, cardText(c), 12, o.dim ? P.off : P.text, w - 16);
    // The bands it fires at, with a weapon's damage at each after its letter: the band the ships are in lit.
    if (rangesOf(c).length) {
      ['L', 'M', 'C'].forEach((letter, ri) => {
        const r = ri as RangeIndex;
        const text = c.type === 'weapon' && firesAt(c, r) ? `${letter}${damageAt(c, r)}` : letter;
        const color = !firesAt(c, r) ? P.off : r === o.range ? (kind ?? P.bright) : P.dim;
        this.label(x + 8 + ri * 30, y + h - 21, text, 13, color);
      });
    }
    if (o.tag) {
      const t = this.label(0, y + h - 20, o.tag, 11, o.picked ? P.you : P.dim);
      t.setX(x + w - 8 - t.width);
    }
    return r;
  }

  /** One card of their hand, shown once your sensors reach it: framed in intel pink, striped in its kind's color. */
  private miniCard(id: CardId, x: number, y: number, w: number, h: number) {
    const kind = kindColor(id);
    this.rect(x, y, w, h, hex(P.card), mix(P.card, P.intel, 0.6));
    if (kind) this.rect(x + 1, y + 1, w - 2, 2, hex(kind));
    this.label(x + 5, y + 5, CARDS[id].name, 11, P.bright, w - 10);
    const c = CARDS[id];
    this.label(x + 5, y + h - 15, (c.kind ?? c.type).toUpperCase(), 10, kind ?? P.dim);
  }
}

type PipState = 'full' | 'spend' | 'empty';

/** A weapon card's kind color, or null for any other card. */
function kindColor(id: CardId): string | null {
  const kind = CARDS[id].kind;
  return kind ? P.kind[kind] : null;
}

/** The weapon kind that hits hardest at a band, whose color its grid line takes; null if none fires there. */
function bandKind(r: RangeIndex): WeaponKind | null {
  let best: WeaponKind | null = null;
  for (const k of WEAPON_KINDS) if (TUNING.weapons[k].bands[r] > (best ? TUNING.weapons[best].bands[r] : 0)) best = k;
  return best;
}

/** A band's grid label: its name, then what fires there (at less than full damage: how much) and the price of running there. */
function bandLabel(r: RangeIndex): [string, string] {
  const kinds: string[] = WEAPON_KINDS.filter((k) => TUNING.weapons[k].bands[r] > 0).map((k) => {
    const f = TUNING.weapons[k].bands[r];
    return f === 1 ? k : `${k} ${Math.round(f * 100)}%`;
  });
  if (TUNING.tackle.ranges.includes(r)) kinds.push('tackle');
  const run = r > TUNING.disengage.closest ? 'no run' : `run −${TUNING.disengage.toll[r]}`;
  return [RANGE_NAMES[r].toUpperCase(), `${kinds.join(', ')} · ${run}`];
}

/** "KINETIC · lands in 1", "TACKLE", "SHIELD"… */
function kindLine(id: CardId): string {
  const c = CARDS[id];
  if (c.type !== 'weapon') return c.type.toUpperCase();
  const flight = TUNING.weapons[c.kind!].flight;
  return `${c.kind!.toUpperCase()} · ${flight ? `lands in ${flight}` : 'hits at once'}`;
}

/** "Torpedo 9 in 1, Railgun 7 this turn" */
function shotList(shots: ShotView[]): string {
  return shots.map((s) => `${CARDS[s.card].name} ${s.damage} ${s.landsIn ? `in ${s.landsIn}` : 'now'}`).join('\n');
}

/** What Tackle is doing to a ship, or '' if none. */
function tackleText(t: TackleEffect): string {
  const parts: string[] = [];
  if (t.web) parts.push(`Web, Thrust +${t.web}`);
  if (t.tractor) parts.push(`Tractor, pulled ${t.tractor} closer`);
  if (t.scramble) parts.push('Scrambler, no Thrust, maneuvers or disengage');
  return parts.join(' · ');
}

/** What a Tackle card does to the ship it lands on. */
function tackleOf(id: CardId): string {
  const c = CARDS[id];
  if (c.scramble) return 'no Thrust, maneuvers or disengage';
  if (c.tractor) return `pulled ${c.tractor} closer`;
  return `Thrust +${c.web ?? 0}`;
}

/** "Railgun ×2" lines in card order. */
function countLines(cards: CardId[]): { id: CardId; line: string }[] {
  const counts = new Map<CardId, number>();
  for (const id of cards) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts.entries()]
    .sort(([a], [b]) => CARD_ORDER.indexOf(a) - CARD_ORDER.indexOf(b))
    .map(([id, n]) => ({ id, line: `${CARDS[id].name} ×${n}` }));
}

/** A shot marker: a falling chevron in its weapon kind's color, its damage, and when it lands. */
function drawShotMark(scene: Phaser.Scene, into: Phaser.GameObjects.Container, s: ShotView) {
  const g = scene.add.graphics();
  const now = s.landsIn === 0;
  const color = kindColor(s.card) ?? P.bright;
  g.fillStyle(hex(color), now ? 1 : 0.8);
  g.fillTriangle(-9, -8, 9, -8, 0, 6);
  into.add(g);
  const t = scene.add.text(14, -14, `${CARDS[s.card].name} ${s.damage}\n${now ? 'IMPACT' : `${s.landsIn} turn${s.landsIn === 1 ? '' : 's'}`}`, {
    fontFamily: FONT,
    fontSize: '11px',
    color: now ? P.bright : color,
    stroke: P.page,
    strokeThickness: 3,
  });
  into.add(t);
}

/**
 * The enemy as seen head-on, drawn in code until hand-drawn art replaces it (SPEC, Screen).
 * Centered on (0, 0) at scale 1: about 200 wide.
 */
function silhouette(scene: Phaser.Scene, hull: HullClassId | null, color: string): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  const fill = mix(P.space, color, 0.16);
  const edge = hex(color);
  const shape = (points: [number, number][]) => {
    g.fillStyle(fill);
    g.lineStyle(2, edge);
    g.beginPath();
    g.moveTo(points[0][0], points[0][1]);
    for (const [x, y] of points.slice(1)) g.lineTo(x, y);
    g.closePath();
    g.fillPath();
    g.strokePath();
  };
  if (hull === 'corvette') {
    // A narrow dart with swept wings.
    shape([[0, -26], [14, -4], [70, 18], [72, 26], [16, 14], [0, 30], [-16, 14], [-72, 26], [-70, 18], [-14, -4]]);
    g.fillStyle(edge);
    g.fillCircle(0, 2, 4);
  } else if (hull === 'frigate') {
    // A broad hull with a nacelle on each side.
    shape([[-34, -22], [34, -22], [48, 4], [34, 26], [-34, 26], [-48, 4]]);
    shape([[-96, -6], [-62, -12], [-56, 16], [-92, 20]]);
    shape([[96, -6], [62, -12], [56, 16], [92, 20]]);
    g.lineStyle(2, edge);
    g.lineBetween(-56, 4, -48, 4);
    g.lineBetween(48, 4, 56, 4);
    g.fillStyle(edge);
    g.fillRect(-14, -6, 28, 6);
  } else if (hull === 'monitor') {
    // A heavy block with missile pods.
    shape([[-50, -30], [50, -30], [58, 30], [-58, 30]]);
    for (const side of [-1, 1]) {
      shape([[side * 62, -22], [side * 100, -22], [side * 100, 22], [side * 62, 22]]);
      g.fillStyle(edge);
      for (let i = 0; i < 3; i++) g.fillCircle(side * 81, -12 + i * 12, 3);
    }
    g.fillStyle(edge);
    g.fillRect(-20, -14, 40, 8);
  } else if (hull === 'interdictor') {
    // A compact hull with a grapple claw on each side and a tractor emitter.
    shape([[-28, -22], [28, -22], [40, 0], [28, 24], [-28, 24], [-40, 0]]);
    for (const side of [-1, 1]) {
      shape([[side * 38, -6], [side * 92, -30], [side * 100, -20], [side * 76, -4], [side * 100, 14], [side * 92, 22], [side * 38, 10]]);
    }
    g.lineStyle(2, edge);
    g.strokeCircle(0, 1, 11);
    g.fillStyle(edge);
    g.fillCircle(0, 1, 4);
  } else if (hull === 'ironclad') {
    // A broad armored slab behind a shield ring, with a turret for each weapon kind.
    g.lineStyle(1, edge, 0.5);
    g.strokeEllipse(0, 2, 228, 92);
    shape([[-72, -26], [72, -26], [90, 2], [72, 30], [-72, 30], [-90, 2]]);
    g.lineStyle(2, edge);
    g.lineBetween(-72, -6, 72, -6);
    g.lineBetween(-72, 12, 72, 12);
    g.fillStyle(edge);
    for (const x of [-36, 0, 36]) g.fillRect(x - 6, -20, 12, 8);
  } else {
    shape([[0, -30], [30, 0], [0, 30], [-30, 0]]);
  }
  return g;
}
