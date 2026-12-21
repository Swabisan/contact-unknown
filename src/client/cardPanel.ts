/**
 * A card's details as a panel: name, cost, type, full text, and in words what its icons say, all from its
 * stats. An ability's, the same way: name, cost, what it does, and its verbs.
 */
import * as Phaser from 'phaser';
import { TEXT } from '../data/text';
import { CARDS, TUNING, type CardId, type RangeIndex } from '../data/tuning';
import { abilityEffects, bestRange, cardEffects, counterCard, counters, firesAt, flightByBand, flightOf, launchDamage, type Ability, type CardEffect } from '../rules/cards';
import { cardText, effectLabel, landsText, reachText, stillText, stopText } from '../rules/describe';
import type { Why } from '../rules/forecast';
import { capital, fill } from '../rules/words';
import { FONT, bandBox, bandIcon, counterIcon, effectIcon, kindIcon, tackleIcon, timeBadge } from './icons';
import { hex, mix, P } from './palette';
import { abilityAbout } from './screenText';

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
  /** Why `range` isn't the band the ships are in, which dashes its box and adds a row saying why. */
  why?: Why | null;
  /** What your draft's Target Locks add to a weapon's damage, which dashes its box and adds a row saying so. */
  lock?: number;
  /** At least this tall, so panels side by side line up (cardPanelHeight measures each). */
  minH?: number;
}

const PAD = 12;
const BANDS: RangeIndex[] = [0, 1, 2];

/** An ability's details as a panel, your own always. */
export interface AbilityPanel {
  ability: Ability;
  x: number;
  y: number;
  w: number;
  /** The energy it costs now. */
  cost: number;
  /** The band the ships are in, boxed in Disengage's tolls. */
  range: RangeIndex;
}

/** The part of a panel every kind shares, its top left at (x, y) and `w` wide. */
interface Frame {
  x: number;
  y: number;
  w: number;
  header: string;
  tone: string;
}

/** What a panel draws with: words, rows led by a glyph, and its graphics. */
interface Pen {
  g: Phaser.GameObjects.Graphics;
  left: number;
  inner: number;
  text(x: number, y: number, s: string, size: number, color: string, wrap?: number): Phaser.GameObjects.Text;
  /** A row led by a glyph drawn at (left + 8, its middle), with words after it. Returns its height. */
  row(y: number, glyph: (cx: number, cy: number) => void, words: string, color?: string): number;
}

function pen(scene: Phaser.Scene, into: Phaser.GameObjects.Container, o: Frame): Pen {
  const left = o.x + PAD;
  const inner = o.w - PAD * 2;
  const g = scene.add.graphics();
  const text = (x: number, y: number, s: string, size: number, color: string, wrap?: number) => {
    const t = scene.add.text(x, y, s, { fontFamily: FONT, fontSize: `${size}px`, color, ...(wrap ? { wordWrap: { width: wrap } } : {}) });
    into.add(t);
    return t;
  };
  const row = (y: number, glyph: (cx: number, cy: number) => void, words: string, color = P.text) => {
    const t = text(left + 24, y, words, 13, color, inner - 24);
    glyph(left + 8, y + 8);
    return Math.max(18, t.height);
  };
  return { g, left, inner, text, row };
}

/** The header, then the name with the cost in pips at the right. Returns where what follows starts. */
function nameRow(p: Pen, o: Frame, name: string, cost: number): number {
  let y = o.y + PAD;
  p.text(p.left, y, o.header, 12, o.tone);
  y += 18;
  const pipW = cost * 13;
  const t = p.text(p.left, y, name, 17, P.bright, p.inner - pipW - 8);
  for (let i = 0; i < cost; i++) {
    p.g.fillStyle(hex(o.tone));
    p.g.fillCircle(o.x + o.w - PAD - 5 - i * 13, y + 10, 5);
  }
  if (cost === 0) p.text(o.x + o.w - PAD - 8, y + 2, '0', 13, P.dim);
  return y + t.height + 6;
}

