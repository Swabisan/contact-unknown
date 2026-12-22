/**
 * The how-to-play panel: the core principles drawn in the fight's own glyphs, with few words, which come
 * from cheatSheet() in screenText.ts. Every label wraps in its own room, and the rows under it move down.
 */
import type * as Phaser from 'phaser';
import { TEXT } from '../data/text';
import { CARDS, type RangeIndex, type WeaponKind } from '../data/tuning';
import { counterCard } from '../rules/cards';
import { flow } from './geometry';
import { bandBox, bandIcon, counterIcon, effectIcon, FONT, kindIcon, runIcon, tackleIcon, timeBadge } from './icons';
import { drawCardBack, drawShotMark } from './marks';
import { hex, mix, P } from './palette';
import { cheatSheet, type CheatSheet, type KindRow, type ResolveStep } from './screenText';
import { TOUCH } from './touch';
import { addGraphics, addRect, addText } from './ui';

type Container = Phaser.GameObjects.Container;
type Graphics = Phaser.GameObjects.Graphics;

/** The panel's size: the same on the title and over a fight. */
export const CHEAT_SHEET = { w: 760, h: 700 };
const PAD = 20;
/** Between sections, and between rows inside one. */
const GAP = { section: 8, row: 6 };
/** A section's head, and the smallest row. */
const HEAD = 22;
const ROW = 24;
/** The text size: the smallest the screen allows. */
const SIZE = 12;
const TABLE_SIZE = 13;
/** A section beside another: its width, and the column its glyphs take before the words. */
const HALF = { w: 350, glyph: 96 };
/** The turn's strip: each step's width, the arrow, the glyphs' height, the buttons, and the resolve steps' cells. */
const TURN = { draw: 124, commit: 108, reveal: 108, arrow: 18, glyphs: 44, button: 20, buttonGap: 4, caption: 136, step: 97, stepGlyph: 22 };
/** The band table's columns from its left edge: the bands' middles, when a kind lands, what stops it. */
const TABLE = { band: 168, bandGap: 52, lands: 330, landsGap: 40, stop: 456, row: 22 };
/** The sensors row's items: a band's key cap before its words, a scan's glyph before the card's name, the name's gap before its words, and the gap between items. */
const SENSOR_ITEM = { icon: 18, glyph: 20, nameGap: 8, gap: 32 };
const H = TEXT.help;

/** Energy pips: their radius and the gap between them. */
const PIP = { r: 3.5, gap: 4 };
const pipsWidth = (n: number) => n * (2 * PIP.r + PIP.gap) - PIP.gap;

/** Words and shapes, into one container. */
class Pen {
  readonly g: Graphics;

  constructor(
    readonly scene: Phaser.Scene,
    readonly into: Container,
  ) {
    this.g = addGraphics(scene, into);
  }

  text(x: number, y: number, s: string, color: string = P.text, size = SIZE, wrap?: number) {
    return addText(this.scene, this.into, x, y, s, size, color, wrap);
  }

  /** How wide words are, on one line. */
  measure(s: string, size = SIZE): number {
    const t = this.scene.add.text(0, 0, s, { fontFamily: FONT, fontSize: `${size}px` });
    const w = t.width;
    t.destroy();
    return w;
  }

  /** Words whose middle is at height cy. */
  word(x: number, cy: number, s: string, color: string = P.text, size = SIZE) {
    return this.text(x, cy, s, color, size).setOrigin(0, 0.5);
  }

  /** Words wrapped in `w`, each line centered under x. */
  under(x: number, y: number, w: number, s: string, color: string = P.text) {
    return this.text(x, y, s, color, SIZE, w).setAlign('center').setOrigin(0.5, 0);
  }

