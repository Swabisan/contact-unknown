/**
 * What the sound lab takes from the game, bundled into its page by scripts/sound-lab.mjs: the
 * sounds and their synth, as the game has them, and the timings its sequences play on.
 */
import { UI_TIMING } from '../src/data/tuning';

export { SOUNDS, SYNTH } from '../src/data/tuning';
export { voice } from '../src/client/synth';

/** The screen's timings a sound plays to (UI_TIMING), for the lab's sequences. */
export const TIMING = {
  effectGapMs: UI_TIMING.effectGapMs,
  arriveMs: UI_TIMING.fx.arriveMs,
  landingMs: UI_TIMING.ambient.landingMs,
  landingTicks: UI_TIMING.ambient.landingTicks,
  dealMs: UI_TIMING.cards.dealMs,
  dealGapMs: UI_TIMING.cards.dealGapMs,
  flipMs: UI_TIMING.cards.flipMs,
  flipGapMs: UI_TIMING.cards.flipGapMs,
};
