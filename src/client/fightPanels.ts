/**
 * What the fight's panels show, decided from your view: which of their panels your sensors hide, the
 * threat your draft would leave, and energy pips. No Phaser; theirSide.ts and the scene draw them.
 */
import { TUNING } from '../data/tuning';
import type { PlayerView } from '../rules/types';
import { SENSOR_SCREENS, theirHandRow } from './fightLayout';
import type { Rect } from './geometry';
import type { PipState } from './ui';

/** A panel of theirs behind sensor static, and the reveal level that shows it. */
export type Hidden = Rect & { level: number };

/** Their panels your sensors can't show yet, each with the reveal level that shows it: hull, deck list, hand, energy. */
export function hiddenPanels(e: PlayerView['enemy']): Hidden[] {
  const hidden: Hidden[] = [];
  if (e.hp === null || e.maxHp === null) hidden.push({ ...SENSOR_SCREENS.hull, level: TUNING.reveal.hull });
  if (!e.deckList) hidden.push({ ...SENSOR_SCREENS.deckList, level: TUNING.reveal.deckList });
  if (!e.hand && e.handCount) hidden.push({ ...theirHandRow(e.handCount), level: TUNING.reveal.hand });
  if (e.energy === null) hidden.push({ ...SENSOR_SCREENS.energy, level: TUNING.reveal.energy });
  return hidden;
}

/**
 * The threat now and as your draft would leave it, when the two differ and both are known; null when the
 * screen shows only the threat now (null itself until their hand shows).
 */
export function threatShift(now: number | null, then: number | null): { now: number; then: number } | null {
  return now === null || then === null || then === now ? null : { now, then };
}

/** Energy pips, one for each point of energy a ship can hold: full, dimmed where your draft spends it, or empty. */
export function pipStates(energy: number, spend = 0): PipState[] {
  return Array.from({ length: TUNING.energyMax }, (_, i) => (i < energy - spend ? 'full' : i < energy ? 'spend' : 'empty'));
}