  /** A section's head, with a rule after it to the section's edge. Returns where its body starts. */
  head(x: number, y: number, w: number, s: string): number {
    const t = this.text(x, y, s, P.bright, 13);
    this.g.lineStyle(1, mix(P.overlay, P.dim, 0.35));
    this.g.lineBetween(x + t.width + 10, y + t.height / 2, x + w, y + t.height / 2);
    return y + HEAD;
  }

  /** A row: a glyph in its first `glyph` pixels and words wrapping in the rest; `strong` adds an accent bar. Returns its bottom. */
  row(x: number, y: number, w: number, glyph: number, draw: (x: number, cy: number) => void, words: string, strong = false): number {
    const t = this.text(x + glyph, y, words, strong ? P.bright : P.text, SIZE, w - glyph);
    const h = Math.max(ROW, t.height + 6);
    t.setY(y + (h - t.height) / 2);
    if (strong) {
      this.g.fillStyle(hex(P.you));
      this.g.fillRect(x, y + 4, 3, h - 8);
    }
    draw(x, y + h / 2);
    return y + h;
  }

  /** A button as the fight draws one, small, its left edge at x and middle at cy. Returns its width. */
  button(x: number, cy: number, s: string, h = TURN.button): number {
    const t = this.word(x + 5, cy, s, P.bright);
    const w = t.width + 10;
    this.g.fillStyle(hex(P.button));
    this.g.fillRect(x, cy - h / 2, w, h);
    this.g.lineStyle(1, hex(P.buttonEdge));
    this.g.strokeRect(x, cy - h / 2, w, h);
    return w;
  }

  /** An arrow pointing right, from x to x + w, at height cy. */
  arrow(x: number, cy: number, w: number) {
    this.g.lineStyle(1.5, hex(P.dim));
    this.g.lineBetween(x, cy, x + w - 3, cy);
    this.g.fillStyle(hex(P.dim));
    this.g.fillTriangle(x + w, cy, x + w - 6, cy - 4, x + w - 6, cy + 4);
  }

  /** A small card face-up, centered on (x, y): edged in its side's color, its kind's icon in the middle. */
  card(x: number, y: number, w: number, h: number, edge: string, kind: WeaponKind) {
    this.g.fillStyle(hex(P.card));
    this.g.fillRect(x - w / 2, y - h / 2, w, h);
    this.g.lineStyle(1.5, hex(edge));
    this.g.strokeRect(x - w / 2, y - h / 2, w, h);
    kindIcon(this.g, kind, x, y, Math.min(w, h) * 0.5, hex(P.kind[kind]));
  }

  /** A card in a fanned hand: its outline turned by `a` radians round a point under it, (px, py). */
  fanned(px: number, py: number, w: number, h: number, a: number) {
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    const at = (dx: number, dy: number) => ({ x: px + dx * cos - dy * sin, y: py + dx * sin + dy * cos });
    const outline = () => {
      this.g.beginPath();
      [at(-w / 2, -h - 8), at(w / 2, -h - 8), at(w / 2, -8), at(-w / 2, -8)].forEach((c, i) => (i ? this.g.lineTo(c.x, c.y) : this.g.moveTo(c.x, c.y)));
      this.g.closePath();
    };
    this.g.fillStyle(hex(P.card));
    outline();
    this.g.fillPath();
    this.g.lineStyle(1.5, hex(P.cardEdge));
    outline();
    this.g.strokePath();
  }

  /** A card's back, centered on (x, y), as the face-off shows one. */
  back(x: number, y: number, w: number, h: number, color: string) {
    const c = this.scene.add.container(x, y);
    this.into.add(c);
    drawCardBack(this.scene, c, w, h, color);
  }

  /** Energy pips from x rightward: `full` of `n` filled in your color, the rest empty. Returns the width. */
  pips(x: number, cy: number, n: number, full: number): number {
    const r = PIP.r;
    for (let i = 0; i < n; i++) {
      const cx = x + r + i * (2 * r + PIP.gap);
      if (i < full) {
        this.g.fillStyle(hex(P.you));
        this.g.fillCircle(cx, cy, r);
      } else {
        this.g.lineStyle(1.5, hex(P.off));
        this.g.strokeCircle(cx, cy, r - 0.5);
      }
    }
    return pipsWidth(n);
  }

