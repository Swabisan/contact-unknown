/**
 * A card's details as a panel (slice 04): its name and cost, its type, its full text from
 * cardText, and in words what its icons say. A weapon shows its damage at each band, when its shot
 * lands and what stops it; any other card shows each of its effects beside the action language's
 * glyph (effectIcon), the glyph its projection wears on the viewport. Every number comes from the
 * card's stats. The encounter screen docks it in the log column; any screen can draw one.
 */
import * as Phaser from 'phaser';
import { TEXT } from '../data/text';
import { CARDS, type CardId, type RangeIndex } from '../data/tuning';
import { bestRange, cardEffects, counterCard, counters, firesAt, flightByBand, flightOf, launchDamage } from '../rules/cards';
import { cardText, effectLabel, landsText, reachText, stillText, stopText } from '../rules/describe';
import type { Why } from '../rules/forecast';
import { capital, fill } from '../rules/words';
import { FONT, bandBox, bandIcon, counterIcon, effectIcon, kindIcon, tackleIcon, timeBadge } from './icons';
import { hex, mix, P } from './palette';

export interface CardPanel {
  card: CardId;
  x: number;
  y: number;
  w: number;
  /** A line above the name, such as YOUR CARD, in `tone`. */
  header: string;
  /** Whose card it is: the header, the frame and the cost pips take this color. */
  tone: string;
  /** The band the card would fire from, boxed in a weapon's or Tackle card's band row; null boxes none. */
  range: RangeIndex | null;
  /** Why `range` isn't the band the ships are in (Forecast.why): its box is dashed, and a row says what it rests on. */
  why?: Why | null;
  /** What the Target Locks in your draft add to a weapon's damage, at every band: its box is dashed, and a row says so. */
  lock?: number;
  /** At least this tall, so panels side by side line up (cardPanelHeight measures each). */
  minH?: number;
}

const PAD = 12;
const BANDS: RangeIndex[] = [0, 1, 2];

