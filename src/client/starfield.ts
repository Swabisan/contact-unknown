/**
 * Stars drifting slowly across a sky, as out of the cockpit, at UI_TIMING.ambient.starDrift, over the
 * space behind them. Every screen has one behind it (ui.ts) and the fight has one in its viewport
 * (fightLayout.ts): each sky comes from its own fixed seed, so it is the same on every visit and in
 * every palette's star colors.
 */
import * as Phaser from 'phaser';
import { UI_TIMING } from '../data/tuning';
import { mulberry32, type Rng } from '../rules/rng';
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
  /** How many stars, rolled one after another from `seed` by `star`, in the palette's star colors. */
  count: number;
  seed: number;
  star(rng: Rng): Star;
  /** The bright stars twinkle. */
  twinkle: boolean;
  /**
   * Where the sky has text over it, stars stay faint, so none reads as punctuation: above `top`,
   * below `bottom`, and right of `right`, fading over `fade`. There a star dims to half and shrinks.
   */
  quiet?: { top: number; bottom: number; right: number; fade: number };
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
    const rng = mulberry32(this.sky.seed);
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