  /** A hull bar, part full, its left edge at x. */
  hull(x: number, cy: number, w: number, share: number) {
    this.g.fillStyle(hex(P.barBack));
    this.g.fillRect(x, cy - 4, w, 8);
    this.g.fillStyle(hex(P.you));
    this.g.fillRect(x, cy - 4, w * share, 8);
    this.g.lineStyle(1, hex(P.edge));
    this.g.strokeRect(x, cy - 4, w, 8);
  }
}

/** Draws the sheet with its top left at (x, y); `keys`, the keys that work where it shows, and `hint`, how to close it, go top right. */
export function drawCheatSheet(scene: Phaser.Scene, into: Container, x: number, y: number, keys: string, hint = '') {
  const { w, h } = CHEAT_SHEET;
  addRect(scene, into, x, y, w, h, hex(P.overlay), hex(P.buttonEdge), 1, 0.97);
  const p = new Pen(scene, into);
  const s = cheatSheet({ touch: TOUCH });
  const left = x + PAD;
  const inner = w - PAD * 2;

  p.text(left, y + 12, H.title, P.bright, 18);
  // Top right: the hint at the edge, the keys before it.
  let right = x + w - PAD;
  if (hint) {
    const t = p.word(0, y + 23, hint, P.dim);
    t.setX(right - t.width);
    right = t.x - 24;
  }
  const line = p.word(0, y + 23, keys, P.dim);
  line.setX(right - line.width);

  let top = y + 42;
  top = turn(p, s.turn, left, top, inner) + GAP.section;
  top = bands(p, s, left, top, inner) + GAP.section;
  top = Math.max(screen(p, s.screen, left, top), tackle(p, s.tackle, left + inner - HALF.w, top)) + GAP.section;
  run(p, s.run, left, top, inner);
}

// ── The turn ─────────────────────────────────────────────────────────

