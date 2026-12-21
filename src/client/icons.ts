/**
 * The icon set: one glyph per idea, the same wherever it appears. Every icon is one color, so shape
 * carries the meaning: the weapon kinds read apart without their colors, for colorblind players too.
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

/** The box round the band a card fires from: solid where the ships are, `dashed` where your draft would take them. */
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

/** A weapon kind's icon, `size` pixels tall, centered on (x, y); `down` points it at you. */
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

/** A range band's letter in a key cap, drawn in strokes so it needs no text and reads down to 11 pixels. */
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

/** Turns until a shot lands, as a number in a ring, or a solid disc with "!" when it lands now. `label` replaces the number. */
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

/** The glyph for one verb of cardEffects, `size` pixels across. */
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
    case 'redraw': {
      // An arrow coming round on itself, open at the top, its head at the open end.
      const r = h * 0.7;
      const end = Math.PI * 1.22;
      g.beginPath();
      g.arc(x, y, r, -Math.PI * 0.32, end);
      g.strokePath();
      const tip = { x: x + r * Math.cos(end) - h * 0.45 * Math.sin(end), y: y + r * Math.sin(end) + h * 0.45 * Math.cos(end) };
      const out = { x: Math.cos(end) * h * 0.38, y: Math.sin(end) * h * 0.38 };
      const at = { x: x + r * Math.cos(end), y: y + r * Math.sin(end) };
      g.fillStyle(color, alpha);
      g.fillTriangle(tip.x, tip.y, at.x + out.x, at.y + out.y, at.x - out.x, at.y - out.y);
      return;
    }
    case 'escape':
      return runIcon(g, x, y, size, color, alpha);
  }
}
