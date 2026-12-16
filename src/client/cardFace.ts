/**
 * A card drawn in full: its frame, cost and name, its kind or type, a weapon's damage at each
 * band (or a Tackle card's reach), and its whole text with the details a new player needs
 * (cardDetails). The loot and stash pickers show every card this way, and so does the title's
 * stash. The hand cards in EncounterScene are the short version: slice 04's card details can
 * reuse this.
 *
 * It draws into any container, so any scene can use it.
 */
import type * as Phaser from 'phaser';
import { CARDS, CARD_ORDER, type CardId, type RangeIndex } from '../data/tuning';
import { bestRange, counters, damageAt, firesAt, flightOf } from '../rules/cards';
import { bandIcon, counterIcon, kindIcon, tackleIcon, timeBadge } from './icons';
import { hex, mix, P } from './palette';
import { cardDetails } from './screenText';
import { addGraphics, addRect, addText, costPips } from './ui';

type Container = Phaser.GameObjects.Container;

/** Below this height a weapon's card leaves out its band row: its text still says where it hits hardest. */
const BAND_ROW_FROM = 196;

export interface FaceOptions {
  /** Picked: framed and tinted in your color, with `tag` beside its key. */
  selected?: boolean;
  /** The key that picks it, top left. */
  key?: string;
  tag?: string;
  /** A line along the bottom, such as how many copies there are. */
  note?: string;
  /** Your side's color, for the icon of a shot a card stops: P.you for your cards, P.enemy for theirs. */
  side?: string;
}

/** A weapon card's kind color, or null for any other card. */
export function kindColor(id: CardId): string | null {
  const kind = CARDS[id].kind;
  return kind ? P.kind[kind] : null;
}

/**
 * Draw card `id` in full in the box (x, y, w, h). Returns its frame, to make clickable.
 * Needs about 180 × 160; at 196 high or more a weapon also shows its damage at each band.
 */
export function cardFace(scene: Phaser.Scene, into: Container, id: CardId, x: number, y: number, w: number, h: number, o: FaceOptions = {}) {
  const c = CARDS[id];
  const kind = kindColor(id);
  const side = o.side ?? P.you;
  const fill = o.selected ? mix(P.card, P.you, 0.18) : hex(P.card);
  const edge = o.selected ? hex(P.you) : kind ? mix(P.card, kind, 0.55) : hex(P.cardEdge);
  const frame = addRect(scene, into, x, y, w, h, fill, edge, o.selected ? 2 : 1);
  if (kind) addRect(scene, into, x + 1, y + 1, w - 2, 3, hex(kind));
  const g = addGraphics(scene, into);

  if (o.key) addText(scene, into, x + 8, y + 7, o.key, 12, P.dim);
  if (o.selected && o.tag) addText(scene, into, x + (o.key ? 22 : 8), y + 7, o.tag, 12, P.you);
  if (c.cost > 0) costPips(g, x + w - 8 - (c.cost * 15 - 5), y + 9, c.cost, 5, P.you);
  else addText(scene, into, x + w - 20, y + 6, '0', 12, P.dim);
  const name = addText(scene, into, x + 8, y + 24, c.name, 15, P.bright, w - 16);

  // The type line: a weapon's kind and when its shot lands; any other card's type, with the
  // kind of shot it stops, or a Tackle card's reach.
  const lineY = name.y + name.height + 14;
  const right = x + w - 16;
  if (c.kind) {
    kindIcon(g, c.kind, x + 14, lineY, 13, hex(kind!));
    addText(scene, into, x + 25, lineY - 8, c.kind.toUpperCase(), 12, kind!);
    timeBadge(scene, into, right, lineY, flightOf(c), kind!);
  } else {
    const tackle = c.type === 'tackle';
    if (tackle) tackleIcon(g, x + 14, lineY, 13, hex(P.text));
    addText(scene, into, tackle ? x + 25 : x + 8, lineY - 8, c.type.toUpperCase(), 12, P.dim);
    const stops = counters(c);
    if (stops) {
      counterIcon(g, stops, right - 8, lineY, 14, hex(side));
      kindIcon(g, stops, right + 7, lineY, 10, hex(P.kind[stops]), 1, true);
    }
    if (tackle) {
      for (const r of [0, 1, 2] as RangeIndex[]) bandIcon(g, r, right - 32 + r * 16, lineY, 12, hex(firesAt(c, r) ? P.text : P.off));
    }
  }

  // A weapon's damage under each band's key cap, the band where it hits hardest large.
  let textY = lineY + 14;
  if (c.type === 'weapon' && h >= BAND_ROW_FROM) {
    const cw = (w - 12) / 3;
    const best = bestRange(c);
    for (const r of [0, 1, 2] as RangeIndex[]) {
      const cx = x + 6 + cw * (r + 0.5);
      bandIcon(g, r, cx, textY + 8, 14, hex(P.dim));
      const big = r === best;
      addText(scene, into, cx, textY + 28, String(damageAt(c, r)), big ? 18 : 13, big ? P.kind[c.kind!] : P.text).setOrigin(0.5, 0.5);
    }
    textY += 44;
  }

  addText(scene, into, x + 8, textY, cardDetails(c), 12, P.text, w - 16);
  if (o.note) addText(scene, into, x + 8, y + h - 19, o.note, 12, P.dim, w - 16);
  return frame;
}

