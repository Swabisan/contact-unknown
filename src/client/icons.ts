/**
 * The weapon kinds' icons, drawn in code (SPEC, Screen, Art direction): a chevron for missiles,
 * a slug for kinetic shots, a bolt for energy. Each goes wherever its kind's color does, so the
 * kinds stay apart without color: for colorblind players, in the greybox palette, and where
 * kinetic cream looks like plain text. The three differ in outline, so they read at 9 pixels.
 */
import type * as Phaser from 'phaser';
import type { WeaponKind } from '../data/tuning';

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
export function kindIcon(g: Phaser.GameObjects.Graphics, kind: WeaponKind, x: number, y: number, size: number, color: number, alpha = 1, down = false) {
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
