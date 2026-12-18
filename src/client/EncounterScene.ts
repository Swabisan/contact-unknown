/**
 * The encounter screen: the cockpit viewport on top, your ship below, the log on the right
 * (SPEC, Screen). It draws only what the player's PlayerView contains, so the fog of war on
 * screen is the same one the rules enforce, and it animates and plays sound from the events
 * the driver hands over (GameEvent), never by comparing views. Your hand's cards are objects
 * that live from render to render, each kept by its id (PlayerView.me.handIds), so a card you hold
 * stays put and only the cards drawn are dealt.
 * Each fight is the next encounter of a run (src/rules/run.ts), handed in as the scene's data:
 * the result box says how it ended, and CONTINUE opens the screens that follow (flow.ts: loot,
 * jump or destroyed). Add ?watch to the URL to watch two AI captains play each other, one
 * encounter at a time, outside any run.
 */
import * as Phaser from 'phaser';
import { captainFor } from '../ai/captain';
import { TEXT } from '../data/text';
import {
  CARDS,
  CARD_ORDER,
  HULLS,
  MUSIC,
  RANGE_NAMES,
  TUNING,
  UI_TIMING,
  WEAPON_KINDS,
  type CardDef,
  type CardId,
  type HullClassId,
  type RangeIndex,
  type SoundId,
  type WeaponKind,
} from '../data/tuning';
import { bestRange, counters, damageAt, firesAt, flightByBand, flightOf, launchDamage, rangesOf } from '../rules/cards';
import { cardText, describePilot, pilotTag, pinText } from '../rules/describe';
import { runEncounter, type Controller } from '../rules/driver';
import { EMPTY_COMMIT, commitCost, newEncounter, rollNpc, validateCommit, type Combatant } from '../rules/encounter';
import { asItStands, forecast, type Forecast, type Why } from '../rules/forecast';
import { mulberry32, pick, rngFrom } from '../rules/rng';
import { applyResult, newRun, nextEncounter, withGhost, type Run, type RunOutcome } from '../rules/run';
import {
  other,
  type Commit,
  type DisengageBlock,
  type Encounter,
  type GameEvent,
  type Landing,
  type NamedCard,
  type PlayerView,
  type CardCount,
  type ShotView,
  type Side,
  type TackleEffect,
} from '../rules/types';
import { countCards } from '../rules/view';
import { fill, joinCommas } from '../rules/words';
import { loadBanked } from './bankedStore';
import { cardPanelHeight, drawCardPanel } from './cardPanel';
import { afterFight } from './flow';
import { ghosts } from './ghosts';
import { CARD_TEXT, HAND, cardHeight, handSlot, hoverArea } from './handLayout';
import { LocalController, type Pending } from './LocalController';
import { drawCardBack, drawShotMark, NEARING } from './marks';
import { drawProjection, type Play, type Rect, type Stage } from './projection';
import { resolvingText } from './screenText';
import { Effects, bend, fixed, lerp, toward, type Anchor, type Point, type Tint } from './fx';
import { FONT, bandBox, bandIcon, counterIcon, kindIcon, meter, runIcon, tackleIcon, timeBadge } from './icons';
import { cyclePalette, hex, mix, P, paletteName } from './palette';
import { ShipArt, shipSpan } from './ships';
import { sfx } from './sfx';
import { scriptedEnemy, tutorialAt, TUTORIAL_STEPS } from './tutorialFight';
import { Guide, type Action, type Target } from './tutorialGuide';
import { TutorialOverlay } from './TutorialOverlay';
import type { Next } from './ui';

/** The fight screen's words (src/data/text.ts). */
const F = TEXT.fight;
/** Why you can't disengage, under your hand. */
const BLOCKED: Record<DisengageBlock, string> = F.refused;
/** The caption on the static over what your sensors don't show yet: the farthest band that shows it, or none where only a scan does. */
function needs(level: number): string | undefined {
  const band = ([0, 1, 2] as RangeIndex[]).find((r) => TUNING.reveal.byRange[r] >= level);
  return band === undefined ? undefined : fill(F.needs, { band: RANGE_NAMES[band] });
}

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
const STAR_QUIET = { top: 58, right: 215, fade: 30 };
/** How far the enemy ship bobs and rolls at full size, in pixels and degrees: it shrinks with the ship at Long. */
const BOB = { px: 4, rollDeg: 1.2 };
/** Your shield: an arc across the bottom of the canopy, centered below it. */
const CANOPY = { y: GRID_BOTTOM + 260, r: 330, from: Math.PI * 1.22, to: Math.PI * 1.78 };
/** How far from the middle of the canopy's bottom edge each kind of your weapon fires from. */
const LAUNCHER: Record<WeaponKind, number> = { missile: 320, kinetic: 120, energy: 36 };
/** A weapon dealing `heavyAt` or more is drawn as one heavy shot; a lighter one as a salvo of `count`. */
const SALVO = { heavyAt: 6, count: 3 };
/**
 * Shots in flight on the grid: theirs right of center, yours left, each mark `w` wide, at `inset`
 * plus `spread` of the grid's half-width from the center line, `below` under its line. Marks
 * sharing a line stack in rows `rowGap` apart, two deep, then in columns `colGap` apart.
 */
/**
 * The deck inspector: rows at most `rowH` apart (closer when a pile is long), your deck's table
 * `deckW` wide with its glyph and band cells at these offsets, and the key's rows and spacing.
 */
const INSPECTOR = { rowH: 22, deckW: 320, glyph: 152, cells: 182, cellGap: 36, keyRow: 20, keyGap: 18 };
const SHOT = { w: 72, inset: 50, spread: 0.35, below: 13, rowGap: 25, colGap: 96, rows: 2 };
/** Where your cards come from and go: the DECK and DISCARD words on the deck button. */
const PILE = { deck: { x: 790, y: 434 }, discard: { x: 884, y: 434 } };
/**
 * The face-off at the reveal, across the middle of the viewport, which dims to `scrim` behind it:
 * their commit in a row whose top is at `theirs`, near their ship, and yours at `yours`, near your
 * hand. A row is a column of plates for the base actions (`plateW` × `plateH`, `plateGap` apart),
 * then the cards at full size, `gap` apart, closer when a row would pass `margin` from the
 * viewport's edges. Under each card that fired, the shot it launched, `tag` below the card.
 */
