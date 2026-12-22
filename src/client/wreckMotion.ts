/**
 * The wreck's shape and motion, no Phaser: where the hull breaks, where each half has drifted, how
 * bright each ember along the break glows and where each spark has flown, at `t` ms after the screen opened.
 */
import { UI_TIMING } from '../data/tuning';
import type { Point } from './geometry';
import { wave } from './motion';

/** One half of the wreck: -1 the left, 1 the right. */
export type Side = -1 | 1;

/** How the wreck moves, in pixels and degrees at full size. */
export const WRECK = {
  gap: 6, // between the halves as the screen opens
  apart: 30, // how much farther each half drifts out
  turn: 8, // how far each half turns as it drifts, its outer end sagging
  sway: 3, // how far each half sways once parted
  swayTurn: 1.5, // how far it turns with the sway
  core: 0.65, // the share of the hull's half height, from its middle, where embers glow and sparks start
  embers: 7, // along each half's broken edge
  emberDim: 0.25, // the dimmest it flickers to, of its brightest
  emberPaces: [0.75, 0.95, 1.15], // each ember flickers at one of these shares of UI_TIMING.wreck.emberMs, in turn
  emberStep: 0.37, // how far apart neighbouring embers' flickers start, in flickers
  sparks: 7,
  sparkReach: 70, // how far a spark flies before it has faded
  sparkFan: 2.4, // the angle the sparks fan across, round straight up, in radians
  sparkFromStep: 0.53, // how far apart along the break neighbouring sparks start
  sparkAimStep: 0.71, // how far apart across the fan they fly
};

/** The break, top to bottom, as shares of the hull's half width and half height: a jagged line near the middle, running past the ends. */
const BREAK: Point[] = [
  { x: 0.05, y: -1.4 },
  { x: 0.05, y: -1 },
  { x: -0.05, y: -0.62 },
  { x: 0.09, y: -0.3 },
  { x: -0.04, y: -0.02 },
  { x: 0.07, y: 0.3 },
  { x: -0.06, y: 0.62 },
  { x: 0.03, y: 1 },
  { x: 0.03, y: 1.4 },
];

/** 0 → 1, fast at first and slowing to a stop. */
const easeOut = (p: number) => 1 - (1 - Math.min(1, Math.max(0, p))) ** 3;

/** Item `i` of a sequence spread over 0 → 1, each `step` on from the last, wrapping round. */
const spread = (i: number, step: number, from = 0) => (from + i * step) % 1;

/** The break of a hull of half size `span` at `scale`, relative to its middle: past both ends, so a cut along it parts the whole hull. */
export function breakLine(span: { rx: number; ry: number }, scale: number): Point[] {
  return BREAK.map((p) => ({ x: p.x * span.rx * scale, y: p.y * span.ry * scale }));
}

/** The part of the break across the hull's middle, where embers glow and sparks start. */
export function breakCore(span: { rx: number; ry: number }, scale: number): Point[] {
  return breakLine(span, scale).filter((p) => Math.abs(p.y) <= WRECK.core * span.ry * scale);
}

/** The point `share` (0 → 1) of the way along a line through `pts`. */
export function along(pts: readonly Point[], share: number): Point {
  const legs = pts.slice(1).map((to, i) => ({ from: pts[i], to, length: Math.hypot(to.x - pts[i].x, to.y - pts[i].y) }));
  const total = legs.reduce((sum, leg) => sum + leg.length, 0);
  let left = share * total;
  for (const leg of legs) {
    if (left <= leg.length) {
      const k = leg.length ? left / leg.length : 0;
      return { x: leg.from.x + (leg.to.x - leg.from.x) * k, y: leg.from.y + (leg.to.y - leg.from.y) * k };
    }
    left -= leg.length;
  }
  return pts[pts.length - 1];
}

/** Where half `side` has drifted at `t`, at `scale`: its middle's offset from the wreck's, and its angle in degrees. */
export function halfPose(side: Side, t: number, scale: number): { x: number; y: number; angle: number } {
  const parted = easeOut(t / UI_TIMING.wreck.splitMs);
  // The halves sway out of step with each other.
  const sway = wave(t, UI_TIMING.wreck.swayMs, side > 0 ? 0 : 0.5) - 0.5;
  return {
    x: side * scale * (WRECK.gap + WRECK.apart * parted + WRECK.sway * sway),
    y: scale * WRECK.sway * sway,
    angle: side * (WRECK.turn * parted + WRECK.swayTurn * sway),
  };
}

/** Ember `i` on half `side`'s broken edge at `t`: where it sits, relative to the half's middle, and how bright it glows (0 → 1). */
export function ember(core: readonly Point[], side: Side, i: number, t: number): { at: Point; glow: number } {
  const on = along(core, i / (WRECK.embers - 1));
  const pace = WRECK.emberPaces[i % WRECK.emberPaces.length];
  const flicker = wave(t, UI_TIMING.wreck.emberMs * pace, spread(i, WRECK.emberStep, side > 0 ? 0.5 : 0));
  return { at: { x: on.x + side, y: on.y }, glow: WRECK.emberDim + (1 - WRECK.emberDim) * flicker };
}

/** Spark `i` at `t`, at `scale`: where it is, relative to the wreck's middle, how far it has flown, and how much of it is left (1 → 0). */
export function spark(core: readonly Point[], i: number, t: number, scale: number): { at: Point; flown: number; left: number } {
  const q = (t / UI_TIMING.wreck.sparkMs + i / WRECK.sparks) % 1;
  const from = along(core, spread(i, WRECK.sparkFromStep));
  const aim = -Math.PI / 2 + (spread(i, WRECK.sparkAimStep) - 0.5) * WRECK.sparkFan;
  const flown = WRECK.sparkReach * scale * q;
  return { at: { x: from.x + Math.cos(aim) * flown, y: from.y + Math.sin(aim) * flown }, flown, left: 1 - q };
}
