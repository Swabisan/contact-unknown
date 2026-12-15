/** What a card does by its type: where it fires and when its shot lands. */
import { TUNING, type CardDef, type RangeIndex } from '../data/tuning';

/** The ranges a weapon or Tackle card fires at; none for other cards. */
export function rangesOf(c: CardDef): readonly RangeIndex[] {
  if (c.type === 'weapon') return TUNING.weapons[c.kind!].ranges;
  if (c.type === 'tackle') return TUNING.tackle.ranges;
  return [];
}

export function firesAt(c: CardDef, range: RangeIndex): boolean {
  return rangesOf(c).includes(range);
}

/** Turns from launch until a weapon's shot lands: 0 lands the turn it fires. */
export function flightOf(c: CardDef): number {
  return c.type === 'weapon' ? TUNING.weapons[c.kind!].flight : 0;
}
