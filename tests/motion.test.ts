import { describe, expect, it } from 'vitest';
import { approach } from '../src/client/motion';

describe('a value stepping toward its target', () => {
  it('moves a step toward it from either side', () => {
    expect(approach(0, 1, 0.25)).toBe(0.25);
    expect(approach(1, 0.2, 0.25)).toBe(0.75);
  });

  it('stops at the target rather than step past it, and stays there', () => {
    expect(approach(0.9, 1, 0.25)).toBe(1);
    expect(approach(0.3, 0.2, 0.25)).toBe(0.2);
    expect(approach(1, 1, 0.25)).toBe(1);
  });
});
