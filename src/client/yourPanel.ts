/**
 * Your panel, under the viewport: your ship's name and hull, your energy with what your draft spends, the
 * deck button, the status line, your hand (which the card table draws), the run, a warning, and while your
 * prompt is open the abilities' buttons, each showing its details as a card does, and COMMIT.
 * fightPanels.ts decides the buttons and the warning.
 */
import type * as Phaser from 'phaser';
import { TEXT } from '../data/text';
import { HULLS } from '../data/tuning';
import type { Ability } from '../rules/cards';
import { commitCost } from '../rules/encounter';
import type { Forecast } from '../rules/forecast';
import type { Run } from '../rules/run';
import type { PlayerView } from '../rules/types';
import { fill } from '../rules/words';
import type { Draft } from './draft';
import type { FightActs } from './fightKeys';
import { AREA, PANEL } from './fightLayout';
import { actionButtons, pipStates, yourWarning, type ButtonLook } from './fightPanels';
import type { FocusList } from './focus';
import type { Rect } from './geometry';
import { HAND } from './handLayout';
import { hex, P } from './palette';
import { statusText } from './screenText';
import { TOUCH } from './touch';
import { addBar, addButton, addGraphics, addRect, addText, energyPips } from './ui';

const F = TEXT.fight;

/** The tallest a label of 12 or 13 px stands on one line, and on two: taller, it has wrapped onto one more. */
const LINE_HEIGHTS = { one: 20, two: 32 };

/** The fight as your panel shows it this render. */
export interface PanelState {
  /** Your prompt is open: your draft counts, and the buttons show. */
  prompt: boolean;
  draft: Draft;
  /** What your draft would do this round if the enemy holds still. */
  forecast: Forecast | null;
  /** The run this fight belongs to; none in ?watch. */
  run: Run | null;
  watch: boolean;
  inspecting: boolean;
  /** The round timer ran out on your prompt this round. */
  timedOut: boolean;
}

/** What your panel needs of the fight screen. */
export interface PanelHost {
  /** What a click, Tab, the arrows and Enter reach. */
  focus: FocusList;
  acts: Pick<FightActs, 'inspect' | 'thrust' | 'brace' | 'redraw' | 'disengage' | 'commit'>;
  /** Your hand, which the card table draws this render, with the energy your draft spends: how many cards it holds. */
  hand(spend: number): number;
  /** COMMIT's button, whose background drains while a round timer runs. */
  drain(commit: Phaser.GameObjects.Rectangle): void;
  /** An ability's button, which shows the ability's details; `focus` when the button, being off, takes none itself. */
  ability(id: string, r: Rect, a: Ability, focus: boolean): void;
}

/** One render of your panel. */
interface Ctx {
  scene: Phaser.Scene;
  layer: Phaser.GameObjects.Container;
  v: PlayerView;
  s: PanelState;
  host: PanelHost;
}

/** Your panel, into `layer`, for your view `v`. */
export function drawYourPanel(scene: Phaser.Scene, layer: Phaser.GameObjects.Container, v: PlayerView, s: PanelState, host: PanelHost) {
  const c = { scene, layer, v, s, host };
  const top = PANEL.y;
  addRect(scene, layer, PANEL.x, PANEL.y, PANEL.w, PANEL.h, hex(P.panel), hex(P.edge));
  drawHull(c);
  const spend = s.prompt ? commitCost(v.me.hand, s.draft.commit(), v.me.tackle) : 0;
  drawEnergy(c, spend);
  const deck = { label: fill(F.deck, { deck: v.me.deckCount, discard: v.me.discardCount }), state: s.inspecting ? 'on' : 'idle' } as const;
  button(c, 'btn:deck', 744, top + 5, 192, deck, () => host.acts.inspect(), 26, 12);
  const fight = { watch: s.watch, inRun: !!s.run, draft: s.prompt ? s.draft.commit() : null, forecast: s.forecast, timedOut: s.timedOut, touch: TOUCH };
  const status = label(c, 24, top + 34, statusText(v, fight), 13, P.bright, 910);
  // One line fits between the deck button and the cards: when the warnings push it to a second, the instruction goes.
  if (status.height > LINE_HEIGHTS.one) status.setText(statusText(v, { ...fight, short: true }));
  const inHand = host.hand(spend);
  if (s.prompt && inHand === 0) label(c, HAND.x, top + HAND.top + 60, F.noCards, 15, P.dim);
  drawRunAndWarning(c);
  if (s.prompt && !v.result) drawButtons(c, spend);
}

