import { describe, expect, it } from 'vitest';
import { starrySky, type Sky, type SkyLook } from '../src/client/starfield';
import { mulberry32 } from '../src/rules/rng';

const look: SkyLook = {
  area: { x: 100, y: 50, w: 300, h: 200 },
  inset: 0,
  depth: { space: 0, stars: 0 },
  count: 500,
  alpha: { bright: { min: 0.6, spread: 0.3 }, faint: { min: 0.1, spread: 0.3 } },
  twinkle: false,
  depthFirst: false,
};

const starsOf = (sky: Sky) => {
  const rng = mulberry32(1);
  return Array.from({ length: sky.count }, () => sky.star(rng));
};

describe("one recipe for every sky's stars", () => {
  it("scatters them over the sky's area, the bright ones nearest and shining as the sky says", () => {
    const stars = starsOf(starrySky(look));
    for (const s of stars) {
      expect(s.x >= 100 && s.x < 400 && s.y >= 50 && s.y < 250).toBe(true);
      const shine = s.bright ? look.alpha.bright : look.alpha.faint;
      expect(s.alpha >= shine.min && s.alpha <= shine.min + shine.spread).toBe(true);
      expect(s.bright ? s.depth === 1 : s.depth < 1).toBe(true);
    }
    expect(stars.some((s) => s.bright) && stars.some((s) => !s.bright)).toBe(true);
  });

  it('starts each star at its own place in the twinkle only in a sky that twinkles', () => {
    expect(starsOf(starrySky(look)).every((s) => s.phase === 0)).toBe(true);
    expect(new Set(starsOf(starrySky({ ...look, twinkle: true })).map((s) => s.phase)).size).toBe(look.count);
  });
});
