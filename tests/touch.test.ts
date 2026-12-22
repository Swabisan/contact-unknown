/**
 * Playing by touch (src/client/touch.ts): which devices play so, and a button's label with no key on it.
 */
import { describe, expect, it } from 'vitest';
import { keyless, touchFirst } from '../src/client/touch';

describe('a device that plays by touch', () => {
  it('is one whose main pointer cannot hover', () => {
    expect(touchFirst({ noHover: true, query: '', dev: false })).toBe(true);
    expect(touchFirst({ noHover: false, query: '', dev: false })).toBe(false);
  });

  it('is any device under npm run dev with ?touch, and none with ?touch in a release', () => {
    expect(touchFirst({ noHover: false, query: '?seed=3&touch', dev: true })).toBe(true);
    expect(touchFirst({ noHover: false, query: '?touch', dev: false })).toBe(false);
  });
});

describe("a button's label by touch", () => {
  it('drops the key two spaces set apart at its end', () => {
    expect(keyless('COMMIT  Space')).toBe('COMMIT');
    expect(keyless('DECK 7 · DISCARD 0  I')).toBe('DECK 7 · DISCARD 0');
    expect(keyless('IN ▶  E')).toBe('IN ▶');
    expect(keyless('LEAVE IT  Esc')).toBe('LEAVE IT');
  });

  it('keeps a label with no key as it is, single spaces and all', () => {
    expect(keyless('REDRAW used')).toBe('REDRAW used');
    expect(keyless('NO DISENGAGE')).toBe('NO DISENGAGE');
    expect(keyless('')).toBe('');
  });
});
