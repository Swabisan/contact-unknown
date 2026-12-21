/**
 * The viewport's frame and grid: rails converging on the horizon, a faint line every half band, and each
 * range band's line in the range color, bright where the ships are. That band's line breathes, and a ping
 * runs out from the middle to the rails, every pulse. The grid redraws with each render, into the fight's
 * layer; the pulse redraws every frame on a graphics of its own, over the grid.
 */
import type * as Phaser from 'phaser';
import { UI_TIMING, type RangeIndex } from '../data/tuning';
import { BAND_Y, CX, GRID_BOTTOM, HORIZON, RAIL_SPREAD, VIEW, halfWidth } from './fightLayout';
import { wave } from './motion';
import { hex, mix, P } from './palette';
import { addGraphics, addRect } from './ui';

/** The pulse sits over the grid's layer (0) and under the enemy ship (1). */
const PULSE_DEPTH = 0.5;
/** The rails, as shares of RAIL_SPREAD either side of the middle; the outermost are drawn brighter. */
const RAILS = [-1, -0.5, -0.2, 0.2, 0.5, 1];

export class ViewportGrid {
  private readonly pulse: Phaser.GameObjects.Graphics;
  private band: { y: number; color: string } | null = null; // the band the ships are in, set by each render

  constructor(private readonly scene: Phaser.Scene) {
    this.pulse = scene.add.graphics().setDepth(PULSE_DEPTH);
  }

  /** Forget the band: the render that drew it is being replaced. */
  clear() {
    this.band = null;
  }

  /** The frame and the grid, into `layer`, with the ships at band `range`. */
  draw(layer: Phaser.GameObjects.Container, range: RangeIndex) {
    addRect(this.scene, layer, VIEW.x, VIEW.y, VIEW.w, VIEW.h, hex(P.space), hex(P.edge), 1, 0); // the frame only: the backdrop is space
    const g = addGraphics(this.scene, layer);
    g.lineStyle(1, hex(P.grid));
    g.lineBetween(VIEW.x + 8, HORIZON, VIEW.x + VIEW.w - 8, HORIZON);
    for (const f of RAILS) {
      g.lineStyle(1, hex(Math.abs(f) === 1 ? P.rail : P.grid));
      g.lineBetween(CX, HORIZON, CX + f * RAIL_SPREAD, GRID_BOTTOM);
    }
    for (let i = 0; i < BAND_Y.length - 1; i++) {
      const y = (BAND_Y[i] + BAND_Y[i + 1]) / 2;
      g.lineStyle(1, hex(P.grid));
      g.lineBetween(CX - halfWidth(y), y, CX + halfWidth(y), y);
    }
    BAND_Y.forEach((y, r) => {
      const on = r === range;
      g.lineStyle(on ? 2 : 1, on ? hex(P.range) : mix(P.space, P.range, 0.35));
      g.lineBetween(CX - halfWidth(y), y, CX + halfWidth(y), y);
      if (on) this.band = { y, color: P.range };
    });
  }

  /** Each frame: the band's line breathes, and the ping runs out from the middle to the rails. */
  update(now: number) {
    const g = this.pulse;
    g.clear();
    const band = this.band;
    if (!band) return;
    const color = hex(band.color);
    const hw = halfWidth(band.y);
    const breath = wave(now, UI_TIMING.ambient.pulseMs);
    g.lineStyle(7, color, 0.06 + 0.1 * breath);
    g.lineBetween(CX - hw, band.y, CX + hw, band.y);
    const p = (now % UI_TIMING.ambient.pulseMs) / UI_TIMING.ambient.pulseMs;
    const reach = hw * Math.sin((p * Math.PI) / 2);
    const len = 46 * (1 - p * 0.5);
    for (const side of [-1, 1]) {
      const head = CX + side * reach;
      const tail = CX + side * Math.max(0, reach - len);
      g.lineStyle(5, color, 0.22 * (1 - p));
      g.lineBetween(tail, band.y, head, band.y);
      g.lineStyle(2, hex(P.bright), 0.85 * (1 - p));
      g.lineBetween(CX + side * Math.max(0, reach - len * 0.35), band.y, head, band.y);
    }
  }
}
