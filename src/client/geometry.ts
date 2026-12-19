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

/** A number picked at random from a up to b: the scatter of effects. */
export const rand = (a: number, b: number) => a + Math.random() * (b - a);
