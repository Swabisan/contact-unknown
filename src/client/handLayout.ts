/**
 * Where your hand's cards rest, how high they stand, and where the pointer is over one. No Phaser,
 * so tests/handLayout.test.ts can hold the hover area to the lift.
 */
import type { Point, Rect } from './geometry';

/** Your hand's cards, their tops `top` below the panel's. A picked card stands `raise` higher; one showing its details, `lift`. */
export const HAND = { x: 24, top: 62, w: 160, h: 146, gap: 12, raise: 12, lift: 8 };

/** A card's text on its face. Phaser counts the space after a line's last word, so a line ends a character short of `wrap`. */
export const CARD_TEXT = { top: 64, size: 12, wrap: HAND.w - 6 };

/** The middle of hand slot `slot`, in a panel whose top is `panelTop`: where its card rests. */
export const handSlot = (slot: number, panelTop: number): Point => ({
  x: HAND.x + slot * (HAND.w + HAND.gap) + HAND.w / 2,
  y: panelTop + HAND.top + HAND.h / 2,
});

/** Your hand's row of `count` cards resting in a panel whose top is `panelTop`. */
export const handRow = (count: number, panelTop: number): Rect => ({
  x: HAND.x,
  y: panelTop + HAND.top,
  w: Math.max(1, count) * (HAND.w + HAND.gap) - HAND.gap,
  h: HAND.h,
});

/**
 * How high a card stands over its slot, `raise` and `lift` each 0 → 1 of the way up: the higher of
 * the two, not their sum, so a lifted card stays clear of the status line.
 */
export const cardHeight = (raise: number, lift: number) => Math.max(raise * HAND.raise, Math.sin((lift * Math.PI) / 2) * HAND.lift);

/**
 * The pointer area of a card resting at `at` that may stand `rise` higher. It stays put while the card
 * moves, so a lifting card never slides out from under the pointer and drops back.
 */
export const hoverArea = (at: Point, w: number, h: number, rise: number): Rect => ({ x: at.x - w / 2, y: at.y - h / 2 - rise, w, h: h + rise });