const label = (c: Ctx, x: number, y: number, s: string, size: number, color: string = P.text, wrap?: number) =>
  addText(c.scene, c.layer, x, y, s, size, color, wrap);

/** A button in your panel, `h` high with its label `size` pixels. */
const button = (c: Ctx, id: string, x: number, y: number, w: number, b: ButtonLook, act: () => void, h = 44, size = 15) =>
  addButton(c.scene, c.layer, c.host.focus, id, x, y, w, h, b.label, b.state, act, size, b.sub);

/** Your ship's class, and its hull as a bar and a number. */
function drawHull(c: Ctx) {
  const me = c.v.me;
  const yours = AREA.yourHull;
  label(c, yours.x + 4, yours.y + 4, fill(F.you, { hull: HULLS[me.hullClass].name.toUpperCase() }), 17, P.you);
  // Room after the name for the longest hull class name (INTERDICTOR).
  label(c, yours.x + 212, yours.y + 7, F.hull, 13, P.dim);
  addBar(c.scene, c.layer, yours.x + 254, yours.y + 7, 160, 14, me.hp, me.maxHp, P.you);
  label(c, yours.x + 422, yours.y + 6, fill(F.hp, { hp: me.hp, max: me.maxHp }), 13);
}

/** Your energy as pips, those your draft spends dimmed. */
function drawEnergy(c: Ctx, spend: number) {
  const energy = AREA.yourEnergy;
  label(c, energy.x + 4, energy.y + 6, F.energy, 13, P.dim);
  energyPips(addGraphics(c.scene, c.layer), energy.x + 68, energy.y + 6, pipStates(c.v.me.energy, spend), 7, P.you);
}

/** The run, right: encounter, streak, haul and best score. A warning, left, wraps short of it. */
function drawRunAndWarning(c: Ctx) {
  const top = PANEL.y;
  let room = PANEL.w - 24;
  const r = c.s.watch ? null : c.s.run;
  if (r) {
    const t = label(c, 0, top + 214, fill(F.run, { encounter: r.encounter, streak: r.streak, haul: r.haul, best: r.best }), 13, P.text);
    t.setX(PANEL.x + PANEL.w - 12 - t.width);
    room = t.x - 24 - 16;
  }
  const w = yourWarning(c.s.draft.warning, c.v);
  if (!w) return;
  const t = label(c, 24, top + 214, w.text, w.size, w.tone, room);
  // Two lines of 12 fit between the cards and the buttons: when several Tackles need a third, the shorter words.
  if (w.short !== undefined && t.height > LINE_HEIGHTS.two) t.setText(w.short);
  if (t.height > LINE_HEIGHTS.one) t.setY(top + 238 - t.height); // two lines: clear of the cards, above the buttons
}

/** The abilities' buttons along the bottom, an off one's details showing too, and COMMIT, whose background the round timer drains. */
function drawButtons(c: Ctx, spend: number) {
  const { acts } = c.host;
  const b = actionButtons(c.v, c.s.draft, spend);
  const y = PANEL.y + 240;
  const ability = (a: Ability, x: number, w: number, act: () => void) => {
    const id = `btn:${a}`;
    const r = button(c, id, x, y, w, b[a], act);
    c.host.ability(id, { x: r.x, y: r.y, w: r.width, h: r.height }, a, b[a].state === 'off');
  };
  ability('out', 24, 118, () => acts.thrust(-1));
  ability('in', 148, 118, () => acts.thrust(1));
  ability('brace', 272, 118, () => acts.brace());
  ability('redraw', 396, 162, () => acts.redraw());
  ability('disengage', 564, 168, () => acts.disengage());
  c.host.drain(button(c, 'btn:primary', 738, y, 198, b.commit, () => acts.commit()));
}
