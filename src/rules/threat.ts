/** How much damage a set of cards could deal: shared by the threat number and the AI. */
import { CARDS, TUNING, type CardId, type RangeIndex } from '../data/tuning';
import { damageAt, landsAtOnce } from './cards';

/**
 * The most weapon damage these cards could fire at `range` for at most `energy`,
 * counting a Target Lock if one fits. With `atOnce`, only weapons whose shots land the
 * turn they fire at `range` count. Tries every subset, so keep `cards` to a hand.
 */
export function maxVolley(cards: readonly CardId[], range: RangeIndex, energy: number, atOnce = false): number {
  const defs = cards.map((id) => CARDS[id]);
  let best = 0;
  for (let mask = 1; mask < 1 << defs.length; mask++) {
    let cost = 0;
    let damage = 0;
    let guns = 0;
    let lock = 0;
    for (let i = 0; i < defs.length; i++) {
      if (!(mask & (1 << i))) continue;
      const c = defs[i];
      cost += c.cost;
      const d = atOnce && !landsAtOnce(c, range) ? 0 : damageAt(c, range);
      if (d > 0) {
        damage += d;
        guns++;
      }
      lock += c.lock ?? 0;
    }
    if (cost <= energy) best = Math.max(best, damage + lock * guns);
  }
  return best;
}

/**
 * The threat number: the most their revealed hand could launch at `range`, capped by their stored
 * energy once that shows too; null while their hand is hidden, since hidden cards are never assumed.
 */
export function threatAt(hand: readonly CardId[] | null, range: RangeIndex, energy: number | null): number | null {
  return hand ? maxVolley(hand, range, energy ?? TUNING.energyMax) : null;
}