/** Draw, commit, reveal; then the steps it resolves in, and spending all your energy. Returns where it ends. */
function turn(p: Pen, t: CheatSheet['turn'], x: number, y: number, w: number): number {
  const top = p.head(x, y, w, H.turnTitle);
  const cy = top + TURN.glyphs / 2;
  const words = top + TURN.glyphs + 2;
  let bottom = words;
  const under = (cx: number, cw: number, s: string) => {
    const label = p.under(cx, words, cw, s);
    bottom = Math.max(bottom, label.y + label.height);
  };

  // Draw: a hand's worth of cards fanned out, and the energy a turn brings of the most you hold.
  let cx = x + TURN.draw / 2;
  const spread = 0.22; // radians between cards
  for (let i = 0; i < t.hand; i++) p.fanned(cx, cy + 10, 14, 20, (i - (t.hand - 1) / 2) * spread);
  p.pips(cx - pipsWidth(t.max) / 2, cy + 14, t.max, t.energy);
  under(cx, TURN.draw, t.draw);
  let at = x + TURN.draw;
  p.arrow(at, cy, TURN.arrow);
  at += TURN.arrow;

  // Commit: your card's back over theirs, then what else a commit holds, as the fight's buttons.
  cx = at + TURN.commit / 2;
  p.back(cx + 7, cy - 3, 24, 34, P.enemy);
  p.back(cx - 7, cy + 2, 24, 34, P.you);
  under(cx, TURN.commit, t.commit);
  at += TURN.commit;
  const rows = [t.buttons.slice(0, 3), t.buttons.slice(3)];
  const rowsH = TURN.button * 2 + TURN.buttonGap;
  let widest = 0;
  rows.forEach((row, i) => {
    let bx = at;
    const by = cy - rowsH / 2 + TURN.button / 2 + i * (TURN.button + TURN.buttonGap);
    for (const b of row) bx += p.button(bx, by, b) + TURN.buttonGap;
    widest = Math.max(widest, bx - at);
  });
  at += widest + 4;
  p.arrow(at, cy, TURN.arrow);
  at += TURN.arrow;

  // Reveal: both cards face-up.
  cx = at + TURN.reveal / 2;
  p.card(cx + 7, cy - 3, 24, 34, P.enemy, 'missile');
  p.card(cx - 7, cy + 2, 24, 34, P.you, 'kinetic');
  under(cx, TURN.reveal, t.reveal);

  // The steps a turn resolves in, in order, after their caption.
  let sy = bottom + GAP.row;
  const caption = p.text(x, sy, t.resolve, P.dim, SIZE, TURN.caption - 8);
  let stepsH = Math.max(ROW, caption.height);
  const labels = t.steps.map((step, i) => {
    const sx = x + TURN.caption + i * TURN.step;
    const label = p.text(sx + TURN.stepGlyph, sy, step.label, P.text, SIZE, TURN.step - TURN.stepGlyph - 2);
    stepsH = Math.max(stepsH, label.height);
    return { step: step.step, sx, label };
  });
  const scy = sy + stepsH / 2;
  caption.setY(scy - caption.height / 2);
  for (const { step, sx, label } of labels) {
    label.setY(scy - label.height / 2);
    stepGlyph(p, step, sx + 10, scy);
    if (sx > x + TURN.caption) {
      // A chevron between steps: they run left to right.
      p.g.lineStyle(1.5, hex(P.off));
      p.g.lineBetween(sx - 5, scy - 4, sx - 1, scy);
      p.g.lineBetween(sx - 1, scy, sx - 5, scy + 4);
    }
  }
  sy += stepsH + GAP.row;

  // Spend it all: your energy from full to none.
  return p.row(x, sy, w, 180, (rx, rcy) => {
    const pw = p.pips(rx + 12, rcy, t.max, t.max);
    p.arrow(rx + 20 + pw, rcy, 18);
    p.pips(rx + 44 + pw, rcy, t.max, 0);
  }, t.spendAll, true);
}

/** Each step's glyph: the verbs of the action language where a verb fits, a hull bar for the hull. */
function stepGlyph(p: Pen, step: ResolveStep, x: number, cy: number) {
  const ink = hex(P.text);
  switch (step) {
    case 'disengage':
      return runIcon(p.g, x, cy, 14, ink);
    case 'maneuvers':
      return effectIcon(p.g, { verb: 'move', bands: 1, next: false }, x, cy, 16, ink);
    case 'sensors':
      return effectIcon(p.g, { verb: 'see', levels: 1 }, x, cy, 18, hex(P.intel));
    case 'shields':
      return effectIcon(p.g, { verb: 'block', amount: 1 }, x, cy + 2, 16, hex(P.you));
    case 'weapons':
      kindIcon(p.g, 'missile', x, cy - 5, 9, hex(P.kind.missile));
      kindIcon(p.g, 'kinetic', x - 5, cy + 5, 9, hex(P.kind.kinetic));
      kindIcon(p.g, 'energy', x + 5, cy + 5, 9, hex(P.kind.energy));
      return;
    case 'hull':
      return p.hull(x - 10, cy, 20, 0.6);
  }
}

// ── Range and weapons ────────────────────────────────────────────────

