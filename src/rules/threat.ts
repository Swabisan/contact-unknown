/** How much damage a set of cards could deal: shared by the threat number and the AI. */
import { CARDS, type CardId, type RangeIndex } from '../data/tuning';
import { firesAt } from './cards';

/**
 * The most weapon damage these cards could fire at `range` for at most `energy`,
 * counting a Target Lock if one fits. Tries every subset, so keep `cards` to a hand.
 */
export function maxVolley(cards: readonly CardId[], range: RangeIndex, energy: number): number {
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
      if (c.type === 'weapon' && firesAt(c, range)) {
        damage += c.damage!;
        guns++;
      }
      lock += c.lock ?? 0;
    }
    if (cost <= energy) best = Math.max(best, damage + lock * guns);
  }
  return best;
}
