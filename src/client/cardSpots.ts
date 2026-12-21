/**
 * The cards on the fight screen that show their details while pointed at or focused, as plain data, and
 * what decides about them: which one shows, where its panel docks, and what the card would do. No
 * Phaser; cardDetails.ts draws them.
 */
import { TEXT } from '../data/text';
import type { CardId } from '../data/tuning';
import { forecast } from '../rules/forecast';
import type { Commit, PlayerView, Side } from '../rules/types';
import { DETAILS, LOG } from './fightLayout';
import { contains, type Point, type Rect } from './geometry';
import { P } from './palette';
import type { Play } from './projection';

/**
 * A card on screen whose details show while it is pointed at or focused. `owner` is the ship that holds
 * it, if known; a null `card` is something drawn over the screen, hiding the cards under it.
 */
export interface Spot extends Rect {
  id: string;
  card: CardId | null;
  owner: Side | null;
  /** Whether its effect is projected on the viewport: not from the inspector, which covers it. */
  project: boolean;
}

/** Whichever moved last picks the card whose details show; null: a commit or redraw hid them until one moves. */
export type DetailMode = 'hover' | 'focus' | null;

/** A panel behind sensor static, and the reveal level that shows it. */
export type Hidden = Rect & { level: number };

/** The ids of your hand's spots: `card:` and the card's index in your hand. */
const HAND_ID = 'card:';

/** Whether a spot is a card in your hand. */
export const inHand = (id: string) => id.startsWith(HAND_ID);

/** The hand index a spot's id names, or -1 for a spot outside your hand. */
export const handIndex = (id: string) => (inHand(id) ? Number(id.slice(HAND_ID.length)) : -1);

/** The topmost spot under `p`, if it shows a card: something drawn over the cards hides theirs. */
export function spotAt(spots: readonly Spot[], p: Point): Spot | null {
  for (let i = spots.length - 1; i >= 0; i--) {
    const s = spots[i];
    if (contains(s, p)) return s.card ? s : null;
  }
  return null;
}

/**
 * What picks the card whose details show: a tutorial step's `pinned` card, wherever the pointer is; else
 * the `mode`, with the spot keyboard focus is on (`focused`, null unless it moved by key) or the pointer
 * (null while it is off the screen).
 */
export interface Picking {
  pinned: CardId | null;
  mode: DetailMode;
  focused: string | null;
  pointer: Point | null;
}

/** The spot whose details show, or null for none. */
export function shownSpot(spots: readonly Spot[], { pinned, mode, focused, pointer }: Picking): Spot | null {
  if (pinned) return spots.find((s) => s.card === pinned && inHand(s.id)) ?? null;
  if (mode === 'focus') return focused === null ? null : (spots.find((s) => s.card && s.id === focused) ?? null);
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

/** The forecast without the card and with it, for its projection: yours added to your `draft`, or taken out if picked; theirs played alone against it. */
export function cardPlay(v: PlayerView, spot: Spot, draft: Commit, mine: boolean): Play {
  const i = handIndex(spot.id);
  if (mine && draft.cards.includes(i)) return { base: forecast(v, { ...draft, cards: draft.cards.filter((c) => c !== i) }), with: forecast(v, draft) };
  return { base: forecast(v, draft), with: forecast(v, draft, mine ? { mine: [spot.card!] } : { theirs: [spot.card!] }) };
}
