/** The dev panel can save every number it shows, and saving rewrites only those numbers. */
import { describe, expect, it } from 'vitest';
import source from '../src/data/tuning.ts?raw';
import { listTunables } from '../src/dev/tunables';
import { applyEdits, findNumberLiterals } from '../src/dev/tuningSource';

describe('dev tuning', () => {
  it('finds every number the panel shows in tuning.ts, with the same value', () => {
    const literals = findNumberLiterals(source);
    const tunables = listTunables();
    expect(tunables.length).toBeGreaterThan(50);
    for (const t of tunables) expect(literals.get(t.path)?.value, t.path).toBe(t.value);
  });

  it('rewrites only the named numbers and keeps everything else', () => {
    const edits = [
      { path: 'CARDS.laser.damage', value: 9 },
      { path: 'CARDS.reverse.move', value: -3 },
      { path: 'CAPTAINS.cagey.readMoves', value: 0.1 + 0.15 },
      { path: 'TUNING.disengage.toll.2', value: 4 },
      { path: 'HULLS.monitor.pool.torpedo', value: 0 },
    ];
    const out = applyEdits(source, edits);
    const before = findNumberLiterals(source);
    const after = findNumberLiterals(out);
    for (const e of edits) expect(after.get(e.path)?.value, e.path).toBeCloseTo(e.value, 10);
    expect(out).toContain('readMoves: 0.25,');
    for (const [path, lit] of before) {
      if (!edits.some((e) => e.path === path)) expect(after.get(path)?.value, path).toBe(lit.value);
    }
    const changedLines = out.split('\n').filter((line, n) => line !== source.split('\n')[n]);
    expect(changedLines).toHaveLength(5);
  });

  it('refuses a path that is not a number in the file', () => {
    expect(() => applyEdits(source, [{ path: 'CARDS.laser.nope', value: 1 }])).toThrow();
    expect(() => applyEdits(source, [{ path: 'CARDS.laser.damage', value: Number.NaN }])).toThrow();
  });
});
