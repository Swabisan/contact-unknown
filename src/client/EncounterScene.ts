/**
 * The encounter screen: the cockpit viewport on top, your ship below, the log on the right
 * (SPEC, Screen). It draws only what the player's PlayerView contains, so the fog of war on
 * screen is the same one the rules enforce, and it animates and plays sound from the events
 * the driver hands over (GameEvent), never by comparing views.
 * Add ?watch to the URL to watch two AI captains play each other.
 */
import * as Phaser from 'phaser';
import { Captain } from '../ai/captain';
import {
  CAPTAINS,
  CARDS,
  CARD_ORDER,
  HULLS,
  RANGE_NAMES,
  TUNING,
  UI_TIMING,
  WEAPON_KINDS,
  type CardId,
  type HullClassId,
  type RangeIndex,
} from '../data/tuning';
import { damageAt, firesAt, rangesOf } from '../rules/cards';
import { cardText, describePlayed } from '../rules/describe';
import { runEncounter } from '../rules/driver';
import { commitCost, newEncounter, rollBuild, validateCommit } from '../rules/encounter';
import { mulberry32, pick } from '../rules/rng';
import {
  other,
  type Commit,
  type DisengageBlock,
  type GameEvent,
  type PlayerView,
  type CardCount,
  type ShotView,
  type TackleEffect,
} from '../rules/types';
import { countCards } from '../rules/view';
import { LocalController, type Pending } from './LocalController';
import { Sfx } from './sfx';

const FONT = 'ui-monospace, Menlo, Consolas, "DejaVu Sans Mono", monospace';
const COL = {
  panel: 0x202020,
  edge: 0x464646,
  space: 0x0f0f0f,
  grid: 0x2c2c2c,
  gridOn: 0x8a8a8a,
  rail: 0x3a3a3a,
  card: 0x383838,
  cardEdge: 0x6a6a6a,
  cardPicked: 0x6a6a6a,
  cardPickedEdge: 0xf0f0f0,
  static: 0x2a2a2a,
  staticLine: 0x3e3e3e,
  barFill: 0xb4b4b4,
  barBack: 0x303030,
  button: 0x484848,
  buttonOn: 0xb0b0b0,
  buttonOff: 0x282828,
  hullFill: 0x3c3c3c,
  hullEdge: 0xd8d8d8,
  shot: 0xffffff,
  focus: 0xffffff,
  overlay: 0x0c0c0c,
};
const TXT = { normal: '#cfcfcf', dim: '#8a8a8a', off: '#555555', bright: '#ffffff', dark: '#161616' };
const REVEALS = ['hull class', 'deck list', 'hand and pilot', 'stored energy'];
const BLOCKED: Record<DisengageBlock, string> = {
  range: 'You cannot disengage this close.',
  hull: 'Not enough hull to pay the disengage toll.',
  scrambled: 'Scrambled: you cannot disengage this turn.',
};
const PILOT_NAMES = { human: 'HUMAN', ghost: 'GHOST' } as const;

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
const halfWidth = (y: number) => ((y - HORIZON) / (GRID_BOTTOM - HORIZON)) * RAIL_SPREAD;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Focusable {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  act: () => void;
}

type ButtonState = 'idle' | 'on' | 'off';

/** A shot in flight toward you, drawn on the grid: it steps one band nearer each turn. */
interface ShotMark {
  obj: Phaser.GameObjects.Container;
  x: number;
  y: number;
}

export class EncounterScene extends Phaser.Scene {
  private layer!: Phaser.GameObjects.Container; // redrawn on every change
  private ship!: Phaser.GameObjects.Container; // the enemy silhouette: kept, so it can slide between bands
  private shotLayer!: Phaser.GameObjects.Container;
  private fx!: Phaser.GameObjects.Container; // effects that play once and remove themselves
  private overlay!: Phaser.GameObjects.Container; // the result box and the focus ring, over everything
  private shipHull: HullClassId | null = null;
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
    this.layer = this.add.container(0, 0).setDepth(0);
    this.ship = this.add.container(CX, SHIP_AT[0].y).setDepth(1);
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
    const e = newEncounter([rollBuild(rng), rollBuild(rng)], rng, this.watch ? ['ghost', 'ghost'] : ['human', 'ghost']);
    const captains = Object.values(CAPTAINS);
    const me = this.watch ? new Captain(pick(captains, rng), rng) : new LocalController((p) => this.onPending(p));
    const enemy = new Captain(pick(captains, rng), rng);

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
    this.ship.removeAll(true);
    this.ship.setPosition(CX, SHIP_AT[0].y).setScale(SHIP_AT[0].scale).setAlpha(1).setVisible(true);
    this.shipHull = null;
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