/** How many of each card, in card order. */
export function countById(cards: readonly CardId[]): { id: CardId; count: number }[] {
  const counts = new Map<CardId, number>();
  for (const id of cards) counts.set(id, (counts.get(id) ?? 0) + 1);
  return CARD_ORDER.filter((id) => counts.has(id)).map((id) => ({ id, count: counts.get(id)! }));
}

/**
 * The glyph a card wears before its name in a list: its kind's icon for a weapon, the link for
 * Tackle, the icon of what it stops for Point Defense and Evasive Roll. Returns whether it drew one.
 */
export function cardGlyph(g: Phaser.GameObjects.Graphics, id: CardId, x: number, cy: number, side: string = P.you): boolean {
  const c = CARDS[id];
  const stops = counters(c);
  if (c.kind) kindIcon(g, c.kind, x, cy, 10, hex(P.kind[c.kind]));
  else if (c.type === 'tackle') tackleIcon(g, x, cy, 12, hex(P.text));
  else if (stops) counterIcon(g, stops, x, cy, 12, hex(side));
  else return false;
  return true;
}

/**
 * A deck as a list, one line a card: its glyph, "2 × Railgun" in its kind's color, flowing down
 * columns of `rows` lines across `w` (each column at most `colW` wide). `mark` is drawn bright,
 * with `markNote` after it.
 */
export function deckList(
  scene: Phaser.Scene,
  into: Container,
  cards: readonly CardId[],
  x: number,
  y: number,
  o: { w: number; colW: number; rows: number; rowH?: number; mark?: CardId | null; markNote?: string },
) {
  const g = addGraphics(scene, into);
  const rowH = o.rowH ?? 20;
  const counts = countById(cards);
  const colW = Math.min(o.colW, o.w / Math.max(1, Math.ceil(counts.length / o.rows)));
  counts.forEach(({ id, count }, i) => {
    const cx = x + Math.floor(i / o.rows) * colW;
    const cy = y + (i % o.rows) * rowH + rowH / 2;
    cardGlyph(g, id, cx + 5, cy);
    const marked = id === o.mark;
    const text = `${count} × ${CARDS[id].name}${marked && o.markNote ? `  ${o.markNote}` : ''}`;
    addText(scene, into, cx + 15, cy, text, 13, marked ? P.bright : (kindColor(id) ?? P.text)).setOrigin(0, 0.5);
  });
}
