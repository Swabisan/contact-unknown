import { describe, expect, it } from 'vitest';
import { css, hex, mix } from '../src/client/palette';

describe("colors between the palette's strings and Phaser's numbers", () => {
  it('turns a color number back into the string it came from, leading zeros and all', () => {
    for (const c of ['#0a0912', '#ff8a3d', '#000000', '#ffffff']) expect(css(hex(c))).toBe(c);
  });

  it('gives a mix back as a string that mixes again', () => {
    expect(css(mix('#000000', '#ffffff', 0.5))).toBe('#808080');
  });
});
