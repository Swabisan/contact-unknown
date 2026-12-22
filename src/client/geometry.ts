/** Points and rectangles on the screen, and the arithmetic the screens' drawing shares. No Phaser. */

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Whether `p` lies in `r`, its edges included. */
export const contains = (r: Rect, p: Point) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

/** The number t of the way from a to b. */
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** The point t of the way from a to b, in a straight line. */
export const toward = (a: Point, b: Point, t: number): Point => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });

/** The point t of the way along the curve from a to b that bends toward c. */
export function bend(a: Point, c: Point, b: Point, t: number): Point {
  const u = 1 - t;
  return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y };
}

/** The smallest rectangle round these, or null for none. */
export function bounds(rs: Rect[]): Rect | null {
  if (!rs.length) return null;
  const x = Math.min(...rs.map((r) => r.x));
  const y = Math.min(...rs.map((r) => r.y));
  return { x, y, w: Math.max(...rs.map((r) => r.x + r.w)) - x, h: Math.max(...rs.map((r) => r.y + r.h)) - y };
}

/** What of a w × h area lies outside every rect of `holes`, as rows of rectangles: what a dim covers round its lit spots. */
export function outside(holes: Rect[], w: number, h: number): Rect[] {
  if (!holes.length) return [{ x: 0, y: 0, w, h }];
  const clampY = (y: number) => Math.min(h, Math.max(0, y));
  const ys = [...new Set([0, h, ...holes.flatMap((r) => [clampY(r.y), clampY(r.y + r.h)])])].sort((a, b) => a - b);
  const parts: Rect[] = [];
  for (let i = 0; i + 1 < ys.length; i++) {
    const top = ys[i];
    const bottom = ys[i + 1];
    const cuts = holes
      .filter((r) => r.y < bottom && r.y + r.h > top)
      .map((r) => [Math.max(0, r.x), Math.min(w, r.x + r.w)] as const)
      .sort((a, b) => a[0] - b[0]);
    let x = 0;
    for (const [from, to] of cuts) {
      if (from > x) parts.push({ x, y: top, w: from - x, h: bottom - top });
      x = Math.max(x, to);
    }
    if (x < w) parts.push({ x, y: top, w: w - x, h: bottom - top });
  }
  // Whole rows first: where soft edges meet at a corner, the order decides the blend.
  return [...parts.filter((p) => p.w === w), ...parts.filter((p) => p.w !== w)];
}

/**
 * Items `widths` wide laid left to right in `room`, `gap` apart, each one that would run past the room
 * starting a new line: each item's x from the line's start, and its line, from 0.
 */
export function flow(widths: readonly number[], room: number, gap: number): { x: number; line: number }[] {
  const placed: { x: number; line: number }[] = [];
  let x = 0;
  let line = 0;
  for (const w of widths) {
    if (x > 0 && x + w > room) {
      x = 0;
      line += 1;
    }
    placed.push({ x, line });
    x += w + gap;
  }
  return placed;
}

/** A number picked at random from a up to b: the scatter of effects. */
export const rand = (a: number, b: number) => a + Math.random() * (b - a);