  private onKey(ev: KeyboardEvent) {
    // Keys typed into a page control (the dev panel's number boxes, say) are not game input.
    if (ev.target instanceof HTMLElement && ev.target.closest('input, textarea, select, button')) return;
    this.sfx.unlock();
    const k = ev.key;
    if ([' ', 'Tab', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(k)) ev.preventDefault();
    if (ev.repeat) return;
    if (k.toLowerCase() === 'm') return this.toggleMute();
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

  private render() {
    this.layer.removeAll(true);
    this.overlay.removeAll(true);
    this.focusables = [];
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
    this.rect(VIEW.x, VIEW.y, VIEW.w, VIEW.h, COL.space, COL.edge);
    const g = this.graphics();

    // The grid: rails converging on the horizon, and a faint line every half band.
    g.lineStyle(1, COL.grid);
    g.lineBetween(VIEW.x + 8, HORIZON, VIEW.x + VIEW.w - 8, HORIZON);
    for (const f of [-1, -0.5, -0.2, 0.2, 0.5, 1]) {
      g.lineStyle(1, Math.abs(f) === 1 ? COL.rail : COL.grid);
      g.lineBetween(CX, HORIZON, CX + f * RAIL_SPREAD, GRID_BOTTOM);
    }
    for (let i = 0; i < BAND_Y.length - 1; i++) {
      const y = (BAND_Y[i] + BAND_Y[i + 1]) / 2;
      g.lineStyle(1, COL.grid);
      g.lineBetween(CX - halfWidth(y), y, CX + halfWidth(y), y);
    }
    BAND_Y.forEach((y, r) => {
      const on = r === v.range;
      g.lineStyle(on ? 2 : 1, on ? COL.gridOn : COL.rail);
      g.lineBetween(CX - halfWidth(y), y, CX + halfWidth(y), y);
      const [name, detail] = bandLabel(r as RangeIndex);
      const t = this.label(0, y - 30, name, 13, on ? TXT.bright : TXT.dim);
      t.setX(VIEW.x + VIEW.w - 10 - t.width);
      const d = this.label(0, y - 15, detail, 11, on ? TXT.normal : TXT.dim);
      d.setX(VIEW.x + VIEW.w - 10 - d.width);
    });

    // HUD: who it is, its hull, the threat.
    const hull = e.hullClass ? HULLS[e.hullClass] : null;
    this.label(24, 16, `CONTACT: ${e.pilot ? PILOT_NAMES[e.pilot] : 'UNKNOWN'} · ${hull ? hull.name.toUpperCase() : 'UNKNOWN HULL'}`, 16, TXT.bright);
    this.label(560, 18, 'HULL', 13, TXT.dim);
    this.bar(602, 18, 150, 14, e.hp, e.maxHp);
    this.label(758, 17, `${e.hp}/${e.maxHp}`, 13);
    this.label(826, 18, 'THREAT', 13, TXT.dim);
    this.label(886, 14, e.threat === null ? '?' : String(e.threat), 20, e.threat === null ? TXT.dim : TXT.bright);
    const seen = REVEALS.slice(0, v.revealLevel).join(', ');
    this.label(24, 40, `Sensors ${v.revealLevel}/${TUNING.reveal.max} at ${RANGE_NAMES[v.range]}: ${seen}.`, 12, TXT.dim);
    const held = tackleText(e.tackle);
    if (held) this.label(560, 40, `On them: ${held}`, 12, TXT.normal, 380);

    // Their deck list, left.
    this.rect(20, 62, 196, 280, COL.space, COL.grid, 1, 0.85);
    this.label(28, 68, 'DECK LIST', 12, TXT.dim);
    if (e.deckList) {
      countLines(e.deckList).forEach((line, i) => this.label(28, 88 + i * 17, line, 12, TXT.normal));
    } else {
      this.staticBlock(28, 88, 180, 244, 'needs Medium');
    }

    // Their hand and energy, along the bottom.
    this.label(24, 368, 'HAND', 12, TXT.dim);
    for (let i = 0; i < e.handCount; i++) {
      const x = 70 + i * 112;
      if (e.hand) this.miniCard(e.hand[i], x, 354, 104, 46);
      else this.staticBlock(x, 354, 104, 46, i === 0 ? 'needs Close' : undefined);
    }
    this.label(690, 352, 'ENERGY', 12, TXT.dim);
    if (e.energy === null) this.staticBlock(690, 370, 100, 22, undefined);
    else this.pips(690, 372, Array.from({ length: TUNING.energyMax }, (_, i) => (i < e.energy! ? 'full' : 'empty')), 6);
    if (v.outgoing.length) this.label(800, 352, `YOUR SHOTS\n${shotList(v.outgoing)}`, 11, TXT.normal, 140);
  }

  /** Put the enemy silhouette at its band, sliding there if the range just changed. */
  private placeShip(v: PlayerView) {
    if (this.shipGone) return;
    const hull = v.enemy.hullClass;
    if (hull !== this.shipHull) {
      this.ship.removeAll(true);
      this.ship.add(silhouette(this, hull));
      this.shipHull = hull;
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
    this.rect(PANEL.x, PANEL.y, PANEL.w, PANEL.h, COL.panel, COL.edge);
    this.label(24, top + 8, `YOU · ${hull.name.toUpperCase()}`, 17, TXT.bright);
    this.label(206, top + 11, 'HULL', 13, TXT.dim);
    this.bar(248, top + 11, 180, 14, me.hp, me.maxHp);
    this.label(436, top + 10, `${me.hp}/${me.maxHp}`, 13);

    const spend = p ? commitCost(me.hand, this.draft(), me.tackle) : 0;
    this.label(520, top + 11, 'ENERGY', 13, TXT.dim);
    const states = Array.from({ length: TUNING.energyMax }, (_, i) =>
      i < me.energy - spend ? 'full' : i < me.energy ? 'spend' : 'empty',
    ) as PipState[];
    this.pips(584, top + 11, states, 7);
    this.button('btn:deck', 744, top + 5, 192, `DECK ${me.deckCount} · DISCARD ${me.discardCount}  I`, this.inspecting ? 'on' : 'idle', () =>
      this.toggleInspector(), 26, 12);

    this.label(24, top + 34, this.statusText(v), 13, TXT.bright, 910);

    const cardW = 160;
    const cardH = 146;
    const y0 = top + 62;
    me.hand.forEach((id, i) => {
      const x = 24 + i * (cardW + 12);
      const picked = !!p && this.picked.has(i);
      const dim = !!p && !picked && (this.disengaging || CARDS[id].cost > me.energy - spend);
      const fires = rangesOf(CARDS[id]).length > 0;
      const tag = picked ? 'COMMIT' : fires && !firesAt(CARDS[id], v.range) ? 'not here' : '';
      const r = this.card(id, x, picked ? y0 - 12 : y0, cardW, cardH, { picked, tag, dim, key: String(i + 1) });
      if (p) this.clickable(r, `card:${i}`, () => this.toggleCard(i));
    });
    if (me.hand.length === 0) this.label(24, y0 + 60, 'No cards in hand.', 15, TXT.dim);

    const held = tackleText(me.tackle);
    const when = v.phase === 'commit' ? 'this turn' : 'next turn';
    if (this.flash) this.label(24, top + 214, this.flash, 13, TXT.bright);
    else if (held) this.label(24, top + 214, `Tackle on you ${when}: ${held} (a Jammer breaks it)`, 13, TXT.bright);

    const by = top + 240;
    if (v.result) {
      if (!this.watch && this.resultReady) this.button('btn:primary', 700, by, 236, 'NEW ENCOUNTER  Space', 'idle', () => this.primary());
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
      this.button('btn:primary', 738, by, 198, this.disengaging ? 'DISENGAGE  Space' : 'COMMIT  Space', 'idle', () =>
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
    this.rect(LOG.x, LOG.y, LOG.w, LOG.h, COL.panel, COL.edge);
    this.label(968, 17, 'LOG', 15, TXT.bright);
    const sound = this.label(0, 19, this.sfx.muted ? 'sound off · M' : 'sound on · M', 11, TXT.dim);
    sound.setX(LOG.x + LOG.w - 12 - sound.width);
    let y = LOG.y + LOG.h - 10;
    for (let i = v.log.length - 1; i >= 0; i--) {
      const line = v.log[i];
      const who = line.actor === null ? '' : line.actor === v.side ? 'YOU ' : 'ENEMY ';
      const color = line.actor === v.side ? TXT.bright : line.actor === null ? TXT.dim : TXT.normal;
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
    lines.push(v.enemy.pilot ? `The pilot was ${v.enemy.pilot === 'human' ? 'a human' : 'a ghost'}.` : 'You never identified the pilot.');
    lines.push(this.watch ? 'Next encounter in a moment.' : 'Space or click for a new encounter.');

    const box = this.rect(170, 120, 620, 200, COL.overlay, 0xbbbbbb, 2, 0.96, this.overlay);
    if (!this.watch) {
      box.setInteractive({ useHandCursor: true });
      box.on('pointerdown', () => queueMicrotask(() => this.primary()));
    }
    this.label(194, 140, title, 26, TXT.bright, undefined, undefined, this.overlay);
    let y = 188;
    for (const [i, s] of lines.entries()) {
      const t = this.label(194, y, s, 15, i === lines.length - 1 ? TXT.dim : TXT.normal, 572, undefined, this.overlay);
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
    const box = this.rect(VIEW.x + 20, VIEW.y + 20, VIEW.w - 40, VIEW.h - 30, COL.overlay, 0xbbbbbb, 2, 0.97, o);
    box.setInteractive({ useHandCursor: true });
    box.on('pointerdown', () => queueMicrotask(() => this.toggleInspector()));
    this.label(VIEW.x + 40, VIEW.y + 34, 'DECK INSPECTOR', 18, TXT.bright, undefined, undefined, o);
    this.label(VIEW.x + 40, VIEW.y + 60, 'Piles are grouped by card: the draw order stays hidden. I or Esc closes.', 12, TXT.dim, undefined, undefined, o);
    const columns: [string, CardCount[]][] = [
      [`YOUR DECK · ${me.build.length}`, countCards(me.build)],
      [`IN HAND · ${me.hand.length}`, countCards(me.hand)],
      [`DRAW PILE · ${me.deckCount}`, me.drawPile],
      [`DISCARD · ${me.discardCount}`, me.discardPile],
    ];
    const colW = (VIEW.w - 80) / columns.length;
    columns.forEach(([title, cards], i) => {
      const x = VIEW.x + 40 + i * colW;
      this.label(x, VIEW.y + 92, title, 13, TXT.bright, undefined, undefined, o);
      if (!cards.length) this.label(x, VIEW.y + 116, 'empty', 12, TXT.dim, undefined, undefined, o);
      cards.forEach(({ card, count }, j) => {
        const y = VIEW.y + 116 + j * 30;
        this.label(x, y, `${count} × ${CARDS[card].name}`, 13, TXT.normal, colW - 12, undefined, o);
        this.label(x + 22, y + 15, kindLine(card), 10, TXT.dim, colW - 30, undefined, o);
      });
    });
  }

  private drawFocus() {
    if (!this.keyboardNav || this.watch) return;
    const f = this.focusables.find((x) => x.id === this.focusId);
    if (!f) return;
    const g = this.add.graphics();
    this.overlay.add(g);
    g.lineStyle(3, COL.focus);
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
    const shipY = () => this.ship.y;
    switch (ev.type) {
      case 'revealed':
        if (ev.side !== me) this.banner(`ENEMY · ${describePlayed(ev.played)}`);
        return false;
      case 'disengaged':
        this.sfx.play('disengage');
        if (ev.side === me) this.banner('YOU DISENGAGE');
        else this.shipLeaves();
        return true;
      case 'rangeChanged':
        this.sfx.play('move');
        return true;
      case 'redraw':
        if (ev.side !== me) this.banner('ENEMY · Redraw: a new hand');
        return false;
      case 'pulled':
        this.float(CX, ev.side === me ? 330 : shipY() - 40, ev.side === me ? 'TRACTOR PULLS YOU IN' : 'PULLED IN');
        return true;
      case 'tackleBroken':
        this.float(CX, ev.side === me ? 330 : shipY() - 40, 'TACKLE BROKEN');
        return true;
      case 'shieldsUp':
        this.sfx.play('shield');
        if (ev.side === me) this.shieldArc();
        else this.ring(this.ship.x, shipY(), 90 * this.ship.scale, 50 * this.ship.scale);
        return true;
      case 'launched':
        this.sfx.play('launch');
        if (ev.side === me) this.streak(CX, VIEW.y + VIEW.h, this.ship.x, shipY());
        return true;
      case 'tackled':
        this.sfx.play('tackle');
        if (ev.target === me) this.banner(`${CARDS[ev.card].name.toUpperCase()} ON YOU · next turn: ${tackleOf(ev.card)}`);
        else this.ring(this.ship.x, shipY(), 110 * this.ship.scale, 70 * this.ship.scale, 4);
        return true;
      case 'shotDown':
        this.sfx.play('intercept');
        this.float(ev.target === me ? CX + 160 : this.ship.x, ev.target === me ? GRID_BOTTOM - 20 : shipY() - 40, 'INTERCEPTED');
        return true;
      case 'dodged':
        this.sfx.play('dodge');
        this.float(ev.target === me ? CX + 160 : this.ship.x, ev.target === me ? GRID_BOTTOM - 20 : shipY() - 40, 'DODGED');
        return true;
      case 'hit': {
        const through = ev.damage - ev.blocked;
        const text = through > 0 ? `−${through}` : 'BLOCKED';
        if (ev.target === me) {
          this.sfx.play('hit');
          if (through > 0) {
            this.cameras.main.shake(UI_TIMING.shakeMs, 0.006);
            this.flashRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h, 0.25);
          }
          this.float(CX, 330, `${CARDS[ev.card].name} ${text}`, 22);
        } else {
          this.sfx.play('hitEnemy');
          this.tweens.add({ targets: this.ship, alpha: 0.25, duration: UI_TIMING.flashMs / 4, yoyo: true, repeat: 1 });
          this.float(this.ship.x, shipY() - 50, text, 20);
        }
        return true;
      }
      case 'identified':
        if (ev.side === me) {
          this.sfx.play('identify');
          this.float(CX, 96, 'PILOT IDENTIFIED');
        }
        return false;
      case 'destroyed':
        this.sfx.play('destroyed');
        if (ev.side === me) {
          this.cameras.main.shake(UI_TIMING.shakeMs * 3, 0.012);
          this.flashRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h, 0.6);
        } else this.shipExplodes();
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
  private banner(text: string) {
    const y = 222 + this.banners * 34;
    this.banners++;
    const t = this.add.text(0, y, text, { fontFamily: FONT, fontSize: '16px', color: TXT.bright, backgroundColor: '#000000cc', padding: { x: 10, y: 6 } });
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
  private float(x: number, y: number, text: string, size = 15) {
    const key = `${Math.round(x)},${Math.round(y)}`;
    const n = this.floats.get(key) ?? 0;
    this.floats.set(key, n + 1);
    const y0 = y - n * (size + 8);
    const t = this.add.text(x, y0, text, { fontFamily: FONT, fontSize: `${size}px`, color: TXT.bright, stroke: '#000000', strokeThickness: 4 });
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

  private flashRect(x: number, y: number, w: number, h: number, alpha: number) {
    const r = this.add.rectangle(x, y, w, h, 0xffffff, alpha).setOrigin(0, 0);
    this.fx.add(r);
    this.tweens.add({ targets: r, alpha: 0, duration: UI_TIMING.flashMs, onComplete: () => r.destroy() });
  }

  /** Your shields: an arc across the bottom of the canopy. */
  private shieldArc() {
    const g = this.add.graphics();
    g.lineStyle(3, 0xffffff, 0.9);
    g.beginPath();
    g.arc(CX, GRID_BOTTOM + 260, 330, Math.PI * 1.22, Math.PI * 1.78);
    g.strokePath();
    this.fx.add(g);
    this.tweens.add({ targets: g, alpha: 0, duration: UI_TIMING.flashMs * 2, onComplete: () => g.destroy() });
  }

  /** A ring around the enemy: its shields, or Tackle closing on it. */
  private ring(x: number, y: number, rx: number, ry: number, rings = 1) {
    const g = this.add.graphics();
    for (let i = 0; i < rings; i++) {
      g.lineStyle(2, 0xffffff, 0.9 - i * 0.18);
      g.strokeEllipse(x, y, (rx - i * 8) * 2, (ry - i * 5) * 2);
    }
    this.fx.add(g);
    this.tweens.add({ targets: g, alpha: 0, duration: UI_TIMING.flashMs * 2, onComplete: () => g.destroy() });
  }

  /** Your shot leaving for the enemy. */
  private streak(x0: number, y0: number, x1: number, y1: number) {
    const g = this.add.graphics();
    g.lineStyle(2, 0xffffff, 1);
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

  private shipExplodes() {
    this.shipGone = true;
    this.tweens.killTweensOf(this.ship);
    const { x, y, scale } = this.ship;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const bit = this.add.rectangle(x, y, 6 * scale, 6 * scale, 0xdddddd);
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
    color = TXT.normal,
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
    const fill = state === 'on' ? COL.buttonOn : state === 'off' ? COL.buttonOff : COL.button;
    const r = this.rect(x, y, w, h, fill, state === 'off' ? COL.edge : 0x7a7a7a);
    const t = this.label(0, 0, text, size, state === 'off' ? TXT.off : state === 'on' ? TXT.dark : TXT.bright);
    t.setPosition(x + (w - t.width) / 2, y + (h - t.height) / 2);
    if (state !== 'off') this.clickable(r, id, act);
  }

  private bar(x: number, y: number, w: number, h: number, value: number, max: number) {
    this.rect(x, y, w, h, COL.barBack, COL.edge);
    if (value > 0) this.rect(x, y, (Math.min(value, max) / Math.max(1, max)) * w, h, COL.barFill);
  }

  private pips(x: number, y: number, states: PipState[], r: number) {
    const g = this.graphics();
    states.forEach((s, i) => {
      const cx = x + r + i * (2 * r + 5);
      const cy = y + r;
      if (s === 'full') {
        g.fillStyle(0xdddddd);
        g.fillCircle(cx, cy, r);
      } else if (s === 'spend') {
        g.fillStyle(0x666666);
        g.fillCircle(cx, cy, r);
      } else {
        g.lineStyle(1.5, 0x5a5a5a);
        g.strokeCircle(cx, cy, r - 1);
      }
    });
  }

  /** Hidden information: gray sensor static. The pattern depends only on position, so it does not flicker. */
  private staticBlock(x: number, y: number, w: number, h: number, caption?: string) {
    const g = this.graphics();
    g.fillStyle(COL.static);
    g.fillRect(x, y, w, h);
    g.lineStyle(1, COL.staticLine);
    let seed = (x * 7919 + y * 104729) & 0x7fffffff;
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let yy = y + 2; yy < y + h - 1; yy += 3) {
      let xx = x + 2 + rnd() * 12;
      while (xx < x + w - 4) {
        const len = 3 + rnd() * 18;
        g.lineBetween(xx, yy, Math.min(x + w - 2, xx + len), yy);
        xx += len + 4 + rnd() * 16;
      }
    }
    if (caption) this.label(x + 8, y + h / 2 - 9, caption, 12, TXT.dim, undefined, '#202020');
  }

  private card(
    id: CardId,
    x: number,
    y: number,
    w: number,
    h: number,
    o: { picked: boolean; tag: string; dim: boolean; key: string },
  ) {
    const c = CARDS[id];
    const r = this.rect(x, y, w, h, o.picked ? COL.cardPicked : COL.card, o.picked ? COL.cardPickedEdge : COL.cardEdge, o.picked ? 2 : 1);
    this.label(x + 8, y + 5, o.key, 12, TXT.dim);
    if (c.cost > 0) this.pips(x + w - 8 - (c.cost * 15 - 5), y + 7, Array(c.cost).fill('full'), 5);
    else this.label(x + w - 20, y + 4, '0', 12, TXT.dim);
    this.label(x + 8, y + 22, c.name, 15, o.dim ? TXT.off : TXT.bright, w - 16);
    this.label(x + 8, y + 42, kindLine(id), 11, TXT.dim);
    this.label(x + 8, y + 60, cardText(c), 12, o.dim ? TXT.off : TXT.normal, w - 16);
    // The bands it fires at, bright; a weapon's damage at each one follows its letter.
    if (rangesOf(c).length) {
      ['L', 'M', 'C'].forEach((letter, ri) => {
        const r = ri as RangeIndex;
        const text = c.type === 'weapon' && firesAt(c, r) ? `${letter}${damageAt(c, r)}` : letter;
        this.label(x + 8 + ri * 30, y + h - 21, text, 13, firesAt(c, r) ? TXT.bright : TXT.off);
      });
    }
    if (o.tag) {
      const t = this.label(0, y + h - 20, o.tag, 11, o.picked ? TXT.bright : TXT.dim);
      t.setX(x + w - 8 - t.width);
    }
    return r;
  }

  private miniCard(id: CardId, x: number, y: number, w: number, h: number) {
    this.rect(x, y, w, h, COL.card, COL.cardEdge);
    this.label(x + 5, y + 4, CARDS[id].name, 11, TXT.bright, w - 10);
    const c = CARDS[id];
    this.label(x + 5, y + h - 15, (c.kind ?? c.type).toUpperCase(), 10, TXT.dim);
  }
}

type PipState = 'full' | 'spend' | 'empty';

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
function countLines(cards: CardId[]): string[] {
  const counts = new Map<CardId, number>();
  for (const id of cards) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts.entries()]
    .sort(([a], [b]) => CARD_ORDER.indexOf(a) - CARD_ORDER.indexOf(b))
    .map(([id, n]) => `${CARDS[id].name} ×${n}`);
}

/** A shot marker: a falling chevron, its damage, and when it lands. */
function drawShotMark(scene: Phaser.Scene, into: Phaser.GameObjects.Container, s: ShotView) {
  const g = scene.add.graphics();
  const now = s.landsIn === 0;
  g.fillStyle(COL.shot, now ? 1 : 0.8);
  g.fillTriangle(-9, -8, 9, -8, 0, 6);
  into.add(g);
  const t = scene.add.text(14, -14, `${CARDS[s.card].name} ${s.damage}\n${now ? 'IMPACT' : `${s.landsIn} turn${s.landsIn === 1 ? '' : 's'}`}`, {
    fontFamily: FONT,
    fontSize: '11px',
    color: now ? TXT.bright : TXT.normal,
    stroke: '#000000',
    strokeThickness: 3,
  });
  into.add(t);
}

/**
 * The enemy as seen head-on, drawn in code until hand-drawn art replaces it (SPEC, Screen).
 * Centered on (0, 0) at scale 1: about 200 wide.
 */
function silhouette(scene: Phaser.Scene, hull: HullClassId | null): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  const shape = (points: [number, number][]) => {
    g.fillStyle(COL.hullFill);
    g.lineStyle(2, COL.hullEdge);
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
    g.fillStyle(COL.hullEdge);
    g.fillCircle(0, 2, 4);
  } else if (hull === 'frigate') {
    // A broad hull with a nacelle on each side.
    shape([[-34, -22], [34, -22], [48, 4], [34, 26], [-34, 26], [-48, 4]]);
    shape([[-96, -6], [-62, -12], [-56, 16], [-92, 20]]);
    shape([[96, -6], [62, -12], [56, 16], [92, 20]]);
    g.lineStyle(2, COL.hullEdge);
    g.lineBetween(-56, 4, -48, 4);
    g.lineBetween(48, 4, 56, 4);
    g.fillStyle(COL.hullEdge);
    g.fillRect(-14, -6, 28, 6);
  } else if (hull === 'monitor') {
    // A heavy block with missile pods.
    shape([[-50, -30], [50, -30], [58, 30], [-58, 30]]);
    for (const side of [-1, 1]) {
      shape([[side * 62, -22], [side * 100, -22], [side * 100, 22], [side * 62, 22]]);
      g.fillStyle(COL.hullEdge);
      for (let i = 0; i < 3; i++) g.fillCircle(side * 81, -12 + i * 12, 3);
    }
    g.fillStyle(COL.hullEdge);
    g.fillRect(-20, -14, 40, 8);
  } else {
    shape([[0, -30], [30, 0], [0, 30], [-30, 0]]);
  }
  return g;
}
