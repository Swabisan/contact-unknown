/**
 * A deck as a list: one line a card, its glyph and "2 × Railgun" in its kind's color. The loot
 * screen lists your deck under the cards on offer, the stash step picks from it, and the
 * destroyed screen shows your next run's. A card drawn in full is slice 04's panel (cardPanel.ts).
 */
import type * as Phaser from 'phaser';
import { TEXT } from '../data/text';
import { CARDS, CARD_ORDER, type CardId } from '../data/tuning';
import { counters } from '../rules/cards';
import { fill } from '../rules/words';
import { counterIcon, kindIcon, tackleIcon } from './icons';
import { hex, P } from './palette';
import { addGraphics, addText } from './ui';

type Container = Phaser.GameObjects.Container;

/** A weapon card's kind color, or null for any other card. */
export function kindColor(id: CardId): string | null {
  const kind = CARDS[id].kind;
  return kind ? P.kind[kind] : null;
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
    const text = `${fill(TEXT.count, { count, card: CARDS[id].name })}${marked && o.markNote ? `  ${o.markNote}` : ''}`;
    addText(scene, into, cx + 15, cy, text, 13, marked ? P.bright : (kindColor(id) ?? P.text)).setOrigin(0, 0.5);
  });
}
