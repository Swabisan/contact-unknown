/**
 * Each picture the promo page draws, by name: the scene it lays out at the size it is given.
 * The fight's parts come from viewport.ts; the title is the game's own (TEXT.title.name).
 */
import * as Phaser from 'phaser';
import { CX, GRID_BOTTOM, HORIZON, VIEW } from '../../src/client/fightLayout';
import { FONT } from '../../src/client/icons';
import type { Rect } from '../../src/client/geometry';
import { P, hex } from '../../src/client/palette';
import { TEXT } from '../../src/data/text';
import { enemyAt, frame, grid, ship, shots, sky, type Frame } from './viewport';

export interface Art {
  draw: (scene: Phaser.Scene, w: number, h: number) => void;
  /** Drawn on nothing, and cropped to what is drawn plus this margin. */
  transparent?: { margin: number };
}

/** The game's title in its font, centered on `x` when `centered`, else from `x`. */
function title(scene: Phaser.Scene, x: number, y: number, size: number, centered: boolean) {
  return scene.add
    .text(x, y, TEXT.title.name, { fontFamily: FONT, fontSize: `${size}px`, color: P.text })
    .setOrigin(centered ? 0.5 : 0, 0.5)
    .setDepth(4);
}

/** The short orange rule under the title, as the covers and the title screen draw it. */
function rule(scene: Phaser.Scene, x: number, y: number, w: number) {
  scene.add.rectangle(x, y, w, Math.max(2, w / 26), hex(P.you)).setOrigin(0, 0.5).setDepth(4);
}

/**
 * Space thickening from clear at `from` to solid at `to` along one axis, and solid past `to`:
 * the fight fading into the page behind the words.
 */
function fade(scene: Phaser.Scene, axis: 'x' | 'y', from: number, to: number) {
  const { width, height } = scene.scale;
  const steps = 48;
  const step = (to - from) / steps;
  const g = scene.add.graphics().setDepth(3);
  const band = (at: number, size: number, alpha: number) => {
    const [a, b] = [Math.min(at, at + size), Math.abs(size)];
    g.fillStyle(hex(P.space), alpha);
    if (axis === 'x') g.fillRect(a, 0, b, height);
    else g.fillRect(0, a, width, b);
  };
  for (let i = 0; i < steps; i++) band(from + step * i, step * 1.02, ((i + 1) / steps) ** 2);
  const edge = to > from ? (axis === 'x' ? width : height) : 0; // the picture's edge past `to`
  band(to, edge - to, 1);
}

/** The viewport with the enemy at Close and their beam on you; your missiles climbing, each `missiles` of its way. */
function closeFight(scene: Phaser.Scene, f: Frame, world: Rect, missiles: number[] = []) {
  sky(scene, f, world);
  grid(scene, f, 2);
  enemyAt(scene, f, 'corvette', 2);
  const fire = shots(scene, f);
  fire.beam(2, 5);
  fire.missiles(missiles);
  fire.draw();
}

/** The whole viewport at 21:9, no words: the featured spot lays the logo over it. */
function wide(scene: Phaser.Scene, w: number, h: number) {
  const span = (VIEW.h * w) / h;
  const world = { x: CX - span / 2, y: VIEW.y, w: span, h: VIEW.h };
  closeFight(scene, frame(world, { x: 0, y: 0, w, h }), world, [0.72, 0.64]);
}

/** The close fight above the title and its rule. */
function coverGameplay(scene: Phaser.Scene, w: number, h: number) {
  const world = { x: CX - w / 2, y: HORIZON - 42, w, h };
  const f = frame(world, { x: 0, y: 0, w, h });
  closeFight(scene, f, world);
  fade(scene, 'y', f.at(0, GRID_BOTTOM - 24).y, h * 0.68);
  title(scene, w / 2, h * 0.75, w / 11.5, true);
  rule(scene, w / 2 - w / 16, h * 0.87, w / 8);
}

/** The title screen's emblem on stars, above the title and its rule. */
function coverEmblem(scene: Phaser.Scene, w: number, h: number) {
  const f = frame(VIEW, { x: 0, y: 0, w: (VIEW.w * h) / VIEW.h, h });
  sky(scene, f, VIEW);
  ship(scene, null, { x: w / 2, y: h * 0.36 }, w / 230);
  title(scene, w / 2, h * 0.74, w / 11.5, true);
  rule(scene, w / 2 - w / 16, h * 0.86, w / 8);
}

/** The title and its rule on the left; on the right, a Monitor on the horizon at Long. */
function banner(scene: Phaser.Scene, w: number, h: number) {
  const art = { x: w * 0.5, y: 0, w: w * 0.5, h };
  const world = { x: CX - 320, y: HORIZON - 50, w: 640, h: (h * 640) / art.w };
  const f = frame(world, art);
  sky(scene, f, world);
  grid(scene, f, 0);
  enemyAt(scene, f, 'monitor', 0);
  fade(scene, 'x', w * 0.66, w * 0.5);
  title(scene, h * 0.24, h * 0.44, h * 0.27, false);
  rule(scene, h * 0.24, h * 0.7, h * 0.4);
}

/** The emblem on space, filling the square. */
function favicon(scene: Phaser.Scene, w: number, h: number) {
  ship(scene, null, { x: w / 2, y: h / 2 + h / 64 }, w / 92);
}

/** The emblem beside the title, light letters with a dark edge so they read on white or black. */
function logo(scene: Phaser.Scene, _w: number, h: number) {
  const size = h * 0.27;
  ship(scene, null, { x: size, y: h / 2 }, size / 44);
  scene.add
    .text(size * 1.95, h / 2, TEXT.title.name, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: 'bold', color: P.text, stroke: P.ink, strokeThickness: size / 11 })
    .setOrigin(0, 0.5);
}

export const ART: Record<string, Art> = {
  wide: { draw: wide },
  coverGameplay: { draw: coverGameplay },
  coverEmblem: { draw: coverEmblem },
  banner: { draw: banner },
  favicon: { draw: favicon },
  logo: { draw: logo, transparent: { margin: 24 } },
};
