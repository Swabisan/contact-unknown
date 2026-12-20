/**
 * The encounter screen: the cockpit viewport on top, your ship below, the log on the right
 * (SPEC, Screen). It draws only what the player's PlayerView contains, so the fog of war on
 * screen is the same one the rules enforce, and it animates and plays sound from the events
 * the driver hands over (GameEvent), never by comparing views.
 * Each fight is the next encounter of a run (src/rules/run.ts), handed in as the scene's data:
 * the result box says how it ended, and CONTINUE opens the screens that follow (flow.ts: loot,
 * jump or destroyed). Add ?watch to the URL to watch two AI captains play each other, one
 * encounter at a time, outside any run.
 * The scene runs the fight, takes your input and draws each render. What lives between renders
 * has its own module: the enemy ship (enemyShip.ts), the shots in flight (shotsInFlight.ts),
 * your hand and the face-off (cardTable.ts), a resolved turn played on screen (choreography.ts)
 * and the tutorial's steps (guidedFight.ts).
 */
import * as Phaser from 'phaser';
import { captainFor } from '../ai/captain';
import { thinking } from '../ai/thinking';
import { TEXT } from '../data/text';
import {
  CARDS,
  HULLS,
  PVP,
  RANGE_NAMES,
  TUNING,
  UI_TIMING,
  WEAPON_KINDS,
  type CardId,
  type RangeIndex,
} from '../data/tuning';
import { pilotTag } from '../rules/describe';
import { runEncounter, type Controller, type Step } from '../rules/driver';
import { EMPTY_COMMIT, commitCost, newEncounter, rollNpc, type Combatant } from '../rules/encounter';
import { asItStands, forecast, type Forecast } from '../rules/forecast';
import { mulberry32, rngFrom } from '../rules/rng';
import { lostEnd, remoteEnd } from '../rules/pvp';
import { applyEnd, applyResult, newRun, nextEncounter, startLive, withGhost, type Run, type RunOutcome } from '../rules/run';
import {
  other,
  type Encounter,
  type GameEvent,
  type NamedCard,
  type PlayerView,
  type Side,
} from '../rules/types';
import { fill } from '../rules/words';
import { loadBanked } from './bankedStore';
import { drawDeckLine, drawMiniCard } from './cardFace';
import { cardPanelHeight, drawCardPanel } from './cardPanel';
import { CardTable } from './cardTable';
import { Choreography } from './choreography';
import { Draft } from './draft';
import { EnemyShip } from './enemyShip';
import {
  AREA,
  BAND_GHOST,
  BAND_Y,
  CANOPY,
  CX,
  FIGHT_SKY,
  GRID_BOTTOM,
  HORIZON,
  LAUNCHER,
  LOG,
  PANEL,
  RAIL_SPREAD,
  ROUND_TIMER,
  SHIP_AT,
  THEIR_HAND,
  VIEW,
  halfWidth,
  shotLine,
  shotPlace,
} from './fightLayout';
import { FightMusic, underThreat } from './fightMusic';
import { afterFight } from './flow';
import { drawFocusRing, FocusList } from './focus';
import type { Rect } from './geometry';
import { ghosts } from './ghosts';
import { GuidedFight } from './guidedFight';
import { HAND } from './handLayout';
import { bandBox, bandIcon, FONT, kindIcon, meter, runIcon, tackleIcon } from './icons';
import { drawInspector } from './inspector';
import { LocalController, type Pending } from './LocalController';
import { drawShotMark } from './marks';
import { wave } from './motion';
import { cyclePalette, hex, mix, P, paletteName } from './palette';
import { drawProjection, type Play, type Stage } from './projection';
import type { RemoteFight } from './pvp';
import { deckLines, heldText, resultText, revealsText, staticCaption, statusText } from './screenText';
import { SensorStatic } from './sensorStatic';
import { sfx } from './sfx';
import { ShipArt } from './ships';
import { ShotsInFlight } from './shotsInFlight';
import { Starfield } from './starfield';
import { scriptedEnemy, tutorialAt } from './tutorialFight';
import type { Action } from './tutorialGuide';
import { addBar, addGraphics, addRect, addText, drawButton, energyPips, type ButtonState, type Next, type PipState } from './ui';
import { wait } from './wait';

/** The fight screen's words (src/data/text.ts). */
const F = TEXT.fight;

/** Under `npm run dev`, ?live fights the run's contact as a live fight with no server: the round timer, and its commits on a person's time. */

/**
 * The round timer's overlay (its edge glow, gutter bar and countdown): over the viewport, the enemy
 * ship, the shots in flight, the effects and the inspector (overlay, 4), under only the card details
 * docked in the log column (4.5).
 */
const TIMER_DEPTH = 4.2;
const DEV_LIVE = import.meta.env.DEV && new URLSearchParams(location.search).has('live');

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

/**
 * The guided first fight instead of a run's (flow.ts, tutorialFight.ts): where it goes when you
 * leave it (Esc) or finish it, and under `npm run dev` the step to open at (?screen=tutorial&step=N).
 */
export interface TutorialData {
  step?: number;
  onLeave: () => Next;
  onDone: () => Next;
}

/**
 * What the scene opens with: the run whose next encounter it plays (flow.ts), or the guided first fight.
 * Neither: a new run. `remote`: the run's next fight is against another player, run by the server (live PvP).
 * `live`: the queue met nobody, so the run's own contact is fought as a live fight is: it commits on a
 * person's time (thinking), and the round timer runs (PVP.turnMs), so nothing tells it from a player.
 */
export interface EncounterData {
  run?: Run;
  tutorial?: TutorialData;
  remote?: RemoteFight;
  live?: boolean;
}

