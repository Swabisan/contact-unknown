/**
 * A card's details, wherever a card shows on the fight screen: while one is pointed at, focused or
 * last tapped, its panel docks in the log column and its effect is projected on the viewport, as its
 * owner would play it now. Your abilities' buttons show theirs the same way. Each render lists the spots that show details;
 * cardSpots.ts decides which one shows, where its panel docks and what the card or ability would do, and
 * `CardDetails` draws them.
 */
import type * as Phaser from 'phaser';
import { UI_TIMING, type CardId } from '../data/tuning';
import type { Ability } from '../rules/cards';
import { EMPTY_COMMIT } from '../rules/encounter';
import { asItStands, type Forecast } from '../rules/forecast';
import type { Commit, PlayerView, Side } from '../rules/types';
import { cardPanelHeight, drawAbilityPanel, drawCardPanel } from './cardPanel';
import { abilityCost, abilityPlay, cardPlay, dockY, heading, isYours, shownSpot, spotAt, type DetailMode, type Spot } from './cardSpots';
import type { EnemyShip } from './enemyShip';
import { BAND_Y, CANOPY, CX, DETAILS, LAUNCHER, LOG, PANEL, SENSORS, SHIP_AT, VIEW, halfWidth, shotLine, shotPlace } from './fightLayout';
import { hiddenPanels } from './fightPanels';
import type { FocusList } from './focus';
import type { Point, Rect } from './geometry';
import { handRow } from './handLayout';
import { drawShotMark } from './marks';
import { wave } from './motion';
import { P } from './palette';
import { drawAbilityProjection, drawProjection, type Stage } from './projection';
import { ShipArt } from './ships';
import type { ShotsInFlight } from './shotsInFlight';

type Container = Phaser.GameObjects.Container;

/** The projection over the ship and the shots in flight, under the face-off; the panel over everything, the round timer included. */
const DEPTH = { projection: 2.7, panel: 4.5 };
/** The panel's width, inset in the log column. */
const PANEL_W = LOG.w - 2 * DETAILS.inset;

/** What the details need of the fight screen, read as they are drawn. */
export interface DetailsHost {
  view(): PlayerView | null;
  /** What your draft would do this round if the enemy holds still: the numbers the details show. */
  forecast(): Forecast | null;
  /** Your draft at an open prompt, or null with none open. */
  draft(): Commit | null;
  /** The deck inspector covers the viewport: no card is projected. */
  inspecting(): boolean;
  /** A face-off row covers the viewport: no card is projected. */
  faceOffUp(): boolean;
  /** A tutorial step's card, whose details stay up wherever the pointer is. */
  pinned(): CardId | null;
}

