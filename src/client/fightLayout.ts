/** Where things are on the fight screen, with no Phaser, so every module that draws the fight shares one set of places. */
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
 * The starfield behind the viewport. Each star drifts by its depth, from `farthest` to 1, the bright ones
 * nearest and twinkling; stars stay faint where the viewport has text (`quiet`).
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
 * Shots in flight on the grid, theirs right of center and yours left, `inset` plus `spread` of the half-width
 * out. Marks sharing a line stack `rows` deep, then form columns.
 */
export const SHOT = { w: 72, inset: 50, spread: 0.35, below: 13, rowGap: 25, colGap: 96, rows: 2 };
/** The deck inspector: row spacing (closer when a pile is long), the deck table's columns, and the key's rows. */
export const INSPECTOR = { rowH: 22, deckW: 320, glyph: 152, cells: 182, cellGap: 36, keyRow: 20, keyGap: 18 };
/** Parts of the fight screen, shared by the scene that draws them and the tutorial that lights them, so the two stay in step. */
export const AREA = {
  /** Their deck list's frame, left in the viewport. */
  theirDeck: { x: 20, y: 62, w: 196, h: 280 },
  /** Their hull's label, bar and number, or the static over them, top of the viewport. */
  theirHull: { x: 556, y: 12, w: 258, h: 24 },
  /** The THREAT number, top right in the viewport, with what your draft makes of it. */
  threat: { x: 818, y: 10, w: 126, h: 32 },
  /** What Tackle holds them with, under their hull bar: two lines as it wraps. */
  onThem: { x: 556, y: 36, w: 386, h: 34 },
  /** Your name, hull bar and hull, top left in your panel. */
  yourHull: { x: 20, y: PANEL.y + 4, w: 478, h: 28 },
  /** Your energy pips, beside your hull. */
  yourEnergy: { x: 516, y: PANEL.y + 5, w: 162, h: 26 },
  /** The band labels, at the right ends of the grid lines. */
  bands: { x: VIEW.x + VIEW.w - 292, y: BAND_Y[0] - 42, w: 288, h: BAND_Y[2] - BAND_Y[0] + 48 },
  /** The deck inspector's box, over the viewport. */
  inspector: { x: VIEW.x + 20, y: VIEW.y + 20, w: VIEW.w - 40, h: VIEW.h - 30 },
} satisfies Record<string, Rect>;

/** Their hand along the viewport's bottom: its label, then a row of mini cards `w` × `h`, one every `step`. */
export const THEIR_HAND = { label: { x: 24, y: 368 }, x: 70, y: 354, w: 116, h: 46, step: 122 };

/** Their hand's area with `count` cards in it (room for one at least): the label and the row. */
export function theirHandArea(count: number): Rect {
  const left = THEIR_HAND.label.x - 4;
  const right = THEIR_HAND.x + Math.max(1, count) * THEIR_HAND.step - (THEIR_HAND.step - THEIR_HAND.w);
  return { x: left, y: THEIR_HAND.y - 6, w: right - left, h: THEIR_HAND.h + 10 };
}

/**
 * The round timer's tells: a bar in the gutter under the viewport, a glow `glow` deep round the `edge`
 * of the screen left of the log, and a countdown `count` high in the viewport's middle.
 */
export const ROUND_TIMER = {
  gutter: { y: VIEW.y + VIEW.h + 2, h: 4 },
  edge: { x: 0, y: 0, w: (VIEW.x + VIEW.w + LOG.x) / 2, h: PANEL.y + PANEL.h + VIEW.y },
  glow: 18,
  count: 120,
};

/** Where your cards come from and go: the DECK and DISCARD words on the deck button. */
export const PILE = { deck: { x: 790, y: 434 }, discard: { x: 884, y: 434 } };
/**
 * The face-off at the reveal: their row's top at `theirs`, yours at `yours`, each a column of base-action
 * plates then the cards, closer when a row would pass `margin`. The viewport dims to `scrim` behind it.
 */
export const FACEOFF = { theirs: 40, yours: 224, gap: 8, plateW: 120, plateH: 40, plateGap: 6, margin: 24, tag: 14, scrim: 0.72 };
/** How visible a band label's details are until the pointer is over it. */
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