/** The bands as a table: each weapon kind's share there, when it lands and what stops it, the toll, sensors and shields. */
function bands(p: Pen, s: CheatSheet, x: number, y: number, w: number): number {
  let top = p.head(x, y, w, H.rangeTitle);
  const word = (tx: number, cy: number, t: string, color: string, size = TABLE_SIZE) => p.word(tx, cy, t, color, size);
  let cy = top + TABLE.row / 2;
  // The header: the bands' key caps, then the two columns' names.
  ([0, 1, 2] as RangeIndex[]).forEach((r) => bandIcon(p.g, r, x + TABLE.band + r * TABLE.bandGap, cy, 14, hex(P.dim)));
  word(x + TABLE.lands - 10, cy, H.lands, P.dim, SIZE);
  word(x + TABLE.stop - 10, cy, H.stoppedBy, P.dim, SIZE);
  p.g.lineStyle(1, mix(P.overlay, P.dim, 0.4));
  p.g.lineBetween(x, top + TABLE.row, x + w, top + TABLE.row);
  for (const row of s.kinds) {
    cy += TABLE.row;
    kindRow(p, row, x, cy);
  }

  // Disengaging: the toll at each band, and what it does.
  top = cy + TABLE.row / 2;
  top = p.row(x, top, w, TABLE.lands - 10, (rx, rcy) => {
    runIcon(p.g, rx + 7, rcy, 13, hex(P.text));
    word(rx + 20, rcy, s.disengage.name, P.text);
    s.disengage.tolls.forEach(({ band, toll }) => {
      const bx = rx + TABLE.band + band * TABLE.bandGap;
      if (toll) p.word(bx, rcy, toll, P.text, TABLE_SIZE).setOrigin(0.5, 0.5);
      else runIcon(p.g, bx, rcy, 12, hex(P.off), 1, true);
    });
  }, s.disengage.escape);

  // Sensors: what each band shows, and what a scan adds beyond the closest, on as many lines as they need.
  const head = TABLE.band - 7;
  const items = sensorItems(p, s);
  const places = flow(items.map((item) => item.w), w - head, SENSOR_ITEM.gap);
  const below = Math.max(0, ...places.map((place) => place.line)) * ROW;
  top = below + p.row(x, top, w, head, (rx, rcy) => {
    effectIcon(p.g, { verb: 'see', levels: 1 }, rx + 8, rcy, 16, hex(P.intel));
    p.word(rx + 20, rcy, H.sensors, P.text);
    items.forEach((item, i) => item.place(rx + head + places[i].x, rcy + places[i].line * ROW));
  }, '');

  // Shields: Brace and the shield cards by name, then what a shield does.
  const cards = p.measure(s.shields.cards);
  return p.row(x, top, w, head + cards + 12, (rx, rcy) => {
    effectIcon(p.g, { verb: 'block', amount: 1 }, rx + 8, rcy + 2, 16, hex(P.you));
    p.word(rx + 20, rcy, H.shields, P.text);
    p.word(rx + head, rcy, s.shields.cards, P.bright);
  }, s.shields.note);
}

/** One item of the sensors row: its width, and how to put it with its left edge at x and its middle at cy. */
interface SensorItem {
  w: number;
  place: (x: number, cy: number) => void;
}

/**
 * The sensors row's items: each band where your sensors show more, then a scan. Each one's words are
 * made once and measured as they stand, then placed.
 */
function sensorItems(p: Pen, s: CheatSheet): SensorItem[] {
  const { icon } = SENSOR_ITEM;
  const bands = s.sensors.map(({ band, seen }): SensorItem => {
    const words = p.word(0, 0, seen, P.intel);
    const place = (x: number, cy: number) => {
      bandIcon(p.g, band, x + 7, cy, 14, hex(P.dim));
      words.setPosition(x + icon, cy);
    };
    return { w: icon + words.width, place };
  });
  return s.scan ? [...bands, scanItem(p, s.scan)] : bands;
}

/** The scan's item in the sensors row: its glyph, the card's name, and what it shows beyond the closest band. */
function scanItem(p: Pen, scan: NonNullable<CheatSheet['scan']>): SensorItem {
  const { glyph, nameGap } = SENSOR_ITEM;
  const name = p.word(0, 0, scan.card, P.bright);
  const words = p.word(0, 0, scan.seen, P.intel);
  const place = (x: number, cy: number) => {
    effectIcon(p.g, { verb: 'see', levels: 1 }, x + 8, cy, 16, hex(P.intel));
    name.setPosition(x + glyph, cy);
    words.setPosition(x + glyph + name.width + nameGap, cy);
  };
  return { w: glyph + name.width + nameGap + words.width, place };
}

