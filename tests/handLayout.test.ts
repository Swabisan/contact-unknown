/** A hand card's hover area covers it wherever it stands, so lifting never takes it off the pointer. */
import { describe, expect, it } from 'vitest';
import { HAND, cardHeight, handSlot, hoverArea } from '../src/client/handLayout';
import { TUNING } from '../src/data/tuning';

const PANEL_TOP = 416;
const steps = Array.from({ length: 21 }, (_, i) => i / 20);

describe('a hand card’s hover area', () => {
  const at = handSlot(1, PANEL_TOP);
  const rest = { top: at.y - HAND.h / 2, bottom: at.y + HAND.h / 2 };

  it('is its resting place plus the lift', () => {
    expect(hoverArea(at, HAND.w, HAND.h, HAND.lift)).toEqual({ x: at.x - HAND.w / 2, y: rest.top - HAND.lift, w: HAND.w, h: HAND.h + HAND.lift });
  });

  it('covers the whole card at every height on its way up and down, picked or not', () => {
    for (const picked of [false, true]) {
      const area = hoverArea(at, HAND.w, HAND.h, picked ? HAND.raise : HAND.lift);
      for (const lift of steps) {
        for (const raise of picked ? steps : [0]) {
          const up = cardHeight(raise, lift);
          expect(rest.top - up).toBeGreaterThanOrEqual(area.y);
          expect(rest.bottom - up).toBeLessThanOrEqual(area.y + area.h);
        }
      }
      // The strip a lifted card leaves bare at the bottom is still the card's.
      expect(area.y + area.h).toBe(rest.bottom);
    }
  });

  it('never reaches a neighbor', () => {
    for (let slot = 1; slot < TUNING.handSize; slot++) {
      const left = hoverArea(handSlot(slot - 1, PANEL_TOP), HAND.w, HAND.h, HAND.raise);
      const right = hoverArea(handSlot(slot, PANEL_TOP), HAND.w, HAND.h, HAND.raise);
      expect(left.x + left.w).toBeLessThan(right.x);
    }
  });
});
