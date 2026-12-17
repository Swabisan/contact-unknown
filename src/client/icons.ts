/**
 * The screen's icon set, drawn in code (SPEC, Screen, Art direction). One glyph per idea, the same
 * wherever the idea appears: a weapon's kind, a range band, Tackle, the disengage toll, the cards
 * that stop a shot, and the verbs of the action language (effectIcon). Turns until impact is a
 * number in a ring (timeBadge), the one icon with text in it.
 *
 * The weapon kinds: a chevron for missiles, a slug for kinetic shots, a bolt for energy. Each goes
 * wherever its kind's color does, so the kinds stay apart without color: for colorblind players,
 * in the greybox palette, and where kinetic cream looks like plain text. The three differ in
 * outline, so they read at 9 pixels. Every icon is one color, so shape carries the meaning.
 */
import type * as Phaser from 'phaser';
import type { RangeIndex, WeaponKind } from '../data/tuning';
import type { CardEffect } from '../rules/cards';
import { hex, P } from './palette';

/** The screen's one font. */
export const FONT = 'ui-monospace, Menlo, Consolas, "DejaVu Sans Mono", monospace';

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
 * The box round the band a card fires from. Solid: the band the ships are in. `dashed`: the band your
 * draft moves them to if the enemy holds still, which can't be known, so the box is broken, as a
 * projection's lines are for what hasn't happened yet. Shape says it, not color, so the greybox reads.
 */
export function bandBox(g: G, x: number, y: number, w: number, h: number, color: number, o: { dashed: boolean; width?: number; radius?: number }) {
  const width = o.width ?? 1.5;
  g.lineStyle(width, color);
  if (!o.dashed) {
    g.strokeRoundedRect(x, y, w, h, o.radius ?? 4);
    return;
  }
  // Each side in an odd number of equal pieces, every other one drawn, so every corner is.
  const side = (x1: number, y1: number, x2: number, y2: number) => {
    const n = 2 * Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1) / (width * 6))) + 1;
    for (let i = 0; i < n; i += 2) {
      g.lineBetween(x1 + ((x2 - x1) * i) / n, y1 + ((y2 - y1) * i) / n, x1 + ((x2 - x1) * (i + 1)) / n, y1 + ((y2 - y1) * (i + 1)) / n);
    }
  };
  side(x, y, x + w, y);
  side(x + w, y, x + w, y + h);
  side(x + w, y + h, x, y + h);
  side(x, y + h, x, y);
}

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

/**
 * Turns until a shot lands: the number in a ring, or on the turn it lands (or for a weapon that
 * lands the turn it fires) a solid disc with a "!". `label` writes something else in the ring.
 */
export function timeBadge(scene: Phaser.Scene, into: Phaser.GameObjects.Container, x: number, y: number, turns: number, color: string, r = 8, label?: string) {
  const g = scene.add.graphics();
  into.add(g);
  const solid = turns <= 0;
  if (solid) {
    g.fillStyle(hex(color));
    g.fillCircle(x, y, r + 0.5);
  } else {
    g.lineStyle(1.5, hex(color));
    g.strokeCircle(x, y, r);
  }
  const t = scene.add.text(x, y, solid ? '!' : (label ?? String(turns)), {
    fontFamily: FONT,
    fontSize: `${Math.round(r * 1.5)}px`,
    color: solid ? P.ink : color,
  });
  t.setOrigin(0.5, 0.5);
  into.add(t);
}

/**
 * One verb of the action language (cardEffects in src/rules/cards.ts), `size` pixels across: the
 * same glyph beside its words in the card details and on the viewport's projection.
 * - hit: the weapon kind's icon. stop: the icon of the card that stops that kind.
 * - move: two chevrons, pointing right for closer and left for farther, as the IN ▶ and ◀ OUT
 *   buttons do.
 * - hold: a chevron against a wall: movement stopped.
 * - block: a shield's arc. see: an eye. jam: the eye struck through.
 * - lock: the corners of a lock-on reticle round a dot. free: a chain link broken.
 */
export function effectIcon(g: G, e: CardEffect, x: number, y: number, size: number, color: number, alpha = 1) {
  const h = size / 2;
  const w = Math.max(1.6, size * 0.12);
  g.lineStyle(w, color, alpha);
  /** A chevron centered at cx, pointing right (dir 1) or left (−1). */
  const chevron = (cx: number, dir: number) => {
    const d = dir * h * 0.32;
    g.beginPath();
    g.moveTo(cx - d, y - h * 0.7);
    g.lineTo(cx + d, y);
    g.lineTo(cx - d, y + h * 0.7);
    g.strokePath();
  };
  // An almond from x − 0.95h to x + 0.95h, 0.45h tall each way: two arcs through its corners.
  const eye = () => {
    const c = h * 0.778;
    const r = h * 1.228;
    const a = Math.PI * 0.2184;
    g.beginPath();
    g.arc(x, y + c, r, Math.PI + a, Math.PI * 2 - a);
    g.strokePath();
    g.beginPath();
    g.arc(x, y - c, r, a, Math.PI - a);
    g.strokePath();
    g.fillStyle(color, alpha);
    g.fillCircle(x, y, h * 0.24);
  };
  switch (e.verb) {
    case 'hit':
      return kindIcon(g, e.kind, x, y, size, color, alpha);
    case 'stop':
      return counterIcon(g, e.kind, x, y, size, color, alpha);
    case 'move': {
      const dir = e.bands > 0 ? 1 : -1;
      chevron(x - h * 0.3, dir);
      chevron(x + h * 0.3, dir);
      return;
    }
    case 'hold':
      chevron(x - h * 0.35, 1);
      g.lineStyle(w * 1.4, color, alpha);
      g.lineBetween(x + h * 0.4, y - h * 0.85, x + h * 0.4, y + h * 0.85);
      return;
    case 'block':
      g.lineStyle(w * 1.3, color, alpha);
      g.beginPath();
      g.arc(x, y + h * 1.1, h * 1.35, Math.PI * 1.25, Math.PI * 1.75);
      g.strokePath();
      g.lineStyle(w * 0.6, color, alpha * 0.6);
      g.beginPath();
      g.arc(x, y + h * 1.1, h * 0.9, Math.PI * 1.3, Math.PI * 1.7);
      g.strokePath();
      return;
    case 'see':
      return eye();
    case 'jam':
      eye();
      g.lineStyle(w, color, alpha);
      g.lineBetween(x - h * 0.8, y + h * 0.8, x + h * 0.8, y - h * 0.8);
      return;
    case 'lock': {
      const c = h * 0.85;
      const l = h * 0.4;
      for (const [sx, sy] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        g.lineBetween(x + sx * c, y + sy * c, x + sx * (c - l), y + sy * c);
        g.lineBetween(x + sx * c, y + sy * c, x + sx * c, y + sy * (c - l));
      }
      g.fillStyle(color, alpha);
      g.fillCircle(x, y, h * 0.18);
      return;
    }
    case 'free': {
      const r = size * 0.24;
      g.strokeCircle(x - size * 0.26, y, r);
      g.strokeCircle(x + size * 0.26, y, r);
      g.lineBetween(x - h * 0.15, y + h * 0.6, x + h * 0.15, y - h * 0.6);
      return;
    }
  }
}