export class CardDetails {
  private spots: Spot[] = []; // set by each render
  private mode: DetailMode = null;
  private tapped: string | null = null; // the spot a finger last touched, while the mode is 'tap'
  private drawn = ''; // the spot and render the details were drawn for
  private renders = 0;
  private readonly projection: Container; // the card's effect, on the viewport
  private readonly panel: Container; // its details, docked in the log column

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly focus: FocusList,
    private readonly ship: EnemyShip,
    private readonly shots: ShotsInFlight,
    private readonly host: DetailsHost,
  ) {
    this.projection = scene.add.container(0, 0).setDepth(DEPTH.projection);
    this.panel = scene.add.container(0, 0).setDepth(DEPTH.panel);
    scene.input.on('pointermove', (p: Phaser.Input.Pointer) => (p.wasTouch ? this.tap(p) : (this.mode = 'hover')));
    scene.input.on('pointerdown', (p: Phaser.Input.Pointer) => p.wasTouch && this.tap(p));
  }

  /** The spots this render lists, for the tutorial to point at. */
  get list(): readonly Spot[] {
    return this.spots;
  }

  /** A new render: the spots fill again as it draws. */
  clear() {
    this.spots = [];
    this.renders++;
  }

  /** A card on screen that shows its details on hover; `focus` also lets the arrows and Tab reach it, to read. */
  spot(id: string, r: Rect, card: CardId, owner: Side | null, o: { project?: boolean; focus?: boolean } = {}) {
    this.spots.push({ id, ...r, card, ability: null, owner, project: o.project ?? true });
    if (o.focus ?? true) this.focus.add({ id, ...r, act: () => {} });
  }

  /** Your ability's button, which shows the ability's details on hover; `focus` lets the arrows and Tab reach it to read, where the button takes no focus itself. */
  ability(id: string, r: Rect, ability: Ability, side: Side, o: { focus: boolean }) {
    this.spots.push({ id, ...r, card: null, ability, owner: side, project: true });
    if (o.focus) this.focus.add({ id, ...r, act: () => {} });
  }

  /** Something drawn over the screen: the cards under it show no details. */
  cover(r: Rect) {
    this.spots.push({ id: '', ...r, card: null, ability: null, owner: null, project: false });
  }

  /** A commit or redraw hides the details until the pointer or the focus moves. */
  hide() {
    this.mode = null;
  }

  /** The focus moved by key: the focused card's details show. */
  followFocus() {
    this.mode = 'focus';
  }

  /** A finger touched the screen at `p`: the card under it shows its details until the next touch; none if it is on no card. */
  private tap(p: Point) {
    this.mode = 'tap';
    this.tapped = spotAt(this.spots, p)?.id ?? null;
  }

  /** The card whose details show now: the topmost spot under the mouse, the focused one, or the one last tapped; null for none. */
  current(): Spot | null {
    const { input } = this.scene;
    return shownSpot(this.spots, {
      pinned: this.host.pinned(),
      mode: this.mode,
      focused: this.focus.byKey ? this.focus.id : null,
      pointer: input.isOver ? input.activePointer : null,
      tapped: this.tapped,
    });
  }

  /** Each frame: draws `spot`'s details again when it or the screen under them changed; the projection breathes. */
  show(now: number, spot: Spot | null) {
    const key = spot ? `${spot.id}:${spot.card ?? spot.ability}:${this.renders}` : '';
    if (key !== this.drawn) {
      this.drawn = key;
      this.panel.removeAll(true);
      this.projection.removeAll(true);
      const v = this.host.view();
      if (spot && v) this.draw(spot, v);
    }
    if (key) this.projection.setAlpha(0.7 + 0.3 * wave(now, UI_TIMING.ambient.projectionMs));
  }

  /** How high a card's panel is, as it docks. */
  panelHeight(card: CardId): number {
    return cardPanelHeight(this.scene, card, PANEL_W);
  }

  /** The panel, docked in the log column away from the card, and the card's projection on the viewport. */
  private draw(spot: Spot, v: PlayerView) {
    if (spot.ability) return this.drawAbility(spot, spot.ability, v);
    const card = spot.card!;
    const yours = isYours(spot, v.side);
    const { header, tone } = heading(yours);
    // Like its projection, the panel shows the card as your draft would launch it. The inspector's cards
    // aren't in your draft's reach, and its table boxes the band the ships are in, so theirs do too.
    const { range, lock, why } = spot.project ? (this.host.forecast() ?? asItStands(v)) : asItStands(v);
    const h = drawCardPanel(this.scene, this.panel, { card, x: LOG.x + DETAILS.inset, y: 0, w: PANEL_W, header, tone, range, why, lock: yours ? lock : 0 });
    this.panel.setY(dockY(spot, h));
    if (spot.project && !this.host.inspecting() && !this.host.faceOffUp()) {
      const play = cardPlay(v, spot, this.host.draft() ?? EMPTY_COMMIT, yours ?? true);
      drawProjection(this.scene, this.projection, card, yours ?? true, this.stage(v), play);
    }
  }

  /** An ability's panel, docked in the log column, and its projection on the viewport. */
  private drawAbility(spot: Spot, a: Ability, v: PlayerView) {
    const h = drawAbilityPanel(this.scene, this.panel, { ability: a, x: LOG.x + DETAILS.inset, y: 0, w: PANEL_W, cost: abilityCost(v, a), range: v.range });
    this.panel.setY(dockY(spot, h));
    if (this.host.inspecting() || this.host.faceOffUp()) return;
    drawAbilityProjection(this.scene, this.projection, a, this.stage(v), abilityPlay(v, a, this.host.draft() ?? EMPTY_COMMIT));
  }

  /** Where things are on the viewport, for a projection. */
  private stage(v: PlayerView): Stage {
    const { scene } = this;
    const bottom = VIEW.y + VIEW.h;
    const marks = this.shots.list;
    const lanes = (mine: boolean, line: number) => marks.filter((m) => m.mine === mine && shotLine(m.shot.landsIn, mine) === line).length;
    return {
      view: v,
      draft: this.host.draft() ?? EMPTY_COMMIT,
      forecast: this.host.forecast() ?? asItStands(v),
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
      marks: marks.map((m) => ({ mine: m.mine, at: { x: m.x + 8 * m.scale, y: m.y }, scale: m.scale, shot: m.shot })),
      hidden: hiddenPanels(v.enemy),
      sensors: SENSORS,
      hand: handRow(v.me.hand.length, PANEL.y),
      ghostShip: (into, x, y, s) => {
        const ghost = scene.add.container(x, y).setScale(s).setAlpha(0.35);
        ghost.add(new ShipArt(scene, v.enemy.hullClass, P.enemy).parts);
        into.add(ghost);
      },
      shotMark: (into, shot, mine, landing) => {
        drawShotMark(scene, into, shot, mine, false, landing);
      },
    };
  }
}
