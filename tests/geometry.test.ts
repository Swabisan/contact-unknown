/** Shapes the screens share (src/client/geometry.ts): what a dim covers round the spots it leaves lit. */
import { describe, expect, it } from 'vitest';
import { outside, type Rect } from '../src/client/geometry';

const W = 100;
const H = 80;
const area = (rs: Rect[]) => rs.reduce((a, r) => a + r.w * r.h, 0);
const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('the parts outside a set of spots', () => {
  it('covers the whole area with no spot', () => {
    expect(outside([], W, H)).toEqual([{ x: 0, y: 0, w: W, h: H }]);
  });

  it('leaves one spot lit with the four rects round it', () => {
    const spot = { x: 20, y: 10, w: 30, h: 20 };
    const parts = outside([spot], W, H);
    expect(parts).toHaveLength(4);
    expect(area(parts)).toBe(W * H - spot.w * spot.h);
    for (const p of parts) expect(overlaps(p, spot)).toBe(false);
  });

  it('leaves two spots lit, side by side or overlapping in height, and covers all the rest once', () => {
    const spots = [{ x: 5, y: 5, w: 20, h: 40 }, { x: 60, y: 20, w: 30, h: 10 }];
    const parts = outside(spots, W, H);
    expect(area(parts)).toBe(W * H - area(spots));
    for (const p of parts) for (const s of spots) expect(overlaps(p, s)).toBe(false);
    for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) expect(overlaps(parts[i], parts[j])).toBe(false);
  });

  it('keeps to the area when a spot runs past its edge', () => {
    const parts = outside([{ x: -10, y: -10, w: 30, h: 30 }], W, H);
    expect(area(parts)).toBe(W * H - 20 * 20);
    for (const p of parts) expect(p.x >= 0 && p.y >= 0 && p.x + p.w <= W && p.y + p.h <= H).toBe(true);
  });
});
