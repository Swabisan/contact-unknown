/**
 * The cards on the fight screen that show their details while pointed at or focused, and your abilities'
 * buttons, which show theirs the same way, as plain data; and what decides about them: which one shows,
 * where its panel docks, and what the card or ability would do. No Phaser; cardDetails.ts draws them.
 */
import { TEXT } from '../data/text';
import type { CardId } from '../data/tuning';
import type { Ability } from '../rules/cards';
import { EMPTY_COMMIT, commitCost } from '../rules/encounter';
import { forecast, type Forecast } from '../rules/forecast';
import type { Commit, PlayerView, Side } from '../rules/types';
import { DETAILS, LOG } from './fightLayout';
import { contains, type Point, type Rect } from './geometry';
import { P } from './palette';
import type { Play } from './projection';

/**
 * A card or an ability's button on screen, whose details show while it is pointed at or focused. `owner`
 * is the ship that holds it, if known; a spot with neither a card nor an ability is something drawn over
 * the screen, hiding the cards under it.
 */
export interface Spot extends Rect {
  id: string;
  card: CardId | null;
  ability: Ability | null;
  owner: Side | null;
  /** Whether its effect is projected on the viewport: not from the inspector, which covers it. */
  project: boolean;
}

/**
 * Whichever moved last picks the card whose details show: the mouse, the keyboard focus, or a finger's
 * tap; null: a commit or redraw hid them until one moves.
 */
export type DetailMode = 'hover' | 'focus' | 'tap' | null;

/** The ids of your hand's spots: `card:` and the card's index in your hand. */
const HAND_ID = 'card:';

/** Whether a spot is a card in your hand. */
export const inHand = (id: string) => id.startsWith(HAND_ID);

/** The hand index a spot's id names, or -1 for a spot outside your hand. */
export const handIndex = (id: string) => (inHand(id) ? Number(id.slice(HAND_ID.length)) : -1);

/** Whether a spot shows details: a card's or an ability's, not something drawn over them. */
const shows = (s: Spot) => s.card !== null || s.ability !== null;

/** The topmost spot under `p`, if it shows details: something drawn over the cards hides theirs. */
export function spotAt(spots: readonly Spot[], p: Point): Spot | null {
  for (let i = spots.length - 1; i >= 0; i--) {
    const s = spots[i];
    if (contains(s, p)) return shows(s) ? s : null;
  }
  return null;
}

/**
 * What picks the card whose details show: a tutorial step's `pinned` card, wherever the pointer is; else
 * the `mode`, with the spot keyboard focus is on (`focused`, null unless it moved by key), the pointer
 * (null while it is off the screen), or the spot last tapped (`tapped`, null for a tap off every card).
 */
export interface Picking {
  pinned: CardId | null;
  mode: DetailMode;
  focused: string | null;
  pointer: Point | null;
  tapped: string | null;
}

/** The spot whose id is `id`, if it shows details. */
const byId = (spots: readonly Spot[], id: string | null): Spot | null => (id === null ? null : (spots.find((s) => shows(s) && s.id === id) ?? null));

/** The spot whose details show, or null for none. A tapped card's stay up wherever a redraw moves it, until the next tap. */
export function shownSpot(spots: readonly Spot[], { pinned, mode, focused, pointer, tapped }: Picking): Spot | null {
  if (pinned) return spots.find((s) => s.card === pinned && inHand(s.id)) ?? null;
  if (mode === 'focus') return byId(spots, focused);
  if (mode === 'tap') return byId(spots, tapped);
  if (mode !== 'hover' || !pointer) return null;
  return spotAt(spots, pointer);
}

/** Where a panel `h` high docks: at the top of the log column, or at its bottom when it would cover the spot, a log name. */
export function dockY(spot: Rect, h: number): number {
  const top = LOG.y + DETAILS.top;
  const under = spot.x >= LOG.x && spot.y < top + h + DETAILS.inset;
  return under ? LOG.y + LOG.h - DETAILS.inset - h : top;
}

