/** The ambient motion the screens share: a smooth wave, and the bob of a ship at rest. No Phaser. */
import { UI_TIMING } from '../data/tuning';

/** 0 → 1 → 0 once every `ms`, smoothly. */
export const wave = (now: number, ms: number, phase = 0) => 0.5 - 0.5 * Math.cos(((now / ms + phase) % 1) * Math.PI * 2);

/** How far a ship at rest bobs and rolls at full size, in pixels and degrees: the enemy in a fight, a ship on a screen. */
const BOB = { px: 4, rollDeg: 1.2 };

/** Where a ship at rest has bobbed to at `now`, at full size: how far up or down, and how far it has rolled. */
export function bob(now: number): { y: number; angle: number } {
  const a = UI_TIMING.ambient;
  return { y: (wave(now, a.bobMs) - 0.5) * 2 * BOB.px, angle: (wave(now, a.bobMs * 1.618, 0.3) - 0.5) * 2 * BOB.rollDeg };
}