/** Draw the panel into `into`, its top left at (x, y). Returns its height. */
export function drawCardPanel(scene: Phaser.Scene, into: Phaser.GameObjects.Container, o: CardPanel): number {
  const c = CARDS[o.card];
  const kind = c.kind ? P.kind[c.kind] : null;
  const left = o.x + PAD;
  const inner = o.w - PAD * 2;
  const g = scene.add.graphics();
  const text = (x: number, y: number, s: string, size: number, color: string, wrap?: number) => {
    const t = scene.add.text(x, y, s, { fontFamily: FONT, fontSize: `${size}px`, color, ...(wrap ? { wordWrap: { width: wrap } } : {}) });
    into.add(t);
    return t;
  };
  /** A row led by a glyph drawn at (left + 8, its middle), with words after it. Returns its height. */
  const row = (y: number, glyph: (cx: number, cy: number) => void, words: string, color = P.text) => {
    const t = text(left + 24, y, words, 13, color, inner - 24);
    glyph(left + 8, y + 8);
    return Math.max(18, t.height);
  };

  let y = o.y + PAD;
  text(left, y, o.header, 12, o.tone);
  y += 18;

  // The name, with the cost in pips at the right.
  const pipW = c.cost * 13;
  const name = text(left, y, c.name, 17, P.bright, inner - pipW - 8);
  for (let i = 0; i < c.cost; i++) {
    g.fillStyle(hex(o.tone));
    g.fillCircle(o.x + o.w - PAD - 5 - i * 13, y + 10, 5);
  }
  if (c.cost === 0) text(o.x + o.w - PAD - 8, y + 2, '0', 13, P.dim);
  y += name.height + 6;

  // The type line: a weapon's kind and type, or the card's type with its glyph.
  const stops = counters(c);
  const typeWords = c.kind ? fill(TEXT.details.weapon, { kind: TEXT.kinds[c.kind].toUpperCase() }) : TEXT.types[c.type].toUpperCase();
  y += row(
    y,
    (cx, cy) => {
      if (c.kind) kindIcon(g, c.kind, cx, cy, 13, hex(kind!));
      else if (c.type === 'tackle') tackleIcon(g, cx, cy, 13, hex(P.text));
      else if (stops) counterIcon(g, stops, cx, cy, 14, hex(o.tone));
      else effectIcon(g, cardEffects(c)[0], cx, cy, 15, hex(P.dim));
    },
    typeWords,
    kind ?? P.dim,
  );
  y += 6;

  const body = text(left, y, cardText(c), 13, P.text, inner);
  y += body.height + 10;

  // Under the band row: what the boxed band and the damage rest on, while your draft changes them.
  const lock = c.type === 'weapon' ? (o.lock ?? 0) : 0;
  const dashed = !!o.why || lock > 0; // the one mark: the number in the box isn't the here-and-now's
  const draftRows = (at: number) => {
    let h = 0;
    if (o.why && o.range !== null) {
      h += row(at + h, (cx, cy) => bandBox(g, cx - 7, cy - 7, 14, 14, hex(P.bright), { dashed: true, width: 1.2 }), stillText(o.range, o.why)) + 4;
    }
    if (lock > 0) h += row(at + h, (cx, cy) => effectIcon(g, { verb: 'lock', amount: lock }, cx, cy, 14, hex(o.tone)), fill(TEXT.details.lock, { lock, card: CARDS.lock.name })) + 4;
    return h;
  };

  if (c.type === 'weapon') {
    // A kind whose flight differs by band (kinetic) shows each band's beside its damage; any other, one badge.
    const byBand = flightByBand(c);
    const perBand = (r: RangeIndex, cx: number, cy: number) => timeBadge(scene, into, cx + 22, cy, flightOf(c, r), kind!, 7);
    y += bandRow(scene, into, g, o.range, dashed, left, y, inner, (r) => String(launchDamage(c, r, lock)), (r) => (r === bestRange(c) ? kind! : P.text), (r) => r === bestRange(c), byBand ? perBand : undefined) + 8;
    y += draftRows(y);
    y += row(
      y,
      (cx, cy) => {
        if (!byBand) timeBadge(scene, into, cx, cy, flightOf(c, bestRange(c)), kind!);
      },
      landsText(c),
    ) + 6;
    // The icon a shot in flight wears for the card that stops it; none when only shields do.
    y += row(y, (cx, cy) => counterCard(c.kind!) && counterIcon(g, c.kind!, cx, cy, 14, hex(P.text)), stopText(c));
  } else {
    if (c.type === 'tackle') {
      y += bandRow(scene, into, g, o.range, dashed, left, y, inner, (r) => (firesAt(c, r) ? TEXT.details.fires : TEXT.details.noFire), (r) => (firesAt(c, r) ? P.text : P.off), () => false) + 4;
      y += draftRows(y);
      y += row(y, (cx, cy) => tackleIcon(g, cx, cy, 13, hex(P.text)), reachText(c)) + 6;
    }
    for (const e of cardEffects(c)) {
      y += row(y, (cx, cy) => effectIcon(g, e, cx, cy, 15, hex(o.tone)), capital(effectLabel(e))) + 4;
    }
  }
  y += PAD - 4;

  const h = Math.max(y - o.y, o.minH ?? 0);
  const frame = scene.add.rectangle(o.x, o.y, o.w, h, hex(P.overlay), 0.97).setOrigin(0, 0);
  frame.setStrokeStyle(1.5, mix(P.overlay, o.tone, 0.8));
  if (kind) {
    const stripe = scene.add.rectangle(o.x + 1, o.y + 1, o.w - 2, 3, hex(kind)).setOrigin(0, 0);
    into.add(stripe);
    into.sendToBack(stripe);
  }
  into.add(g);
  into.add(frame);
  into.sendToBack(frame);
  return h;
}

/** How tall card `card`'s panel comes out at width `w`, measured by drawing it and taking it away. */
export function cardPanelHeight(scene: Phaser.Scene, card: CardId, w: number): number {
  const scratch = scene.add.container(0, 0);
  const h = drawCardPanel(scene, scratch, { card, x: 0, y: 0, w, header: ' ', tone: P.dim, range: null });
  scratch.destroy(true);
  return h;
}

/**
 * Three cells, Long to Close, each a band's key cap over a value; the band the card fires from
 * (`range`) boxed, dashed when the draft changes it. `big`: the value drawn large (a weapon's best band).
 * Returns its height.
 */
function bandRow(
  scene: Phaser.Scene,
  into: Phaser.GameObjects.Container,
  g: Phaser.GameObjects.Graphics,
  range: RangeIndex | null,
  dashed: boolean,
  x: number,
  top: number,
  w: number,
  value: (r: RangeIndex) => string,
  color: (r: RangeIndex) => string,
  big: (r: RangeIndex) => boolean,
  /** Something to draw beside each band's value, centered on (cx, cy) of the value. */
  beside?: (r: RangeIndex, cx: number, cy: number) => void,
): number {
  const h = 46;
  const cw = w / 3;
  for (const r of BANDS) {
    const cx = x + cw * (r + 0.5);
    const here = r === range;
    if (here) bandBox(g, x + cw * r + 3, top, cw - 6, h, hex(P.bright), { dashed });
    bandIcon(g, r, cx, top + 11, 16, hex(here ? P.bright : P.dim));
    const t = scene.add.text(cx, top + h - 13, value(r), { fontFamily: FONT, fontSize: big(r) ? '19px' : '14px', color: color(r) });
    t.setOrigin(0.5, 0.5);
    into.add(t);
    beside?.(r, cx, top + h - 13);
  }
  return h;
}
