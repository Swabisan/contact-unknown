/**
 * A card on the fight screen, at each size it is drawn: in full on a card's face (your hand, the
 * face-off), in small in their hand once your sensors show it, and as a line of their deck list.
 * Each draws into the container it is given. The detail panel (cardPanel.ts) is a card in full
 * with its words.
 */
import type * as Phaser from 'phaser';
import { TEXT } from '../data/text';
import { CARDS, type CardDef, type CardId, type RangeIndex } from '../data/tuning';
import { RANGES } from '../rules/bands';
import { bestRange, counters, damageAt, firesAt, flightOf, launchDamage, rangesOf } from '../rules/cards';
import { cardText } from '../rules/describe';
import type { Why } from '../rules/forecast';
import { cardGlyph, kindColor } from './cardList';
import { CARD_TEXT } from './handLayout';
import { bandBox, bandIcon, counterIcon, kindIcon, tackleIcon, timeBadge } from './icons';
import { hex, mix, P } from './palette';
import { addGraphics, addRect, addText, energyPips } from './ui';

type Container = Phaser.GameObjects.Container;

/**
 * How a card's face is drawn. `picked`: in your commit; `dim`: you can't play it now; `key`: the
 * number key that picks it. `range`: the band it would fire from, boxed; `why`: your draft or a
 * Tractor pull moves the ships there (Forecast.why). `lock`: your draft's Target Lock, in a weapon's
 * damage. Where either changes the number in the box from the here-and-now, the box is the one
 * mark: dashed. `side`: in the face-off, the color of the side that played it, which edges it.
 */
export interface FaceLook {
  picked: boolean;
  dim: boolean;
  key: string;
  range: RangeIndex;
  lock?: number;
  why?: Why | null;
  side?: string;
}

/** Whether a card works at a band: every weapon does, Tackle only where it reaches, other cards anywhere. */
const reaches = (c: CardDef, r: RangeIndex) => rangesOf(c).length === 0 || firesAt(c, r);

/** A card's face, `w` × `h` with its top left at (x, y). */
export function drawCardFace(scene: Phaser.Scene, into: Container, id: CardId, x: number, y: number, w: number, h: number, o: FaceLook) {
  const text = (tx: number, ty: number, s: string, size: number, color: string, wrap?: number) => addText(scene, into, tx, ty, s, size, color, wrap);
  const c = CARDS[id];
  // A weapon wears its kind's color: a stripe along the top, its kind line and its damage where it hits hardest.
  const kind = kindColor(id);
  const ink = (color: string) => (o.dim ? P.off : color);
  const fill = o.picked ? mix(P.card, P.you, 0.18) : hex(P.card);
  // In the face-off (`side`), each side's cards are edged in its color.
  const edge = o.side ? hex(o.side) : o.picked ? hex(P.you) : kind ? mix(P.card, kind, 0.55) : hex(P.cardEdge);
  addRect(scene, into, x, y, w, h, fill, edge, o.picked || o.side ? 2 : 1);
  if (kind) addRect(scene, into, x + 1, y + 1, w - 2, 3, o.dim ? mix(P.card, kind, 0.35) : hex(kind));
  if (o.key) text(x + 8, y + 6, o.key, 12, P.dim);
  if (o.picked) text(x + 22, y + 6, TEXT.fight.inCommit, 12, P.you);
  if (c.cost > 0) energyPips(addGraphics(scene, into), x + w - 8 - (c.cost * 15 - 5), y + 8, Array(c.cost).fill('full'), 5, ink(o.side ?? P.you));
  else text(x + w - 20, y + 5, '0', 12, P.dim);
  text(x + 8, y + 22, c.name, 15, ink(P.bright), w - 16);

  // The type line: a weapon's kind and when its shot lands if fired at this band; any other card's type, with the
  // kind of shot it stops (the same icons a shot in flight wears).
  const g = addGraphics(scene, into);
  const lineY = y + 52;
  const right = x + w - 16;
  if (c.kind) {
    kindIcon(g, c.kind, x + 14, lineY, 13, hex(ink(kind!)));
    text(x + 25, lineY - 8, TEXT.kinds[c.kind].toUpperCase(), 12, ink(kind!));
    timeBadge(scene, into, right, lineY, flightOf(c, o.range), ink(kind!));
  } else {
    const tackle = c.type === 'tackle';
    if (tackle) tackleIcon(g, x + 14, lineY, 13, hex(ink(P.text)));
    text(tackle ? x + 25 : x + 8, lineY - 8, TEXT.types[c.type].toUpperCase(), 12, ink(P.dim));
    const stops = counters(c);
    if (stops) {
      counterIcon(g, stops, right - 8, lineY, 14, hex(ink(P.you)));
      kindIcon(g, stops, right + 7, lineY, 10, hex(ink(P.kind[stops])), 1, true);
    }
    // Tackle's reach: the caps of the bands it fires at, lit; the band it would fire from boxed.
    if (tackle) {
      for (const r of RANGES) {
        const cx = right - 32 + r * 16;
        bandIcon(g, r, cx, lineY, 12, hex(firesAt(c, r) ? ink(P.text) : P.off));
        if (r === o.range) bandBox(g, cx - 8, lineY - 8, 16, 16, hex(ink(P.bright)), { dashed: !!o.why, width: 1, radius: 3 });
      }
    }
  }

  // A weapon's card is its band row; any other card keeps its text, in the room below the type line.
  if (c.type === 'weapon') bandRow(scene, into, c, x + 6, y + 72, w - 12, 48, o);
  else text(x + 8, y + CARD_TEXT.top, cardText(c), CARD_TEXT.size, ink(P.text), CARD_TEXT.wrap);
}