const FACEOFF = { theirs: 40, yours: 224, gap: 8, plateW: 120, plateH: 40, plateGap: 6, margin: 24, tag: 14, scrim: 0.72 };
/** How visible a band label's details (kind meters, Tackle, the toll) are until the pointer is over the label. */
const BAND_GHOST = 0.2;
const halfWidth = (y: number) => ((y - HORIZON) / (GRID_BOTTOM - HORIZON)) * RAIL_SPREAD;
/** The smallest rectangle round these, or null for none. */
function bounds(rs: Rect[]): Rect | null {
  if (!rs.length) return null;
  const x = Math.min(...rs.map((r) => r.x));
  const y = Math.min(...rs.map((r) => r.y));
  return { x, y, w: Math.max(...rs.map((r) => r.x + r.w)) - x, h: Math.max(...rs.map((r) => r.y + r.h)) - y };
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const rand = (a: number, b: number) => a + Math.random() * (b - a);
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

/**
 * A card on screen whose details show while the pointer is over it or it has focus (slice 04):
 * in the panel docked in the log column, and as a projection on the viewport. `owner`: the ship
 * that holds it, null if unknown. `card` null: something drawn over the screen (the inspector,
 * the result box), hiding the cards under it.
 */
interface Spot extends Rect {
  id: string;
  card: CardId | null;
  owner: Side | null;
  /** Whether its effect is projected on the viewport: not from the inspector, which covers it. */
  project: boolean;
}

/** 'main': the turn's main action (Commit), drawn in your color so the eye finds it. */
type ButtonState = 'idle' | 'on' | 'off' | 'main';

/** A shot in flight, drawn on the grid: it steps one line nearer its target each turn. */
interface ShotMark {
  obj: Phaser.GameObjects.Container;
  x: number; // where it sits on the grid
  y: number;
  scale: number;
  card: CardId;
  mine: boolean; // your shot, flying at the enemy
  shot: ShotView; // the shot it shows, as of the last render
  /** What it was drawn with: redrawn only when this changes. */
  look: string;
  /** The ring that pulses round a shot landing on you this turn, which update() beats; null on any other. */
  halo: Phaser.GameObjects.Graphics | null;
}

type HitEvent = Extract<GameEvent, { type: 'hit' }>;

/** A shot your hull takes sounds like its kind; one the shield stops all of rings, on either ship. */
const HIT_SOUND: Record<WeaponKind, SoundId> = { missile: 'hitMissile', kinetic: 'hitKinetic', energy: 'hitEnergy' };
function hitSound(ev: HitEvent, onYou: boolean): SoundId {
  if (ev.damage <= ev.blocked) return 'deflect';
  return onYou ? HIT_SOUND[CARDS[ev.card].kind!] : 'hitEnemy';
}

type RevealedEvent = Extract<GameEvent, { type: 'revealed' }>;
/** What a card in the face-off did, shown under it: the shot it launched, its Tackle landing, or nothing in range. */
type Outcome = Extract<GameEvent, { type: 'launched' | 'tackled' | 'outOfRange' }>;

/**
 * A card on screen that lives from render to render: in your hand (kept by its id), or in the
 * face-off. `root` is placed and flown by tweens; `body`, inside it, lifts and squashes to turn
 * over, showing `face` or `back`. A plate for a base action is one too, smaller.
 */
interface CardObj {
  root: Phaser.GameObjects.Container;
  shadow: Phaser.GameObjects.Graphics; // under the body, showing as it lifts
  body: Phaser.GameObjects.Container;
  face: Phaser.GameObjects.Container;
  back: Phaser.GameObjects.Container;
  w: number;
  h: number;
  /** What the face was drawn with: redrawn only when this changes. */
  look: string;
  /** Where it rests, or flies to; null until it has a place. */
  at: Point | null;
  lift: number; // 0 → 1: how far it has lifted while its details show
  raise: number; // 0 → 1: how far it has risen as picked
  picked: boolean;
  /** The id of the spot that shows its details (attachSpot); '' for none: a plate, or a card still face-down. */
  spot: string;
  /** In the face-off, what it did, shown under it. */
  tag: Phaser.GameObjects.Container | null;
}

interface RowCard {
  obj: CardObj;
  card: CardId;
  handId: number | null; // its id in your hand; null for theirs
  faceUp: boolean; // theirs start face-down, and show no details until they turn
}

/** One side's commit in the face-off: its cards and its plates. */
interface Row {
  key: string; // the commit it shows: a different one rebuilds it
  cards: RowCard[];
  plates: CardObj[];
  /** Whose it is, up the row's left edge: position and color say it too, but not in the greybox. */
  label: Phaser.GameObjects.Text | null;
}

/**
 * The guided first fight instead of a run's (flow.ts, tutorialFight.ts): where it goes when you
 * leave it (Esc) or finish it, and under `npm run dev` the step to open at (?screen=tutorial&step=N).
 */
export interface TutorialData {
  step?: number;
  onLeave: () => Next;
  onDone: () => Next;
}

/** What the scene opens with: the run whose next encounter it plays (flow.ts), or the guided first fight. Neither: a new run. */
export interface EncounterData {
  run?: Run;
  tutorial?: TutorialData;
}

export class EncounterScene extends Phaser.Scene {
  private backdrop!: Phaser.GameObjects.Container; // space, under everything: redrawn when the palette changes
  private starfield!: Phaser.GameObjects.Graphics; // the stars, redrawn every frame as they drift
  private stars: Star[] = [];
  private layer!: Phaser.GameObjects.Container; // redrawn on every change
  private ambient!: Phaser.GameObjects.Graphics; // the active band's pulse, redrawn every frame
  private activeBand: { y: number; color: string } | null = null; // set by each render
  private statics: StaticPatch[] = []; // the static in `layer`, set by each render
  private bandRows: { band: RangeIndex; row: Phaser.GameObjects.Container; x: number; y: number; w: number; h: number }[] = []; // each band label's details and the area that shows them, set by each render
  private bandShown = [BAND_GHOST, BAND_GHOST, BAND_GHOST]; // each band label's details' alpha now, kept across renders
  private staticStep = -1;
  private landingBeat = -1; // the beat of the landing pulse update() last saw
  private tickTurn = -1; // the turn whose landing beats are being counted
  private ticks = 0; // how many of them have ticked
  private ship!: Phaser.GameObjects.Container; // the enemy: kept, so it can slide between bands
  private shipBody!: Phaser.GameObjects.Container; // inside `ship`: the ship's art, bobbing on its own
  private shipArt: ShipArt | null = null;
  private shipHull: HullClassId | null = null;
  private shotLayer!: Phaser.GameObjects.Container;
  private fx!: Phaser.GameObjects.Container; // effects that play once and remove themselves
  private overlay!: Phaser.GameObjects.Container; // the result box and the focus ring, over everything
  private cardLayer!: Phaser.GameObjects.Container; // your hand and the face-off: cards that live between renders
  private scrim!: Phaser.GameObjects.Rectangle; // dims the viewport behind the face-off
  /** Where the shape helpers draw: `layer`, unless drawInto points them at a card's face. */
  private target!: Phaser.GameObjects.Container;
  private hand = new Map<number, CardObj>(); // your hand's cards, by their ids
  private mineRow: Row | null = null; // your commit in the face-off
  private theirRow: Row | null = null; // theirs, from the reveal
  private tagHalos: Phaser.GameObjects.Graphics[] = []; // the rings beating round face-off shots that land on you this turn
  private rowLanded = 0; // scene time your commit reaches the face-off
  private sent: Commit | null = null; // the commit you sent, until the rules' copy comes back in the view
  private redrew = new Set<Side>(); // ships that redrew this turn, from the redraw events
  private shipLook = ''; // the hull class and color the ship was drawn with: redrawn when either changes
  private shipRange: RangeIndex | null = null;
  private shipGone = false;
  private shots = new Map<string, ShotMark>();
  private unlaunched: ShotMark[] = []; // new marks, unseen at the enemy ship until their launch effect sends them out
  private landing: ShotMark[] = []; // marks whose shot landed, waiting for the hit, intercept or dodge that ends them
  private charged: { mine: boolean; card: CardId; from: Anchor }[] = []; // energy weapons that charged this turn, to fire as they hit
  private effects!: Effects;
  private jink = { x: 0 }; // the enemy ship's sideways jink from a dodge, at full size
  private salvoSide = 1; // which side of the canopy your next weapon fires from
  private resultReady = false;
  private banners = 0; // banners on screen now
  private floats = new Map<string, number>(); // floating texts on screen now, by where they started
  private readonly sfx = sfx;

  private view: PlayerView | null = null;
  private pending: Pending | null = null;
  private picked = new Set<number>(); // hand indices: cards to commit
  /** What this turn would do with your draft if the enemy holds still: every projected number reads it. Set by each render. */
  private fc: Forecast | null = null;
  private thrust: -1 | 0 | 1 = 0;
  private brace = false;
  private disengaging = false;
  private inspecting = false; // the deck inspector is open
  private flash = '';
  private focusId: string | null = null;
  private focusables: Focusable[] = [];
  private keyboardNav = false;
  private spots: Spot[] = []; // the cards on screen that show their details, set by each render
  private hidden: (Rect & { level: number })[] = []; // panels behind sensor static and the reveal level that shows each, set by each render
  /**
   * What picks the card whose details show: the pointer (it moved last), keyboard focus (it moved
   * last), or nothing (a commit or redraw since, until either moves again).
   */
  private detailMode: 'hover' | 'focus' | null = null;
  private detailKey = ''; // the spot and render the details were drawn for
  private renders = 0;
  private details!: Phaser.GameObjects.Container; // the card detail panel, docked in the log column
  private projection!: Phaser.GameObjects.Container; // the card's effect, on the viewport
  private encounterId = 0;
  private readonly watch = new URLSearchParams(location.search).has('watch');
  private run: Run | null = null; // the run this fight belongs to; none in ?watch
  private outcome: RunOutcome | null = null; // what the fight just ended did to the run
  /** Whether this fight has heated up, so its music turned from the bridge to the battle song (MUSIC.heat). */
  private heated = false;
  private lastHit: CardId | null = null; // the card whose hit last took your hull this fight: what destroyed you, if you were
  private resultBox: Rect | null = null; // where the result box is, set by each render that draws it
  // The guided first fight (tutorialGuide.ts): its steps, drawn over the screen, which hold every action to the one a step asks for.
  private tutorial: TutorialData | null = null;
  private guide: Guide | null = null;
  private guideOverlay: TutorialOverlay | null = null;
  private skipTo = 0; // under `npm run dev`, the step to open at: the steps before it play themselves
  /** Under `npm run dev`, the step to open at is showing: scripts/shots.mjs waits for it. */
  tutorialReady = false;

  constructor() {
    super('encounter');
  }

  /** The run to fight the next encounter of. None (the dev panel's New encounter): a new run. */
  init(data: EncounterData) {
    this.run = data.run ?? null;
    this.tutorial = data.tutorial ?? null;
    this.inspecting = false;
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
    this.effects = new Effects(this, 2.5, VIEW);
    this.fx = this.add.container(0, 0).setDepth(3);
    this.scrim = this.add.rectangle(VIEW.x, VIEW.y, VIEW.w, VIEW.h, hex(P.space)).setOrigin(0, 0).setDepth(3.4).setAlpha(0);
    this.cardLayer = this.add.container(0, 0).setDepth(3.5);
    this.target = this.layer;
    this.overlay = this.add.container(0, 0).setDepth(4);
    this.projection = this.add.container(0, 0).setDepth(2.7);
    this.details = this.add.container(0, 0).setDepth(4.5);
    this.input.on('pointermove', () => (this.detailMode = 'hover'));
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => p.wasTouch && (this.detailMode = 'hover'));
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

  /**
   * The next fight: the run's next encounter, or the first of a new run when it was given none.
   * In ?watch, two NPCs at class hull, outside any run. The guided first fight is its own scripted
   * encounter, outside any run, with its steps over the screen.
   */
  private startEncounter() {
    const id = ++this.encounterId;
    this.pending = null;
    this.view = null;
    this.resultReady = false;
    this.outcome = null;
    this.detailMode = null;
    this.lastHit = null;
    this.heated = false;
    this.sfx.playMusic('bridge');
    this.resetDraft();
    this.resetViewport();
    this.guideOverlay?.destroy();
    this.guideOverlay = null;
    this.guide = null;
    this.tutorialReady = false;
    const seed = (Math.random() * 2 ** 32) >>> 0;
    let e: Encounter;
    let npc: ReturnType<typeof rollNpc> | null = null;
    let them: Combatant | null = null; // none in the guided first fight, whose enemy plays a script
    if (this.tutorial) {
      const t = tutorialAt(this.tutorial.step ?? 0);
      e = t.encounter;
      this.run = null;
      this.startGuide(t.from, t.skipTo);
    } else if (this.watch) {
      const roll = mulberry32(seed);
      npc = rollNpc(roll);
      them = rollNpc(roll);
      e = newEncounter([npc, them], roll);
    } else {
      if (this.run?.status !== 'jump') this.run = newRun(loadBanked(), seed);
      // A stored player's build the client fetched ahead of time, for the run to meet or not (src/rules/run.ts).
      const offer = ghosts.offer();
      const next = nextEncounter(withGhost(this.run, offer));
      if (offer && next.contact.pilot.kind === 'ghost') ghosts.met(offer);
      this.run = next.run;
      e = next.encounter;
      them = next.contact;
    }
    const rng = rngFrom(e.rng);
    const me = npc ? captainFor(npc.pilot, rng) : new LocalController((p) => this.onPending(p));
    const enemy: Controller = them ? captainFor(them.pilot, rng) : scriptedEnemy();

    void runEncounter(e, [me, enemy], rng, {
      onEvent: async (step, view, events) => {
        if (id !== this.encounterId) return;
        // The face-off plays on the screen as it was, before the turn's results show.
        if (step === 'resolved') await this.faceOff(events(0), id);
        if (id !== this.encounterId) return;
        if (step === 'turnStart') this.redrew.clear();
        if (step === 'committed') this.sent = null; // the view now holds the commit, as the rules took it
        this.view = view(0);
        if (step === 'turnStart' && this.underThreat(this.view)) this.heatUp();
        for (const ev of events(0)) if (ev.type === 'hit' && ev.target === 0 && ev.damage > ev.blocked) this.lastHit = ev.card;
        if (step === 'over') {
          if (this.run?.status === 'fighting') ({ run: this.run, outcome: this.outcome } = applyResult(this.run, e, 0));
          this.resultReady = true;
          this.focusId = 'btn:primary';
        }
        this.render();
        // Shots already in flight when a fight opens (a tutorial opened mid-script) fly to their places now.
        if (step === 'turnStart') for (const m of this.unlaunched.splice(0)) this.flyMark(m);
        if (step === 'resolved') {
          await wait(UI_TIMING.cards.awayMs * 0.4);
          await this.playEffects(events(0), id);
          await wait(UI_TIMING.resolvePauseMs);
          // The guided first fight's steps about what this turn did, once it has played on screen.
          if (this.guide && id === this.encounterId) await this.guide.at('resolved', view(0).turn, events(0));
        } else if (step === 'over') {
          if (this.guide && id === this.encounterId) await this.guide.at('over', view(0).turn, events(0));
        } else if (step === 'committed') {
          for (const ev of events(0)) {
            if (ev.type === 'commitRejected' && ev.side === 0) this.float(CX, 330, F.moments.rejected);
            // A Redraw shows as a plate in the face-off. Your own new hand was dealt from the view.
            if (ev.type === 'redraw') this.redrew.add(ev.side);
          }
          await wait(Math.max(0, this.rowLanded - this.time.now)); // your commit reaches the face-off before the reveal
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
    this.shipArt = null;
    this.shipHull = null;
    this.ship.setPosition(CX, SHIP_AT[0].y).setScale(SHIP_AT[0].scale).setAlpha(1).setVisible(true);
    this.shipLook = '';
    this.shipRange = null;
    this.shipGone = false;
    for (const m of [...this.shots.values(), ...this.landing]) {
      this.tweens.killTweensOf(m.obj);
      m.obj.destroy();
    }
    this.shots.clear();
    this.unlaunched = [];
    this.landing = [];
    this.charged = [];
    this.effects.clear();
    this.tweens.killTweensOf(this.jink);
    this.jink.x = 0;
    this.tweens.killTweensOf(this.fx.list);
    this.fx.removeAll(true);
    this.banners = 0;
    this.floats.clear();
    this.clearCards();
  }

  private onPending(p: Pending) {
    this.pending = p;
    this.view = p.view;
    this.resetDraft();
    this.focusId = p.view.me.hand.length === 0 ? 'btn:primary' : 'card:0';
    this.render();
    this.guide?.prompt(p.view.turn);
  }

  // ── The guided first fight (tutorialFight.ts) ─────────────────────

  /** The guided first fight's steps, from step `from`; under `npm run dev`, the steps before `skipTo` play themselves. */
  private startGuide(from: number, skipTo: number) {
    const data = this.tutorial!;
    this.skipTo = skipTo;
    const guide = new Guide(TUTORIAL_STEPS, from, {
      changed: () => this.guideChanged(guide),
      finished: () => this.leaveTutorial(data.onDone()),
    });
    this.guide = guide;
    this.guideOverlay = new TutorialOverlay(this, guide, () => this.leaveTutorial(data.onLeave()));
  }

  private guideChanged(guide: Guide) {
    if (guide !== this.guide) return;
    if (guide.step && guide.index >= this.skipTo) this.tutorialReady = true;
    if (guide.step && guide.index < this.skipTo) {
      const index = guide.index;
      queueMicrotask(() => this.autoplay(guide, index));
    }
    this.render();
  }

  /** Under `npm run dev`, opening at a later step: do what a step before it asks, as the player would. */
  private autoplay(guide: Guide, index: number) {
    const s = guide.step;
    if (guide !== this.guide || !s || guide.index !== index) return;
    switch (s.go.do) {
      case 'next':
      case 'start':
        guide.next();
        return;
      case 'hover':
        guide.hover(s.go.card);
        return;
      case 'pick': {
        const card = s.go.card;
        return this.toggleCard(this.view?.me.hand.findIndex((c, i) => c === card && !this.picked.has(i)) ?? -1);
      }
      case 'thrust':
        return this.setThrust(s.go.dir);
      case 'inspect':
      case 'uninspect':
        return this.toggleInspector();
      case 'commit':
        return this.primary();
    }
  }

  /** In the guided first fight, whether the step showing lets this action through. The guide nudges if not. */
  private allowed(a: Action): boolean {
    return !this.guide || this.guide.allow(a);
  }

  /** A key the guided first fight takes: Esc leaves it, and Space or Enter goes on from a step that asks for nothing else. */
  private guideKey(k: string): boolean {
    if (!this.guide || !this.tutorial) return false;
    if (k === 'Escape' && !this.inspecting) {
      this.leaveTutorial(this.tutorial.onLeave());
      return true;
    }
    return (k === ' ' || k === 'Enter') && this.guide.next();
  }

  /** Out of the guided first fight: back to the title, or on to a run. The fight's callbacks stop here. */
  private leaveTutorial(next: Next) {
    this.encounterId++;
    this.pending = null;
    this.guide = null;
    this.guideOverlay = null; // it goes with the scene
    this.scene.start(next.key, next.data);
  }

  /** The step showing now, over the screen. */
  private drawGuide(v: PlayerView) {
    this.guideOverlay?.draw({
      area: (t) => this.guideArea(t, v),
      slots: {
        band: RANGE_NAMES[v.range],
        to: RANGE_NAMES[(this.fc ?? asItStands(v)).range],
        hand: TUNING.handSize,
        energy: TUNING.energyPerTurn,
        max: TUNING.energyMax,
        toll: v.disengage.toll,
        hp: v.enemy.hp,
      },
    });
  }

  /** Where a part of the screen a step points at is now, or null if it isn't showing. */
  private guideArea(t: Target, v: PlayerView): Rect | null {
    const button = (id: string) => this.focusables.find((f) => f.id === id) ?? null;
    const marks = (mine: boolean | null) =>
      bounds([...this.shots.values()].filter((m) => mine === null || m.mine === mine).map((m) => ({ x: m.x - 4, y: m.y - 15 * m.scale, w: SHOT.w * m.scale + 8, h: 30 * m.scale })));
    if (typeof t === 'object') {
      const cards = this.spots.filter((s) => s.id.startsWith('card:') && s.card === t.card);
      return cards.find((s) => !this.picked.has(Number(s.id.slice('card:'.length)))) ?? cards[0] ?? null;
    }
    switch (t) {
      case 'none':
        return null;
      case 'view':
        return VIEW;
      case 'bands':
        return { x: VIEW.x + VIEW.w - 292, y: BAND_Y[0] - 42, w: 288, h: BAND_Y[2] - BAND_Y[0] + 48 };
      case 'hand':
        return { x: HAND.x, y: PANEL.y + HAND.top - HAND.raise, w: TUNING.handSize * (HAND.w + HAND.gap) - HAND.gap, h: HAND.h + HAND.raise };
      case 'energy':
        return { x: 516, y: PANEL.y + 5, w: 162, h: 26 };
      case 'details': {
        const card = this.guide?.pinned;
        return card ? { x: LOG.x + 4, y: LOG.y + 32, w: LOG.w - 8, h: cardPanelHeight(this, card, LOG.w - 12) + 4 } : null;
      }
      case 'commit':
        return button('btn:primary');
      case 'thrustIn':
        return button('btn:in');
      case 'disengage':
        return button('btn:disengage');
      case 'deck':
        return button('btn:deck');
      case 'inspector':
        return this.inspecting ? { x: VIEW.x + 20, y: VIEW.y + 20, w: VIEW.w - 40, h: VIEW.h - 30 } : null;
      case 'shots':
        return marks(null) ?? { x: VIEW.x + 60, y: HORIZON, w: VIEW.w - 360, h: GRID_BOTTOM - HORIZON };
      case 'incoming':
        return marks(false) ?? { x: CX, y: HORIZON, w: RAIL_SPREAD - 60, h: GRID_BOTTOM - HORIZON };
      case 'deckList':
        return { x: 20, y: 62, w: 196, h: 280 };
      case 'theirHand':
        return { x: 20, y: 348, w: 44 + Math.max(1, v.enemy.handCount) * 122, h: 56 };
      case 'onThem':
        return { x: 556, y: 36, w: 386, h: 34 }; // two lines of 12, as it wraps
      case 'threat':
        return { x: 818, y: 10, w: 126, h: 32 };
      case 'hull':
        return { x: 20, y: PANEL.y + 4, w: 478, h: 28 };
      case 'result':
        return this.resultBox;
    }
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

  /**
   * What this turn would do with the commit you're drafting if the enemy holds still: the rules play
   * it out (forecast), and every projected number on the screen reads the result (SPEC, Screen,
   * Projected numbers). With no commit to draft, the turn as it stands.
   */
  private projected(v: PlayerView): Forecast {
    return this.pending ? forecast(v, this.draft()) : asItStands(v);
  }

  /**
   * A card's projection asks the same of the turn without the card and with it: yours on top of your
   * draft, whatever it costs (or taken out, if it is in the draft), theirs played instead of nothing.
   */
  private play(spot: Spot, v: PlayerView, mine: boolean): Play {
    const draft = this.pending ? this.draft() : EMPTY_COMMIT;
    const i = spot.id.startsWith('card:') ? Number(spot.id.slice('card:'.length)) : -1;
    if (mine && draft.cards.includes(i)) return { base: forecast(v, { ...draft, cards: draft.cards.filter((c) => c !== i) }), with: forecast(v, draft) };
    return { base: forecast(v, draft), with: forecast(v, draft, mine ? { mine: [spot.card!] } : { theirs: [spot.card!] }) };
  }

  /** Accept a change to the face-down commit only if the rules allow it. */
  private tryDraft(next: Commit) {
    const v = this.view!;
    const error = validateCommit(v.me, next, v.disengage.blocked);
    if (error) {
      this.flash = fill(F.cant, { reason: TEXT.rejects[error] });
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
    if (!this.pending || !v || i < 0 || i >= v.me.hand.length) return;
    if (!this.allowed({ do: 'pick', card: v.me.hand[i], on: !this.picked.has(i) })) return;
    const cards = this.picked.has(i) ? [...this.picked].filter((x) => x !== i) : [...this.picked, i];
    this.tryDraft({ ...this.draft(), cards, disengage: false });
    this.render();
  }

  private setThrust(dir: -1 | 1) {
    if (!this.pending || !this.allowed({ do: 'thrust', dir })) return;
    this.tryDraft({ ...this.draft(), thrust: this.thrust === dir ? 0 : dir, disengage: false });
    this.render();
  }

  private toggleBrace() {
    if (!this.pending || !this.allowed({ do: 'brace' })) return;
    this.tryDraft({ ...this.draft(), brace: !this.brace, disengage: false });
    this.render();
  }

  /** D: put a disengage in the commit (it drops everything else), or take it back out. */
  private toggleDisengage() {
    const v = this.view;
    if (!this.pending || !v || !this.allowed({ do: 'disengage' })) return;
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
    if (!p || !v || !this.allowed({ do: 'redraw' })) return;
    const rr = v.me.redraw;
    if (rr.used || v.me.energy < rr.cost) {
      this.flash = rr.used ? F.redrawUsed : fill(F.redrawCost, { cost: rr.cost });
      this.render();
      return;
    }
    this.pending = null;
    this.detailMode = null;
    this.sfx.play('redraw');
    p.resolve({ redraw: true });
  }

  /** Space: commit; after a fight, continue to the screens that follow it. */
  private primary() {
    const p = this.pending;
    if (!p) {
      if (this.view?.result && this.resultReady && !this.watch) this.continueRun();
      return;
    }
    if (!this.allowed({ do: 'commit' })) return;
    this.pending = null;
    this.detailMode = null;
    this.sfx.play('commit');
    this.sent = this.draft(); // your cards fly to the face-off now, not when the enemy has committed too
    p.resolve(this.draft());
    this.resetDraft();
    this.render();
  }

  /** After the result box: loot, jump or destroyed, as the run's outcome says (flow.ts). */
  private continueRun() {
    const v = this.view;
    if (!this.run || !this.outcome || !v?.result) return;
    const end = { enemy: { hullClass: v.enemy.hullClass, pilot: v.enemy.pilot }, lastHit: this.lastHit, mutual: v.result.destroyed.every(Boolean) };
    const next = afterFight(this.run, this.outcome, end);
    this.scene.start(next.key, next.data);
  }

  /** I: open or close the deck inspector. */
  private toggleInspector() {
    if (!this.view || !this.allowed({ do: 'inspect', open: !this.inspecting })) return;
    this.inspecting = !this.inspecting;
    this.render();
  }

  private toggleMute() {
    this.sfx.toggleMute();
    this.render();
  }

  /** H: the how-to-play panel over the fight (HelpScene). It takes the keys until it closes. */
  private openHelp() {
    this.scene.launch('help');
    this.scene.bringToTop('help');
    this.scene.get('help').events.once('shutdown', () => this.render());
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
    if (this.scene.isActive('help')) return; // the how-to-play panel is open over the fight
    this.sfx.unlock();
    const k = ev.key;
    if ([' ', 'Tab', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(k)) ev.preventDefault();
    if (ev.repeat) return;
    if (k.toLowerCase() === 'm') return this.toggleMute();
    if (k.toLowerCase() === 'p' && import.meta.env.DEV) return this.nextPalette();
    if (k.toLowerCase() === 'i' || (k === 'Escape' && this.inspecting)) return this.toggleInspector();
    if (k.toLowerCase() === 'h') return this.openHelp();
    if (this.guideKey(k)) return;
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
        return this.focusToward(1, 0);
      case 'arrowleft':
        return this.focusToward(-1, 0);
      case 'arrowup':
        return this.focusToward(0, -1);
      case 'arrowdown':
        return this.focusToward(0, 1);
    }
  }

  /** Tab: the next focusable in order, round to the first. */
  private moveFocus(d: number) {
    this.keyboardNav = true;
    this.detailMode = 'focus';
    const n = this.focusables.length;
    if (n === 0) return;
    const i = this.focusables.findIndex((f) => f.id === this.focusId);
    this.focusId = this.focusables[i < 0 ? 0 : (i + d + n) % n].id;
    this.render();
  }

  /**
   * An arrow: the nearest focusable wholly past the focused one's edge in that direction (dx, dy),
   * counting distance off the arrow's line double. Along the hand and the buttons this steps to the
   * neighbor; up from your hand it reaches their hand or deck list, or the inspector; right from
   * the buttons, the log. Nothing there: focus stays.
   */
  private focusToward(dx: number, dy: number) {
    this.keyboardNav = true;
    this.detailMode = 'focus';
    const all = this.focusables;
    const cur = all.find((f) => f.id === this.focusId);
    if (!cur) {
      if (all.length) this.focusId = (all.find((f) => f.id.startsWith('card:')) ?? all[0]).id;
      this.render();
      return;
    }
    const mid = (f: Focusable) => ({ x: f.x + f.w / 2, y: f.y + f.h / 2 });
    const past = (f: Focusable) =>
      dx > 0 ? f.x >= cur.x + cur.w - 1 : dx < 0 ? f.x + f.w <= cur.x + 1 : dy > 0 ? f.y >= cur.y + cur.h - 1 : f.y + f.h <= cur.y + 1;
    const c = mid(cur);
    let best: Focusable | null = null;
    let bestScore = Infinity;
    for (const f of all) {
      if (f === cur || !past(f)) continue;
      const m = mid(f);
      const along = (m.x - c.x) * dx + (m.y - c.y) * dy;
      const across = Math.abs((m.x - c.x) * dy - (m.y - c.y) * dx);
      const score = along + 2 * across;
      if (score < bestScore) [best, bestScore] = [f, score];
    }
    if (best) this.focusId = best.id;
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

  /**
   * The first beats each turn of the pulse round a shot landing on you tick (UI_TIMING.ambient
   * landingTicks); the rest beat silently, so it warns without nagging while you think.
   */
  private tickLanding(now: number) {
    const a = UI_TIMING.ambient;
    const turn = this.view?.turn ?? -1;
    if (turn !== this.tickTurn) {
      this.tickTurn = turn;
      this.ticks = 0;
    }
    const n = Math.floor(now / a.landingMs);
    if (n === this.landingBeat) return;
    this.landingBeat = n;
    if (this.ticks >= a.landingTicks || ![...this.shots.values()].some((m) => m.halo)) return;
    this.ticks++;
    this.sfx.play('incoming');
  }

  /**
   * Every frame: the combat effects, and motion that never stops: drifting stars, the bobbing
   * ship, the active band's pulse, crawling static, and the beat round a shot landing on you.
   * Also the band labels' details, shown while the pointer is over them, the details of the card
   * the pointer is over or focus is on, and your cards lifting.
   */
  update(_time: number, delta: number) {
    const now = this.time.now;
    this.revealBands(delta);
    const spot = this.detailSpot();
    this.guide?.hover(spot && spot.owner === this.view?.side && spot.id.startsWith('card:') ? spot.card : null);
    this.guideOverlay?.update(now);
    this.showDetails(now, spot);
    this.liftCards(delta, spot);
    const a = UI_TIMING.ambient;
    this.drawStars(now);
    this.effects.update(now);
    this.shipBody.x = this.jink.x;
    this.shipBody.y = (wave(now, a.bobMs) - 0.5) * 2 * BOB.px;
    this.shipBody.angle = (wave(now, a.bobMs * 1.618, 0.3) - 0.5) * 2 * BOB.rollDeg;
    this.shipArt?.animate(now);
    this.drawPulse(now);
    const beat = (now % a.landingMs) / a.landingMs;
    for (const m of [...this.shots.values(), ...this.landing]) m.halo?.setScale(1 + 0.7 * beat).setAlpha(0.9 * (1 - beat));
    for (const h of this.tagHalos) h.setScale(1 + 0.7 * beat).setAlpha(0.9 * (1 - beat));
    this.tickLanding(now);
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
    this.spots = [];
    this.hidden = [];
    this.renders++;
    this.statics = [];
    this.bandRows = [];
    this.activeBand = null;
    this.resultBox = null;
    this.cameras.main.setBackgroundColor(P.page);
    this.scrim.setFillStyle(hex(P.space));
    const v = this.view;
    if (!v) return;
    this.fc = this.projected(v);
    this.drawViewport(v);
    this.placeShip(v);
    this.placeShots(v);
    this.drawPlayer(v);
    this.drawLog(v);
    if (v.result && this.resultReady) this.drawResult(v);
    if (this.inspecting) this.drawInspector(v);
    this.drawFocus();
    this.drawGuide(v);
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
    // Each band's line in the one range color, bright and pulsing where the ships are.
    BAND_Y.forEach((y, r) => {
      const on = r === v.range;
      g.lineStyle(on ? 2 : 1, on ? hex(P.range) : mix(P.space, P.range, 0.35));
      g.lineBetween(CX - halfWidth(y), y, CX + halfWidth(y), y);
      if (on) this.activeBand = { y, color: P.range };
      this.bandLabel(r as RangeIndex, y, on);
    });

    // HUD: who it is, its hull, the threat, in the enemy's color: it is hostile from the first turn,
    // so identifying the pilot changes only the words. Pink is for what the sensors show.
    const hull = e.hullClass ? HULLS[e.hullClass] : null;
    const contact = { pilot: e.pilot ? pilotTag(e.pilot) : F.unknownPilot, hull: hull ? hull.name.toUpperCase() : F.unknownHull };
    this.label(24, 16, fill(F.contact, contact), 16, them);
    this.label(560, 18, F.hull, 13, P.dim);
    this.bar(602, 18, 150, 14, e.hp, e.maxHp, them);
    this.label(758, 17, fill(F.hp, { hp: e.hp, max: e.maxHp }), 13);
    this.threat(e.threat, this.fc?.threat ?? e.threat, them);
    const seen = joinCommas(F.reveals.slice(0, v.revealLevel));
    this.label(24, 40, fill(F.sensors, { level: v.revealLevel, max: TUNING.reveal.max, band: RANGE_NAMES[v.range], seen }), 12, P.intel);
    const held = tackleText(e.tackle, TEXT.tackle.their);
    if (held) this.label(560, 40, fill(F.onThem, { tackle: held }), 12, P.you, 380);

    // Their deck list, left: framed in intel pink once the sensors show it. Their cards fire from the
    // band your draft would leave, as yours do: the band the forecast gives, marked when it moved.
    const fire = this.fc ?? asItStands(v);
    const moved = fire.why !== null;
    this.rect(20, 62, 196, 280, hex(P.space), e.deckList ? mix(P.space, P.intel, 0.45) : hex(P.grid), 1, 0.85);
    this.label(28, 68, F.deckList, 12, e.deckList ? P.intel : P.dim);
    const foe = other(v.side);
    if (e.deckList) {
      countLines(e.deckList).forEach(({ id, line }, i) => {
        const cy = 96 + i * 19;
        this.deckLine(id, line, 28, cy, 180, fire.range, moved);
        if (!this.inspecting) this.cardSpot(`list:${i}`, { x: 24, y: cy - 9, w: 188, h: 18 }, id, foe);
      });
    } else {
      this.staticBlock(28, 88, 180, 244, needs(TUNING.reveal.deckList));
      this.hidden.push({ x: 28, y: 88, w: 180, h: 244, level: TUNING.reveal.deckList });
    }

    // Their hand and energy, along the bottom.
    this.label(24, 368, F.hand, 12, e.hand ? P.intel : P.dim);
    for (let i = 0; i < e.handCount; i++) {
      const x = 70 + i * 122;
      if (e.hand) {
        this.miniCard(e.hand[i], x, 354, 116, 46, fire.range, moved);
        if (!this.inspecting) this.cardSpot(`them:${i}`, { x, y: 354, w: 116, h: 46 }, e.hand[i], foe);
      } else this.staticBlock(x, 354, 116, 46, i === 0 ? needs(TUNING.reveal.hand) : undefined);
    }
    if (!e.hand && e.handCount) this.hidden.push({ x: 70, y: 354, w: e.handCount * 122 - 6, h: 46, level: TUNING.reveal.hand });
    this.label(690, 352, F.energy, 12, e.energy === null ? P.dim : P.intel);
    if (e.energy === null) this.hidden.push({ x: 690, y: 370, w: 100, h: 22, level: TUNING.reveal.energy });
    if (e.energy === null) this.staticBlock(690, 370, 100, 22, undefined);
    else this.pips(690, 372, Array.from({ length: TUNING.energyMax }, (_, i) => (i < e.energy! ? 'full' : 'empty')), 6, them);
  }

  /**
   * The threat number, top right: '?' until their hand shows. When your draft changes it (forecast),
   * the here-and-now's dim, an arrow, and the projected one in the one mark, a dashed box. The group
   * keeps clear of the viewport's edge, and leaves the HUD as it was when nothing changes.
   */
  private threat(now: number | null, then: number | null, color: string) {
    if (now === null || then === null || then === now) {
      this.label(826, 18, F.threat, 13, P.dim);
      this.label(886, 14, now === null ? F.unknownThreat : String(now), 20, now === null ? P.dim : color);
      return;
    }
    const was = this.label(0, 18, String(now), 14, P.dim);
    const arrow = this.label(0, 17, F.threatTo, 14, P.dim);
    const is = this.label(0, 14, String(then), 20, color);
    const width = was.width + 6 + arrow.width + 10 + is.width + 4;
    const x = Math.min(886, VIEW.x + VIEW.w - 12 - width);
    this.label(x - 60, 18, F.threat, 13, P.dim);
    was.setX(x);
    arrow.setX(x + was.width + 6);
    is.setX(arrow.x + arrow.width + 10);
    bandBox(this.graphics(), is.x - 5, is.y - 1, is.width + 10, is.height + 2, hex(P.bright), { dashed: true, radius: 3 });
  }

  /**
   * A band's label, at the right end of its grid line: the band's key cap and name, then its
   * details: how hard each weapon kind hits there (a meter, full in its own band), whether Tackle
   * reaches it, and the hull a disengage costs there. Every row keeps the same slots, so the
   * meters line up. The details are a ghost until the pointer is over the label (revealBands).
   */
  private bandLabel(r: RangeIndex, y: number, on: boolean) {
    const right = VIEW.x + VIEW.w - 10;
    const ink = (c: string) => (on ? hex(c) : mix(P.space, c, 0.5));
    const name = this.label(0, y - 36, RANGE_NAMES[r].toUpperCase(), 13, on ? P.bright : P.dim);
    name.setX(right - name.width);
    bandIcon(this.graphics(), r, right - name.width - 14, y - 28, 16, ink(on ? P.range : P.dim));

    // The details, right to left: the toll, Tackle, then the kinds.
    const row = this.add.container(0, 0).setAlpha(this.bandShown[r]);
    this.layer.add(row);
    const g = this.add.graphics();
    row.add(g);
    const cy = y - 12;
    let x = right;
    const run = r <= TUNING.disengage.closest;
    if (run) {
      const toll = this.label(0, cy - 8, fill(F.toll, { toll: TUNING.disengage.toll[r] }), 12, on ? P.text : P.dim, undefined, undefined, row);
      toll.setX(right - toll.width);
    }
    x -= 18;
    runIcon(g, x - 6, cy, 12, ink(P.text), 1, !run);
    x -= 12 + 10;
    if (TUNING.tackle.ranges.includes(r)) tackleIcon(g, x - 7, cy, 14, ink(P.text));
    x -= 14 + 10;
    for (const k of [...WEAPON_KINDS].reverse()) {
      meter(g, x - 22, cy - 3, 22, 6, TUNING.weapons[k].bands[r], ink(P.kind[k]));
      kindIcon(g, k, x - 22 - 9, cy, 11, ink(P.kind[k]));
      x -= 22 + 3 + 11 + 9;
    }
    // The area that shows them: the whole label, from the last kind's icon to the viewport's edge, down to the band's line.
    const left = x + 4;
    this.bandRows.push({ band: r, row, x: left, y: y - 40, w: VIEW.x + VIEW.w - left, h: 44 });
  }

  /**
   * Each band label's details fade in while the pointer is over the label, and back to a ghost
   * when it leaves. Not while the inspector covers the viewport.
   */
  private revealBands(delta: number) {
    const p = this.input.activePointer;
    const step = ((1 - BAND_GHOST) * delta) / UI_TIMING.bandHoverMs;
    for (const b of this.bandRows) {
      const over = this.input.isOver && !this.inspecting && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
      const to = over ? 1 : BAND_GHOST;
      const now = this.bandShown[b.band];
      this.bandShown[b.band] = now < to ? Math.min(to, now + step) : Math.max(to, now - step);
      b.row.setAlpha(this.bandShown[b.band]);
    }
  }

  // ── Card details (slice 04) ───────────────────────────────────────

  /** A card on screen that shows its details on hover; `focus` also lets the arrows and Tab reach it, to read. */
  private cardSpot(id: string, r: Rect, card: CardId, owner: Side | null, o: { project?: boolean; focus?: boolean } = {}) {
    this.spots.push({ id, ...r, card, owner, project: o.project ?? true });
    if (o.focus ?? true) this.focusables.push({ id, ...r, act: () => {} });
  }

  /**
   * Hang a card object's details on it: its spot is where it rests plus the `rise` it may stand
   * over that, whatever it is doing now. Returns that area.
   */
  private attachSpot(o: CardObj, id: string, card: CardId, owner: Side, rise: number, focus: boolean): Rect {
    const area = hoverArea(o.at!, o.w, o.h, rise);
    o.spot = id;
    this.cardSpot(id, area, card, owner, { focus });
    return area;
  }

  /** Something drawn over the screen: the cards under it show no details. */
  private coverSpot(r: Rect) {
    this.spots.push({ id: '', ...r, card: null, owner: null, project: false });
  }

  /** The card whose details show: the topmost spot under the pointer, or the focused one; null for none. */
  private detailSpot(): Spot | null {
    // A tutorial step can keep a card's details up, wherever the pointer is.
    const pin = this.guide?.pinned;
    if (pin) return this.spots.find((s) => s.card === pin && s.id.startsWith('card:')) ?? null;
    if (this.detailMode === 'focus') return this.keyboardNav ? (this.spots.find((s) => s.card && s.id === this.focusId) ?? null) : null;
    if (this.detailMode !== 'hover') return null;
    const p = this.input.activePointer;
    if (!this.input.isOver && !p.wasTouch) return null;
    for (let i = this.spots.length - 1; i >= 0; i--) {
      const s = this.spots[i];
      if (p.x >= s.x && p.x <= s.x + s.w && p.y >= s.y && p.y <= s.y + s.h) return s.card ? s : null;
    }
    return null;
  }

  /** Each frame: draw the details again when the card or the screen under them changed; the projection breathes. */
  private showDetails(now: number, spot: Spot | null) {
    const key = spot ? `${spot.id}:${spot.card}:${this.renders}` : '';
    if (key !== this.detailKey) {
      this.detailKey = key;
      this.details.removeAll(true);
      this.projection.removeAll(true);
      if (spot && this.view) this.drawDetails(spot, this.view);
    }
    if (key) this.projection.setAlpha(0.7 + 0.3 * wave(now, UI_TIMING.ambient.projectionMs));
  }

  /**
   * The detail panel, docked at the top of the log column over its oldest lines, or at the bottom
   * when the card is a log name under the top; and the card's effect on the viewport, unless the
   * inspector or the face-off covers it.
   */
  private drawDetails(spot: Spot, v: PlayerView) {
    const card = spot.card!;
    const yours = spot.owner === null ? null : spot.owner === v.side;
    const header = yours === null ? TEXT.details.card : yours ? TEXT.details.yourCard : TEXT.details.theirCard;
    const tone = yours === null ? P.dim : yours ? P.you : P.enemy;
    // Like its projection, the panel shows the card as your draft would launch it. The inspector's cards
    // aren't in your draft's reach, and its table boxes the band the ships are in, so theirs do too.
    const { range, lock, why } = spot.project ? (this.fc ?? asItStands(v)) : asItStands(v);
    const h = drawCardPanel(this, this.details, { card, x: LOG.x + 6, y: 0, w: LOG.w - 12, header, tone, range, why, lock: yours ? lock : 0 });
    const top = LOG.y + 34;
    const under = spot.x >= LOG.x && spot.y < top + h + 6;
    this.details.setY(under ? LOG.y + LOG.h - 6 - h : top);
    if (spot.project && !this.inspecting && !this.mineRow && !this.theirRow) {
      drawProjection(this, this.projection, card, yours ?? true, this.stage(v), this.play(spot, v, yours ?? true));
    }
  }

  /** Where things are on the viewport, for a projection. */
  private stage(v: PlayerView): Stage {
    const bottom = VIEW.y + VIEW.h;
    const lanes = (mine: boolean, line: number) => [...this.shots.values()].filter((m) => m.mine === mine && shotLine(m.shot.landsIn, mine) === line).length;
    return {
      view: v,
      forecast: this.fc ?? asItStands(v),
      bounds: VIEW,
      cx: CX,
      shipAt: (r) => ({ x: CX, y: SHIP_AT[r].y, s: SHIP_AT[r].scale }),
      span: shipSpan(this.shipHull),
      band: (r) => ({ y: BAND_Y[r], half: halfWidth(BAND_Y[r]) }),
      you: { x: CX, y: bottom - 6 },
      canopy: { x: CX, y: CANOPY.y, r: CANOPY.r, from: CANOPY.from, to: CANOPY.to },
      launcher: (kind) => ({ x: CX - LAUNCHER[kind], y: bottom - 2 }),
      waitAt: (mine, flight) => {
        const line = shotLine(flight, mine);
        return shotPlace(mine, line, lanes(mine, line), flight);
      },
      marks: [...this.shots.values()].map((m) => ({ mine: m.mine, at: { x: m.x + 8 * m.scale, y: m.y }, scale: m.scale, shot: m.shot })),
      hidden: this.hidden,
      sensors: { x: 24, y: 40, w: 420, h: 16 },
      ghostShip: (into, x, y, s) => {
        const ghost = this.add.container(x, y).setScale(s).setAlpha(0.35);
        ghost.add(new ShipArt(this, v.enemy.hullClass, P.enemy).parts);
        into.add(ghost);
      },
      shotMark: (into, shot, mine) => {
        drawShotMark(this, into, shot, mine, false);
      },
    };
  }

  /** Put the enemy ship at its band, sliding there if the range just changed. */
  private placeShip(v: PlayerView) {
    if (this.shipGone) return;
    const hull = v.enemy.hullClass;
    const look = `${hull}:${P.enemy}`;
    if (look !== this.shipLook) {
      this.shipBody.removeAll(true);
      this.shipArt = new ShipArt(this, hull, P.enemy);
      this.shipBody.add(this.shipArt.parts);
      this.shipHull = hull;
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
   * Shots in flight, on the grid line of the turn they land. Theirs fall down the right half
   * toward you, growing as they near: two turns out on the Long line, one on Medium, this turn on
   * Close. Yours climb the left half toward the enemy and land from the Long line. Waiting ones
   * step one line a turn. A new one waits unseen until its launch effect sends it out
   * (launchMark), and a landed one waits in place for its hit, intercept or dodge (takeLanding,
   * landOut).
   */
  private placeShots(v: PlayerView) {
    type Want = { shot: ShotView; mine: boolean; lit: boolean; landing: Landing | null; x: number; y: number; scale: number; look: string };
    const want = new Map<string, Want>();
    // Whether the ship a shot flies at holds the card that stops it: theirs once your sensors show it,
    // or yours, not counting the cards in your draft, which are spent on the shots they stop.
    const holds = (hand: CardId[] | null, kind: WeaponKind) => !!hand?.some((id) => counters(CARDS[id]) === kind);
    const spare = v.me.hand.filter((_, i) => !(this.pending && this.picked.has(i)));
    // What your draft does to each shot landing on you this turn, if the enemy holds still (forecast).
    // Yours landing on them stay as they are: their draft can't be known.
    const landings = (this.fc ?? asItStands(v)).incoming;
    const lay = (shots: ShotView[], mine: boolean) => {
      const seen = new Map<string, number>();
      const lanes = [0, 0, 0];
      shots.forEach((shot, i) => {
        const base = `${mine ? 'out' : 'in'}:${shot.card}:${shot.damage}:${v.turn + shot.landsIn}`;
        const n = (seen.get(base) ?? 0) + 1;
        seen.set(base, n);
        const line = shotLine(shot.landsIn, mine);
        const { x, y, scale } = shotPlace(mine, line, lanes[line]++, shot.landsIn);
        const lit = holds(mine ? v.enemy.hand : spare, CARDS[shot.card].kind!);
        const landing = mine ? null : changed(landings[i]);
        const look = `${paletteName()}:${shot.landsIn}:${lit}:${landing ? JSON.stringify(landing) : ''}`;
        want.set(`${base}#${n}`, { shot, mine, lit, landing, x, y, scale, look });
      });
    };
    lay(v.incoming, false);
    lay(v.outgoing, true);

    for (const [key, mark] of this.shots) {
      if (want.has(key)) continue;
      this.shots.delete(key);
      this.unlaunched = this.unlaunched.filter((m) => m !== mark);
      this.landing.push(mark);
    }
    for (const [key, w] of want) {
      let mark = this.shots.get(key);
      if (!mark) {
        const obj = this.add.container(this.ship.x, this.ship.y).setAlpha(0);
        this.shotLayer.add(obj);
        mark = { obj, x: w.x, y: w.y, scale: w.scale, card: w.shot.card, mine: w.mine, shot: w.shot, look: '', halo: null };
        this.shots.set(key, mark);
        this.unlaunched.push(mark);
      }
      mark.shot = w.shot;
      if (mark.look !== w.look) {
        mark.obj.removeAll(true);
        mark.halo = drawShotMark(this, mark.obj, w.shot, w.mine, w.lit, w.landing);
        mark.look = w.look;
      }
      if (mark.x === w.x && mark.y === w.y && mark.scale === w.scale) continue;
      mark.x = w.x;
      mark.y = w.y;
      mark.scale = w.scale;
      if (this.unlaunched.includes(mark)) continue; // its launch flies it to the new place
      this.tweens.killTweensOf(mark.obj);
      this.tweens.add({ targets: mark.obj, x: w.x, y: w.y, scale: w.scale, duration: UI_TIMING.moveMs, ease: 'Sine.easeInOut' });
    }
  }

  /** Send out the mark waiting for this card's launch, theirs or yours (`mine`); null if none waits. */
  private launchMark(card: CardId, mine = false): ShotMark | null {
    const i = this.unlaunched.findIndex((m) => m.card === card && m.mine === mine);
    if (i < 0) return null;
    const [mark] = this.unlaunched.splice(i, 1);
    this.flyMark(mark);
    return mark;
  }

  /** A mark flies to its place on the grid: theirs out of the enemy ship, yours up from below the canopy. */
  private flyMark(m: ShotMark) {
    this.tweens.killTweensOf(m.obj);
    const from = m.mine ? { x: m.x + (SHOT.w * m.scale) / 2, y: VIEW.y + VIEW.h } : { x: this.ship.x, y: this.ship.y };
    m.obj.setPosition(from.x, from.y).setAlpha(1).setScale(0.4 * m.scale);
    this.tweens.add({ targets: m.obj, x: m.x, y: m.y, scale: m.scale, duration: UI_TIMING.moveMs, ease: 'Sine.easeOut' });
  }

  /**
   * A landed mark no event called for (the shot escaped by a disengage, say) goes out of sight:
   * theirs drops past you, yours fades toward the horizon.
   */
  private dropMark(m: ShotMark) {
    const to = m.mine ? { y: HORIZON, scale: 0.4 * m.scale } : { y: GRID_BOTTOM + 30, scale: 1.6 * m.scale };
    this.tweens.add({ targets: m.obj, ...to, alpha: 0, duration: UI_TIMING.moveMs, onComplete: () => m.obj.destroy() });
  }

  /** Take away the mark of a shot landing on you, and say where it was; null if it has none (energy lands the turn it fires). */
  private takeLanding(card: CardId): Point | null {
    const i = this.landing.findIndex((m) => !m.mine && m.card === card);
    if (i < 0) return null;
    const [mark] = this.landing.splice(i, 1);
    this.tweens.killTweensOf(mark.obj);
    const at = { x: mark.obj.x, y: mark.obj.y };
    mark.obj.destroy();
    return at;
  }

  /** Your shot lands: its mark fades where it waited on the Long line as the shot closes on the enemy. */
  private landOut(card: CardId) {
    const i = this.landing.findIndex((m) => m.mine && m.card === card);
    if (i < 0) return;
    const [mark] = this.landing.splice(i, 1);
    this.tweens.killTweensOf(mark.obj);
    this.tweens.add({ targets: mark.obj, alpha: 0, scale: 0.6 * mark.scale, duration: UI_TIMING.fx.arriveMs, onComplete: () => mark.obj.destroy() });
  }

  private drawPlayer(v: PlayerView) {
    const me = v.me;
    const p = this.pending;
    const hull = HULLS[me.hullClass];
    const top = PANEL.y;
    this.rect(PANEL.x, PANEL.y, PANEL.w, PANEL.h, hex(P.panel), hex(P.edge));
    this.label(24, top + 8, fill(F.you, { hull: hull.name.toUpperCase() }), 17, P.you);
    // Room after the name for the longest hull class name (INTERDICTOR).
    this.label(232, top + 11, F.hull, 13, P.dim);
    this.bar(274, top + 11, 160, 14, me.hp, me.maxHp, P.you);
    this.label(442, top + 10, fill(F.hp, { hp: me.hp, max: me.maxHp }), 13);

    const spend = p ? commitCost(me.hand, this.draft(), me.tackle) : 0;
    this.label(520, top + 11, F.energy, 13, P.dim);
    const states = Array.from({ length: TUNING.energyMax }, (_, i) =>
      i < me.energy - spend ? 'full' : i < me.energy ? 'spend' : 'empty',
    ) as PipState[];
    this.pips(584, top + 11, states, 7, P.you);
    this.button('btn:deck', 744, top + 5, 192, fill(F.deck, { deck: me.deckCount, discard: me.discardCount }), this.inspecting ? 'on' : 'idle', () =>
      this.toggleInspector(), 26, 12);

    this.label(24, top + 34, this.statusText(v), 13, P.bright, 910);

    const inHand = this.syncHand(v, spend);
    if (p && inHand === 0) this.label(HAND.x, top + HAND.top + 60, F.noCards, 15, P.dim);

    // The run, right: encounter, streak, haul and best score. A warning, left, wraps short of it.
    let room = PANEL.w - 24;
    if (this.run && !this.watch) {
      const r = this.run;
      const t = this.label(0, top + 214, fill(F.run, { encounter: r.encounter, streak: r.streak, haul: r.haul, best: r.best }), 13, P.text);
      t.setX(PANEL.x + PANEL.w - 12 - t.width);
      room = t.x - 24 - 16;
    }
    const held = tackleText(me.tackle, TEXT.tackle.your);
    const when = v.phase === 'commit' ? F.thisTurn : F.nextTurn;
    let warning: Phaser.GameObjects.Text | null = null;
    if (this.flash) warning = this.label(24, top + 214, this.flash, 13, P.bright, room);
    else if (held) {
      // Two lines of 12 fit between the cards and the buttons: when several Tackles need a third, the shorter line.
      warning = this.label(24, top + 214, fill(F.tackleOnYou, { when, tackle: held }), 12, P.enemy, room);
      if (warning.height > 32) warning.setText(fill(F.tackleOnYouShort, { when, tackle: held }));
    }
    if (warning && warning.height > 20) warning.setY(top + 238 - warning.height); // two lines: clear of the cards, above the buttons

    const by = top + 240;
    if (p && !v.result) {
      const web = me.tackle.web ? fill(F.webCost, { web: me.tackle.web }) : '';
      this.button('btn:out', 24, by, 118, fill(F.out, { web }), this.thrust === -1 ? 'on' : 'idle', () => this.setThrust(-1));
      this.button('btn:in', 148, by, 118, fill(F.in, { web }), this.thrust === 1 ? 'on' : 'idle', () => this.setThrust(1));
      this.button('btn:brace', 272, by, 118, fill(F.brace, { shield: TUNING.brace.shield }), this.brace ? 'on' : 'idle', () =>
        this.toggleBrace(),
      );
      const rr = me.redraw;
      const redrawOpen = !rr.used && me.energy >= rr.cost && !this.disengaging;
      this.button('btn:redraw', 396, by, 162, rr.used ? F.redrawSpent : fill(F.redraw, { pips: F.pip.repeat(rr.cost) }), redrawOpen ? 'idle' : 'off', () =>
        this.useRedraw(),
      );
      const runLabel = {
        range: F.noDisengage,
        scrambled: F.scrambled,
        hull: fill(F.cantPay, { toll: v.disengage.toll }),
        none: fill(F.disengage, { toll: v.disengage.toll }),
      }[v.disengage.blocked ?? 'none'];
      const runState = this.disengaging ? 'on' : v.disengage.blocked ? 'off' : 'idle';
      this.button('btn:disengage', 564, by, 168, runLabel, runState, () => this.toggleDisengage());
      // Commit, with the energy the drafted commit leaves you: what you could still spend.
      const left = this.disengaging ? undefined : fill(F.energyLeft, { energy: me.energy - spend });
      this.button('btn:primary', 738, by, 198, this.disengaging ? F.commitDisengage : F.commit, 'main', () => this.primary(), 44, 15, left);
    }
  }

  private statusText(v: PlayerView): string {
    const p = this.pending;
    const S = F.status;
    if (this.watch) return fill(S.watch, { turn: v.turn });
    if (v.result) return this.run ? S.overContinue : S.over;
    if (!p) {
      if (v.phase === 'commit') return S.waiting;
      return resolvingText();
    }
    // What lands on you this turn, and what of it your draft lets through to the hull (forecast).
    const landing = v.incoming.flatMap((s, i) => (s.landsIn === 0 ? [{ damage: s.damage, hull: this.fc?.incoming[i]?.hull ?? s.damage }] : []));
    const lands = landing.reduce((a, s) => a + s.damage, 0);
    const take = landing.reduce((a, s) => a + s.hull, 0);
    const warn = !landing.length ? '' : take === lands ? fill(S.landing, { damage: lands }) : fill(S.landingTake, { damage: lands, hull: take });
    if (this.disengaging) return fill(S.disengaging, { turn: v.turn, toll: v.disengage.toll });
    return fill(S.turn, { turn: v.turn, landing: warn, waste: this.wasteText(v) });
  }

  /**
   * A warning when the drafted commit leaves energy the cap will take next turn while a card in
   * hand could still spend it; '' otherwise. Energy kept back under the cap is a choice, not waste.
   */
  private wasteText(v: PlayerView): string {
    const me = v.me;
    const draft = this.draft();
    const left = me.energy - commitCost(me.hand, draft, me.tackle);
    const lost = left + TUNING.energyPerTurn - TUNING.energyMax;
    if (lost <= 0) return '';
    const playable = me.hand.some((_, i) => !this.picked.has(i) && !validateCommit(me, { ...draft, cards: [...this.picked, i] }, v.disengage.blocked));
    return playable ? fill(F.status.waste, { energy: lost }) : '';
  }

  private drawLog(v: PlayerView) {
    this.rect(LOG.x, LOG.y, LOG.w, LOG.h, hex(P.panel), hex(P.edge));
    this.label(968, 17, F.log, 15, P.bright);
    const sound = this.sfx.muted ? TEXT.keys.off : TEXT.keys.on;
    const keys = `${import.meta.env.DEV ? `P ${paletteName()}   ` : ''}${fill(F.logKeys, { sound })}`;
    const keyLine = this.label(0, 18, keys, 12, P.dim);
    keyLine.setX(LOG.x + LOG.w - 12 - keyLine.width);
    let y = LOG.y + LOG.h - 10;
    // Each line's place in its turn, so a name keeps its focus id while the log grows.
    const nth = v.log.map((l, i) => v.log.slice(0, i).filter((o) => o.turn === l.turn).length);
    for (let i = v.log.length - 1; i >= 0; i--) {
      const line = v.log[i];
      const who = line.actor === null ? '' : line.actor === v.side ? F.logYou : F.logEnemy;
      const color = line.actor === v.side ? P.you : line.actor === null ? P.dim : P.enemy;
      const t = this.label(968, 0, fill(F.logLine, { turn: line.turn, who, text: line.text }), 12, color, 290);
      y -= t.height + 3;
      if (y < 44) {
        t.destroy();
        break;
      }
      t.setY(y);
      this.logNames(t, line.cards, color, `log:${line.turn}:${nth[i]}`);
    }
  }

  /**
   * The cards a log line names: a spot over each name, with a faint underline so the eye knows it
   * can be read. The text's own font measures where each name sits, even across a wrap.
   */
  private logNames(t: Phaser.GameObjects.Text, named: NamedCard[], color: string, id: string) {
    if (!named.length) return;
    const lines = t.getWrappedText();
    const s = t.text;
    if (lines.join('') !== s) return; // wrapping only adds line breaks; if it changed the text, leave the names plain
    const lineH = t.height / lines.length;
    const where: [number, number][] = []; // each character's wrapped line and column
    lines.forEach((l, li) => {
      for (let c = 0; c < l.length; c++) where.push([li, c]);
    });
    const width = (str: string) => t.context.measureText(str).width;
    const g = this.graphics();
    let from = 0;
    named.forEach(({ card, side }, k) => {
      const name = CARDS[card].name;
      const at = s.indexOf(name, from);
      if (at < 0) return;
      from = at + name.length;
      // One piece on each wrapped line the name spans.
      const pieces = new Map<number, [number, number]>();
      for (let ci = at; ci < at + name.length; ci++) {
        const [li, col] = where[ci];
        const p = pieces.get(li);
        pieces.set(li, p ? [p[0], col] : [col, col]);
      }
      [...pieces].forEach(([li, [a, b]], n) => {
        const text = lines[li];
        const r = { x: t.x + width(text.slice(0, a)), y: t.y + li * lineH, w: width(text.slice(a, b + 1).trimEnd()), h: lineH };
        g.lineStyle(1, hex(color), 0.45);
        g.lineBetween(r.x, r.y + r.h - 1, r.x + r.w, r.y + r.h - 1);
        this.cardSpot(`${id}:${k}`, r, card, side, { focus: n === 0 });
      });
    });
  }

  /**
   * How the fight ended and what it did to the run. CONTINUE (Space) opens the screens that
   * follow it: loot after a kill, the jump after a fight you survive, or destroyed.
   */
  private drawResult(v: PlayerView) {
    const r = v.result!;
    const me = v.side;
    const them = other(me);
    const run = this.watch ? null : this.run;
    const o = this.outcome;
    let title: string;
    const lines: string[] = [];
    const R = F.result;
    if (r.how === 'hull') {
      title = r.winner === null ? R.mutual : r.winner === me ? R.killed : R.lost;
      const won = o?.paid ? fill(R.winPaid, { paid: o.paid }) : R.win;
      lines.push(r.winner === me ? won : r.winner === null ? R.bothZero : R.destroyed);
    } else if (r.how === 'disengage') {
      const leaver = r.winner === me ? them : me;
      title = leaver === me ? R.youRan : R.theyRan;
      const won = fill(R.theyPaid, { toll: r.toll[them], noHaul: run ? R.noHaul : '' });
      lines.push(leaver === me ? fill(R.youPaid, { toll: r.toll[me] }) : won);
    } else {
      title = R.bothRan;
      lines.push(fill(R.bothPaid, { toll: r.toll[me] }));
    }
    lines.push(v.enemy.pilot ? fill(R.pilot, { pilot: describePilot(v.enemy.pilot) }) : R.noPilot);
    if (run?.status === 'destroyed') {
      lines.push(fill(R.runOver, { haulLost: o?.lost ? fill(R.haulLost, { haul: o.lost }) : '' }));
    } else if (run?.loot) {
      lines.push(R.loot);
    } else if (this.watch) {
      lines.push(R.watchNext);
    }

    // The box and its title in the winner's color: yours, theirs, or neither; danger red if your hull is gone.
    const lost = r.how === 'hull' && r.winner === them;
    const tone = r.winner === me ? P.you : r.winner === null ? P.bright : lost ? P.danger : P.enemy;
    const o2 = this.overlay;
    const top = 104;
    this.label(194, top + 20, title, 26, tone, undefined, undefined, o2);
    let y = top + 68;
    for (const [i, s] of lines.entries()) {
      const t = this.label(194, y, s, 15, this.watch && i === lines.length - 1 ? P.dim : P.text, 572, undefined, o2);
      y += t.height + 8;
    }
    if (run) {
      y += 6;
      this.button('btn:primary', 194, y, 220, F.continue, 'main', () => this.primary(), 44, 15, undefined, o2);
      y += 44 + 8;
    }
    const box = this.rect(170, top, 620, y + 12 - top, hex(P.overlay), hex(tone), 2, 0.96, o2);
    o2.sendToBack(box);
    this.resultBox = { x: 170, y: top, w: 620, h: y + 12 - top };
    this.coverSpot(this.resultBox);
  }

  /**
   * The deck inspector: your whole deck, your hand, your draw pile and your discard, each
   * grouped by card, so you can count what is left to draw without seeing its order. Your deck is
   * a table of each card's damage under each band's key cap, the band you're in boxed, and when
   * it lands. A key above says what every icon stands for, so the prose they replaced can still
   * be read.
   */
  private drawInspector(v: PlayerView) {
    const me = v.me;
    const o = this.overlay;
    const box = this.rect(VIEW.x + 20, VIEW.y + 20, VIEW.w - 40, VIEW.h - 30, hex(P.overlay), hex(P.you), 2, 0.97, o);
    this.coverSpot({ x: box.x, y: box.y, w: box.width, h: box.height });
    box.setInteractive({ useHandCursor: true });
    box.on('pointerdown', () => queueMicrotask(() => this.toggleInspector()));
    const x0 = VIEW.x + 40;
    const right = VIEW.x + VIEW.w - 40;
    const I = F.inspector;
    const name = this.label(x0, VIEW.y + 34, I.title, 18, P.bright, undefined, undefined, o);
    this.label(name.x + name.width + 16, VIEW.y + 39, I.note, 12, P.dim, undefined, undefined, o);
    const head = this.drawKey(x0, VIEW.y + 62, right, o) + 12;
    const listTop = head + 24;

    const deck = countCards(me.build);
    const piles: [string, CardCount[]][] = [
      [fill(I.hand, { count: me.hand.length }), countCards(me.hand)],
      [fill(I.draw, { count: me.deckCount }), me.drawPile],
      [fill(I.discard, { count: me.discardCount }), me.discardPile],
    ];
    const most = Math.max(1, deck.length, ...piles.map(([, cards]) => cards.length));
    const rowH = Math.min(INSPECTOR.rowH, Math.floor((VIEW.y + VIEW.h - 14 - listTop) / most));
    const rowY = (j: number) => listTop + j * rowH + rowH / 2;
    const g = this.add.graphics();
    o.add(g);

    // Your deck, as a table.
    const cell = (r: number) => x0 + INSPECTOR.cells + r * INSPECTOR.cellGap;
    this.label(x0, head, fill(I.deck, { count: me.build.length }), 13, P.bright, undefined, undefined, o);
    for (const r of [0, 1, 2] as RangeIndex[]) bandIcon(g, r, cell(r), head + 8, 12, hex(r === v.range ? P.bright : P.dim));
    g.lineStyle(1, hex(P.bright));
    g.strokeRoundedRect(cell(v.range) - INSPECTOR.cellGap / 2 + 2, head - 3, INSPECTOR.cellGap - 4, listTop + deck.length * rowH - head + 3, 4);
    deck.forEach(({ card, count }, j) => {
      const c = CARDS[card];
      const cy = rowY(j);
      this.cardSpot(`deck:${j}`, { x: x0 - 4, y: cy - rowH / 2, w: INSPECTOR.deckW - 12, h: rowH }, card, v.side, { project: false });
      this.label(x0, cy, fill(TEXT.count, { count, card: c.name }), 13, kindColor(card) ?? P.text, undefined, undefined, o).setOrigin(0, 0.5);
      this.cardGlyph(g, c, x0 + INSPECTOR.glyph, cy, P.you);
      if (c.type === 'weapon') {
        // A kind whose flight differs by band (kinetic) shows each band's beside its damage; any other, one badge.
        const byBand = flightByBand(c);
        for (const r of [0, 1, 2] as RangeIndex[]) {
          const best = r === bestRange(c);
          this.label(cell(r), cy, String(damageAt(c, r)), 13, best ? P.kind[c.kind!] : P.text, undefined, undefined, o).setOrigin(0.5, 0.5);
          if (byBand) timeBadge(this, o, cell(r) + 13, cy, flightOf(c, r), P.kind[c.kind!], 6);
        }
        if (!byBand) timeBadge(this, o, cell(2) + INSPECTOR.cellGap, cy, flightOf(c, bestRange(c)), P.kind[c.kind!]);
      } else if (c.type === 'tackle') {
        for (const r of [0, 1, 2] as RangeIndex[]) {
          if (firesAt(c, r)) tackleIcon(g, cell(r), cy, 12, hex(P.text));
          else {
            g.lineStyle(1.5, hex(P.off));
            g.lineBetween(cell(r) - 4, cy + 5, cell(r) + 4, cy - 5);
          }
        }
      } else {
        this.label(cell(0) - 8, cy, TEXT.types[c.type].toUpperCase(), 12, P.dim, undefined, undefined, o).setOrigin(0, 0.5);
      }
    });

    // The piles, one line a card.
    const colX = x0 + INSPECTOR.deckW;
    const colW = (right - colX) / piles.length;
    piles.forEach(([title, cards], i) => {
      const x = colX + i * colW;
      this.label(x, head, title, 13, P.bright, undefined, undefined, o);
      if (!cards.length) this.label(x, rowY(0), I.empty, 12, P.dim, undefined, undefined, o).setOrigin(0, 0.5);
      cards.forEach(({ card, count }, j) => {
        const cy = rowY(j);
        this.cardSpot(`pile:${i}:${j}`, { x: x - 4, y: cy - rowH / 2, w: colW - 12, h: rowH }, card, v.side, { project: false });
        this.cardGlyph(g, CARDS[card], x + 5, cy, P.you);
        this.label(x + 14, cy, fill(TEXT.count, { count, card: CARDS[card].name }), 13, kindColor(card) ?? P.text, undefined, undefined, o).setOrigin(0, 0.5);
      });
    });
  }

  /**
   * The key to the icons, flowing in rows from (x0, top) to `right`. Returns where it ends.
   */
  private drawKey(x0: number, top: number, right: number, into: Phaser.GameObjects.Container): number {
    const g = this.add.graphics();
    into.add(g);
    const ink = hex(P.text);
    const word = (x: number, cy: number, s: string) => this.label(x, cy, s, 12, P.text, undefined, undefined, into).setOrigin(0, 0.5);
    const counter = (kind: WeaponKind) => (x: number, cy: number) => {
      counterIcon(g, kind, x + 6, cy, 12, hex(P.you));
      kindIcon(g, kind, x + 17, cy, 9, hex(P.kind[kind]), 1, true);
    };
    const K = F.inspector.key;
    const items: { w: number; draw: (x: number, cy: number) => void; text: string }[] = [
      { w: 42, draw: (x, cy) => [0, 1, 2].forEach((r) => bandIcon(g, r as RangeIndex, x + 6 + r * 15, cy, 12, ink)), text: K.band },
      {
        w: 22,
        draw: (x, cy) => {
          bandIcon(g, 1, x + 6, cy, 12, ink);
          word(x + 15, cy, K.n);
        },
        text: K.damage,
      },
      {
        w: 14,
        draw: (x, cy) => {
          g.lineStyle(1, hex(P.bright));
          g.strokeRoundedRect(x, cy - 7, 14, 14, 3);
        },
        text: K.here,
      },
      { w: 16, draw: (x, cy) => timeBadge(this, into, x + 8, cy, 1, P.text, 8, K.n), text: K.turns },
      { w: 16, draw: (x, cy) => timeBadge(this, into, x + 8, cy, 0, P.text), text: K.now },
      { w: 12, draw: (x, cy) => tackleIcon(g, x + 6, cy, 12, ink), text: K.tackle },
      { w: 22, draw: counter('missile'), text: K.missile },
      { w: 22, draw: counter('kinetic'), text: K.kinetic },
      {
        w: 27,
        draw: (x, cy) => {
          runIcon(g, x + 6, cy, 12, ink);
          word(x + 14, cy, K.toll);
        },
        text: K.disengage,
      },
      {
        w: 35,
        draw: (x, cy) => {
          kindIcon(g, 'missile', x + 5, cy, 11, ink);
          meter(g, x + 13, cy - 3, 22, 6, 0.5, ink);
        },
        text: K.strength,
      },
    ];
    let x = x0;
    let cy = top + INSPECTOR.keyRow / 2;
    for (const it of items) {
      const t = this.label(0, 0, it.text, 12, P.dim, undefined, undefined, into).setOrigin(0, 0.5);
      const w = it.w + 5 + t.width;
      if (x > x0 && x + w > right) {
        x = x0;
        cy += INSPECTOR.keyRow;
      }
      it.draw(x, cy);
      t.setPosition(x + it.w + 5, cy);
      x += w + INSPECTOR.keyGap;
    }
    return cy + INSPECTOR.keyRow / 2;
  }

  /** The keyboard focus ring. A card in your hand draws its own, so it lifts with the card. */
  private drawFocus() {
    if (!this.keyboardNav || this.watch) return;
    const f = this.focusables.find((x) => x.id === this.focusId);
    if (!f || f.id.startsWith('card:')) return;
    const g = this.add.graphics();
    this.overlay.add(g);
    // Round a line of text (a log name, a deck list line) it stays tight, clear of its neighbors.
    const small = f.h < 30;
    const pad = small ? 2 : 5;
    g.lineStyle(small ? 2 : 3, hex(P.bright));
    g.strokeRect(f.x - pad, f.y - pad, f.w + pad * 2, f.h + pad * 2);
  }

  // ── Cards: your hand and the face-off ─────────────────────────────

  /**
   * Your hand, from the view. Each card keeps its object by its id (PlayerView.me.handIds), so a
   * card you hold stays put: new ones fly in from your deck, turning face-up as they come, and
   * ones gone from the hand (a Redraw's old hand) fly to your discard pile. Cards in your commit
   * have left for the face-off (syncCommit). Each card's details hang on its object (attachSpot),
   * and the same area takes its clicks. Returns how many cards are in the hand.
   */
  private syncHand(v: PlayerView, spend: number): number {
    const me = v.me;
    const p = this.pending;
    const t = UI_TIMING.cards;
    this.syncCommit(v);
    this.spotRow(this.mineRow);
    this.spotRow(this.theirRow);
    const { range, lock, why } = this.fc ?? asItStands(v);
    const inRow = new Set(this.mineRow?.cards.map((c) => c.handId) ?? []);
    const held = me.handIds.filter((id) => !inRow.has(id));
    let gone = 0;
    for (const [id, o] of this.hand) {
      if (held.includes(id)) continue;
      this.hand.delete(id);
      this.toDiscard(o, (gone++ * t.dealGapMs) / 2);
    }
    let dealt = 0;
    held.forEach((handId, slot) => {
      const i = me.handIds.indexOf(handId);
      const id = me.hand[i];
      const at = handSlot(slot, PANEL.y);
      let o = this.hand.get(handId);
      if (!o) {
        o = this.makeCard(PILE.deck, HAND.w, HAND.h);
        this.hand.set(handId, o);
        // After a Redraw the old hand leaves first.
        this.dealIn(o, at, (gone ? t.discardMs * 0.6 : 0) + dealt++ * t.dealGapMs);
      } else if (!o.at || o.at.x !== at.x || o.at.y !== at.y) {
        // The cards you hold close up when others leave, or come back from a rejected commit.
        o.at = at;
        this.tweens.killTweensOf(o.root);
        this.tweens.add({ targets: o.root, x: at.x, y: at.y, scale: 1, alpha: 1, duration: t.slideMs, ease: 'Sine.easeInOut' });
      }
      const picked = !!p && this.picked.has(i);
      const dim = !!p && !picked && (this.disengaging || CARDS[id].cost > me.energy - spend);
      const focused = !!p && this.keyboardNav && !this.watch && this.focusId === `card:${i}`;
      o.picked = picked;
      this.paintFace(o, `${paletteName()}|${id}|${i}|${picked}|${dim}|${focused}|${range}|${lock}|${why}`, () => {
        this.card(id, -HAND.w / 2, -HAND.h / 2, HAND.w, HAND.h, { picked, dim, key: String(i + 1), range, lock, why });
        if (focused) {
          const g = this.graphics();
          g.lineStyle(3, hex(P.bright));
          g.strokeRect(-HAND.w / 2 - 5, -HAND.h / 2 - 5, HAND.w + 10, HAND.h + 10);
        }
      });
      // One area for the pointer, the lift and the click. `clickable` adds the focus stop.
      const area = this.attachSpot(o, `card:${i}`, id, v.side, picked ? HAND.raise : HAND.lift, false);
      if (p) this.clickable(this.rect(area.x, area.y, area.w, area.h, 0, undefined, 1, 0), `card:${i}`, () => this.toggleCard(i));
    });
    return held.length;
  }

  /**
   * Your commit in the face-off: from the moment you send it (`sent`), then as the rules took it
   * (the view's commit, through the turn's resolution). Its cards leave your hand and fly up,
   * with a plate for each base action. If the rules' commit differs from the one sent (they
   * rejected it), the row is rebuilt and cards no longer in it go back to your hand.
   */
  private syncCommit(v: PlayerView) {
    const me = v.me;
    const c = this.sent ?? (v.phase === 'resolve' ? me.commit : null);
    if (!c) return;
    const cards = c.disengage ? [] : c.cards;
    const key = `${v.turn}|${cards.join(',')}|${c.thrust}|${c.brace}|${c.disengage}|${me.redraw.used}`;
    if (this.mineRow?.key === key) return;
    if (this.mineRow) {
      for (const it of this.mineRow.cards) {
        if (it.handId !== null && me.handIds.includes(it.handId) && !cards.some((i) => me.handIds[i] === it.handId)) {
          it.obj.look = '';
          it.obj.at = null;
          this.hand.set(it.handId, it.obj);
        } else this.dropCard(it.obj);
      }
      for (const o of this.mineRow.plates) this.dropCard(o);
    }
    if (this.mineRow?.label) this.mineRow.label.destroy();
    const t = UI_TIMING.cards;
    const row: Row = { key, cards: [], plates: [], label: null };
    for (const i of cards) {
      const handId = me.handIds[i];
      let obj = this.hand.get(handId);
      if (obj) this.hand.delete(handId);
      else {
        obj = this.makeCard(PILE.deck, HAND.w, HAND.h); // a card you drew and played in one step (watch mode's Redraw)
        obj.root.setScale(0.25).setAlpha(0);
      }
      row.cards.push({ obj, card: me.hand[i], handId, faceUp: true });
    }
    const slots = this.rowSlots(row.cards.length, plateTexts(c, me.redraw.used).length, FACEOFF.yours);
    plateTexts(c, me.redraw.used).forEach((text, j) => {
      const at = slots.plates[j];
      const o = this.makeCard({ x: at.x, y: at.y + 40 }, FACEOFF.plateW, FACEOFF.plateH);
      this.paintFace(o, text, () => this.plate(text, FACEOFF.plateW, FACEOFF.plateH, P.you));
      o.at = at;
      o.root.setAlpha(0);
      this.tweens.add({ targets: o.root, y: at.y, alpha: 1, duration: t.toCommitMs, delay: j * t.dealGapMs, ease: 'Cubic.easeOut' });
      row.plates.push(o);
    });
    row.cards.forEach((it, j) => {
      const o = it.obj;
      const at = slots.cards[j];
      o.at = at;
      o.lift = 0;
      o.raise = 0;
      o.picked = false;
      o.body.y = 0;
      o.shadow.setAlpha(0);
      this.tweens.killTweensOf(o.body);
      o.body.scaleX = 1;
      o.face.setVisible(true);
      o.back.setVisible(false);
      this.paintFace(o, `${paletteName()}|${it.card}|you|${v.range}`, () =>
        this.card(it.card, -HAND.w / 2, -HAND.h / 2, HAND.w, HAND.h, { picked: false, dim: false, key: '', range: v.range, side: P.you }),
      );
      this.cardLayer.bringToTop(o.root);
      this.tweens.killTweensOf(o.root);
      this.tweens.add({ targets: o.root, x: at.x, y: at.y, scale: 1, alpha: 1, duration: t.toCommitMs, delay: (j * t.dealGapMs) / 2, ease: 'Cubic.easeInOut' });
    });
    row.label = this.rowLabel(F.faceoff.you, P.you, slots.left, FACEOFF.yours);
    this.mineRow = row;
    this.rowLanded = this.time.now + t.toCommitMs + (row.cards.length * t.dealGapMs) / 2;
    this.showScrim(true);
  }

  /**
   * The face-off's cards show their details too, each once it is face-up. Not under the inspector,
   * which covers them. Each render sets the spots again, and a card adds its own as it turns.
   */
  private spotRow(row: Row | null, only?: RowCard) {
    const v = this.view;
    if (!row || !v || this.inspecting) return;
    const mine = row === this.mineRow;
    row.cards.forEach((it, j) => {
      if (it.faceUp && (!only || it === only)) this.attachSpot(it.obj, `${mine ? 'mine' : 'theirs'}:${j}`, it.card, mine ? v.side : other(v.side), 0, true);
    });
  }

  /**
   * Where a face-off row's plates and cards go, centered across the viewport with its top at
   * `top`: the plates in a column, then the cards, closer together when the row would not fit.
   */
  private rowSlots(cards: number, plates: number, top: number): { left: number; plates: Point[]; cards: Point[] } {
    const F = FACEOFF;
    const column = plates ? F.plateW + (cards ? F.gap : 0) : 0;
    const room = VIEW.w - 2 * F.margin - column;
    const step = cards > 1 ? Math.min(HAND.w + F.gap, (room - HAND.w) / (cards - 1)) : 0;
    const width = column + (cards ? HAND.w + step * (cards - 1) : 0);
    const left = CX - width / 2;
    const mid = top + HAND.h / 2;
    return {
      left,
      plates: Array.from({ length: plates }, (_, j) => ({ x: left + F.plateW / 2, y: mid + (j - (plates - 1) / 2) * (F.plateH + F.plateGap) })),
      cards: Array.from({ length: cards }, (_, j) => ({ x: left + column + HAND.w / 2 + j * step, y: mid })),
    };
  }

  /**
   * The reveal. Their commit drops face-down out of their ship into the row above yours, then
   * turns face-up card by card. Under each card that fired, on both sides, the shot it launched
   * (the same mark it wears in flight) or what else it did. Their weapons turn with a burst and a
   * low thud; one whose shot lands on you this turn shakes, and its mark beats. After a hold the
   * face-off clears: your cards to your discard pile, theirs back into their ship.
   */
  private async faceOff(events: GameEvent[], id: number) {
    const v = this.view;
    if (!v) return;
    const t = UI_TIMING.cards;
    const me = v.side;
    const them = other(me);
    const shown = (s: Side) => events.find((ev): ev is RevealedEvent => ev.type === 'revealed' && ev.side === s)?.played;
    const theirs = shown(them);
    if (!theirs) return;
    // What each card did, in the order the rules played them: one outcome per weapon and Tackle card.
    const outcomes = (s: Side) => {
      const q = events.filter((ev): ev is Outcome => (ev.type === 'launched' || ev.type === 'tackled' || ev.type === 'outOfRange') && ev.side === s);
      return (card: CardId) => (CARDS[card].type === 'weapon' || CARDS[card].type === 'tackle' ? q.shift() : undefined);
    };

    const texts = plateTexts(theirs, this.redrew.has(them));
    const slots = this.rowSlots(theirs.cards.length, texts.length, FACEOFF.theirs);
    const from = { x: this.ship.x, y: this.ship.y };
    const row: Row = { key: '', cards: [], plates: [], label: this.rowLabel(F.faceoff.enemy, P.enemy, slots.left, FACEOFF.theirs) };
    texts.forEach((text, j) => {
      const o = this.makeCard(from, FACEOFF.plateW, FACEOFF.plateH);
      this.paintFace(o, text, () => this.plate(text, FACEOFF.plateW, FACEOFF.plateH, P.enemy));
      o.at = slots.plates[j];
      row.plates.push(o);
    });
    theirs.cards.forEach((card, j) => {
      const o = this.makeCard(from, HAND.w, HAND.h);
      this.paintFace(o, card, () =>
        this.card(card, -HAND.w / 2, -HAND.h / 2, HAND.w, HAND.h, { picked: false, dim: false, key: '', range: v.range, side: P.enemy }),
      );
      o.at = slots.cards[j];
      row.cards.push({ obj: o, card, handId: null, faceUp: false });
    });
    this.theirRow = row;
    this.showScrim(true);

    // Face-down out of their ship, one after another.
    const all: { obj: CardObj; it: RowCard | null }[] = [...row.plates.map((obj) => ({ obj, it: null })), ...row.cards.map((it) => ({ obj: it.obj, it }))];
    all.forEach(({ obj }, j) => {
      this.paintBack(obj, P.enemy);
      obj.face.setVisible(false);
      obj.back.setVisible(true);
      obj.root.setScale(0.2).setAlpha(0);
      this.tweens.add({ targets: obj.root, x: obj.at!.x, y: obj.at!.y, scale: 1, alpha: 1, duration: t.dealMs, delay: j * t.dealGapMs, ease: 'Back.easeOut' });
    });
    // Your shots show under your cards as theirs come in: you knew what you played.
    const mine = outcomes(me);
    for (const it of this.mineRow?.cards ?? []) this.tagUnder(it.obj, mine(it.card), true, v, 0);
    await wait(t.dealMs + Math.max(0, all.length - 1) * t.dealGapMs);
    if (id !== this.encounterId) return;

    const what = outcomes(them);
    all.forEach(({ obj, it }, j) =>
      this.flip(obj, true, t.flipMs, j * t.flipGapMs, true, () => {
        if (!it) return this.sfx.play('flip');
        it.faceUp = true;
        this.spotRow(row, it);
        const out = what(it.card);
        this.tagUnder(obj, out, false, v, t.flipMs / 2);
        if (out?.type !== 'launched') return this.sfx.play('flip');
        this.sfx.play('threat');
        this.burst(obj, P.enemy);
        if (out.lands > out.turn) return;
        // It lands on you this turn: the card shudders and the view jolts.
        this.burst(obj, P.bright, 0.5);
        this.tweens.add({ targets: obj.body, x: { from: -5, to: 5 }, duration: 45, yoyo: true, repeat: 3, onComplete: () => obj.body.setX(0) });
        this.cameras.main.shake(UI_TIMING.shakeMs, 0.003);
      }),
    );
    await wait(t.flipMs + Math.max(0, all.length - 1) * t.flipGapMs);
    if (id !== this.encounterId) return;
    // The guided first fight's steps about the face-off, while it is up.
    if (this.guide) await this.guide.at('faceOff', v.turn, events);
    await wait(t.holdMs);
    if (id !== this.encounterId) return;
    this.clearFaceOff();
  }

  /**
   * Under a card in the face-off, what it did: the shot it launched, drawn as its mark in flight
   * (its counter's icon lit when the ship it flies at holds the counter), the Tackle that landed,
   * or "no effect" when the band is out of its reach. It pops in after `delay`.
   */
  private tagUnder(o: CardObj, out: Outcome | undefined, mine: boolean, v: PlayerView, delay: number) {
    if (!out || !o.at) return;
    const tag = this.add.container(0, 0);
    this.cardLayer.add(tag);
    if (out.type === 'launched') {
      const kind = CARDS[out.card].kind!;
      const holder = mine ? v.enemy.hand : v.me.hand;
      const lit = !!holder?.some((c) => counters(CARDS[c]) === kind);
      const halo = drawShotMark(this, tag, { card: out.card, damage: out.damage, landsIn: out.lands - out.turn }, mine, lit);
      if (halo) this.tagHalos.push(halo);
    } else {
      const g = this.add.graphics();
      tag.add(g);
      const color = out.type === 'outOfRange' ? P.dim : mine ? P.you : P.enemy;
      const text = out.type === 'outOfRange' ? F.faceoff.noEffect : mine ? F.faceoff.onThem : F.faceoff.onYou;
      if (out.type === 'tackled') tackleIcon(g, 6, 0, 13, hex(color));
      this.label(out.type === 'tackled' ? 18 : 0, 0, text, 12, color, undefined, undefined, tag).setOrigin(0, 0.5);
    }
    const b = tag.getBounds();
    tag.setPosition(o.at.x - b.width / 2 - b.x, o.at.y + o.h / 2 + FACEOFF.tag);
    tag.setAlpha(0).setScale(0.6);
    this.tweens.add({ targets: tag, alpha: 1, scale: 1, duration: UI_TIMING.cards.flipMs, delay, ease: 'Back.easeOut' });
    o.tag = tag;
  }

  /** A ring flaring out from a card in the face-off, behind it. `size`: its weight, 1 in full. */
  private burst(o: CardObj, color: string, size = 1) {
    if (!o.at) return;
    const g = this.add.graphics({ x: o.at.x, y: o.at.y });
    this.cardLayer.addAt(g, 0);
    g.fillStyle(hex(color), 0.22 * size);
    g.fillRoundedRect(-o.w / 2, -o.h / 2, o.w, o.h, 6);
    g.lineStyle(3, hex(color), size);
    g.strokeRoundedRect(-o.w / 2, -o.h / 2, o.w, o.h, 6);
    this.tweens.add({ targets: g, scale: 1 + 0.25 * size, alpha: 0, duration: UI_TIMING.cards.flipMs * 1.6, ease: 'Cubic.easeOut', onComplete: () => g.destroy() });
  }

  /** The face-off clears: your cards to your discard pile, theirs back into their ship, and the viewport brightens. */
  private clearFaceOff() {
    const t = UI_TIMING.cards;
    const to = { x: this.ship.x, y: this.ship.y };
    const away = (o: CardObj, mine: boolean, j: number) => {
      const tag = o.tag;
      o.tag = null;
      if (tag) this.tweens.add({ targets: tag, alpha: 0, duration: t.awayMs * 0.6, onComplete: () => tag.destroy() });
      this.tweens.killTweensOf(o.root);
      const dest = mine ? PILE.discard : to;
      this.tweens.add({ targets: o.root, x: dest.x, y: dest.y, scale: 0.15, alpha: 0, duration: t.awayMs, delay: j * 30, ease: 'Cubic.easeIn', onComplete: () => this.dropCard(o) });
    };
    for (const [mine, row] of [[true, this.mineRow], [false, this.theirRow]] as const) {
      if (!row) continue;
      const label = row.label;
      if (label) this.tweens.add({ targets: label, alpha: 0, duration: t.awayMs * 0.6, onComplete: () => label.destroy() });
      [...row.plates, ...row.cards.map((c) => c.obj)].forEach((o, j) => away(o, mine, j));
    }
    this.tagHalos = [];
    this.mineRow = null;
    this.theirRow = null;
    this.showScrim(false);
  }

  /** Take every card off the screen at once: a new encounter. */
  private clearCards() {
    for (const o of this.hand.values()) this.dropCard(o);
    for (const row of [this.mineRow, this.theirRow]) for (const o of [...(row?.plates ?? []), ...(row?.cards.map((c) => c.obj) ?? [])]) this.dropCard(o);
    this.hand.clear();
    this.mineRow = null;
    this.theirRow = null;
    this.tagHalos = [];
    this.sent = null;
    this.redrew.clear();
    this.tweens.killTweensOf(this.cardLayer.list);
    this.cardLayer.removeAll(true);
    this.tweens.killTweensOf(this.scrim);
    this.scrim.setAlpha(0);
  }

  /** A face-off row's label, `text` up its left edge from `left`, fading in. */
  private rowLabel(text: string, color: string, left: number, top: number): Phaser.GameObjects.Text {
    const t = this.label(left - 12, top + HAND.h / 2, text, 12, color, undefined, undefined, this.cardLayer);
    t.setOrigin(0.5, 0.5).setAngle(-90).setAlpha(0);
    this.tweens.add({ targets: t, alpha: 1, duration: UI_TIMING.cards.toCommitMs });
    return t;
  }

  private showScrim(on: boolean) {
    this.tweens.killTweensOf(this.scrim);
    this.tweens.add({ targets: this.scrim, alpha: on ? FACEOFF.scrim : 0, duration: UI_TIMING.cards.toCommitMs * 0.7 });
  }

  /** A card that lives between renders, centered on `at`, face-up with nothing drawn yet. */
  private makeCard(at: Point, w: number, h: number): CardObj {
    const root = this.add.container(at.x, at.y);
    this.cardLayer.add(root);
    const shadow = this.add.graphics();
    shadow.fillStyle(hex(P.page), 0.45);
    shadow.fillRect(-w / 2 + 3, -h / 2 + 5, w, h);
    shadow.setAlpha(0);
    const body = this.add.container(0, 0);
    const face = this.add.container(0, 0);
    const back = this.add.container(0, 0).setVisible(false);
    body.add([face, back]);
    root.add([shadow, body]);
    return { root, shadow, body, face, back, w, h, look: '', at: null, lift: 0, raise: 0, picked: false, spot: '', tag: null };
  }

  /** Draw a card's face again, centered on (0, 0), if its look has changed. */
  private paintFace(o: CardObj, look: string, draw: () => void) {
    if (o.look === look) return;
    o.look = look;
    o.face.removeAll(true);
    this.drawInto(o.face, draw);
  }

  private paintBack(o: CardObj, color: string) {
    o.back.removeAll(true);
    drawCardBack(this, o.back, o.w, o.h, color);
  }

  /** A base action in the face-off: its name on a plate edged in the side's color. */
  private plate(text: string, w: number, h: number, color: string) {
    this.rect(-w / 2, -h / 2, w, h, hex(P.card), hex(color), 2);
    this.label(0, 0, text, 13, color).setOrigin(0.5, 0.5);
  }

  /**
   * Turn a card over to show its face (or its back) over `ms`, after `delay`. `then` runs as the
   * new side shows; `pop` overshoots a little as it opens, for a reveal.
   */
  private flip(o: CardObj, faceUp: boolean, ms: number, delay = 0, pop = false, then?: () => void) {
    this.tweens.add({
      targets: o.body,
      scaleX: 0,
      duration: ms / 2,
      delay,
      ease: 'Sine.easeIn',
      onComplete: () => {
        o.face.setVisible(faceUp);
        o.back.setVisible(!faceUp);
        then?.();
        this.tweens.add({ targets: o.body, scaleX: 1, duration: ms / 2, ease: pop ? 'Back.easeOut' : 'Sine.easeOut' });
      },
    });
  }

  /** A new card flies from your deck to `at`, after `delay`, turning face-up on the way. */
  private dealIn(o: CardObj, at: Point, delay: number) {
    const t = UI_TIMING.cards;
    o.at = at;
    this.paintBack(o, P.you);
    o.face.setVisible(false);
    o.back.setVisible(true);
    o.root.setScale(0.25).setAlpha(0);
    this.tweens.add({
      targets: o.root,
      x: at.x,
      y: at.y,
      scale: 1,
      alpha: 1,
      duration: t.dealMs,
      delay,
      ease: 'Cubic.easeOut',
      onComplete: () => this.sfx.play('deal'),
    });
    this.flip(o, true, t.dealMs * 0.6, delay + t.dealMs * 0.3);
  }

  /** A card leaves for your discard pile, after `delay`, and is gone. */
  private toDiscard(o: CardObj, delay: number) {
    this.tweens.killTweensOf(o.root);
    const ms = UI_TIMING.cards.discardMs;
    this.tweens.add({ targets: o.root, x: PILE.discard.x, y: PILE.discard.y, scale: 0.2, alpha: 0, duration: ms, delay, ease: 'Cubic.easeIn', onComplete: () => this.dropCard(o) });
  }

  /** Take a card off the screen. One left from the last fight went with the scene when it closed. */
  private dropCard(o: CardObj) {
    if (!o.root.scene) return;
    this.tweens.killTweensOf(o.root);
    this.tweens.killTweensOf(o.body);
    if (o.tag) {
      this.tweens.killTweensOf(o.tag);
      o.tag.destroy();
    }
    o.root.destroy();
  }

  /**
   * Every frame: each card in your hand eases toward its height (cardHeight): risen when picked,
   * lifted while its details show, its shadow showing as it stands clear. The card that lifts is
   * the one the details are for (`spot`), so there is never a second one up; with no details
   * showing, as at the start of a turn, it is the one under the focus ring.
   */
  private liftCards(delta: number, spot: Spot | null) {
    const t = UI_TIMING.cards;
    const ease = (now: number, to: number, ms: number) => (now < to ? Math.min(to, now + delta / ms) : Math.max(to, now - delta / ms));
    const ringed = this.pending && this.keyboardNav && !this.watch ? this.focusId : null;
    const up = spot ? spot.id : ringed;
    for (const o of this.hand.values()) {
      o.lift = ease(o.lift, o.spot === up ? 1 : 0, t.liftMs);
      o.raise = ease(o.raise, o.picked ? 1 : 0, t.pickMs);
      const height = cardHeight(o.raise, o.lift);
      o.body.y = -height;
      o.shadow.setAlpha(height / HAND.raise);
    }
  }

  // ── Effects, from the events of a resolved turn ───────────────────

  /**
   * Shots in flight at you worth MUSIC.heat.incomingShare of your hull, or their revealed hand able to
   * take MUSIC.heat.threatShare of it this turn.
   */
  private underThreat(view: PlayerView): boolean {
    const incoming = view.incoming.reduce((sum, shot) => sum + shot.damage, 0);
    if (view.incoming.length > 0 && incoming >= MUSIC.heat.incomingShare * view.me.hp) return true;
    return view.enemy.threat !== null && view.enemy.threat >= MUSIC.heat.threatShare * view.me.hp;
  }

  /** The fight heats up: its music turns from the bridge to the battle song, once. */
  private heatUp() {
    if (this.heated) return;
    this.heated = true;
    this.sfx.playMusic('battle', MUSIC.heat.fadeMs);
  }

  /**
   * Play each event's effect in order, a beat apart. Effects overlap, so they make the turn no
   * longer. Stops early if a new encounter has begun. Afterwards, shot marks no event called for
   * go too: new ones fly out, landed ones drop out of sight.
   */
  private async playEffects(events: GameEvent[], id: number) {
    for (const ev of events) {
      if (id !== this.encounterId) return;
      const ms = this.effect(ev);
      if (ms > 0) await wait(ms);
    }
    if (id !== this.encounterId) return;
    for (const m of this.unlaunched.splice(0)) this.flyMark(m);
    for (const m of this.landing.splice(0)) this.dropMark(m);
    this.charged = [];
  }

  /** The effect for one event. Returns how long to wait before the next: a beat, longer for an explosion, or none. */
  private effect(ev: GameEvent): number {
    const me = this.view?.side ?? 0;
    // Each effect in the color of the side that caused it.
    const them = P.enemy;
    const by = (side: number) => (side === me ? P.you : them);
    const shipY = () => this.ship.y;
    const beat = UI_TIMING.effectGapMs;
    switch (ev.type) {
      case 'revealed': // the face-off showed both commits
      case 'redraw': // the face-off shows it as a plate
        return 0;
      case 'disengaged':
        this.sfx.play('disengage');
        if (ev.side === me) this.banner(F.moments.youDisengage, P.you);
        else this.shipLeaves();
        return beat;
      case 'rangeChanged':
        this.sfx.play('move');
        return beat;
      case 'pulled':
        this.float(CX, ev.side === me ? 330 : shipY() - 40, ev.side === me ? F.moments.pullsYou : F.moments.pulled, 15, by(other(ev.side)));
        return beat;
      case 'tackleBroken':
        this.float(CX, ev.side === me ? 330 : shipY() - 40, F.moments.tackleBroken, 15, by(ev.side));
        return beat;
      case 'shieldsUp':
        this.sfx.play('shield');
        if (ev.side === me) this.effects.canopy({ x: CX, y: CANOPY.y }, CANOPY.r, CANOPY.from, CANOPY.to, { ...tint(P.you), ms: UI_TIMING.fx.shieldMs });
        else this.effects.bubble(this.onShip(), { ...tint(them), ms: UI_TIMING.fx.shieldMs, ...this.shieldSize() });
        return beat;
      case 'launched':
        this.sfx.play('launch');
        if (ev.target === me && this.view && this.underThreat(this.view)) this.heatUp(); // a shot flies at you
        if (ev.side === me) this.launchOut(ev.card);
        else this.launchIn(ev.card);
        return beat;
      case 'tackled':
        this.sfx.play('tackle');
        if (ev.target === me) this.banner(fill(F.moments.tackledYou, { card: CARDS[ev.card].name.toUpperCase(), effect: tackleOf(ev.card) }), them);
        else this.effects.net(this.onShip(), { ...tint(P.you), ms: UI_TIMING.fx.netMs, ...this.shieldSize() });
        return beat;
      case 'shotDown':
        this.sfx.play('intercept');
        this.intercepted(ev.target === me, ev.card);
        return beat;
      case 'dodged':
        this.sfx.play('dodge');
        this.dodge(ev.target === me, ev.card);
        return beat;
      case 'hit':
        this.sfx.play(hitSound(ev, ev.target === me), ev.damage - ev.blocked);
        if (ev.damage > ev.blocked) this.heatUp(); // the first hull damage, either ship's
        this.shotLands(ev, ev.target === me);
        return beat;
      case 'identified':
        if (ev.side === me) {
          this.sfx.play('identify');
          this.float(CX, 96, fill(F.moments.identified, { pilot: pilotTag(ev.pilot) }), 15, P.intel);
        }
        return 0;
      case 'destroyed':
        this.sfx.play('destroyed');
        if (ev.side === me) this.youExplode();
        else this.shipExplodes();
        return UI_TIMING.fx.explodeHoldMs;
      case 'commitRejected':
      case 'turnStarted':
      case 'committed':
      case 'rangeHeld':
      case 'sensorsJammed':
      case 'outOfRange':
      case 'revealLevelChanged':
      case 'encounterOver':
        return 0;
    }
  }

  /**
   * A spot on the enemy ship, (dx, dy) from its middle at full size. It follows the ship as it
   * slides between bands and bobs, and its size is the ship's.
   */
  private onShip(dx = 0, dy = 0): Anchor {
    return () => {
      const s = this.ship.scale;
      return { x: this.ship.x + (this.shipBody.x + dx) * s, y: this.ship.y + (this.shipBody.y + dy) * s, s };
    };
  }

  /** A shield or a net round the enemy ship, at full size: it fits the hull. */
  private shieldSize() {
    return shipSpan(this.shipHull);
  }

  /** Where one of your weapons fires from: the bottom edge of the canopy, missiles out wide, energy in the middle, sides taking turns. */
  private launcher(kind: WeaponKind): Point {
    this.salvoSide = -this.salvoSide;
    return { x: CX + this.salvoSide * LAUNCHER[kind] + rand(-12, 12), y: VIEW.y + VIEW.h - 2 };
  }

  /** Somewhere on your ship for a shot to strike: the bottom edge of the canopy. */
  private cockpitSpot(): Point {
    return { x: CX + rand(-200, 200), y: VIEW.y + VIEW.h - 2 };
  }

  /** The point on your shield's arc above x: where a shot stops when the shield holds it. */
  private canopyPoint(x: number): Point {
    const dx = Math.max(-CANOPY.r, Math.min(CANOPY.r, x - CX));
    return { x, y: CANOPY.y - Math.sqrt(CANOPY.r * CANOPY.r - dx * dx) };
  }

  /**
   * Your weapon fires from below the canopy. A missile climbs away and a kinetic slug fades into
   * the distance: they land on a later turn. An energy weapon gathers its charge, and its beam
   * fires as its hit lands, later in this same turn.
   */
  private launchOut(card: CardId) {
    const kind = CARDS[card].kind!;
    const t = tint(P.kind[kind]);
    const f = UI_TIMING.fx;
    this.launchMark(card, true);
    if (kind === 'energy') {
      const from = fixed(this.launcher(kind));
      this.effects.charge(from, { ...t, ms: f.chargeMs });
      this.charged.push({ mine: true, card, from });
      return;
    }
    for (let i = 0; i < salvo(card); i++) {
      const from = this.launcher(kind);
      const delay = i * f.tracerGapMs;
      if (kind === 'missile') {
        const side = from.x < CX ? -1 : 1;
        const to = fixed({ x: CX + side * rand(230, 320), y: HORIZON + rand(0, 14) });
        const via = { x: from.x + side * 70, y: from.y - 240 };
        this.effects.missile(from, via, to, { ...t, smoke: smoke(), ms: f.missileOutMs, size: [3.5 * heft(card), 0.8], linger: true, delay });
      } else {
        this.effects.tracer(from, this.onShip(rand(-30, 30), 0), { ...t, ms: f.tracerMs, width: [3 * heft(card), 1.2], reach: 0.6, delay });
      }
    }
  }

  /**
   * Their weapon fires from the ship: a muzzle flash, and the shot's mark flies out to the grid
   * line it waits on, trailing smoke or a tracer line. Energy gathers its charge instead, and
   * fires as its hit lands.
   */
  private launchIn(card: CardId) {
    const kind = CARDS[card].kind!;
    const t = tint(P.kind[kind]);
    const f = UI_TIMING.fx;
    const muzzle = this.onShip(rand(-40, 40), rand(-8, 8));
    if (kind === 'energy') {
      this.effects.charge(muzzle, { ...t, ms: f.chargeMs });
      this.charged.push({ mine: false, card, from: muzzle });
      return;
    }
    const at = muzzle();
    this.effects.flash(at, { ...t, ms: f.sparkMs * 0.5, radius: 28 * at.s });
    const mark = this.launchMark(card);
    if (!mark) return;
    const head = () => ({ x: mark.obj.x, y: mark.obj.y, s: 1 });
    const missile = kind === 'missile';
    this.effects.contrail(at, head, { ...t, smoke: missile ? smoke() : undefined, ms: UI_TIMING.moveMs * 1.4, width: missile ? 2 : 1.5 });
  }

  /** A shot lands on its target, after closing the last stretch: on the hull, or on a shield. */
  private shotLands(ev: HitEvent, onYou: boolean) {
    const kind = CARDS[ev.card].kind!;
    const t = tint(P.kind[kind]);
    const f = UI_TIMING.fx;
    const charge = kind === 'energy' ? this.takeCharge(!onYou, ev.card) : null;
    if (onYou) {
      const spot = this.cockpitSpot();
      // A shot your shield stops all of stops on the shield; any other reaches the hull.
      const at = ev.damage > ev.blocked ? spot : this.canopyPoint(spot.x);
      const strike = () => this.strikeYou(ev, at, kind);
      if (kind === 'energy') {
        this.effects.beam(charge ?? this.onShip(), fixed(at), { ...t, ms: f.beamMs, width: beamWidth(ev.card) });
        strike();
      } else this.closeIn(kind, ev.card, this.takeLanding(ev.card), at, strike);
    } else {
      this.landOut(ev.card);
      const spot = this.onShip(rand(-46, 46), rand(-12, 10));
      const strike = () => this.strikeThem(ev, spot, kind);
      if (kind === 'energy') {
        this.effects.beam(charge ?? fixed(this.launcher(kind)), spot, { ...t, ms: f.beamMs, width: beamWidth(ev.card) });
        strike();
      } else this.closeOn(kind, ev.card, spot, strike);
    }
  }

  /**
   * One of their shots on its last stretch, from where its mark waited (or the ship) to `to`,
   * calling `then` as it gets there. A missile comes in on a slight curve; kinetic slugs straight.
   */
  private closeIn(kind: WeaponKind, card: CardId, from: Point | null, to: Point, then: () => void) {
    const start = from ?? this.onShip()();
    const t = tint(P.kind[kind]);
    const f = UI_TIMING.fx;
    const end = fixed(to);
    if (kind === 'missile') {
      const via = { x: lerp(start.x, to.x, 0.2) + (to.x < start.x ? 50 : -50), y: lerp(start.y, to.y, 0.55) };
      this.effects.missile(start, via, end, { ...t, smoke: smoke(), ms: f.arriveMs, size: [2.2, 5 * heft(card)], onEnd: then });
    } else {
      for (let i = 0; i < salvo(card); i++) {
        const from = { x: start.x + rand(-10, 10), y: start.y + rand(-6, 6) };
        this.effects.tracer(from, end, { ...t, ms: f.arriveMs, width: [1.5, 4 * heft(card)], reach: 1, delay: i * f.tracerGapMs, onEnd: i === 0 ? then : undefined });
      }
    }
  }

  /**
   * One of your shots closing on the enemy ship, calling `then` as it gets there: a missile
   * arcing down from high on one side, or tracers from mid-way, where they faded last turn.
   * `short`: the share of the way it gets, for a missile their point defense stops. Returns
   * where the first shot ends up.
   */
  private closeOn(kind: WeaponKind, card: CardId, to: Anchor, then: () => void, short = 1): Anchor {
    const t = tint(P.kind[kind]);
    const f = UI_TIMING.fx;
    let first = to;
    for (let i = 0; i < salvo(card); i++) {
      const delay = i * f.tracerGapMs;
      const onEnd = i === 0 ? then : undefined;
      const end = to();
      if (kind === 'missile') {
        const side = Math.random() < 0.5 ? -1 : 1;
        const from = { x: CX + side * rand(360, 430), y: VIEW.y + rand(30, 60) };
        const via = { x: end.x + side * 130 * end.s, y: Math.min(from.y, end.y - 70 * end.s) };
        // Stopped short, it flies the first part of the same curve.
        const target = short < 1 ? fixed(bend(from, via, end, short), end.s) : to;
        if (i === 0) first = target;
        const bent = short < 1 ? toward(from, via, short) : via;
        this.effects.missile(from, bent, target, { ...t, smoke: smoke(), ms: f.arriveMs * short, size: [2.5, 3 * heft(card) * end.s], delay, onEnd });
      } else {
        const from = toward(this.launcher(kind), end, 0.5);
        this.effects.tracer(from, to, { ...t, ms: f.arriveMs, width: [2 * heft(card), 1.5 * heft(card)], reach: 1, delay, onEnd });
      }
    }
    return first;
  }

  /** Their shot strikes you: on your shield, your hull, or both. */
  private strikeYou(ev: HitEvent, at: Point, kind: WeaponKind) {
    const through = ev.damage - ev.blocked;
    const f = UI_TIMING.fx;
    if (ev.blocked > 0) this.effects.ripple(this.canopyPoint(at.x), { ...tint(P.you), ms: f.rippleMs, scale: 1.3 });
    if (through > 0) {
      this.cameras.main.shake(UI_TIMING.shakeMs, 0.006);
      this.flashRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h, 0.25, P.enemy);
      this.effects.cockpitHit(at.x, { ...tint(P.kind[kind]), ms: f.sparkMs, size: 60 + 8 * through });
    } else {
      this.effects.sparks(at, { ...tint(P.you), count: 10, reach: 50, ms: f.sparkMs, aim: -Math.PI / 2, spread: 2.6 });
    }
    this.float(CX, 330, fill(through > 0 ? F.moments.hitYou : F.moments.blockedYou, { card: CARDS[ev.card].name, damage: through }), 22, through > 0 ? P.enemy : P.you);
  }

  /** Your shot strikes them: on their shield, their hull, or both. */
  private strikeThem(ev: HitEvent, spot: Anchor, kind: WeaponKind) {
    const through = ev.damage - ev.blocked;
    const f = UI_TIMING.fx;
    const at = spot();
    if (ev.blocked > 0) this.effects.ripple(at, { ...tint(P.enemy), ms: f.rippleMs, scale: at.s });
    if (through > 0) {
      this.tweens.add({ targets: this.ship, alpha: 0.25, duration: UI_TIMING.flashMs / 4, yoyo: true, repeat: 1 });
      this.effects.impact(at, { ...tint(P.kind[kind]), ms: f.sparkMs, scale: at.s * (0.8 + 0.05 * through) });
    } else {
      this.effects.sparks(at, { ...tint(P.enemy), count: 8, reach: 40 * at.s, ms: f.sparkMs });
    }
    this.float(this.ship.x, this.ship.y - 50, through > 0 ? fill(F.moments.hitThem, { damage: through }) : F.moments.blocked, 20, through > 0 ? P.you : P.enemy);
  }

  /** Point defense shoots a missile down short of its target: tracers from the defender meet it, and it pops. */
  private intercepted(onYou: boolean, card: CardId) {
    const f = UI_TIMING.fx;
    const t = tint(onYou ? P.you : P.enemy);
    const short = 0.6;
    const pop = (at: Point, s: number) => {
      this.effects.pop(at, { ...t, smoke: smoke(), ms: f.sparkMs, scale: s });
      this.float(at.x, at.y - 24, F.moments.intercepted, 15, onYou ? P.you : P.enemy);
    };
    if (onYou) {
      const from = this.takeLanding(card) ?? this.onShip()();
      const end = toward(from, this.cockpitSpot(), short);
      this.closeIn('missile', card, from, end, () => pop(end, 1));
      for (let i = 0; i < 3; i++) {
        this.effects.tracer(this.launcher('kinetic'), fixed(end), { ...t, ms: f.arriveMs * 0.7, width: [1.6, 1], reach: 1, delay: f.arriveMs * 0.3 + (i * f.tracerGapMs) / 2 });
      }
    } else {
      this.landOut(card);
      const stop = this.closeOn('missile', card, this.onShip(rand(-40, 40), 0), () => pop(stop(), stop().s), short);
      for (let i = 0; i < 3; i++) {
        const from = this.onShip(rand(-50, 50), rand(-10, 10))();
        const ms = f.arriveMs * short * 0.6;
        this.effects.tracer(from, stop, { ...t, ms, width: [1.4, 1], reach: 1, delay: f.arriveMs * short - ms + (i * f.tracerGapMs) / 2 });
      }
    }
  }

  /** A kinetic shot dodged: it streaks past, and if the enemy dodged it, the ship jinks aside. */
  private dodge(onYou: boolean, card: CardId) {
    const f = UI_TIMING.fx;
    const side = Math.random() < 0.5 ? -1 : 1;
    const say = (x: number, y: number) => this.float(x, y, F.moments.dodged, 15, onYou ? P.you : P.enemy);
    if (onYou) {
      const from = this.takeLanding(card) ?? this.onShip()();
      const past = { x: CX + side * 430, y: VIEW.y + VIEW.h - 40 };
      this.closeIn('kinetic', card, from, past, () => say(CX + 160, GRID_BOTTOM - 20));
    } else {
      this.landOut(card);
      this.tweens.killTweensOf(this.jink);
      this.tweens.add({ targets: this.jink, x: side * 34, duration: f.jinkMs, ease: 'Sine.easeOut', yoyo: true, hold: f.jinkMs / 2 });
      // Aimed where the ship was: beside it now, and on past.
      const past = () => {
        const c = this.onShip()();
        return { x: c.x - side * 80 * c.s, y: c.y - 46 * c.s, s: c.s };
      };
      this.closeOn('kinetic', card, past, () => say(this.ship.x, this.ship.y - 40));
    }
  }

  /** The charge an energy weapon gathered at launch, where its beam fires from; null if none was seen. */
  private takeCharge(mine: boolean, card: CardId): Anchor | null {
    const i = this.charged.findIndex((c) => c.mine === mine && c.card === card);
    return i < 0 ? null : this.charged.splice(i, 1)[0].from;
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

  /** The enemy jumps out: it shrinks away to the horizon, its engines streaking. */
  private shipLeaves() {
    this.shipGone = true;
    this.tweens.killTweensOf(this.ship);
    this.ship.setAlpha(1);
    this.effects.jump(this.onShip(), { x: CX, y: HORIZON }, { ...tint(P.enemy), ms: UI_TIMING.moveMs * 2 });
    this.tweens.add({ targets: this.ship, y: HORIZON, scale: 0.05, alpha: 0, duration: UI_TIMING.moveMs * 2, ease: 'Sine.easeIn' });
  }

  /** The enemy blows apart. Its fire takes your color: you did it. */
  private shipExplodes() {
    this.shipGone = true;
    this.tweens.killTweensOf(this.ship);
    const at = this.onShip()();
    this.effects.explosion(at, {
      color: hex(P.enemy),
      hot: hex(P.bright),
      fire: mix(P.you, P.bright, 0.55),
      smoke: smoke(),
      hull: mix(P.space, P.enemy, 0.35),
      ms: UI_TIMING.fx.explodeMs,
      scale: at.s,
    });
    this.flashRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h, 0.3);
    this.cameras.main.shake(UI_TIMING.shakeMs, 0.004);
    this.tweens.add({ targets: this.ship, scale: at.s * 1.3, alpha: 0, duration: UI_TIMING.flashMs * 0.6 });
  }

  /** Your ship breaks up, in their fire. */
  private youExplode() {
    this.cameras.main.shake(UI_TIMING.shakeMs * 3, 0.012);
    this.flashRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h, 0.6, P.enemy);
    this.effects.cockpitBlast({ color: hex(P.enemy), hot: hex(P.bright), fire: mix(P.enemy, P.bright, 0.55), smoke: smoke(), ms: UI_TIMING.fx.explodeMs });
  }

  // ── Shape helpers ─────────────────────────────────────────────────

  private graphics() {
    const g = this.add.graphics();
    this.target.add(g);
    return g;
  }

  /** Point the shape helpers at `into` (a card's face) while `draw` runs. */
  private drawInto(into: Phaser.GameObjects.Container, draw: () => void) {
    const was = this.target;
    this.target = into;
    try {
      draw();
    } finally {
      this.target = was;
    }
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
    into: Phaser.GameObjects.Container = this.target,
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
    into: Phaser.GameObjects.Container = this.target,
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

  /** A button. `sub`: a second, smaller line under its label. `into`: the layer it is drawn in. */
  private button(
    id: string,
    x: number,
    y: number,
    w: number,
    text: string,
    state: ButtonState,
    act: () => void,
    h = 44,
    size = 15,
    sub?: string,
    into: Phaser.GameObjects.Container = this.layer,
  ) {
    const look = {
      idle: { fill: hex(P.button), edge: hex(P.buttonEdge), line: 1, text: P.bright },
      on: { fill: hex(P.you), edge: hex(P.you), line: 1, text: P.ink },
      off: { fill: hex(P.buttonOff), edge: hex(P.edge), line: 1, text: P.off },
      main: { fill: mix(P.button, P.you, 0.25), edge: hex(P.you), line: 2, text: P.bright },
    }[state];
    const r = this.rect(x, y, w, h, look.fill, look.edge, look.line, 1, into);
    const t = this.label(0, 0, text, size, look.text, undefined, undefined, into);
    if (sub) {
      const s = this.label(0, 0, sub, 12, look.text, undefined, undefined, into);
      const top = y + (h - t.height - s.height) / 2;
      t.setPosition(x + (w - t.width) / 2, top);
      s.setPosition(x + (w - s.width) / 2, top + t.height).setAlpha(0.8);
    } else t.setPosition(x + (w - t.width) / 2, y + (h - t.height) / 2);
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

  /**
   * A card's face. `range`: the band it would fire from, boxed; `why`: your draft or a Tractor pull
   * moves the ships there (Forecast.why). `lock`: your draft's Target Lock, in a weapon's damage. Where
   * either changes the number in the box from the here-and-now, the box is the one mark: dashed.
   */
  private card(
    id: CardId,
    x: number,
    y: number,
    w: number,
    h: number,
    o: { picked: boolean; dim: boolean; key: string; range: RangeIndex; lock?: number; why?: Why | null; side?: string },
  ) {
    const c = CARDS[id];
    // A weapon wears its kind's color: a stripe along the top, its kind line and its damage where it hits hardest.
    const kind = kindColor(id);
    const ink = (color: string) => (o.dim ? P.off : color);
    const fill = o.picked ? mix(P.card, P.you, 0.18) : hex(P.card);
    // In the face-off (`side`), each side's cards are edged in its color.
    const edge = o.side ? hex(o.side) : o.picked ? hex(P.you) : kind ? mix(P.card, kind, 0.55) : hex(P.cardEdge);
    const r = this.rect(x, y, w, h, fill, edge, o.picked || o.side ? 2 : 1);
    if (kind) this.rect(x + 1, y + 1, w - 2, 3, o.dim ? mix(P.card, kind, 0.35) : hex(kind));
    if (o.key) this.label(x + 8, y + 6, o.key, 12, P.dim);
    if (o.picked) this.label(x + 22, y + 6, F.inCommit, 12, P.you);
    if (c.cost > 0) this.pips(x + w - 8 - (c.cost * 15 - 5), y + 8, Array(c.cost).fill('full'), 5, ink(o.side ?? P.you));
    else this.label(x + w - 20, y + 5, '0', 12, P.dim);
    this.label(x + 8, y + 22, c.name, 15, ink(P.bright), w - 16);

    // The type line: a weapon's kind and when its shot lands if fired at this band; any other card's type, with the
    // kind of shot it stops (the same icons a shot in flight wears).
    const g = this.graphics();
    const lineY = y + 52;
    const right = x + w - 16;
    if (c.kind) {
      kindIcon(g, c.kind, x + 14, lineY, 13, hex(ink(kind!)));
      this.label(x + 25, lineY - 8, TEXT.kinds[c.kind].toUpperCase(), 12, ink(kind!));
      timeBadge(this, this.target, right, lineY, flightOf(c, o.range), ink(kind!));
    } else {
      const tackle = c.type === 'tackle';
      if (tackle) tackleIcon(g, x + 14, lineY, 13, hex(ink(P.text)));
      this.label(tackle ? x + 25 : x + 8, lineY - 8, TEXT.types[c.type].toUpperCase(), 12, ink(P.dim));
      const stops = counters(c);
      if (stops) {
        counterIcon(g, stops, right - 8, lineY, 14, hex(ink(P.you)));
        kindIcon(g, stops, right + 7, lineY, 10, hex(ink(P.kind[stops])), 1, true);
      }
      // Tackle's reach: the caps of the bands it fires at, lit; the band it would fire from boxed.
      if (tackle) {
        for (const r of [0, 1, 2] as RangeIndex[]) {
          const cx = right - 32 + r * 16;
          bandIcon(g, r, cx, lineY, 12, hex(firesAt(c, r) ? ink(P.text) : P.off));
          if (r === o.range) bandBox(g, cx - 8, lineY - 8, 16, 16, hex(ink(P.bright)), { dashed: !!o.why, width: 1, radius: 3 });
        }
      }
    }

    // A weapon's card is its band row; any other card keeps its text, in the room below the type line.
    if (c.type === 'weapon') this.bandRow(c, x + 6, y + 72, w - 12, 48, o);
    else this.label(x + 8, y + CARD_TEXT.top, cardText(c), CARD_TEXT.size, ink(P.text), CARD_TEXT.wrap);
    return r;
  }

  /**
   * A weapon's damage at each band, Long to Close, under each band's key cap: the band where it
   * hits hardest large, in its kind's color. The band it would fire from is boxed (bandBox).
   */
  private bandRow(c: CardDef, x: number, top: number, w: number, h: number, o: { range: RangeIndex; lock?: number; why?: Why | null; dim: boolean }) {
    const g = this.graphics();
    const cw = w / 3;
    const best = bestRange(c);
    const ink = (color: string) => (o.dim ? P.off : color);
    for (const r of [0, 1, 2] as RangeIndex[]) {
      const cx = x + cw * (r + 0.5);
      const here = r === o.range;
      if (here) bandBox(g, x + cw * r + 2, top, cw - 4, h, hex(ink(P.bright)), { dashed: !!o.why || (o.lock ?? 0) > 0 });
      bandIcon(g, r, cx, top + 11, 16, hex(ink(here ? P.bright : P.dim)));
      const big = r === best;
      const t = this.label(cx, top + h - 14, String(launchDamage(c, r, o.lock ?? 0)), big ? 19 : 14, ink(big ? P.kind[c.kind!] : P.text));
      t.setOrigin(0.5, 0.5);
    }
  }

  /**
   * One card of their hand, shown once your sensors reach it: framed in intel pink, striped in its
   * kind's color, with the glyphs of their deck list: a weapon's damage at the band it would fire
   * from (`moved`: your draft or a Tractor pull moves it there) and when it lands, or any other card's type.
   */
  private miniCard(id: CardId, x: number, y: number, w: number, h: number, range: RangeIndex, moved: boolean) {
    const c = CARDS[id];
    const kind = kindColor(id);
    this.rect(x, y, w, h, hex(P.card), mix(P.card, P.intel, 0.6));
    if (kind) this.rect(x + 1, y + 1, w - 2, 2, hex(kind));
    this.label(x + 5, y + 4, c.name, 12, P.bright, w - 10);
    const cy = y + h - 11;
    const glyph = this.cardGlyph(this.graphics(), c, x + 10, cy, P.enemy);
    if (c.type === 'weapon') {
      this.bandPair(c, range, x + 19, cy, { moved });
      timeBadge(this, this.layer, x + w - 11, cy, flightOf(c, range), kind!);
    } else {
      this.label(glyph ? x + 19 : x + 5, cy, TEXT.types[c.type].toUpperCase(), 12, reaches(c, range) ? P.dim : P.off).setOrigin(0, 0.5);
    }
  }

  /**
   * One line of their deck list: the card's glyph and name, and for a weapon its damage at the band
   * it would fire from (`moved`: your draft or a Tractor pull moves it there) and when it lands. A
   * Tackle card that can't reach that band is dimmed.
   */
  private deckLine(id: CardId, text: string, x: number, cy: number, w: number, range: RangeIndex, moved: boolean) {
    const c = CARDS[id];
    this.cardGlyph(this.graphics(), c, x + 5, cy, P.enemy);
    this.label(x + 14, cy, text, 12, reaches(c, range) ? (kindColor(id) ?? P.text) : P.dim).setOrigin(0, 0.5);
    if (c.type === 'weapon') {
      this.bandPair(c, range, x + w - 46, cy, { moved });
      timeBadge(this, this.layer, x + w - 6, cy, flightOf(c, range), P.kind[c.kind!]);
    }
  }

  /**
   * The glyph a card wears before its name in a list: its kind's icon for a weapon, the link for
   * Tackle, and for Point Defense and Evasive Roll the icon of what they stop, in `side`'s color.
   * Returns whether it drew one.
   */
  private cardGlyph(g: Phaser.GameObjects.Graphics, c: CardDef, x: number, cy: number, side: string): boolean {
    const stops = counters(c);
    if (c.kind) kindIcon(g, c.kind, x, cy, 10, hex(P.kind[c.kind]));
    else if (c.type === 'tackle') tackleIcon(g, x, cy, 12, hex(P.text));
    else if (stops) counterIcon(g, stops, x, cy, 12, hex(side));
    else return false;
    return true;
  }

  /**
   * A band's key cap and a card's damage there, as on the hand card's band row: the number in the
   * card's kind color at the band where it hits hardest. `moved`: the band isn't the one the ships are
   * in, since your draft or a Tractor pull moves them there, so the pair wears the one mark, a dashed box.
   * Returns its width.
   */
  private bandPair(c: CardDef, r: RangeIndex, x: number, cy: number, o: { moved?: boolean; into?: Phaser.GameObjects.Container } = {}): number {
    const into = o.into ?? this.layer;
    const size = 12;
    const g = this.add.graphics();
    into.add(g);
    bandIcon(g, r, x + size / 2, cy, size, hex(o.moved ? P.bright : P.dim));
    const best = r === bestRange(c);
    const t = this.label(x + size + 3, cy, String(damageAt(c, r)), 12, best ? P.kind[c.kind!] : P.text, undefined, undefined, into);
    t.setOrigin(0, 0.5);
    const w = size + 3 + t.width;
    if (o.moved) bandBox(g, x - 3, cy - size / 2 - 2, w + 6, size + 4, hex(P.bright), { dashed: true, width: 1, radius: 3 }); // clear of the next line's
    return w;
  }
}

type PipState = 'full' | 'spend' | 'empty';

/** The grid line a shot waits on: theirs fall from Long to Close as they near you, yours climb from Close to Long. */
function shotLine(landsIn: number, mine: boolean): number {
  const soon = Math.min(2, Math.max(0, landsIn));
  return mine ? soon : 2 - soon;
}

/** Where a shot's mark sits on its line, in lane `lane` there, and its scale: theirs grow as they near. */
function shotPlace(mine: boolean, line: number, lane: number, landsIn: number): { x: number; y: number; scale: number } {
  const soon = Math.min(2, Math.max(0, landsIn));
  const scale = mine ? 1 : NEARING[soon].scale;
  const offset = SHOT.inset + SHOT.spread * halfWidth(BAND_Y[line]) + Math.floor(lane / SHOT.rows) * SHOT.colGap;
  return { x: mine ? CX - offset - SHOT.w * scale : CX + offset, y: BAND_Y[line] + SHOT.below + (lane % SHOT.rows) * SHOT.rowGap, scale };
}

/** A palette color as an effect's tint: the color, with the palette's brightest white in its middle. */
const tint = (color: string): Tint => ({ color: hex(color), hot: hex(P.bright) });
/** Smoke: dark, a little warm. */
const smoke = () => mix(P.space, P.dim, 0.3);
/** How many shots a weapon's salvo shows, and how heavy each is drawn. */
const salvo = (id: CardId) => ((CARDS[id].damage ?? 0) >= SALVO.heavyAt ? 1 : SALVO.count);
const heft = (id: CardId) => ((CARDS[id].damage ?? 0) >= SALVO.heavyAt ? 1.5 : 1);
/** An energy beam's width: wider for a harder hit. */
const beamWidth = (id: CardId) => 2 + (CARDS[id].damage ?? 0) * 0.5;

/** Whether a card works at a band: every weapon does, Tackle only where it reaches, other cards anywhere. */
const reaches = (c: CardDef, r: RangeIndex) => rangesOf(c).length === 0 || firesAt(c, r);

/** A weapon card's kind color, or null for any other card. */
function kindColor(id: CardId): string | null {
  const kind = CARDS[id].kind;
  return kind ? P.kind[kind] : null;
}

/**
 * What Tackle is doing to a ship, or '' if none: each card's effect, then what any of them does to
 * `whose` moves (pinText). A Scrambled ship can't Thrust or move unless a Jammer breaks every
 * Tackle on it, so under a Scrambler the Web's cost and the pin go unsaid.
 */
function tackleText(t: TackleEffect, whose: string): string {
  const H = F.held;
  const parts: string[] = [];
  if (t.web) parts.push(t.scramble ? H.web : fill(H.webCost, { web: t.web }));
  if (t.tractor) parts.push(fill(H.tractor, { bands: t.tractor }));
  if (t.scramble) parts.push(H.scrambler);
  else if (parts.length && pinText(whose)) parts.push(pinText(whose));
  return parts.join(' · ');
}

/** What a Tackle card does to the ship it lands on. */
function tackleOf(id: CardId): string {
  const c = CARDS[id];
  if (c.scramble) return F.tackled.scrambler;
  if (c.tractor) return fill(F.tackled.tractor, { bands: c.tractor });
  return fill(F.tackled.web, { web: c.web ?? 0 });
}

/** "Railgun ×2" lines in card order. */
function countLines(cards: CardId[]): { id: CardId; line: string }[] {
  const counts = new Map<CardId, number>();
  for (const id of cards) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts.entries()]
    .sort(([a], [b]) => CARD_ORDER.indexOf(a) - CARD_ORDER.indexOf(b))
    .map(([id, n]) => ({ id, line: fill(F.deckLine, { card: CARDS[id].name, count: n }) }));
}

/** The plates for a commit's base actions in the face-off, in the order they resolve; NOTHING for an empty commit. */
function plateTexts(c: { cards: unknown[]; thrust: -1 | 0 | 1; brace: boolean; disengage: boolean }, redrew: boolean): string[] {
  const W = F.plates;
  if (c.disengage) return [W.disengage];
  const out: string[] = [];
  if (redrew) out.push(W.redraw);
  if (c.thrust === 1) out.push(W.in);
  if (c.thrust === -1) out.push(W.out);
  if (c.brace) out.push(fill(W.brace, { shield: TUNING.brace.shield }));
  if (!out.length && !c.cards.length) out.push(W.nothing);
  return out;
}

/** What the forecast says a shot landing on you does, when your draft changes it from a plain hit; null when it doesn't. */
function changed(l: Landing | null): Landing | null {
  return l && (l.stop || l.blocked || l.pinned) ? l : null;
}
