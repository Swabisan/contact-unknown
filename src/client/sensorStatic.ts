/**
 * Sensor static: what your sensors can't show yet is covered by patches of crawling dashes.
 * The fight adds its patches with each render and calls update() every frame; the static
 * moves on every `UI_TIMING.ambient.staticStepMs`.
 */
import type * as Phaser from 'phaser';
import { UI_TIMING } from '../data/tuning';
import type { Rect } from './geometry';
import { hex, mix, P } from './palette';
import { addGraphics, addText } from './ui';

interface Patch extends Rect {
  g: Phaser.GameObjects.Graphics;
}

export class SensorStatic {
  private patches: Patch[] = [];
  private step = -1;

  constructor(private readonly scene: Phaser.Scene) {}

  /** Forget the patches: the render that drew them is being replaced. */
  clear() {
    this.patches = [];
  }

  /** A patch of static over `area`, drawn into `into`, with its caption on top. */
  add(into: Phaser.GameObjects.Container, { x, y, w, h }: Rect, caption?: string) {
    const patch = { g: addGraphics(this.scene, into), x, y, w, h };
    this.patches.push(patch);
    drawPatch(patch, this.scene.time.now);
    if (caption) addText(this.scene, into, x + 8, y + h / 2 - 9, caption, 12, P.dim, undefined, P.panel);
  }

  update(now: number) {
    const step = Math.floor(now / UI_TIMING.ambient.staticStepMs);
    if (step === this.step) return;
    this.step = step;
    for (const patch of this.patches) drawPatch(patch, now);
  }
}

/**
 * One patch of static at a moment: rows of dashes, each row's pattern fixed by its place and
 * sliding sideways at its own speed and direction, with a brighter scan line rolling down.
 */
function drawPatch({ g, x, y, w, h }: Patch, now: number) {
  g.clear();
  g.fillStyle(hex(P.static));
  g.fillRect(x, y, w, h);
  let seed = (x * 7919 + y * 104729) & 0x7fffffff;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const t = now / 1000;
  const inner = w - 4; // the pattern repeats across the patch's inside, so it wraps without a seam
  const scan = y + ((t * UI_TIMING.ambient.staticCrawl * 1.5) % (h + 24)) - 12;
  for (let yy = y + 2; yy < y + h - 1; yy += 3) {
    const speed = (0.4 + rnd() * 0.9) * (rnd() < 0.5 ? -1 : 1);
    const shift = (((t * UI_TIMING.ambient.staticCrawl * speed) % inner) + inner) % inner;
    const lit = Math.max(0, 1 - Math.abs(yy - scan) / 10);
    g.lineStyle(1, lit > 0 ? mix(P.staticLine, P.dim, lit * 0.45) : hex(P.staticLine));
    let at = rnd() * 12;
    while (at < inner) {
      const len = 3 + rnd() * 18;
      const gap = 4 + rnd() * 16;
      // A dash, slid along and wrapped round: it may come out in two pieces.
      const a = (at + shift) % inner;
      const b = a + Math.min(len, inner - at);
      g.lineBetween(x + 2 + a, yy, x + 2 + Math.min(b, inner), yy);
      if (b > inner) g.lineBetween(x + 2, yy, x + 2 + (b - inner), yy);
      at += len + gap;
    }
  }
}
