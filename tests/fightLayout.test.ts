import { describe, expect, it } from 'vitest';
import { BAND_Y, CX, SHOT, shotLine, shotPlace } from '../src/client/fightLayout';

describe('shots in flight on the grid', () => {
  it('waits on the line of the round it lands: theirs fall toward you, yours climb toward them', () => {
    expect([2, 1, 0].map((landsIn) => shotLine(landsIn, false))).toEqual([0, 1, 2]);
    expect([2, 1, 0].map((landsIn) => shotLine(landsIn, true))).toEqual([2, 1, 0]);
    expect(shotLine(5, false)).toBe(0);
  });

  it('puts theirs right of the middle and yours left, growing theirs as they near', () => {
    const far = shotPlace(false, 0, 0, 2);
    const near = shotPlace(false, 2, 0, 0);
    const mine = shotPlace(true, 0, 0, 0);
    expect(far.x).toBeGreaterThan(CX);
    expect(mine.x + SHOT.w * mine.scale).toBeLessThan(CX);
    expect(near.scale).toBeGreaterThan(far.scale);
    expect(far.y).toBe(BAND_Y[0] + SHOT.below);
  });

  it('stacks marks sharing a line two deep, then in columns', () => {
    const [a, b, c] = [0, 1, 2].map((lane) => shotPlace(false, 1, lane, 1));
    expect(b.x).toBe(a.x);
    expect(b.y).toBe(a.y + SHOT.rowGap);
    expect(c.x).toBe(a.x + SHOT.colGap);
    expect(c.y).toBe(a.y);
  });
});
