/**
 * The screen's icon set, drawn in code (SPEC, Screen, Art direction). One glyph per idea, the same
 * wherever the idea appears: a weapon's kind, a range band, Tackle, the disengage toll, and the
 * cards that stop a shot. Turns until impact is a number in a ring (`timeBadge` in
 * EncounterScene.ts), since it needs text.
 *
 * The weapon kinds: a chevron for missiles, a slug for kinetic shots, a bolt for energy. Each goes
 * wherever its kind's color does, so the kinds stay apart without color: for colorblind players,
 * in the greybox palette, and where kinetic cream looks like plain text. The three differ in
 * outline, so they read at 9 pixels. Every icon is one color, so shape carries the meaning.
 */
import type * as Phaser from 'phaser';
import type { RangeIndex, WeaponKind } from '../data/tuning';

type G = Phaser.GameObjects.Graphics;

type Corner = [number, number];

/** The slug's round nose: half a circle on top of its body. */
const nose: Corner[] = Array.from({ length: 9 }, (_, i) => {
  const a = Math.PI + (i / 8) * Math.PI;
  return [0.5 * Math.cos(a), -0.3 + 0.5 * Math.sin(a)];
});

/** Each icon's outline in a box from −1 to 1, pointing up. */
const OUTLINES: Record<WeaponKind, Corner[]> = {
  missile: [
    [0, -1],
    [0.95, 0.2],
    [0.95, 0.9],
    [0, -0.12],
    [-0.95, 0.9],
    [-0.95, 0.2],
  ],
  kinetic: [...nose, [0.5, 1], [-0.5, 1]],
  energy: [
    [0.35, -1],
    [-0.58, 0.12],
    [-0.04, 0.12],
    [-0.35, 1],
    [0.58, -0.12],
    [0.04, -0.12],
  ],
};

/**
 * Draw a kind's icon into `g`, `size` pixels tall, centered on (x, y). `down` turns it to point
 * down the screen, as a shot coming at you does.
 */
export function kindIcon(g: G, kind: WeaponKind, x: number, y: number, size: number, color: number, alpha = 1, down = false) {
  const half = size / 2;
  const flip = down ? -1 : 1;
  g.fillStyle(color, alpha);
  g.beginPath();
  OUTLINES[kind].forEach(([cx, cy], i) => {
    const px = x + cx * half;
    const py = y + cy * half * flip;
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  });
  g.closePath();
  g.fillPath();
}

/**
 * A range band: its letter, L, M or C, in a key cap, `size` pixels square. The letter is drawn in
 * strokes, so the glyph needs no text and reads in one color down to 11 pixels.
 */
export function bandIcon(g: G, band: RangeIndex, x: number, y: number, size: number, color: number, alpha = 1) {
  const half = size / 2;
  g.lineStyle(1, color, alpha * 0.6);
  g.strokeRoundedRect(x - half, y - half, size, size, size * 0.2);
  g.lineStyle(Math.max(1.4, size * 0.11), color, alpha);
  const t = size * 0.25; // half the letter's height
  const w = size * 0.19; // half its width
  g.beginPath();
  if (band === 0) {
    g.moveTo(x - w * 0.8, y - t);
    g.lineTo(x - w * 0.8, y + t);
    g.lineTo(x + w, y + t);
  } else if (band === 1) {
    g.moveTo(x - w, y + t);
    g.lineTo(x - w, y - t);
    g.lineTo(x, y + t * 0.3);
    g.lineTo(x + w, y - t);
    g.lineTo(x + w, y + t);
  } else {
    g.arc(x + w * 0.25, y, t, -Math.PI / 4, Math.PI / 4, true);
  }
  g.strokePath();
}

/** Tackle: two chain links, `size` pixels across. */
export function tackleIcon(g: G, x: number, y: number, size: number, color: number, alpha = 1) {
  g.lineStyle(1.8, color, alpha);
  const r = size * 0.27;
  g.strokeCircle(x - size * 0.17, y, r);
  g.strokeCircle(x + size * 0.17, y, r);
}

/** Disengage: an arrow out through the horizon. `barred` crosses it out where you cannot disengage. */
export function runIcon(g: G, x: number, y: number, size: number, color: number, alpha = 1, barred = false) {
  const h = size / 2;
  g.lineStyle(1.8, color, alpha);
  g.lineBetween(x - h * 0.8, y - h, x + h * 0.8, y - h);
  g.lineBetween(x, y + h, x, y - h * 0.35);
  g.fillStyle(color, alpha);
  g.fillTriangle(x - h * 0.5, y - h * 0.2, x + h * 0.5, y - h * 0.2, x, y - h * 0.75);
  if (barred) g.lineBetween(x - h, y + h, x + h, y - h);
}

/**
 * The card that stops a kind's shots as they land: a crosshair for Point Defense (missiles), a
 * swerving arrow for Evasive Roll (kinetic shots). Energy has none.
 */
export function counterIcon(g: G, kind: WeaponKind, x: number, y: number, size: number, color: number, alpha = 1) {
  const h = size / 2;
  g.lineStyle(1.6, color, alpha);
  if (kind === 'missile') {
    g.strokeCircle(x, y, h * 0.62);
    g.lineBetween(x - h, y, x - h * 0.3, y);
    g.lineBetween(x + h * 0.3, y, x + h, y);
    g.lineBetween(x, y - h, x, y - h * 0.3);
    g.lineBetween(x, y + h * 0.3, x, y + h);
  } else if (kind === 'kinetic') {
    const r = h * 0.7;
    const cy = y + h * 0.25;
    g.beginPath();
    g.arc(x, cy, r, Math.PI, Math.PI * 1.95);
    g.strokePath();
    g.fillStyle(color, alpha);
    g.fillTriangle(x + r - h * 0.4, cy - 1, x + r + h * 0.4, cy - 1, x + r, cy + h * 0.55);
  }
}

/** A meter: how hard something works, as a share of a bar `w` long. */
export function meter(g: G, x: number, y: number, w: number, h: number, share: number, color: number, alpha = 1) {
  g.lineStyle(1, color, alpha * 0.6);
  g.strokeRect(x, y, w, h);
  g.fillStyle(color, alpha);
  g.fillRect(x, y, Math.max(0, Math.min(1, share)) * w, h);
}