/** One weapon kind's row of the table, its middle at cy. */
function kindRow(p: Pen, row: KindRow, x: number, cy: number) {
  const color = P.kind[row.kind];
  kindIcon(p.g, row.kind, x + 7, cy, 13, hex(color));
  p.word(x + 20, cy, TEXT.kinds[row.kind].toUpperCase(), color, TABLE_SIZE);
  row.shares.forEach((share, r) => {
    const full = row.full.includes(r as RangeIndex);
    p.word(x + TABLE.band + r * TABLE.bandGap, cy, share, full ? color : P.text, TABLE_SIZE).setOrigin(0.5, 0.5);
  });
  if (row.byBand) {
    // Its flight from each band: the band's key cap, then the turns to impact.
    ([0, 1, 2] as RangeIndex[]).forEach((r) => {
      const bx = x + TABLE.lands + r * TABLE.landsGap;
      bandIcon(p.g, r, bx - 4, cy, 11, hex(P.dim));
      timeBadge(p.scene, p.into, bx + 12, cy, row.flight[r], color);
    });
  } else {
    timeBadge(p.scene, p.into, x + TABLE.lands, cy, row.flight[0], color);
    p.word(x + TABLE.lands + 14, cy, row.lands, P.text, TABLE_SIZE);
  }
  if (!counterCard(row.kind)) {
    p.word(x + TABLE.stop - 10, cy, row.stoppedBy, P.dim, TABLE_SIZE);
    return;
  }
  counterIcon(p.g, row.kind, x + TABLE.stop, cy, 13, hex(P.you));
  const by = p.word(x + TABLE.stop + 12, cy, row.stoppedBy, P.text, TABLE_SIZE);
  if (row.orMove) {
    const mx = by.x + by.width + 14;
    effectIcon(p.g, { verb: 'move', bands: 1, next: false }, mx, cy, 14, hex(P.you));
    p.word(mx + 11, cy, row.orMove, P.text);
  }
}

// ── Reading the screen ───────────────────────────────────────────────

/** A shot at you, the dashed mark, red, and the threat. Returns where it ends. */
function screen(p: Pen, s: CheatSheet['screen'], x: number, y: number): number {
  let top = p.head(x, y, HALF.w, H.screenTitle);
  const row = (draw: (x: number, cy: number) => void, words: string) => (top = p.row(x, top, HALF.w, HALF.glyph, draw, words));

  row((rx, cy) => {
    const c = p.scene.add.container(rx + 2, cy);
    p.into.add(c);
    drawShotMark(p.scene, c, s.shot, false, true);
  }, s.incoming);

  // The band you're in, boxed solid; the band your commit takes you to, dashed.
  row((rx, cy) => {
    bandIcon(p.g, 0, rx + 12, cy, 14, hex(P.text));
    bandBox(p.g, rx + 2, cy - 10, 20, 20, hex(P.bright), { dashed: false });
    p.arrow(rx + 28, cy, 18);
    bandIcon(p.g, 1, rx + 62, cy, 14, hex(P.text));
    bandBox(p.g, rx + 52, cy - 10, 20, 20, hex(P.bright), { dashed: true });
  }, s.dashed);

  // Their card's shot at you, as the projection draws it.
  row((rx, cy) => {
    const color = hex(P.danger);
    p.g.lineStyle(7, color, 0.12);
    p.g.lineBetween(rx + 4, cy - 8, rx + 58, cy + 6);
    p.g.lineStyle(2, color, 0.95);
    p.g.lineBetween(rx + 4, cy - 8, rx + 58, cy + 6);
    const a = Math.atan2(14, 54);
    p.g.fillStyle(color, 0.95);
    p.g.fillTriangle(rx + 64, cy + 8, rx + 64 - 11 * Math.cos(a - 0.45), cy + 8 - 11 * Math.sin(a - 0.45), rx + 64 - 11 * Math.cos(a + 0.45), cy + 8 - 11 * Math.sin(a + 0.45));
    kindIcon(p.g, CARDS[s.shot.card].kind!, rx + 30, cy - 9, 11, color, 1, true);
  }, s.danger);

  row((rx, cy) => {
    const t = p.word(rx, cy, TEXT.fight.threat, P.dim, 13);
    p.word(t.x + t.width + 8, cy - 1, TEXT.fight.inspector.key.n, P.enemy, 20);
  }, s.threat);
  return top;
}

