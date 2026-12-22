/** The wreck on the destroyed screen: where its break runs, how its halves drift, and its embers and sparks. */
import { describe, expect, it } from 'vitest';
import { UI_TIMING } from '../src/data/tuning';
import { breakCore, breakLine, ember, halfPose, spark, WRECK } from '../src/client/wreckMotion';

const W = UI_TIMING.wreck;
const span = { rx: 100, ry: 50 };
const scale = 2;
/** Moments from the screen opening to ten minutes on, a few hundred ms apart. */
const moments = Array.from({ length: 2000 }, (_, i) => i * 307);

describe('the wreck', () => {
  it('breaks across the whole hull, near its middle', () => {
    const line = breakLine(span, scale);
    expect(line[0].y).toBeLessThan(-span.ry * scale);
    expect(line[line.length - 1].y).toBeGreaterThan(span.ry * scale);
    for (const p of line) expect(Math.abs(p.x)).toBeLessThan(0.15 * span.rx * scale);
  });

  it('keeps the embers and the sparks to the part of the break across the hull', () => {
    const core = breakCore(span, scale);
    for (const p of core) expect(Math.abs(p.y)).toBeLessThanOrEqual(WRECK.core * span.ry * scale);
    for (let i = 0; i < WRECK.embers; i++) {
      const { at } = ember(core, 1, i, 0);
      expect(Math.abs(at.y)).toBeLessThanOrEqual(WRECK.core * span.ry * scale);
    }
  });

  it('opens with the halves close, and parts them', () => {
    for (const side of [-1, 1] as const) {
      expect(Math.abs(halfPose(side, 0, scale).x)).toBeLessThanOrEqual((WRECK.gap + WRECK.sway) * scale);
      expect(Math.sign(halfPose(side, W.splitMs, scale).x)).toBe(side);
      expect(Math.sign(halfPose(side, W.splitMs, scale).angle)).toBe(side);
    }
  });

  it('stops parting the halves, so however long the screen stays open they stay on it', () => {
    const far = (WRECK.gap + WRECK.apart + WRECK.sway) * scale;
    const near = (WRECK.gap + WRECK.apart - WRECK.sway) * scale;
    for (const t of moments.filter((t) => t >= W.splitMs)) {
      for (const side of [-1, 1] as const) {
        const d = Math.abs(halfPose(side, t, scale).x);
        expect(d).toBeLessThanOrEqual(far);
        expect(d).toBeGreaterThanOrEqual(near);
      }
    }
  });

  it('flickers each ember between its dimmest and full glow', () => {
    const core = breakCore(span, scale);
    for (const t of moments) {
      const { glow } = ember(core, -1, 3, t);
      expect(glow).toBeGreaterThanOrEqual(WRECK.emberDim);
      expect(glow).toBeLessThanOrEqual(1);
    }
  });

  it('fades each spark out as it flies its reach from the break', () => {
    const core = breakCore(span, scale);
    for (let i = 0; i < WRECK.sparks; i++) {
      for (const t of moments) {
        const s = spark(core, i, t, scale);
        expect(s.left).toBeGreaterThan(0);
        expect(s.left).toBeLessThanOrEqual(1);
        expect(s.flown).toBeLessThanOrEqual(WRECK.sparkReach * scale);
      }
    }
  });
});