export class EncounterScene extends Phaser.Scene {
  private sky!: Starfield; // space and its stars, under everything
  private layer!: Phaser.GameObjects.Container; // redrawn on every change
  private ambient!: Phaser.GameObjects.Graphics; // the active band's pulse, redrawn every frame
  private activeBand: { y: number; color: string } | null = null; // set by each render
  private readonly sensorStatic = new SensorStatic(this); // its patches are in `layer`, set by each render
  private bandRows: { band: RangeIndex; row: Phaser.GameObjects.Container; x: number; y: number; w: number; h: number }[] = []; // each band label's details and the area that shows them, set by each render
  private bandShown = [BAND_GHOST, BAND_GHOST, BAND_GHOST]; // each band label's details' alpha now, kept across renders
  private ship!: EnemyShip;
  private shots!: ShotsInFlight;
  private overlay!: Phaser.GameObjects.Container; // the result box and the focus ring, over everything
  private table!: CardTable; // your hand and the face-off: cards that live between renders
  private combat!: Choreography; // a resolved turn's events, played on screen
  private resultReady = false;

  private view: PlayerView | null = null;
  private pending: Pending | null = null;
  /** The commit you're drafting at your prompt. */
  private readonly draft = new Draft();
  /** What this turn would do with your draft if the enemy holds still: every projected number reads it. Set by each render. */
  private fc: Forecast | null = null;
  private inspecting = false; // the deck inspector is open
  /** What Tab, the arrows and Enter reach, and which of it has the focus. */
  private readonly focus = new FocusList();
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
  /** The bridge as a fight opens, the battle song once it heats up. */
  private readonly music = new FightMusic(sfx);
  private lastHit: CardId | null = null; // the card whose hit last took your hull this fight: what destroyed you, if you were
  private resultBox: Rect | null = null; // where the result box is, set by each render that draws it
  private tutorial: TutorialData | null = null;
  /** A live fight to play next, from the server, until it starts. */
  private remote: RemoteFight | null = null;
  /** The live fight under way, if this is one. */
  private live: RemoteFight | null = null;
  /** The server's number for the prompt open now, in a live fight. */
  private promptSeq = -1;
  /** A live fight your connection dropped out of: the result box says so. */
  private lost = false;
  /** The next fight is against the run's own contact after a queue that met nobody, until it starts. */
  private liveNext = false;
  /** This fight is against the run's own contact, played as a live fight: its commits on a person's time, and the round timer. */
  private asLive = false;
  /** When the round timer runs out on your open prompt, in the scene's time; null with no timer running (every fight but a live one). */
  private roundEnds: number | null = null;
  private roundTurn = -1; // the round the timer runs for, in a fight against the run's own contact
  private timedOut = false; // the round timer ran out on your prompt this round: the status line says so
  private timerBar: Phaser.GameObjects.Graphics | null = null; // the round timer, made by the first prompt that has one
  private timerCount: Phaser.GameObjects.Text | null = null; // the seconds left in the viewport's middle, once the round is nearly up
  private timerAt: Rect | null = null; // the COMMIT button, whose background drains; set by each render
  private commitFill: Phaser.GameObjects.Graphics | null = null; // in the layer between COMMIT's box and its words; made by each render with a prompt
  /** The guided first fight's steps, drawn over the screen, which hold every action to the one a step asks for. */
  private guided: GuidedFight | null = null;

  constructor() {
    super('encounter');
  }

  /** Under `npm run dev`, the tutorial's step to open at is showing: scripts/shots.mjs waits for it. */
  get tutorialReady(): boolean {
    return this.guided?.ready ?? false;
  }

  /** The run to fight the next encounter of. None (the dev panel's New encounter): a new run. */
  init(data: EncounterData) {
    this.run = data.run ?? null;
    this.tutorial = data.tutorial ?? null;
    this.remote = data.remote ?? null;
    this.liveNext = (data.live ?? false) || DEV_LIVE;
    this.inspecting = false;
  }