/** Whose card a spot shows: yours, theirs, or null when no ship is known to hold it. */
export const isYours = (spot: Spot, side: Side): boolean | null => (spot.owner === null ? null : spot.owner === side);

/** The panel's header and color for whose card it is. */
export function heading(yours: boolean | null): { header: string; tone: string } {
  if (yours === null) return { header: TEXT.details.card, tone: P.dim };
  return yours ? { header: TEXT.details.yourCard, tone: P.you } : { header: TEXT.details.theirCard, tone: P.enemy };
}

/**
 * The forecast without the card and with it, for its projection: yours added to your `draft`, or taken
 * out if picked, and a drafted disengage dropped, as picking a card drops it; theirs played alone against it.
 */
export function cardPlay(v: PlayerView, spot: Spot, draft: Commit, mine: boolean): Play {
  const i = handIndex(spot.id);
  if (!mine) return { base: forecast(v, draft), with: forecast(v, draft, { theirs: [spot.card!] }) };
  if (draft.cards.includes(i)) return { base: forecast(v, { ...draft, cards: draft.cards.filter((c) => c !== i) }), with: forecast(v, draft) };
  const rest = { ...draft, disengage: false };
  return { base: forecast(v, rest), with: forecast(v, rest, { mine: [spot.card!] }) };
}

/** Your draft with an ability in it, as its button leaves it: Thrust or Brace takes a disengage back out; a disengage drops the rest. */
export function withAbility(draft: Commit, a: Exclude<Ability, 'redraw'>): Commit {
  if (a === 'disengage') return { ...EMPTY_COMMIT, disengage: true };
  const rest = { ...draft, disengage: false };
  return a === 'brace' ? { ...rest, brace: true } : { ...rest, thrust: a === 'in' ? 1 : -1 };
}

/** Your draft with the ability out of it, and no disengage: what the ability changes is the rest of it against `withAbility`. */
export function withoutAbility(draft: Commit, a: Exclude<Ability, 'redraw'>): Commit {
  const rest = { ...draft, disengage: false };
  if (a === 'brace') return { ...rest, brace: false };
  return a === 'disengage' ? rest : { ...rest, thrust: 0 };
}

/**
 * The forecast without the ability and with it, for its projection. A Redraw happens at once, outside
 * the round's resolution, so it changes nothing the forecast plays: both are your draft's.
 */
export function abilityPlay(v: PlayerView, a: Ability, draft: Commit): Play {
  if (a === 'redraw') {
    const f = forecast(v, draft);
    return { base: f, with: f };
  }
  return { base: forecast(v, withoutAbility(draft, a)), with: forecast(v, withAbility(draft, a)) };
}

/**
 * The shots landing on you that a move dodges in the forecast `from` and that land in `to`: a move that
 * cancels yours, or a range held where your move would change it. By their place in PlayerView.incoming.
 * A shot escaped by a disengage doesn't land, so it isn't one.
 */
export function lostDodges(from: Forecast, to: Forecast): number[] {
  return from.incoming.flatMap((l, i) => (l?.stop === 'move' && to.incoming[i]?.stop === null ? [i] : []));
}

/** The panels your sensors hide now that the card shows next round and the rest of your draft doesn't: their level reached with it and not without. */
export function revealedBy<T extends { level: number }>(hidden: readonly T[], play: Play): T[] {
  return hidden.filter((h) => h.level <= play.with.reveal && h.level > play.base.reveal);
}

/** The energy an ability costs: a Redraw's price, or the ability alone as a commit (a Web makes Thrust dearer). */
export function abilityCost(v: PlayerView, a: Ability): number {
  return a === 'redraw' ? v.me.redraw.cost : commitCost(v.me.hand, withAbility(EMPTY_COMMIT, a), v.me.tackle);
}
