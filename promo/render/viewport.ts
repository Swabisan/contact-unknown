/**
 * The fight's viewport, drawn by the fight's own code and numbers at any size: its sky, the range
 * grid, the enemy ship at a band, and the shots between you. A Frame maps the fight's coordinates
 * (src/client/fightLayout.ts) onto the picture, so the same scene fills a wide cover or a banner.
 */
import * as Phaser from 'phaser';
import { BAND_Y, CX, FIGHT_SKY, GRID_BOTTOM, HORIZON, RAIL_SPREAD, SHIP_AT, VIEW, halfWidth } from '../../src/client/fightLayout';
import { Effects, fixed } from '../../src/client/fx';
import type { Point, Rect } from '../../src/client/geometry';
import { P, hex, mix } from '../../src/client/palette';
import { ShipArt } from '../../src/client/ships';
import { Starfield } from '../../src/client/starfield';
import { UI_TIMING, type HullClassId, type RangeIndex } from '../../src/data/tuning';

/** Where a part of the fight lands in the picture: `k` picture pixels to the fight's one. */
export interface Frame {
  k: number;
  at: (x: number, y: number) => Point;
}

/** The fight's `world` rect laid over the picture's `canvas` rect, scaled to its width. */
export function frame(world: Rect, canvas: Rect): Frame {
  const k = canvas.w / world.w;
  return { k, at: (x, y) => ({ x: canvas.x + (x - world.x) * k, y: canvas.y + (y - world.y) * k }) };
}

/** A moment when the engines glow brightest and the strobe is mid-flash, for a ship at rest. */
function brightMoment(): number {
  const a = UI_TIMING.ambient;
  const shine = (now: number) =>
    0.5 - 0.5 * Math.cos(((now % a.engineMs) / a.engineMs) * Math.PI * 2) + Math.max(0, 1 - Math.abs((now % a.strobeMs) / a.strobeFlashMs - 1));
  return Array.from({ length: a.strobeMs * 4 }, (_, now) => now).reduce((best, now) => (shine(now) > shine(best) ? now : best), 0);
}

/** A ship in the enemy's violet, `null` the unknown contact's diamond, the title's emblem. */
export function ship(scene: Phaser.Scene, hull: HullClassId | null, at: Point, scale: number): Phaser.GameObjects.Container {
  const art = new ShipArt(scene, hull, P.enemy);
  art.animate(brightMoment());
  return scene.add.container(at.x, at.y, art.parts).setScale(scale);
}

/** The enemy at range band `band`, as big as the fight draws it there. */
export function enemyAt(scene: Phaser.Scene, f: Frame, hull: HullClassId, band: RangeIndex) {
  const { y, scale } = SHIP_AT[band];
  return ship(scene, hull, f.at(CX, y), scale * f.k).setDepth(1);
}

/** The viewport's stars over the fight's `world` rect, as many to the area as the fight has. */
export function sky(scene: Phaser.Scene, f: Frame, world: Rect) {
  const corner = f.at(world.x, world.y);
  const area = { ...corner, w: world.w * f.k, h: world.h * f.k };
  const count = Math.round((FIGHT_SKY.count * world.w * world.h) / (VIEW.w * VIEW.h));
  const star = (rng: () => number) => {
    const s = FIGHT_SKY.star(rng);
    const x = area.x + ((s.x - VIEW.x) / VIEW.w) * area.w;
    const y = area.y + ((s.y - VIEW.y) / VIEW.h) * area.h;
    return { ...s, x, y, r: s.r * Math.max(1, f.k) };
  };
  new Starfield(scene, { ...FIGHT_SKY, area, count, star, inset: 0, quiet: undefined, twinkle: false }).draw(0);
}

/** The range grid as the fight draws it: rails to the horizon, a line every half band, `band` lit. */
export function grid(scene: Phaser.Scene, f: Frame, band: RangeIndex) {
  const g = scene.add.graphics();
  const line = (width: number, color: number, a: Point, b: Point) => g.lineStyle(width * f.k, color).lineBetween(a.x, a.y, b.x, b.y);
  line(1, hex(P.grid), f.at(VIEW.x + 8, HORIZON), f.at(VIEW.x + VIEW.w - 8, HORIZON));
  for (const side of [-1, -0.5, -0.2, 0.2, 0.5, 1]) {
    line(1, hex(Math.abs(side) === 1 ? P.rail : P.grid), f.at(CX, HORIZON), f.at(CX + side * RAIL_SPREAD, GRID_BOTTOM));
  }
  const across = (y: number) => [f.at(CX - halfWidth(y), y), f.at(CX + halfWidth(y), y)] as const;
  for (let i = 0; i < BAND_Y.length - 1; i++) line(1, hex(P.grid), ...across((BAND_Y[i] + BAND_Y[i + 1]) / 2));
  BAND_Y.forEach((y, r) => line(r === band ? 2 : 1, r === band ? hex(P.range) : mix(P.space, P.range, 0.35), ...across(y)));
}

/** The shots between you, held at one moment of their flight by the fight's own effects. */
export function shots(scene: Phaser.Scene, f: Frame) {
  const fx = new Effects(scene, 2, { x: 0, y: 0, w: scene.scale.width, h: scene.scale.height });
  const hot = hex(P.bright);
  const at = (x: number, y: number, s = 1) => fixed(f.at(x, y), s * f.k);
  return {
    /** Their energy weapon's beam from the ship at `band` to the bottom of the view, at full strength. */
    beam(band: RangeIndex, width: number) {
      const { y, scale } = SHIP_AT[band];
      // The beam's glow at the ship grows with its width and the ship's scale, so only the width takes the frame's scale.
      const from = fixed(f.at(CX + 6, y + 14), scale);
      fx.beam(from, at(CX + 150, VIEW.y + VIEW.h - 6, 1.4), { color: hex(P.kind.energy), hot, ms: 1000, width: width * f.k });
    },
    /** Your missiles climbing from both sides toward the horizon, `progress` (0 to 1) of the way each. */
    missiles(progress: number[]) {
      progress.forEach((p, i) => {
        const side = i % 2 ? 1 : -1;
        const from = f.at(CX + side * 320, VIEW.y + VIEW.h - 2);
        const via = f.at(CX + side * 390, VIEW.y + VIEW.h - 242);
        const tint = { color: hex(P.kind.missile), hot, smoke: mix(P.space, P.text, 0.35) };
        fx.missile(from, via, at(CX + side * 270, HORIZON + 6), { ...tint, ms: 1000, size: [3.5 * f.k, 0.8 * f.k], linger: true, delay: 200 - p * 1000 });
      });
    },
    /** Draw them where they are 200 ms from now. */
    draw: () => fx.update(scene.time.now + 200),
  };
}
