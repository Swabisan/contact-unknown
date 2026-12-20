/** Stars drifting slowly across a sky, every sky rolled by one recipe from one fixed seed, so it is the same on every visit. */
import type * as Phaser from 'phaser';
import { UI_TIMING } from '../data/tuning';
import { mulberry32, pick, type Rng } from '../rules/rng';
import type { Rect } from './geometry';
import { wave } from './motion';
import { hex, P } from './palette';

export interface Star {
  x: number; // where it started, before drifting
  y: number;
  r: number;
  alpha: number;
  color: number;
  depth: number; // its share of the drift speed
  bright: boolean;
  phase: number; // where in its twinkle it starts
}

export interface Sky {
  /** The space it fills. Its stars wrap round inside it, `inset` in from its left and right edges. */
  area: Rect;
  inset: number;
  /** The display depths of the space and of the stars in front of it. */
  depth: { space: number; stars: number };
  /** How many stars, rolled one after another by `star` from the seed every sky shares, in the palette's star colors. */
  count: number;
  star(rng: Rng): Star;
  /** The bright stars twinkle. */
  twinkle: boolean;
  /** Where the sky has text over it, stars dim and shrink so none reads as punctuation. */
  quiet?: { top: number; bottom: number; right: number; fade: number };
}

/** From `min` up to `min + spread`. */
interface Spread {
  min: number;
  spread: number;
}

/** What sets a sky apart; `starrySky` adds the recipe every sky's stars share. */
export interface SkyLook extends Omit<Sky, 'star'> {
  /** How strongly its stars shine: a bright one, and a faint one. */
  alpha: { bright: Spread; faint: Spread };
  /**
   * Whether a faint star's depth is rolled before its place, or after its color. A sky's stars come from
   * one stream of rolls, so the order is part of where they fall.
   */
  depthFirst: boolean;
}

/** Every sky's stars are rolled from this seed. */
const SEED = 1977;
/**
 * What every sky's stars share: one in `brightShare` is bright, and their radius by how bright they are.
 * A faint star drifts at its `depth` share of the drift speed; a bright one is nearest, at 1.
 */
const STAR = {
  brightShare: 0.07,
  r: { bright: { min: 1.2, spread: 0.8 }, faint: { min: 0.5, spread: 0.6 } },
  depth: { min: 0.25, spread: 0.45 },
};

const roll = (rng: Rng, { min, spread }: Spread) => min + rng() * spread;
const rollDepth = (rng: Rng, bright: boolean) => (bright ? 1 : roll(rng, STAR.depth));

/** A sky whose stars follow the one recipe, with what sets it apart. In a sky that twinkles, each star starts at its own place in the twinkle. */
export function starrySky(look: SkyLook): Sky {
  const { alpha, depthFirst, ...sky } = look;
  const { area, twinkle } = sky;
  return {
    ...sky,
    star: (rng) => {
      const bright = rng() < STAR.brightShare;
      const first = depthFirst ? rollDepth(rng, bright) : null;
      const x = area.x + rng() * area.w;
      const y = area.y + rng() * area.h;
      const r = roll(rng, bright ? STAR.r.bright : STAR.r.faint);
      const shine = roll(rng, bright ? alpha.bright : alpha.faint);
      const color = hex(pick(P.stars, rng));
      const depth = first ?? rollDepth(rng, bright);
      const phase = twinkle ? rng() : 0;
      return { x, y, r, alpha: shine, color, depth, bright, phase };
    },
  };
}

export class Starfield {
  private readonly space: Phaser.GameObjects.Graphics;
  private readonly g: Phaser.GameObjects.Graphics;
  private stars: Star[] = [];

  constructor(
    scene: Phaser.Scene,
    private readonly sky: Sky,
  ) {
    this.space = scene.add.graphics().setDepth(sky.depth.space);
    this.g = scene.add.graphics().setDepth(sky.depth.stars);
    this.repaint();
  }

  /** Lay the sky out again in the palette's colors: none in a palette without stars. */
  repaint() {
    const { area } = this.sky;
    this.space.clear();
    this.space.fillStyle(hex(P.space));
    this.space.fillRect(area.x, area.y, area.w, area.h);
    const rng = mulberry32(SEED);
    this.stars = !P.stars.length ? [] : Array.from({ length: this.sky.count }, () => this.sky.star(rng));
  }

  /** The stars where their drift has taken them by `now`. */
  draw(now: number) {
    const g = this.g;
    g.clear();
    const { area, inset, quiet, twinkle } = this.sky;
    const left = area.x + inset;
    const span = area.w - 2 * inset;
    const drift = (now / 1000) * UI_TIMING.ambient.starDrift;
    for (const s of this.stars) {
      const x = left + ((((s.x - left - drift * s.depth) % span) + span) % span);
      // 1 in the open, 0 where the sky has text: there a star dims to half and shrinks to a plain dot.
      const open = !quiet ? 1 : s.y < quiet.top || s.y > quiet.bottom ? 0 : Math.min(1, Math.max(0, (quiet.right - x) / quiet.fade));
      const shine = twinkle && s.bright ? 0.75 + 0.25 * wave(now, UI_TIMING.ambient.twinkleMs, s.phase) : 1;
      const r = quiet && s.bright ? 0.8 + (s.r - 0.8) * open : s.r;
      g.fillStyle(s.color, s.alpha * shine * (0.5 + 0.5 * open));
      g.fillCircle(x, s.y, r);
    }
  }
}