/** The panel's frame behind what was drawn down to `y`, at least `minH` tall, with a stripe across its top in `stripe`. Returns its height. */
function frame(scene: Phaser.Scene, into: Phaser.GameObjects.Container, p: Pen, o: Frame, y: number, stripe: string | null, minH = 0): number {
  const h = Math.max(y + PAD - 4 - o.y, minH);
  const box = scene.add.rectangle(o.x, o.y, o.w, h, hex(P.overlay), 0.97).setOrigin(0, 0);
  box.setStrokeStyle(1.5, mix(P.overlay, o.tone, 0.8));
  if (stripe) {
    const s = scene.add.rectangle(o.x + 1, o.y + 1, o.w - 2, 3, hex(stripe)).setOrigin(0, 0);
    into.add(s);
    into.sendToBack(s);
  }
  into.add(p.g);
  into.add(box);
  into.sendToBack(box);
  return h;
}

/** Rows for each of an action's verbs: its glyph, and its words. Returns their height. */
function verbRows(p: Pen, effects: readonly CardEffect[], y: number, tone: string): number {
  let h = 0;
  for (const e of effects) h += p.row(y + h, (cx, cy) => effectIcon(p.g, e, cx, cy, 15, hex(tone)), capital(effectLabel(e))) + 4;
  return h;
}

/** Draw the panel into `into`, its top left at (x, y). Returns its height. */
export function drawCardPanel(scene: Phaser.Scene, into: Phaser.GameObjects.Container, o: CardPanel): number {
  const c = CARDS[o.card];
  const kind = c.kind ? P.kind[c.kind] : null;
  const p = pen(scene, into, o);
  const { g, left, inner, text, row } = p;
  let y = nameRow(p, o, c.name, c.cost);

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
  const dashed = !!o.why || lock > 0; // the number in the box isn't the here-and-now's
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
    y += verbRows(p, cardEffects(c), y, o.tone);
  }
  return frame(scene, into, p, o, y, kind, o.minH);
}

/** Draw an ability's panel into `into`, its top left at (x, y): its name and cost, what it does, Disengage's tolls, and its verbs. Returns its height. */
export function drawAbilityPanel(scene: Phaser.Scene, into: Phaser.GameObjects.Container, o: AbilityPanel): number {
  const f = { ...o, header: TEXT.details.yourAbility, tone: P.you };
  const p = pen(scene, into, f);
  let y = nameRow(p, f, TEXT.abilities.names[o.ability], o.cost);
  const body = p.text(p.left, y, abilityAbout(o.ability), 13, P.text, p.inner);
  y += body.height + 10;
  if (o.ability === 'disengage') {
    // The hull it costs at each band, where it is allowed.
    const allowed = (r: RangeIndex) => r <= TUNING.disengage.closest;
    const toll = (r: RangeIndex) => (allowed(r) ? fill(TEXT.fight.toll, { toll: TUNING.disengage.toll[r] }) : TEXT.details.noFire);
    y += bandRow(scene, into, p.g, o.range, false, p.left, y, p.inner, toll, (r) => (allowed(r) ? P.text : P.off), () => false) + 8;
  }
  y += verbRows(p, abilityEffects(o.ability), y, f.tone);
  return frame(scene, into, p, f, y, null);
}

/** How tall card `card`'s panel comes out at width `w`, measured by drawing it and taking it away. */
export function cardPanelHeight(scene: Phaser.Scene, card: CardId, w: number): number {
  const scratch = scene.add.container(0, 0);
  const h = drawCardPanel(scene, scratch, { card, x: 0, y: 0, w, header: ' ', tone: P.dim, range: null });
  scratch.destroy(true);
  return h;
}

/** A band's key cap over a value for each band, `range` boxed and `big` drawn large. Returns its height. */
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
