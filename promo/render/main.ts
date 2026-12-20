/**
 * The promo page: draws the picture `?asset=NAME&w=W&h=H` names (art.ts) on a canvas of that size,
 * then hands it back as window.__promo for promo/build.mjs to save. Math.random is seeded, so the
 * same checkout draws the same picture.
 */
import * as Phaser from 'phaser';
import { P } from '../../src/client/palette';
import { mulberry32 } from '../../src/rules/rng';
import { ART } from './art';

declare global {
  interface Window {
    /** The picture as PNG data URLs: `png` the asset, `check` how it reads small or on other backgrounds. */
    __promo?: { png: string; check?: string };
  }
}

const SEED = 1977;
/** Frames drawn before the picture is taken, so every part of the scene has rendered once. */
const SETTLE_FRAMES = 3;
/** Widths the favicon's check shows it at, as browsers do. */
const ICON_SIZES = [64, 32, 16];
/** Backgrounds the logo's check lays it on: itch's light and dark pages, and the game's space. */
const LOGO_BACKS = ['#ffffff', '#000000', P.space];
const CHECK_WIDTH = 480;

Math.random = mulberry32(SEED);
const query = new URLSearchParams(location.search);
const name = query.get('asset') ?? '';
const [width, height] = [Number(query.get('w')), Number(query.get('h'))];
const art = ART[name];
if (!art) throw new Error(`no promo picture named "${name}": ${Object.keys(ART).join(', ')}`);

/** The canvas copied, cropped to what is drawn plus `margin` when it is given. */
function copy(source: HTMLCanvasElement, margin?: number): HTMLCanvasElement {
  const whole = document.createElement('canvas');
  [whole.width, whole.height] = [source.width, source.height];
  const cx = whole.getContext('2d')!;
  cx.drawImage(source, 0, 0);
  if (margin === undefined) return whole;
  const { data } = cx.getImageData(0, 0, whole.width, whole.height);
  const box = { x0: whole.width, y0: whole.height, x1: 0, y1: 0 };
  for (let y = 0; y < whole.height; y++)
    for (let x = 0; x < whole.width; x++)
      if (data[(y * whole.width + x) * 4 + 3] > 0) Object.assign(box, { x0: Math.min(box.x0, x), y0: Math.min(box.y0, y), x1: Math.max(box.x1, x), y1: Math.max(box.y1, y) });
  const out = document.createElement('canvas');
  [out.width, out.height] = [box.x1 - box.x0 + 1 + 2 * margin, box.y1 - box.y0 + 1 + 2 * margin];
  out.getContext('2d')!.drawImage(whole, box.x0 - margin, box.y0 - margin, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}

/** `picture` drawn at each size on each background, in a row, for a person to judge. */
function sheet(picture: HTMLCanvasElement, tiles: { back: string; w: number }[]): string {
  const pad = 16;
  const h = (w: number) => Math.round((w * picture.height) / picture.width);
  const out = document.createElement('canvas');
  out.width = tiles.reduce((sum, t) => sum + t.w + 2 * pad, 0);
  out.height = Math.max(...tiles.map((t) => h(t.w))) + 2 * pad;
  const cx = out.getContext('2d')!;
  cx.imageSmoothingQuality = 'high';
  tiles.reduce((x, t) => {
    cx.fillStyle = t.back;
    cx.fillRect(x, 0, t.w + 2 * pad, out.height);
    cx.drawImage(picture, x + pad, pad, t.w, h(t.w));
    return x + t.w + 2 * pad;
  }, 0);
  return out.toDataURL('image/png');
}

function handBack(canvas: HTMLCanvasElement) {
  const picture = copy(canvas, art.transparent?.margin);
  const check = art.transparent
    ? sheet(picture, LOGO_BACKS.map((back) => ({ back, w: CHECK_WIDTH })))
    : width === height
      ? sheet(picture, ['#ffffff', '#202124'].flatMap((back) => ICON_SIZES.map((w) => ({ back, w }))))
      : undefined;
  window.__promo = { png: picture.toDataURL('image/png'), check };
}

new Phaser.Game({
  type: Phaser.CANVAS,
  width,
  height,
  transparent: Boolean(art.transparent),
  backgroundColor: P.space,
  scale: { mode: Phaser.Scale.NONE },
  banner: false,
  scene: {
    create(this: Phaser.Scene) {
      art.draw(this, width, height);
      let frames = 0;
      this.game.events.on('postrender', () => {
        if (++frames === SETTLE_FRAMES) handBack(this.game.canvas);
      });
    },
  },
});
