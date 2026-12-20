// The game's starfield as a PNG: the sky the title and the screens between fights draw (SCREEN_SKY in src/client/ui.ts,
// its stars rolled by starrySky in src/client/starfield.ts), seed 1977, in the Dusk palette's star colors on its space color. At 1920x1080 it is the game's own
// 1280x720 sky at 1.5x; at other sizes it keeps that density and star size. Stars that cross an edge
// wrap to the other side, so the picture tiles seamlessly.
//
//   node promo/starfield.mjs                         promo/starfield-1920x1080.png
//   node promo/starfield.mjs --size 2560x1440
//   node promo/starfield.mjs --transparent           stars only, to lay over another color
//
// Plain Node, no dependencies. The numbers mirror ui.ts, starfield.ts and palette.ts; if those change, change them here.
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { deflateSync } from 'node:zlib';

const { values: o } = parseArgs({ options: { size: { type: 'string', default: '1920x1080' }, transparent: { type: 'boolean', default: false }, out: { type: 'string' } } });
const [W, H] = o.size.split('x').map(Number);
if (!(W > 0 && H > 0)) throw new Error(`--size wants WxH, got ${o.size}`);
const out = o.out ?? new URL(`starfield-${W}x${H}${o.transparent ? '-transparent' : ''}.png`, import.meta.url).pathname;

const SPACE = '#0a0912'; // P.space, Dusk
const COLORS = ['#fff8ea', '#efe6d2', '#efe6d2', '#ffd6a8', '#ffc4de', '#c9c0ff']; // P.stars, Dusk
const SCALE = 1.5; // star size: the game's 1280-wide sky shown 1920 wide
const COUNT = Math.round((220 * W * H) / (1920 * 1080)); // the game's 220 stars per screen

// mulberry32, as src/rules/rng.ts
let counter = 1977 >>> 0;
const rng = () => {
  counter = (counter + 0x6d2b79f5) >>> 0;
  let t = counter;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);

// The same draws in the same order as starrySky's recipe for SCREEN_SKY, so 1920x1080 is the game's sky exactly.
const stars = Array.from({ length: COUNT }, () => {
  const bright = rng() < 0.07;
  const x = rng() * W, y = rng() * H;
  const r = (bright ? 1.2 + rng() * 0.8 : 0.5 + rng() * 0.6) * SCALE;
  const alpha = bright ? 0.6 + rng() * 0.3 : 0.12 + rng() * 0.35;
  const color = hex(COLORS[Math.floor(rng() * COLORS.length)]);
  if (!bright) rng(); // depth: how fast it drifts in the game
  return { x, y, r, alpha, color };
});

// Premultiplied RGBA, each star a disc 4x4 supersampled, drawn at every wrap that touches the picture.
const px = new Float32Array(W * H * 4);
for (const s of stars)
  for (const ox of [-W, 0, W])
    for (const oy of [-H, 0, H]) {
      const cx = s.x + ox, cy = s.y + oy;
      if (cx + s.r + 1 < 0 || cy + s.r + 1 < 0 || cx - s.r - 1 >= W || cy - s.r - 1 >= H) continue;
      for (let y = Math.max(0, Math.floor(cy - s.r - 1)); y <= Math.min(H - 1, Math.ceil(cy + s.r + 1)); y++)
        for (let x = Math.max(0, Math.floor(cx - s.r - 1)); x <= Math.min(W - 1, Math.ceil(cx + s.r + 1)); x++) {
          let hits = 0;
          for (let sy = 0; sy < 4; sy++)
            for (let sx = 0; sx < 4; sx++) {
              const dx = x + (sx + 0.5) / 4 - cx, dy = y + (sy + 0.5) / 4 - cy;
              if (dx * dx + dy * dy <= s.r * s.r) hits++;
            }
          const a = (hits / 16) * s.alpha;
          if (!a) continue;
          const i = (y * W + x) * 4;
          for (let k = 0; k < 3; k++) px[i + k] = s.color[k] * a + px[i + k] * (1 - a);
          px[i + 3] = a + px[i + 3] * (1 - a);
        }
    }

// Rows for the PNG: over the space color, or straight alpha when transparent.
const bg = hex(SPACE);
const row = W * (o.transparent ? 4 : 3) + 1;
const raw = Buffer.alloc(row * H);
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, a = px[i + 3];
    if (o.transparent) {
      const p = y * row + 1 + x * 4;
      for (let k = 0; k < 3; k++) raw[p + k] = a ? Math.round(Math.min(1, px[i + k] / a) * 255) : 0;
      raw[p + 3] = Math.round(a * 255);
    } else {
      const p = y * row + 1 + x * 3;
      for (let k = 0; k < 3; k++) raw[p + k] = Math.round(Math.min(1, px[i + k] + bg[k] * (1 - a)) * 255);
    }
  }

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (b) => {
  let c = 0xffffffff;
  for (const v of b) c = crcTable[(c ^ v) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const td = Buffer.concat([Buffer.from(type), data]);
  const len = Buffer.alloc(4), sum = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  sum.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, sum]);
};
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = o.transparent ? 6 : 2; // RGBA or RGB
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
writeFileSync(out, png);
console.log(`${out}: ${W}x${H}, ${COUNT} stars, ${(png.length / 1024).toFixed(0)} KB`);
