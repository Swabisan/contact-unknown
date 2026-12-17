/** A hand card's hover area covers it wherever it stands, so lifting never takes it off the pointer. */
import { describe, expect, it } from 'vitest';
import { CARD_TEXT, HAND, cardHeight, handSlot, hoverArea } from '../src/client/handLayout';
import { CARDS, CARD_ORDER, TUNING } from '../src/data/tuning';
import { cardText } from '../src/rules/describe';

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

describe('a hand card’s text', () => {
  // The screen's font is monospace: DejaVu Sans Mono, the widest of its stack (FONT in icons.ts), measured in Firefox.
  const charW = CARD_TEXT.size * 0.6021;
  const lineH = CARD_TEXT.size * 1.25;
  /** The lines `text` wraps to, as Phaser wraps it: a word goes on a line if it and the space after it fit. */
  const wrapped = (text: string) =>
    text.split(' ').reduce<string[]>((lines, word) => {
      const longer = `${lines.at(-1)} ${word}`;
      return lines.length && (longer.length + 1) * charW <= CARD_TEXT.wrap ? [...lines.slice(0, -1), longer] : [...lines, word];
    }, []);

  it('ends above the card’s bottom edge, at 12px or more', () => {
    expect(CARD_TEXT.size).toBeGreaterThanOrEqual(12);
    const room = HAND.h - CARD_TEXT.top;
    // A weapon's card shows its band row instead.
    for (const id of CARD_ORDER.filter((id) => CARDS[id].type !== 'weapon')) {
      const lines = wrapped(cardText(CARDS[id]));
      expect(lines.length * lineH, `${id}: ${lines.join(' / ')}`).toBeLessThanOrEqual(room);
      for (const line of lines) expect(8 + line.length * charW, line).toBeLessThan(HAND.w); // the text starts 8 in
    }
  });
});