  create() {
    this.sky = new Starfield(this, FIGHT_SKY);
    this.sky.draw(this.time.now);
    this.layer = this.add.container(0, 0).setDepth(0);
    this.ambient = this.add.graphics().setDepth(0.5);
    this.ship = new EnemyShip(this);
    this.shots = new ShotsInFlight(this, () => this.ship.at);
    this.combat = new Choreography(this, this.ship, this.shots, this.music);
    this.table = new CardTable(this, {
      view: () => this.view,
      inspecting: () => this.inspecting,
      origin: () => this.ship.at,
      spot: (id, area, card, owner, focus) => this.cardSpot(id, area, card, owner, { focus }),
      pickArea: (i, area) => this.clickable(this.rect(area.x, area.y, area.w, area.h, 0, undefined, 1, 0), `card:${i}`, () => this.toggleCard(i)),
    });
    this.overlay = this.add.container(0, 0).setDepth(4);
    this.projection = this.add.container(0, 0).setDepth(2.7);
    this.details = this.add.container(0, 0).setDepth(4.5);
    this.timerBar = null; // the scene's objects went with its last shutdown
    this.timerCount = null;
    this.input.on('pointermove', () => (this.detailMode = 'hover'));
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => p.wasTouch && (this.detailMode = 'hover'));
    const onKey = (ev: KeyboardEvent) => this.onKey(ev);
    const unlock = () => sfx.unlock();
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', unlock);
    this.events.once('shutdown', () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', unlock);
      this.live?.leave(); // a live fight left before its end: the server disengages the ship
      this.live = null;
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
    this.music.start();
    this.draft.reset();
    this.resetViewport();
    this.guided?.destroy();
    this.guided = null;
    this.lost = false;
    this.roundEnds = null;
    this.roundTurn = -1;
    this.timedOut = false;
    this.asLive = this.liveNext && !this.tutorial && !this.watch;
    this.liveNext = false;
    const remote = this.remote;
    this.remote = null;
    if (remote && !this.tutorial && !this.watch && this.run?.status === 'jump') {
      void this.playRemote(id, remote);
      return;
    }
    const seed = (Math.random() * 2 ** 32) >>> 0;
    let e: Encounter;
    let npc: ReturnType<typeof rollNpc> | null = null;
    let them: Combatant | null = null; // none in the guided first fight, whose enemy plays a script
    if (this.tutorial) {
      const t = tutorialAt(this.tutorial.step ?? 0);
      e = t.encounter;
      this.run = null;
      this.startGuide(this.tutorial, t.from, t.skipTo);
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
    const captain: Controller | null = them ? captainFor(them.pilot, rng) : null;
    const enemy: Controller = !captain ? scriptedEnemy() : this.asLive ? thinking(captain) : captain;

    void runEncounter(e, [me, enemy], rng, {
      onEvent: (step, view, events) =>
        this.playStep(id, step, view(0), events(0), () => {
          if (this.run?.status === 'fighting') ({ run: this.run, outcome: this.outcome } = applyResult(this.run, e, 0));
        }),
    }).then(() => {
      if (this.watch && id === this.encounterId) setTimeout(() => this.startEncounter(), UI_TIMING.watchRestartMs);
    });
  }

  /**
   * One step of the fight as the driver hands it over, or the server in a live fight: your view, and
   * your side's events since the step before. The face-off, the animations, the sound and the music
   * play from these, the same wherever the fight runs. `end`: the run takes the fight's end, at its
   * last step. Settles once the step has played on screen.
   */
  private async playStep(id: number, step: Step, view: PlayerView, events: GameEvent[], end: () => void): Promise<void> {
    if (id !== this.encounterId) return;
    const me = view.side;
    // The face-off plays on the screen as it was, before the turn's results show.
    if (step === 'resolved') await this.table.faceOff(events, () => id === this.encounterId, (turn, evs) => this.guided?.at('faceOff', turn, evs));
    if (id !== this.encounterId) return;
    if (step === 'turnStart') this.table.newTurn();
    if (step === 'committed') {
      this.table.commitTaken();
      this.roundEnds = null; // both ships have committed: the round's timer is done
    }
    this.view = view;
    if (step === 'turnStart' && underThreat(this.view)) this.music.heatUp();
    for (const ev of events) if (ev.type === 'hit' && ev.target === me && ev.damage > ev.blocked) this.lastHit = ev.card;
    if (step === 'over') {
      end();
      this.resultReady = true;
      this.focus.id = 'btn:primary';
    }
    this.render();
    // Shots already in flight when a fight opens (a tutorial opened mid-script) fly to their places now.
    if (step === 'turnStart') this.shots.launchAll();
    if (step === 'resolved') {
      await wait(UI_TIMING.cards.awayMs * 0.4);
      await this.combat.play(events, this.view, () => id === this.encounterId);
      await wait(UI_TIMING.resolvePauseMs);
      // The guided first fight's steps about what this turn did, once it has played on screen.
      if (this.guided && id === this.encounterId) await this.guided.at('resolved', view.turn, events);
    } else if (step === 'over') {
      if (this.guided && id === this.encounterId) await this.guided.at('over', view.turn, events);
    } else if (step === 'committed') {
      for (const ev of events) {
        if (ev.type === 'commitRejected' && ev.side === me) this.combat.float(CX, 330, F.moments.rejected);
        // A Redraw shows as a plate in the face-off. Your own new hand was dealt from the view.
        if (ev.type === 'redraw') this.table.redrawn(ev.side);
      }
      await wait(this.table.untilRowLands()); // your commit reaches the face-off before the reveal
    }
    if (this.watch && step !== 'over') await wait(UI_TIMING.watchPauseMs);
  }

  /**
   * A live fight (slice 24): the server runs it, and this plays the steps it sends through playStep, as a
   * local fight's, from the side the server gave you. Each prompt is your input as ever, and its answer
   * goes to the server; each step played says so (ready). The run takes the end from the last step
   * (remoteEnd). A connection that drops before any step leaves today's game: the run's own contact,
   * here and now. One that drops mid-fight ends it for you as a free disengage (lostEnd).
   */
  private async playRemote(id: number, fight: RemoteFight) {
    this.live = fight;
    const me = new LocalController((p) => this.onPending(p));
    let last: PlayerView | null = null;
    for (;;) {
      const msg = await fight.next();
      if (id !== this.encounterId) return;
      if (!msg) {
        this.live = null;
        if (last) this.connectionLost(last);
        else this.startEncounter();
        return;
      }
      if (msg.t === 'timeUp') {
        if (this.pending && this.promptSeq === msg.seq) this.timeUp();
        continue;
      }
      if (!last) this.run = startLive(this.run!); // the fight has begun: it is the run's next encounter
      last = msg.view;
      if (msg.t === 'prompt') {
        this.promptSeq = msg.seq;
        this.roundEnds = this.time.now + msg.ms; // what is left of the round on the server's timer
        void me.commit(msg.view).then((answer) => id === this.encounterId && fight.answer(msg.seq, answer));
      } else {
        const v = msg.view;
        await this.playStep(id, msg.step, v, msg.events, () => {
          ({ run: this.run, outcome: this.outcome } = applyEnd(this.run!, remoteEnd(v, msg.enemyDeck), v.side));
        });
        if (msg.step === 'over') {
          this.live = null;
          return;
        }
        if (id === this.encounterId) fight.ready(msg.seq);
      }
    }
  }

  /**
   * The round timer ran out on your open prompt: your ship commits what you had drafted (the owner,
   * 2026-12-19), as COMMIT would. Against a player the server already took the last draft it was sent.
   */
  private timeUp() {
    const p = this.pending;
    if (!p) return;
    this.roundEnds = null;
    this.timedOut = true;
    this.commitDraft(p);
  }

  /**
   * Every frame of a round with a timer, until both ships have committed: a bar across the gutter
   * between their hand and your panel drains, and so does COMMIT's background while your prompt is
   * open; the edge of the screen left of the log glows and dims (ROUND_TIMER). With
   * UI_TIMING.roundWarnMs left they turn danger red, the edge beats once a second, and the seconds
   * left count down in the viewport's middle. Against the run's own contact the scene keeps the
   * timer itself, and once it runs out your draft is committed, as the server's would be.
   */
  private drawTimer(now: number) {
    const ends = this.roundEnds;
    if (ends === null) {
      this.timerBar?.clear();
      this.timerCount?.setVisible(false);
      return;
    }
    if (this.asLive && this.pending && now >= ends) return this.timeUp();
    const T = ROUND_TIMER;
    const left = Math.max(0, ends - now);
    const share = Math.min(1, left / PVP.turnMs);
    const warn = left <= UI_TIMING.roundWarnMs;
    // How fresh the second is: 1 as it begins, falling to 0 as it ends. The warning beats with the countdown.
    const beat = (left % 1000) / 1000;
    const bar = (this.timerBar ??= this.add.graphics().setDepth(TIMER_DEPTH));
    bar.clear();
    // COMMIT's background, the time left lit from its left, under its words.
    const c = this.commitFill;
    if (c && this.timerAt) {
      const { x, y, w, h } = this.timerAt;
      c.clear();
      c.fillStyle(warn ? hex(P.danger) : mix(P.button, P.you, 0.65), warn ? 0.45 + 0.25 * beat : 1);
      c.fillRect(x + 1, y + 1, (w - 2) * share, h - 2);
    }
    // Across the gutter between their hand and your panel.
    const tone = hex(warn ? P.danger : P.text);
    bar.fillStyle(hex(P.edge));
    bar.fillRect(VIEW.x, T.gutter.y, VIEW.w, T.gutter.h);
    bar.fillStyle(tone, warn ? 0.6 + 0.4 * beat : 0.7);
    bar.fillRect(VIEW.x, T.gutter.y, VIEW.w * share, T.gutter.h);
    // The screen's edge: a slow glow while the timer runs, a beat a second once it turns red.
    const strength = warn ? 0.25 + 0.5 * beat ** 2 : 0.05 + 0.1 * wave(now, UI_TIMING.roundPulseMs);
    const rings = 6;
    const lw = T.glow / rings;
    const edge = T.edge;
    for (let i = 0; i < rings; i++) {
      const d = i * lw + lw / 2;
      bar.lineStyle(lw, tone, strength * (1 - i / rings) ** 2);
      bar.strokeRect(edge.x + d, edge.y + d, edge.w - 2 * d, edge.h - 2 * d);
    }
    // The seconds left, in the viewport's middle, once the round is nearly up.
    const count = (this.timerCount ??= this.add
      .text(CX, VIEW.y + VIEW.h / 2, '', { fontFamily: FONT, fontSize: `${T.count}px` })
      .setOrigin(0.5)
      .setDepth(TIMER_DEPTH));
    count.setVisible(warn);
    if (!warn) return;
    // Over the ship and everything on the viewport, outlined in space's color so it stands clear of them.
    count.setText(String(Math.ceil(left / 1000))).setColor(P.danger).setStroke(P.space, 8);
    count.setAlpha(0.8 + 0.2 * beat ** 2).setScale(1 + 0.2 * beat ** 3);
  }

  /** Your connection dropped mid-fight: it ends for you as if you had disengaged, with no toll, at the hull you last saw. */
  private connectionLost(last: PlayerView) {
    if (!this.run) return;
    const end = lostEnd(last);
    ({ run: this.run, outcome: this.outcome } = applyEnd(this.run, end, last.side));
    this.pending = null;
    this.lost = true;
    this.view = { ...last, phase: 'over', result: end.result };
    this.resultReady = true;
    this.focus.id = 'btn:primary';
    this.render();
  }

  private resetViewport() {
    this.ship.reset();
    this.shots.clear();
    this.combat.clear();
    this.table.clear();
  }

  private onPending(p: Pending) {
    this.pending = p;
    this.view = p.view;
    this.timedOut = false;
    // Against the run's own contact, the round timer starts with the round's first prompt, as the server's does.
    if (this.asLive && p.view.turn !== this.roundTurn) {
      this.roundTurn = p.view.turn;
      this.roundEnds = this.time.now + PVP.turnMs;
    }
    this.draft.reset();
    this.focus.id = p.view.me.hand.length === 0 ? 'btn:primary' : 'card:0';
    this.render();
    this.guided?.prompt(p.view.turn);
  }

  // ── The guided first fight (tutorialFight.ts) ─────────────────────

  /** The guided first fight's steps, from step `from`; under `npm run dev`, the steps before `skipTo` play themselves. */
  private startGuide(data: TutorialData, from: number, skipTo: number) {
    this.guided = new GuidedFight(this, from, skipTo, {
      render: () => this.render(),
      quit: () => this.leaveTutorial(data.onLeave()),
      finish: () => this.leaveTutorial(data.onDone()),
      pick: (card) => this.toggleCard(this.view?.me.hand.findIndex((c, i) => c === card && !this.draft.picked.has(i)) ?? -1),
      thrust: (dir) => this.setThrust(dir),
      toggleInspector: () => this.toggleInspector(),
      commit: () => this.primary(),
    });
  }

  /** In the guided first fight, whether the step showing lets this action through. The guide nudges if not. */
  private allowed(a: Action): boolean {
    return !this.guided || this.guided.allow(a);
  }

  /** Out of the guided first fight: back to the title, or on to a run. The fight's callbacks stop here. */
  private leaveTutorial(next: Next) {
    this.encounterId++;
    this.pending = null;
    this.guided?.stop();
    this.guided = null; // its overlay goes with the scene
    this.scene.start(next.key, next.data);
  }

  /** The step showing now, over the screen. */
  private drawGuide(v: PlayerView) {
    this.guided?.draw({
      view: v,
      forecast: this.fc ?? asItStands(v),
      stops: this.focus.items,
      spots: this.spots,
      picked: this.draft.picked,
      shots: this.shots.list,
      inspecting: this.inspecting,
      result: this.resultBox,
      panelHeight: (card) => cardPanelHeight(this, card, LOG.w - 12),
    });
  }

  /**
   * What this turn would do with the commit you're drafting if the enemy holds still: the rules play
   * it out (forecast), and every projected number on the screen reads the result (SPEC, Screen,
   * Projected numbers). With no commit to draft, the turn as it stands.
   */
  private projected(v: PlayerView): Forecast {
    return this.pending ? forecast(v, this.draft.commit()) : asItStands(v);
  }

  /**
   * A card's projection asks the same of the turn without the card and with it: yours on top of your
   * draft, whatever it costs (or taken out, if it is in the draft), theirs played instead of nothing.
   */
  private play(spot: Spot, v: PlayerView, mine: boolean): Play {
    const draft = this.pending ? this.draft.commit() : EMPTY_COMMIT;
    const i = spot.id.startsWith('card:') ? Number(spot.id.slice('card:'.length)) : -1;
    if (mine && draft.cards.includes(i)) return { base: forecast(v, { ...draft, cards: draft.cards.filter((c) => c !== i) }), with: forecast(v, draft) };
    return { base: forecast(v, draft), with: forecast(v, draft, mine ? { mine: [spot.card!] } : { theirs: [spot.card!] }) };
  }

  // ── Player actions (mouse and keyboard both land here) ────────────

  /** Picking a card or an action takes a planned disengage back out of the commit. */
  private toggleCard(i: number) {
    const v = this.view;
    if (!this.pending || !v || i < 0 || i >= v.me.hand.length) return;
    if (!this.allowed({ do: 'pick', card: v.me.hand[i], on: !this.draft.picked.has(i) })) return;
    this.draft.toggleCard(v, i);
    this.shareDraft();
    this.render();
  }

  private setThrust(dir: -1 | 1) {
    const v = this.view;
    if (!this.pending || !v || !this.allowed({ do: 'thrust', dir })) return;
    this.draft.toggleThrust(v, dir);
    this.shareDraft();
    this.render();
  }

  private toggleBrace() {
    const v = this.view;
    if (!this.pending || !v || !this.allowed({ do: 'brace' })) return;
    this.draft.toggleBrace(v);
    this.shareDraft();
    this.render();
  }

  /** D: put a disengage in the commit (it drops everything else), or take it back out. */
  private toggleDisengage() {
    const v = this.view;
    if (!this.pending || !v || !this.allowed({ do: 'disengage' })) return;
    this.draft.toggleDisengage(v);
    this.shareDraft();
    this.render();
  }

  /** In a fight against a player, the server holds your draft as it changes: it commits it if the round timer runs out first. */
  private shareDraft() {
    if (this.live && this.pending) this.live.draft(this.promptSeq, this.draft.commit());
  }

  /** R: redraw the hand. It happens at once: the rules draw a new hand, and the prompt comes back with it. */
  private useRedraw() {
    const p = this.pending;
    const v = this.view;
    if (!p || !v || !this.allowed({ do: 'redraw' })) return;
    if (this.draft.refusesRedraw(v)) {
      this.render();
      return;
    }
    this.pending = null;
    this.detailMode = null;
    sfx.play('redraw');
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
    this.commitDraft(p);
  }

  /** Commit the draft: its cards go to the face-off, and the prompt closes. */
  private commitDraft(p: Pending) {
    this.pending = null;
    this.detailMode = null;
    sfx.play('commit');
    const commit = this.draft.commit();
    this.table.send(commit);
    p.resolve(commit);
    this.draft.reset();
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
    sfx.toggleMute();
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
    this.ship.repaint();
    this.sky.repaint();
    this.sky.draw(this.time.now);
    this.render();
    this.combat.banner(`PALETTE · ${name.toUpperCase()}`);
  }

  private onKey(ev: KeyboardEvent) {
    // Keys typed into a page control (the dev panel's number boxes, say) are not game input.
    if (ev.target instanceof HTMLElement && ev.target.closest('input, textarea, select, button')) return;
    if (this.scene.isActive('help')) return; // the how-to-play panel is open over the fight
    sfx.unlock();
    const k = ev.key;
    if ([' ', 'Tab', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(k)) ev.preventDefault();
    if (ev.repeat) return;
    if (k.toLowerCase() === 'm') return this.toggleMute();
    if (k.toLowerCase() === 'p' && import.meta.env.DEV) return this.nextPalette();
    if (k.toLowerCase() === 'i' || (k === 'Escape' && this.inspecting)) return this.toggleInspector();
    if (k.toLowerCase() === 'h') return this.openHelp();
    if (this.guided?.key(k, this.inspecting)) return;
    if (this.watch) return;
    if (/^[1-9]$/.test(k)) return this.toggleCard(Number(k) - 1);
    switch (k.toLowerCase()) {
      case ' ':
        return this.primary();
      case 'enter':
        return this.focus.current?.act();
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
    this.focus.byKey = true;
    this.detailMode = 'focus';
    const next = this.focus.step(d);
    if (!next) return;
    this.focus.id = next.id;
    this.render();
  }

  /**
   * An arrow: the nearest focusable wholly past the focused one's edge in that direction (dx, dy).
   * Along the hand and the buttons this steps to the neighbor; up from your hand it reaches their
   * hand or deck list, or the inspector; right from the buttons, the log. Nothing there: focus stays.
   * With nothing focused, it goes to your first card.
   */
  private focusToward(dx: number, dy: number) {
    this.focus.byKey = true;
    this.detailMode = 'focus';
    const items = this.focus.items;
    if (!this.focus.current) {
      if (items.length) this.focus.id = (items.find((f) => f.id.startsWith('card:')) ?? items[0]).id;
    } else {
      const best = this.focus.nearest(dx, dy);
      if (best) this.focus.id = best.id;
    }
    this.render();
  }

  // ── Drawing ───────────────────────────────────────────────────────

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
    this.guided?.hover(spot && spot.owner === this.view?.side && spot.id.startsWith('card:') ? spot.card : null);
    this.guided?.update(now);
    this.showDetails(now, spot);
    const ringed = this.pending && this.focus.byKey && !this.watch ? this.focus.id : null;
    this.table.lift(delta, spot ? spot.id : ringed);
    this.sky.draw(now);
    this.combat.update(now);
    this.ship.update(now);
    this.drawPulse(now);
    this.shots.update(now, this.view?.turn ?? -1);
    this.table.update(now);
    this.sensorStatic.update(now);
    this.drawTimer(now);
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
    this.focus.clear();
    this.spots = [];
    this.hidden = [];
    this.renders++;
    this.sensorStatic.clear();
    this.bandRows = [];
    this.activeBand = null;
    this.resultBox = null;
    this.cameras.main.setBackgroundColor(P.page);
    this.table.repaint();
    const v = this.view;
    if (!v) return;
    this.fc = this.projected(v);
    this.drawViewport(v);
    this.ship.place(v);
    this.placeShots(v);
    this.drawPlayer(v);
    this.drawLog(v);
    if (v.result && this.resultReady) this.drawResult(v);
    if (this.inspecting) {
      drawInspector(this, this.overlay, v, {
        cover: (r) => this.coverSpot(r),
        spot: (id, r, card) => this.cardSpot(id, r, card, v.side, { project: false }),
        close: () => this.toggleInspector(),
      });
    }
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
    // Their hull is sensor information: static over the bar and its number until the sensors show it.
    const theirs = AREA.theirHull;
    this.label(theirs.x + 4, theirs.y + 6, F.hull, 13, P.dim);
    if (e.hp !== null && e.maxHp !== null) {
      this.bar(theirs.x + 46, theirs.y + 6, 150, 14, e.hp, e.maxHp, them);
      this.label(theirs.x + 202, theirs.y + 5, fill(F.hp, { hp: e.hp, max: e.maxHp }), 13);
    } else {
      const screen = { x: theirs.x + 46, y: theirs.y + 4, w: 208, h: 18 };
      this.sensorStatic.add(this.layer, screen, staticCaption(TUNING.reveal.hull));
      this.hidden.push({ ...screen, level: TUNING.reveal.hull });
    }
    this.threat(e.threat, this.fc?.threat ?? e.threat, them);
    const seen = revealsText(0, v.revealLevel);
    this.label(24, 40, fill(F.sensors, { level: v.revealLevel, max: TUNING.reveal.max, band: RANGE_NAMES[v.range], seen }), 12, P.intel);
    const held = heldText(e.tackle, TEXT.tackle.their);
    if (held) this.label(AREA.onThem.x + 4, AREA.onThem.y + 4, fill(F.onThem, { tackle: held }), 12, P.you, AREA.onThem.w - 6);

    // Their deck list, left: framed in intel pink once the sensors show it. Their cards fire from the
    // band your draft would leave, as yours do: the band the forecast gives, marked when it moved.
    const fire = this.fc ?? asItStands(v);
    const moved = fire.why !== null;
    const deck = AREA.theirDeck;
    this.rect(deck.x, deck.y, deck.w, deck.h, hex(P.space), e.deckList ? mix(P.space, P.intel, 0.45) : hex(P.grid), 1, 0.85);
    this.label(deck.x + 8, deck.y + 6, F.deckList, 12, e.deckList ? P.intel : P.dim);
    const foe = other(v.side);
    if (e.deckList) {
      deckLines(e.deckList).forEach(({ id, line }, i) => {
        const cy = deck.y + 34 + i * 19;
        drawDeckLine(this, this.layer, id, line, deck.x + 8, cy, deck.w - 16, fire.range, moved);
        if (!this.inspecting) this.cardSpot(`list:${i}`, { x: deck.x + 4, y: cy - 9, w: deck.w - 8, h: 18 }, id, foe);
      });
    } else {
      const screen = { x: deck.x + 8, y: deck.y + 26, w: deck.w - 16, h: deck.h - 36 };
      this.sensorStatic.add(this.layer, screen, staticCaption(TUNING.reveal.deckList));
      this.hidden.push({ ...screen, level: TUNING.reveal.deckList });
    }

    // Their hand and energy, along the bottom.
    const hand = THEIR_HAND;
    this.label(hand.label.x, hand.label.y, F.hand, 12, e.hand ? P.intel : P.dim);
    for (let i = 0; i < e.handCount; i++) {
      const card = { x: hand.x + i * hand.step, y: hand.y, w: hand.w, h: hand.h };
      if (e.hand) {
        drawMiniCard(this, this.layer, e.hand[i], card.x, card.y, card.w, card.h, fire.range, moved);
        if (!this.inspecting) this.cardSpot(`them:${i}`, card, e.hand[i], foe);
      } else this.sensorStatic.add(this.layer, card, i === 0 ? staticCaption(TUNING.reveal.hand) : undefined);
    }
    if (!e.hand && e.handCount)
      this.hidden.push({ x: hand.x, y: hand.y, w: e.handCount * hand.step - (hand.step - hand.w), h: hand.h, level: TUNING.reveal.hand });
    this.label(690, 352, F.energy, 12, e.energy === null ? P.dim : P.intel);
    if (e.energy === null) this.hidden.push({ x: 690, y: 370, w: 100, h: 22, level: TUNING.reveal.energy });
    if (e.energy === null) this.sensorStatic.add(this.layer, { x: 690, y: 370, w: 100, h: 22 });
    else this.pips(690, 372, Array.from({ length: TUNING.energyMax }, (_, i) => (i < e.energy! ? 'full' : 'empty')), 6, them);
  }

  /**
   * The threat number, top right: '?' until their hand shows. When your draft changes it (forecast),
   * the here-and-now's dim, an arrow, and the projected one in the one mark, a dashed box. The group
   * keeps clear of the viewport's edge, and leaves the HUD as it was when nothing changes.
   */
  private threat(now: number | null, then: number | null, color: string) {
    const { x: left, y: top } = AREA.threat;
    if (now === null || then === null || then === now) {
      this.label(left + 8, top + 8, F.threat, 13, P.dim);
      this.label(left + 68, top + 4, now === null ? F.unknownThreat : String(now), 20, now === null ? P.dim : color);
      return;
    }
    const was = this.label(0, top + 8, String(now), 14, P.dim);
    const arrow = this.label(0, top + 7, F.threatTo, 14, P.dim);
    const is = this.label(0, top + 4, String(then), 20, color);
    const width = was.width + 6 + arrow.width + 10 + is.width + 4;
    const x = Math.min(left + 68, VIEW.x + VIEW.w - 12 - width);
    this.label(x - 60, top + 8, F.threat, 13, P.dim);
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
    if (o.focus ?? true) this.focus.add({ id, ...r, act: () => {} });
  }

  /** Something drawn over the screen: the cards under it show no details. */
  private coverSpot(r: Rect) {
    this.spots.push({ id: '', ...r, card: null, owner: null, project: false });
  }

  /** The card whose details show: the topmost spot under the pointer, or the focused one; null for none. */
  private detailSpot(): Spot | null {
    // A tutorial step can keep a card's details up, wherever the pointer is.
    const pin = this.guided?.pinned;
    if (pin) return this.spots.find((s) => s.card === pin && s.id.startsWith('card:')) ?? null;
    if (this.detailMode === 'focus') return this.focus.byKey ? (this.spots.find((s) => s.card && s.id === this.focus.id) ?? null) : null;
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
    if (spot.project && !this.inspecting && !this.table.faceOffUp) {
      drawProjection(this, this.projection, card, yours ?? true, this.stage(v), this.play(spot, v, yours ?? true));
    }
  }

  /** Where things are on the viewport, for a projection. */
  private stage(v: PlayerView): Stage {
    const bottom = VIEW.y + VIEW.h;
    const lanes = (mine: boolean, line: number) => this.shots.list.filter((m) => m.mine === mine && shotLine(m.shot.landsIn, mine) === line).length;
    return {
      view: v,
      forecast: this.fc ?? asItStands(v),
      bounds: VIEW,
      cx: CX,
      shipAt: (r) => ({ x: CX, y: SHIP_AT[r].y, s: SHIP_AT[r].scale }),
      span: this.ship.span,
      band: (r) => ({ y: BAND_Y[r], half: halfWidth(BAND_Y[r]) }),
      you: { x: CX, y: bottom - 6 },
      canopy: { x: CX, y: CANOPY.y, r: CANOPY.r, from: CANOPY.from, to: CANOPY.to },
      launcher: (kind) => ({ x: CX - LAUNCHER[kind], y: bottom - 2 }),
      waitAt: (mine, flight) => {
        const line = shotLine(flight, mine);
        return shotPlace(mine, line, lanes(mine, line), flight);
      },
      marks: this.shots.list.map((m) => ({ mine: m.mine, at: { x: m.x + 8 * m.scale, y: m.y }, scale: m.scale, shot: m.shot })),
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

  /** The shots in flight, lit for the counters each ship holds and marked with what your draft does to them. */
  private placeShots(v: PlayerView) {
    const spare = v.me.hand.filter((_, i) => !(this.pending && this.draft.picked.has(i)));
    this.shots.place(v, spare, (this.fc ?? asItStands(v)).incoming);
  }

  private drawPlayer(v: PlayerView) {
    const me = v.me;
    const p = this.pending;
    const hull = HULLS[me.hullClass];
    const top = PANEL.y;
    this.rect(PANEL.x, PANEL.y, PANEL.w, PANEL.h, hex(P.panel), hex(P.edge));
    const yours = AREA.yourHull;
    this.label(yours.x + 4, yours.y + 4, fill(F.you, { hull: hull.name.toUpperCase() }), 17, P.you);
    // Room after the name for the longest hull class name (INTERDICTOR).
    this.label(yours.x + 212, yours.y + 7, F.hull, 13, P.dim);
    this.bar(yours.x + 254, yours.y + 7, 160, 14, me.hp, me.maxHp, P.you);
    this.label(yours.x + 422, yours.y + 6, fill(F.hp, { hp: me.hp, max: me.maxHp }), 13);

    const spend = p ? commitCost(me.hand, this.draft.commit(), me.tackle) : 0;
    const energy = AREA.yourEnergy;
    this.label(energy.x + 4, energy.y + 6, F.energy, 13, P.dim);
    const states = Array.from({ length: TUNING.energyMax }, (_, i) =>
      i < me.energy - spend ? 'full' : i < me.energy ? 'spend' : 'empty',
    ) as PipState[];
    this.pips(energy.x + 68, energy.y + 6, states, 7, P.you);
    this.button('btn:deck', 744, top + 5, 192, fill(F.deck, { deck: me.deckCount, discard: me.discardCount }), this.inspecting ? 'on' : 'idle', () =>
      this.toggleInspector(), 26, 12);

    const status = statusText(v, { watch: this.watch, inRun: !!this.run, draft: p ? this.draft.commit() : null, forecast: this.fc, timedOut: this.timedOut });
    this.label(24, top + 34, status, 13, P.bright, 910);

    const inHand = this.table.syncHand(v, {
      drafting: p ? this.draft : null,
      spend,
      focusedId: this.focus.byKey && !this.watch ? this.focus.id : null,
      forecast: this.fc ?? asItStands(v),
    });
    if (p && inHand === 0) this.label(HAND.x, top + HAND.top + 60, F.noCards, 15, P.dim);

    // The run, right: encounter, streak, haul and best score. A warning, left, wraps short of it.
    let room = PANEL.w - 24;
    if (this.run && !this.watch) {
      const r = this.run;
      const t = this.label(0, top + 214, fill(F.run, { encounter: r.encounter, streak: r.streak, haul: r.haul, best: r.best }), 13, P.text);
      t.setX(PANEL.x + PANEL.w - 12 - t.width);
      room = t.x - 24 - 16;
    }
    const held = heldText(me.tackle, TEXT.tackle.your);
    const when = v.phase === 'commit' ? F.thisTurn : F.nextTurn;
    let warning: Phaser.GameObjects.Text | null = null;
    if (this.draft.warning) warning = this.label(24, top + 214, this.draft.warning, 13, P.bright, room);
    else if (held) {
      // Two lines of 12 fit between the cards and the buttons: when several Tackles need a third, the shorter line.
      warning = this.label(24, top + 214, fill(F.tackleOnYou, { when, tackle: held }), 12, P.enemy, room);
      if (warning.height > 32) warning.setText(fill(F.tackleOnYouShort, { when, tackle: held }));
    }
    if (warning && warning.height > 20) warning.setY(top + 238 - warning.height); // two lines: clear of the cards, above the buttons

    const by = top + 240;
    this.timerAt = null;
    this.commitFill = null; // gone with the layer's last contents
    if (p && !v.result) {
      const web = me.tackle.web ? fill(F.webCost, { web: me.tackle.web }) : '';
      this.button('btn:out', 24, by, 118, fill(F.out, { web }), this.draft.thrust === -1 ? 'on' : 'idle', () => this.setThrust(-1));
      this.button('btn:in', 148, by, 118, fill(F.in, { web }), this.draft.thrust === 1 ? 'on' : 'idle', () => this.setThrust(1));
      this.button('btn:brace', 272, by, 118, fill(F.brace, { shield: TUNING.brace.shield }), this.draft.brace ? 'on' : 'idle', () =>
        this.toggleBrace(),
      );
      const rr = me.redraw;
      const redrawOpen = !rr.used && me.energy >= rr.cost && !this.draft.disengaging;
      this.button('btn:redraw', 396, by, 162, rr.used ? F.redrawSpent : fill(F.redraw, { pips: F.pip.repeat(rr.cost) }), redrawOpen ? 'idle' : 'off', () =>
        this.useRedraw(),
      );
      const runLabel = {
        range: F.noDisengage,
        scrambled: F.scrambled,
        hull: fill(F.cantPay, { toll: v.disengage.toll }),
        none: fill(F.disengage, { toll: v.disengage.toll }),
      }[v.disengage.blocked ?? 'none'];
      const runState = this.draft.disengaging ? 'on' : v.disengage.blocked ? 'off' : 'idle';
      this.button('btn:disengage', 564, by, 168, runLabel, runState, () => this.toggleDisengage());
      // Commit, with the energy the drafted commit leaves you: what you could still spend.
      const left = this.draft.disengaging ? undefined : fill(F.energyLeft, { energy: me.energy - spend });
      const commit = this.button('btn:primary', 738, by, 198, this.draft.disengaging ? F.commitDisengage : F.commit, 'main', () => this.primary(), 44, 15, left);
      // The round timer drains COMMIT's background, under its words (drawTimer).
      this.timerAt = { x: commit.x, y: commit.y, w: commit.width, h: commit.height };
      this.commitFill = this.graphics();
      this.layer.moveTo(this.commitFill, this.layer.getIndex(commit) + 1);
    }
  }

  private drawLog(v: PlayerView) {
    this.rect(LOG.x, LOG.y, LOG.w, LOG.h, hex(P.panel), hex(P.edge));
    this.label(968, 17, F.log, 15, P.bright);
    const sound = sfx.muted ? TEXT.keys.off : TEXT.keys.on;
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
    const { title, lines } = resultText(v, { run, outcome: this.outcome, watch: this.watch, lost: this.lost });

    // The box and its title in the winner's color: yours, theirs, or neither; danger red if your hull is gone.
    // A lost connection has no winner.
    const lost = r.how === 'hull' && r.winner === them;
    const tone = this.lost || r.winner === null ? P.bright : r.winner === me ? P.you : lost ? P.danger : P.enemy;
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

  /** The keyboard focus ring. A card in your hand draws its own, so it lifts with the card. */
  private drawFocus() {
    if (!this.focus.byKey || this.watch) return;
    const f = this.focus.current;
    if (!f || f.id.startsWith('card:')) return;
    const g = this.add.graphics();
    this.overlay.add(g);
    // Round a line of text (a log name, a deck list line) it stays tight, clear of its neighbors.
    drawFocusRing(g, f, f.h < 30);
  }

  // ── Shape helpers ─────────────────────────────────────────────────

  private graphics() {
    return addGraphics(this, this.layer);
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
    return addRect(this, into, x, y, w, h, fill, edge, lineWidth, alpha);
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
    return addText(this, into, x, y, s, size, color, wrap, bg);
  }

  /** Make a shape clickable and reachable by Tab and arrow keys. */
  private clickable(obj: Phaser.GameObjects.Rectangle, id: string, act: () => void) {
    this.focus.clickable(obj, id, act);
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
    const r = drawButton(this, into, x, y, w, h, text, state, size, sub);
    if (state !== 'off') this.clickable(r, id, act);
    return r;
  }

  private bar(x: number, y: number, w: number, h: number, value: number, max: number, color: string) {
    addBar(this, this.layer, x, y, w, h, value, max, color);
  }

  /** Energy pips in a side's color: 'spend' is energy the commit being drafted will use. */
  private pips(x: number, y: number, states: PipState[], r: number, color: string) {
    energyPips(this.graphics(), x, y, states, r, color);
  }

}
