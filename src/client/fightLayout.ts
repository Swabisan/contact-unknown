/**
 * Where things are on the fight screen (1280 × 720): the cockpit viewport and its perspective grid,
 * your panel, the log, the face-off, the deck inspector and the shots in flight. No Phaser, as
 * handLayout.ts (your hand's cards) is, so the modules that draw the fight share one set of places.
 */
import type { WeaponKind } from '../data/tuning';
import { pick } from '../rules/rng';
import type { Rect } from './geometry';
import { NEARING } from './marks';
import { hex, P } from './palette';
import type { Sky } from './starfield';

/** The cockpit viewport, on top. */
export const VIEW: Rect = { x: 12, y: 8, w: 936, h: 400 };
/** Your ship's panel, below the viewport. */
export const PANEL: Rect = { x: 12, y: 416, w: 936, h: 296 };
/** The log, on the right. */
export const LOG: Rect = { x: 956, y: 8, w: 312, h: 704 };
/** The viewport's middle line, where the grid's rails meet. */
export const CX = VIEW.x + VIEW.w / 2;
/** The vanishing point's height. */
export const HORIZON = 72;
export const GRID_BOTTOM = 346;
/** Half the grid's width at its bottom edge. */
export const RAIL_SPREAD = 450;
/** Each range band's grid line, far to near: Long, Medium, Close. */
export const BAND_Y = [124, 204, 300] as const;
/** Half the grid's width at height y. */
export const halfWidth = (y: number) => ((y - HORIZON) / (GRID_BOTTOM - HORIZON)) * RAIL_SPREAD;

/** Where the enemy sits at each range, and how large: small near the horizon at Long, low and large at Close. */
export const SHIP_AT = [
  { y: 106, scale: 0.42 },
  { y: 176, scale: 0.75 },
  { y: 258, scale: 1.25 },
] as const;
/**
 * The starfield behind the viewport: 160 stars, 7% of them large and bright, from a fixed seed. Each
 * drifts at a share of UI_TIMING.ambient.starDrift by its depth, from `farthest` to 1 (the bright ones
 * are the nearest), wrapping round inside the viewport. The bright ones twinkle. Where the viewport has
 * text (the HUD, the band labels, their hand), stars stay faint.
 */
const farthest = 0.25;
export const FIGHT_SKY: Sky = {
  area: VIEW,
  inset: 3,
  depth: { space: -1, stars: -1 },
  count: 160,
  seed: 1977,
  star: (rng) => {
    const bright = rng() < 0.07;
    const depth = bright ? 1 : farthest + rng() * (0.7 - farthest);
    return {
      x: VIEW.x + rng() * VIEW.w,
      y: VIEW.y + rng() * VIEW.h,
      r: bright ? 1.2 + rng() * 0.8 : 0.5 + rng() * 0.6,
      alpha: bright ? 0.7 + rng() * 0.3 : 0.15 + rng() * 0.45,
      color: hex(pick(P.stars, rng)),
      depth,
      bright,
      phase: rng(),
    };
  },
  twinkle: true,
  quiet: { top: 58, bottom: GRID_BOTTOM, right: VIEW.x + VIEW.w - 215, fade: 30 },
};
/** Your shield: an arc across the bottom of the canopy, centered below it. */
export const CANOPY = { y: GRID_BOTTOM + 260, r: 330, from: Math.PI * 1.22, to: Math.PI * 1.78 };
/** How far from the middle of the canopy's bottom edge each kind of your weapon fires from. */
export const LAUNCHER: Record<WeaponKind, number> = { missile: 320, kinetic: 120, energy: 36 };
/** A weapon dealing `heavyAt` or more is drawn as one heavy shot; a lighter one as a salvo of `count`. */
export const SALVO = { heavyAt: 6, count: 3 };
/**
 * Shots in flight on the grid: theirs right of center, yours left, each mark `w` wide, at `inset`
 * plus `spread` of the grid's half-width from the center line, `below` under its line. Marks
 * sharing a line stack in rows `rowGap` apart, two deep, then in columns `colGap` apart.
 */
export const SHOT = { w: 72, inset: 50, spread: 0.35, below: 13, rowGap: 25, colGap: 96, rows: 2 };
/**
 * The deck inspector: rows at most `rowH` apart (closer when a pile is long), your deck's table
 * `deckW` wide with its glyph and band cells at these offsets, and the key's rows and spacing.
 */
export const INSPECTOR = { rowH: 22, deckW: 320, glyph: 152, cells: 182, cellGap: 36, keyRow: 20, keyGap: 18 };
/** Where your cards come from and go: the DECK and DISCARD words on the deck button. */
export const PILE = { deck: { x: 790, y: 434 }, discard: { x: 884, y: 434 } };
/**
 * The face-off at the reveal, across the middle of the viewport, which dims to `scrim` behind it:
 * their commit in a row whose top is at `theirs`, near their ship, and yours at `yours`, near your
 * hand. A row is a column of plates for the base actions (`plateW` × `plateH`, `plateGap` apart),
 * then the cards at full size, `gap` apart, closer when a row would pass `margin` from the
 * viewport's edges. Under each card that fired, the shot it launched, `tag` below the card.
 */
export const FACEOFF = { theirs: 40, yours: 224, gap: 8, plateW: 120, plateH: 40, plateGap: 6, margin: 24, tag: 14, scrim: 0.72 };
/** How visible a band label's details (kind meters, Tackle, the toll) are until the pointer is over the label. */
export const BAND_GHOST = 0.2;

/** The grid line a shot waits on: theirs fall from Long to Close as they near you, yours climb from Close to Long. */
export function shotLine(landsIn: number, mine: boolean): number {
  const soon = Math.min(2, Math.max(0, landsIn));
  return mine ? soon : 2 - soon;
}

/** Where a shot's mark sits on its line, in lane `lane` there, and its scale: theirs grow as they near. */
export function shotPlace(mine: boolean, line: number, lane: number, landsIn: number): { x: number; y: number; scale: number } {
  const soon = Math.min(2, Math.max(0, landsIn));
  const scale = mine ? 1 : NEARING[soon].scale;
  const offset = SHOT.inset + SHOT.spread * halfWidth(BAND_Y[line]) + Math.floor(lane / SHOT.rows) * SHOT.colGap;
  return { x: mine ? CX - offset - SHOT.w * scale : CX + offset, y: BAND_Y[line] + SHOT.below + (lane % SHOT.rows) * SHOT.rowGap, scale };
}
