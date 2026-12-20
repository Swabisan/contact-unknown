/**
 * The range bands' labels, at the right ends of the grid lines: each band's name and icon, and its details,
 * each weapon kind's strength there, Tackle's reach and the disengage toll, in fixed slots so the rows line
 * up. The details stay faint until pointed at, fading in under the pointer and out after.
 */
import type * as Phaser from 'phaser';
import { TEXT } from '../data/text';
import { RANGE_NAMES, TUNING, UI_TIMING, WEAPON_KINDS, type RangeIndex } from '../data/tuning';
import { fill } from '../rules/words';
import { BAND_GHOST, BAND_Y, VIEW } from './fightLayout';
import type { Point, Rect } from './geometry';
import { bandIcon, kindIcon, meter, runIcon, tackleIcon } from './icons';
import { hex, mix, P } from './palette';
import { addGraphics, addText } from './ui';

/** A band's details, and the area that shows them. */
interface Details extends Rect {
  band: RangeIndex;
  row: Phaser.GameObjects.Container;
}

export class BandLabels {
  private details: Details[] = []; // set by each render
  private readonly shown = [BAND_GHOST, BAND_GHOST, BAND_GHOST]; // each band's details' alpha now, kept across renders

  constructor(private readonly scene: Phaser.Scene) {}

  /** Forget the labels: the render that drew them is being replaced. */
  clear() {
    this.details = [];
  }

  /** Each band's label, into `layer`; `at` is the band the ships are in, drawn bright. */
  draw(layer: Phaser.GameObjects.Container, at: RangeIndex) {
    this.details = BAND_Y.map((y, r) => this.label(layer, r as RangeIndex, y, r === at));
  }

  /** Each frame: fades each band's details in while `pointer` is over its label, and out after. Null: nothing is pointed at. */
  update(delta: number, pointer: Point | null) {
    const step = ((1 - BAND_GHOST) * delta) / UI_TIMING.bandHoverMs;
    for (const d of this.details) {
      const over = pointer !== null && pointer.x >= d.x && pointer.x <= d.x + d.w && pointer.y >= d.y && pointer.y <= d.y + d.h;
      const to = over ? 1 : BAND_GHOST;
      const now = this.shown[d.band];
      this.shown[d.band] = now < to ? Math.min(to, now + step) : Math.max(to, now - step);
      d.row.setAlpha(this.shown[d.band]);
    }
  }

  /** Band r's label at the end of its grid line at `y`; `on`: the ships are in it. */
  private label(layer: Phaser.GameObjects.Container, r: RangeIndex, y: number, on: boolean): Details {
    const { scene } = this;
    const right = VIEW.x + VIEW.w - 10;
    const ink = (c: string) => (on ? hex(c) : mix(P.space, c, 0.5));
    const name = addText(scene, layer, 0, y - 36, RANGE_NAMES[r].toUpperCase(), 13, on ? P.bright : P.dim);
    name.setX(right - name.width);
    bandIcon(addGraphics(scene, layer), r, right - name.width - 14, y - 28, 16, ink(on ? P.range : P.dim));

    // The details, right to left: the toll, Tackle, then the kinds.
    const row = scene.add.container(0, 0).setAlpha(this.shown[r]);
    layer.add(row);
    const g = addGraphics(scene, row);
    const cy = y - 12;
    let x = right;
    const run = r <= TUNING.disengage.closest;
    if (run) {
      const toll = addText(scene, row, 0, cy - 8, fill(TEXT.fight.toll, { toll: TUNING.disengage.toll[r] }), 12, on ? P.text : P.dim);
      toll.setX(right - toll.width);
    }
    x -= 18;
    runIcon(g, x - 6, cy, 12, ink(P.text), 1, !run);
    x -= 12 + 10;
    if (TUNING.tackle.ranges.includes(r)) tackleIcon(g, x - 7, cy, 14, ink(P.text));
    x -= 14 + 10;
    for (const k of [...WEAPON_KINDS].reverse()) {
      meter(g, x - 22, cy - 3, 22, 6, TUNING.weapons[k].bands[r], ink(P.kind[k]));
      kindIcon(g, k, x - 22 - 9, cy, 11, ink(P.kind[k]));
      x -= 22 + 3 + 11 + 9;
    }
    // The area that shows them: the whole label, from the last kind's icon to the viewport's edge, down to the band's line.
    const left = x + 4;
    return { band: r, row, x: left, y: y - 40, w: VIEW.x + VIEW.w - left, h: 44 };
  }
}
