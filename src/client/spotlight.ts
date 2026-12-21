/**
 * A spotlight over a screen, the way the tutorial points: everything dims but the parts it lights, each
 * in a breathing frame, with a box of words beside the first. The tutorial's steps draw it over the fight,
 * and the loot screen over its cards the first time it opens.
 */
import type * as Phaser from 'phaser';
import { UI_TIMING } from '../data/tuning';
import { outside, type Point, type Rect } from './geometry';
import { wave } from './motion';
import { hex, P } from './palette';
import { addRect, addText, SCREEN } from './ui';

type Container = Phaser.GameObjects.Container;

/**
 * The dim's alpha; the padding round a lit part, and its frame's corner radius and faintest breath; the
 * words' box: its width, gap from the part, margin from the screen's edge, and padding inside.
 */
export const SPOTLIGHT = { dim: 0.76, pad: 6, radius: 6, faintest: 0.45, w: 400, gap: 14, margin: 8, inner: 14 };

/** A part of the screen as the spotlight lights it: with its padding round it. */
export const lit = (r: Rect): Rect => ({ x: r.x - SPOTLIGHT.pad, y: r.y - SPOTLIGHT.pad, w: r.w + 2 * SPOTLIGHT.pad, h: r.h + 2 * SPOTLIGHT.pad });

/** Dims everything outside `spots`; a click on the dim calls `click`, and reaches nothing under it. */
export function dimAround(scene: Phaser.Scene, into: Container, spots: Rect[], click: () => void) {
  for (const p of outside(spots, SCREEN.w, SCREEN.h)) {
    if (p.w <= 0 || p.h <= 0) continue;
    const r = addRect(scene, into, p.x, p.y, p.w, p.h, hex(P.page), undefined, 1, SPOTLIGHT.dim);
    r.setInteractive();
    r.on('pointerdown', () => queueMicrotask(click));
  }
}

/** A frame round each of `spots`, which `breathe` pulses. */
export function frameSpots(scene: Phaser.Scene, into: Container, spots: Rect[]): Phaser.GameObjects.Graphics {
  const frame = scene.add.graphics().lineStyle(2, hex(P.bright));
  for (const r of spots) frame.strokeRoundedRect(r.x, r.y, r.w, r.h, SPOTLIGHT.radius);
  into.add(frame);
  return frame;
}

/** Every frame: the frame round the lit parts breathes. */
export function breathe(frame: Phaser.GameObjects.Graphics, now: number) {
  frame.setAlpha(SPOTLIGHT.faintest + (1 - SPOTLIGHT.faintest) * wave(now, UI_TIMING.tutorial.spotPulseMs));
}

/** Where the words' box, `w` × `h`, goes: below the spot, else above, right or left of it, inside the screen; centered with no spot. */
export function placeBox(spot: Rect | null, w: number, h: number): Point {
  const { w: W, h: H } = SCREEN;
  const m = SPOTLIGHT.margin;
  const clampX = (x: number) => Math.max(m, Math.min(W - m - w, x));
  const clampY = (y: number) => Math.max(m, Math.min(H - m - h, y));
  if (!spot) return { x: (W - w) / 2, y: (H - h) / 2 };
  const cx = spot.x + spot.w / 2;
  const gap = SPOTLIGHT.gap;
  const tries = [
    { x: clampX(cx - w / 2), y: spot.y + spot.h + gap },
    { x: clampX(cx - w / 2), y: spot.y - gap - h },
    { x: spot.x + spot.w + gap, y: clampY(spot.y) },
    { x: spot.x - gap - w, y: clampY(spot.y) },
  ];
  const fits = (p: Point) => p.x >= m && p.y >= m && p.x + w <= W - m && p.y + h <= H - m;
  return tries.find(fits) ?? { x: clampX(cx - w / 2), y: clampY(spot.y + spot.h - h - gap) };
}

/**
 * The simplest spotlight: one part lit, with a sentence and the way on under it. A click on the dim or
 * the box calls `click`. Returns the frame, to breathe.
 */
export function pointAt(scene: Phaser.Scene, into: Container, part: Rect, say: string, hint: string, click: () => void): Phaser.GameObjects.Graphics {
  const spot = lit(part);
  dimAround(scene, into, [spot], click);
  const frame = frameSpots(scene, into, [spot]);
  const box = scene.add.container(0, 0);
  into.add(box);
  const { w, inner } = SPOTLIGHT;
  const said = addText(scene, box, inner, inner, say, 15, P.bright, w - 2 * inner);
  const way = addText(scene, box, inner, said.y + said.height + 10, hint, 13, P.you, w - 2 * inner);
  const h = way.y + way.height + inner;
  const back = addRect(scene, box, 0, 0, w, h, hex(P.overlay), hex(P.bright), 2, 0.97);
  box.sendToBack(back);
  back.setInteractive();
  back.on('pointerdown', () => queueMicrotask(click));
  const at = placeBox(spot, w, h);
  box.setPosition(at.x, at.y);
  return frame;
}
