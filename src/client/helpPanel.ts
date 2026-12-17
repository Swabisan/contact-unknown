/**
 * The how-to-play panel (SPEC: one panel instead of an interactive tutorial): the turn, spending
 * all your energy, range and the weapon kinds, disengaging and its toll, and the run. The title
 * shows it beside the start button; in a fight, H opens it over the screen (HelpScene). Its words
 * are src/data/text.ts's and its numbers tuning.ts's (screenText.ts); the weapon kinds' table uses
 * the icons the fight uses.
 */
import type * as Phaser from 'phaser';
import type { RangeIndex } from '../data/tuning';
import { bandIcon, counterIcon, kindIcon, timeBadge } from './icons';
import { hex, mix, P } from './palette';
import { TEXT } from '../data/text';
import { counterCard } from '../rules/cards';
import { helpSections, kindRows } from './screenText';
import { addGraphics, addRect, addText } from './ui';

type Container = Phaser.GameObjects.Container;

/** The panel's size: one column, the same on the title and over a fight. */
export const HELP_PANEL = { w: 760, h: 700 };
const PAD = 22;
const ROW = 22; // the kinds table's rows
/** The table's columns, from the text's left edge: each band's share, when it lands, what stops it. */
const COL = { band: 150, bandGap: 52, lands: 318, landsGap: 40, stop: 450 };

/**
 * Draw the panel with its top left at (x, y). `hint` goes top right (how to close it). Its text
 * is 13px, or 12px if that is what it takes to fit: never smaller (SPEC, Art direction).
 */
export function helpPanel(scene: Phaser.Scene, into: Container, x: number, y: number, hint = '') {
  const { w, h } = HELP_PANEL;
  addRect(scene, into, x, y, w, h, hex(P.overlay), hex(P.buttonEdge), 1, 0.97);
  addText(scene, into, x + PAD, y + 16, TEXT.help.title, 18, P.bright);
  if (hint) {
    const t = addText(scene, into, 0, y + 20, hint, 12, P.dim);
    t.setX(x + w - PAD - t.width);
  }
  for (const size of [13, 12]) {
    const body = scene.add.container(0, 0);
    into.add(body);
    const bottom = drawBody(scene, body, x + PAD, y + 48, w - PAD * 2, size);
    if (bottom <= y + h - PAD || size === 12) return;
    body.destroy(true);
  }
}

/** The sections, top down. Returns where they end. */
function drawBody(scene: Phaser.Scene, into: Container, x: number, top: number, w: number, size: number): number {
  const g = addGraphics(scene, into);
  const gap = size + 1; // between sections
  let y = top;
  for (const section of helpSections()) {
    addText(scene, into, x, y, section.title, 13, P.bright);
    y += 20;
    section.lines.forEach((line, i) => {
      if (line.strong) {
        // An accent bar as well as the color, so it stands out in the greybox too.
        const t = addText(scene, into, x + 10, y, line.text, size, P.bright, w - 10);
        g.fillStyle(hex(P.you));
        g.fillRect(x, y + 1, 3, t.height - 2);
        y += t.height + 4;
      } else {
        const t = addText(scene, into, x, y, line.text, size, P.text, w);
        y += t.height + 4;
      }
      if (section.kinds && i === 0) y = kindsTable(scene, into, g, x, y + 2) + 4;
    });
    y += gap;
  }
  const keys = addText(scene, into, x, y, TEXT.help.keys, 12, P.dim, w);
  return keys.y + keys.height;
}

/**
 * The weapon kinds as a table: each band's share of a card's damage under its key cap (full in
 * the kind's color), when its shot lands, and the card that stops it. Returns where it ends.
 */
function kindsTable(scene: Phaser.Scene, into: Container, g: Phaser.GameObjects.Graphics, x: number, top: number): number {
  const word = (tx: number, cy: number, s: string, color: string, size = 12) => addText(scene, into, tx, cy, s, size, color).setOrigin(0, 0.5);
  let cy = top + ROW / 2;
  // The header: the bands' key caps, then the two columns' names.
  ([0, 1, 2] as RangeIndex[]).forEach((r) => bandIcon(g, r, x + COL.band + r * COL.bandGap, cy, 14, hex(P.dim)));
  word(x + COL.lands - 10, cy, TEXT.help.lands, P.dim);
  word(x + COL.stop - 10, cy, TEXT.help.stoppedBy, P.dim);
  g.lineStyle(1, mix(P.overlay, P.dim, 0.4));
  g.lineBetween(x, top + ROW, x + COL.stop + 210, top + ROW);
  for (const row of kindRows()) {
    cy += ROW;
    const color = P.kind[row.kind];
    kindIcon(g, row.kind, x + 7, cy, 13, hex(color));
    word(x + 20, cy, TEXT.kinds[row.kind].toUpperCase(), color, 13);
    row.shares.forEach((s, r) => {
      const full = row.full.includes(r as RangeIndex);
      addText(scene, into, x + COL.band + r * COL.bandGap, cy, s, 13, full ? color : P.text).setOrigin(0.5, 0.5);
    });
    if (row.byBand) {
      // Its flight from each band: the band's key cap, then the turns to impact.
      ([0, 1, 2] as RangeIndex[]).forEach((r) => {
        const bx = x + COL.lands + r * COL.landsGap;
        bandIcon(g, r, bx - 4, cy, 11, hex(P.dim));
        timeBadge(scene, into, bx + 12, cy, row.flight[r], color);
      });
    } else {
      timeBadge(scene, into, x + COL.lands, cy, row.flight[0], color);
      word(x + COL.lands + 14, cy, row.lands, P.text, 13);
    }
    const stopper = counterCard(row.kind);
    if (stopper) {
      counterIcon(g, row.kind, x + COL.stop, cy, 13, hex(P.you));
      word(x + COL.stop + 12, cy, row.stoppedBy, P.text, 13);
    } else {
      word(x + COL.stop - 10, cy, row.stoppedBy, P.dim, 13);
    }
  }
  return cy + ROW / 2;
}