/**
 * A weapon's damage at each band, Long to Close, under each band's key cap: the band where it
 * hits hardest large, in its kind's color. The band it would fire from is boxed (bandBox).
 */
function bandRow(scene: Phaser.Scene, into: Container, c: CardDef, x: number, top: number, w: number, h: number, o: FaceLook) {
  const g = addGraphics(scene, into);
  const cw = w / 3;
  const best = bestRange(c);
  const ink = (color: string) => (o.dim ? P.off : color);
  for (const r of RANGES) {
    const cx = x + cw * (r + 0.5);
    const here = r === o.range;
    if (here) bandBox(g, x + cw * r + 2, top, cw - 4, h, hex(ink(P.bright)), { dashed: !!o.why || (o.lock ?? 0) > 0 });
    bandIcon(g, r, cx, top + 11, 16, hex(ink(here ? P.bright : P.dim)));
    const big = r === best;
    const t = addText(scene, into, cx, top + h - 14, String(launchDamage(c, r, o.lock ?? 0)), big ? 19 : 14, ink(big ? P.kind[c.kind!] : P.text));
    t.setOrigin(0.5, 0.5);
  }
}

/**
 * One card of their hand, shown once your sensors reach it: framed in intel pink, striped in its
 * kind's color, with the glyphs of their deck list: a weapon's damage at the band it would fire
 * from (`moved`: your draft or a Tractor pull moves it there) and when it lands, or any other card's type.
 */
export function drawMiniCard(scene: Phaser.Scene, into: Container, id: CardId, x: number, y: number, w: number, h: number, range: RangeIndex, moved: boolean) {
  const c = CARDS[id];
  const kind = kindColor(id);
  addRect(scene, into, x, y, w, h, hex(P.card), mix(P.card, P.intel, 0.6));
  if (kind) addRect(scene, into, x + 1, y + 1, w - 2, 2, hex(kind));
  addText(scene, into, x + 5, y + 4, c.name, 12, P.bright, w - 10);
  const cy = y + h - 11;
  const glyph = cardGlyph(addGraphics(scene, into), id, x + 10, cy, P.enemy);
  if (c.type === 'weapon') {
    bandPair(scene, into, c, range, x + 19, cy, moved);
    timeBadge(scene, into, x + w - 11, cy, flightOf(c, range), kind!);
  } else {
    addText(scene, into, glyph ? x + 19 : x + 5, cy, TEXT.types[c.type].toUpperCase(), 12, reaches(c, range) ? P.dim : P.off).setOrigin(0, 0.5);
  }
}

/**
 * One line of their deck list: the card's glyph and `text` (its name and count), and for a weapon
 * its damage at the band it would fire from (`moved`: your draft or a Tractor pull moves it there)
 * and when it lands. A Tackle card that can't reach that band is dimmed.
 */
export function drawDeckLine(scene: Phaser.Scene, into: Container, id: CardId, text: string, x: number, cy: number, w: number, range: RangeIndex, moved: boolean) {
  const c = CARDS[id];
  cardGlyph(addGraphics(scene, into), id, x + 5, cy, P.enemy);
  addText(scene, into, x + 14, cy, text, 12, reaches(c, range) ? (kindColor(id) ?? P.text) : P.dim).setOrigin(0, 0.5);
  if (c.type === 'weapon') {
    bandPair(scene, into, c, range, x + w - 46, cy, moved);
    timeBadge(scene, into, x + w - 6, cy, flightOf(c, range), P.kind[c.kind!]);
  }
}

/**
 * A band's key cap and a card's damage there, as on the hand card's band row: the number in the
 * card's kind color at the band where it hits hardest. `moved`: the band isn't the one the ships are
 * in, since your draft or a Tractor pull moves them there, so the pair wears the one mark, a dashed box.
 */
function bandPair(scene: Phaser.Scene, into: Container, c: CardDef, r: RangeIndex, x: number, cy: number, moved: boolean) {
  const size = 12;
  const g = addGraphics(scene, into);
  bandIcon(g, r, x + size / 2, cy, size, hex(moved ? P.bright : P.dim));
  const best = r === bestRange(c);
  const t = addText(scene, into, x + size + 3, cy, String(damageAt(c, r)), 12, best ? P.kind[c.kind!] : P.text);
  t.setOrigin(0, 0.5);
  const w = size + 3 + t.width;
  if (moved) bandBox(g, x - 3, cy - size / 2 - 2, w + 6, size + 4, hex(P.bright), { dashed: true, width: 1, radius: 3 }); // clear of the next line's
}
