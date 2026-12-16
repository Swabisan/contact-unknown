/** What a card does by its type: where it fires, what it deals there, and when its shot lands. */
import { TUNING, type CardDef, type RangeIndex, type WeaponKind } from '../data/tuning';

const RANGES: readonly RangeIndex[] = [0, 1, 2];

/** How hard a weapon or Tackle card works at `range`: a weapon's kind scales its damage there (0: it can't fire). */
export function bandFactor(c: CardDef, range: RangeIndex): number {
  if (c.type === 'weapon') return TUNING.weapons[c.kind!].bands[range] ?? 0;
  if (c.type === 'tackle') return TUNING.tackle.ranges.includes(range) ? 1 : 0;
  return 0;
}

export function firesAt(c: CardDef, range: RangeIndex): boolean {
  return bandFactor(c, range) > 0;
}

/** The ranges a weapon or Tackle card fires at; none for other cards. */
export function rangesOf(c: CardDef): RangeIndex[] {
  return RANGES.filter((r) => firesAt(c, r));
}

/**
 * The damage a weapon's shot carries when fired at `range`, before Target Lock: its card
 * damage times its kind's band factor, rounded, and at least 1 where it fires. 0 elsewhere.
 */
export function damageAt(c: CardDef, range: RangeIndex): number {
  if (c.type !== 'weapon' || !firesAt(c, range)) return 0;
  return Math.max(1, Math.round(c.damage! * bandFactor(c, range)));
}

/** The range where a weapon hits hardest: its kind's own band (the farthest, on a tie). Long for cards that deal no damage. */
export function bestRange(c: CardDef): RangeIndex {
  return RANGES.reduce((best, r) => (bandFactor(c, r) > bandFactor(c, best) ? r : best), RANGES[0]);
}

/** Turns from launch until a weapon's shot lands: 0 lands the turn it fires. */
export function flightOf(c: CardDef): number {
  return c.type === 'weapon' ? TUNING.weapons[c.kind!].flight : 0;
}

/** A weapon whose shot lands the turn it fires, so no counter or warning can meet it. */
export function landsAtOnce(c: CardDef): boolean {
  return c.type === 'weapon' && flightOf(c) === 0;
}

/**
 * The weapon kind whose shots a card stops as they land, or null: Point Defense destroys
 * missiles (`intercept`), Evasive Roll dodges kinetic shots (`dodge`).
 */
export function counters(c: CardDef): WeaponKind | null {
  if (c.intercept) return 'missile';
  if (c.dodge) return 'kinetic';
  return null;
}