// ── Tackle ───────────────────────────────────────────────────────────

/** The Tackle cards and where they fire, what Tackle does, and what breaks it. Returns where it ends. */
function tackle(p: Pen, t: CheatSheet['tackle'], x: number, y: number): number {
  let top = p.head(x, y, HALF.w, TEXT.types.tackle.toUpperCase());
  const row = (draw: (x: number, cy: number) => void, words: string) => (top = p.row(x, top, HALF.w, HALF.glyph, draw, words));
  const ink = hex(P.you);

  row((rx, cy) => {
    tackleIcon(p.g, rx + 9, cy, 16, ink);
    t.bands.forEach((r, i) => bandIcon(p.g, r, rx + 32 + i * 18, cy, 14, hex(P.dim)));
  }, t.cards);
  row((rx, cy) => effectIcon(p.g, { verb: 'hold', on: 'enemy', next: true }, rx + 9, cy, 16, ink), t.hold);
  if (t.pin) {
    // A move struck through over a kinetic shot: the move won't dodge it.
    row((rx, cy) => {
      effectIcon(p.g, { verb: 'move', bands: 1, next: false }, rx + 9, cy, 16, hex(P.enemy));
      p.g.lineStyle(1.8, hex(P.enemy));
      p.g.lineBetween(rx + 1, cy + 7, rx + 17, cy - 7);
      kindIcon(p.g, 'kinetic', rx + 30, cy, 13, hex(P.kind.kinetic));
    }, t.pin);
  }
  row((rx, cy) => {
    effectIcon(p.g, { verb: 'free' }, rx + 9, cy, 16, hex(P.enemy));
    p.word(rx + 22, cy, t.breaker, P.bright);
  }, t.breaks);
  return top;
}

// ── The run ──────────────────────────────────────────────────────────

/** Your hull never repairs, bright on the head's line; then each screen between fights, by its name, and what it means. */
function run(p: Pen, r: CheatSheet['run'], x: number, y: number, w: number): number {
  const head = p.text(x, y, H.runTitle, P.bright, 13);
  const cy = y + head.height / 2;
  const sx = head.x + head.width + 14;
  p.g.fillStyle(hex(P.you));
  p.g.fillRect(sx, y + 1, 3, head.height - 2);
  p.hull(sx + 10, cy, 22, 0.45);
  const strong = p.word(sx + 40, cy, r.noRepair, P.bright);
  p.g.lineStyle(1, mix(P.overlay, P.dim, 0.35));
  p.g.lineBetween(strong.x + strong.width + 10, cy, x + w, cy);
  let top = y + HEAD + 2;
  // Two to a row, each row as tall as its taller one; the words start past the widest name.
  const names = Math.max(...r.steps.map((step) => p.measure(step.name))) + 20;
  for (let i = 0; i < r.steps.length; i += 2) {
    const ends = r.steps.slice(i, i + 2).map((step, j) => p.row(x + j * (w - HALF.w), top, HALF.w, names, (rx, cy) => p.button(rx, cy, step.name), step.text));
    top = Math.max(...ends);
  }
  return top;
}
