/**
 * What a card does by its type: where it fires, what it deals there, and when its shot lands. And what
 * any action does, a card or an ability, in the action language.
 */
import { CARDS, CARD_ORDER, TUNING, type CardDef, type CardId, type RangeIndex, type WeaponKind } from '../data/tuning';
import { RANGES } from './bands';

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

/** A weapon's damage fired at `range`, before Target Lock: scaled by its band, rounded, at least 1 where it fires. */
export function damageAt(c: CardDef, range: RangeIndex): number {
  if (c.type !== 'weapon' || !firesAt(c, range)) return 0;
  return Math.max(1, Math.round(c.damage! * bandFactor(c, range)));
}

/** What cards played together add to each weapon fired with them: their Target Locks. */
export function lockOf(cards: readonly CardId[]): number {
  return cards.reduce((n, id) => n + (CARDS[id].lock ?? 0), 0);
}

/** A weapon's damage fired at `range`, with its side's Target Lock (`lock`) added where it fires. */
export function launchDamage(c: CardDef, range: RangeIndex, lock: number): number {
  const damage = damageAt(c, range);
  return damage > 0 ? damage + lock : 0;
}

/** The range where a weapon hits hardest: its kind's own band (the farthest, on a tie). Long for cards that deal no damage. */
export function bestRange(c: CardDef): RangeIndex {
  return RANGES.reduce((best, r) => (bandFactor(c, r) > bandFactor(c, best) ? r : best), RANGES[0]);
}

/** Turns until a weapon's shot fired at `range` lands; 0 lands the turn it fires. */
export function flightOf(c: CardDef, range: RangeIndex): number {
  return c.type === 'weapon' ? (TUNING.weapons[c.kind!].flight[range] ?? 0) : 0;
}

/** Whether a weapon's flight time depends on the band it fires from (kinetic weapons). */
export function flightByBand(c: CardDef): boolean {
  return new Set(rangesOf(c).map((r) => flightOf(c, r))).size > 1;
}

/** Whether a shot fired at `range` lands the turn it fires, with no warning to react to: energy, and kinetic at Close. */
export function landsAtOnce(c: CardDef, range: RangeIndex): boolean {
  return c.type === 'weapon' && flightOf(c, range) === 0;
}

/** The weapon kind whose shots a card stops as they land, or null: missiles for `intercept`, kinetic for `dodge`. */
export function counters(c: CardDef): WeaponKind | null {
  if (c.intercept) return 'missile';
  if (c.dodge) return 'kinetic';
  return null;
}

/** The card that stops a weapon kind's shots as they land (Point Defense, Evasive Roll), or null. */
export function counterCard(kind: WeaponKind): CardId | null {
  return CARD_ORDER.find((id) => counters(CARDS[id]) === kind) ?? null;
}

/**
 * What an action does, as a few verbs many actions share: a card's read from its stats so a new card
 * needs no new drawing code, and an ability's from its rule. `next`: it takes effect next turn, not this one.
 *
 * - hit: a weapon's shot at the enemy.
 * - move: the range changes by `bands`, + closer, − farther.
 * - hold: movement stops: for both ships (the range holds), or for the enemy; `web` only makes
 *   its Thrust cost that much more.
 * - block: a shield on its own ship. stop: the hardest `count` shots of a kind landing on it.
 * - see: its sensors see `levels` deeper next turn. jam: the enemy's sensors fail this turn, and
 *   see `levels` less next turn. lock: +`amount` damage on each of its weapons this turn.
 * - free: it breaks the Tackle on its own ship.
 * - redraw: its hand goes, and a new one is drawn at once. escape: it pays the toll and leaves the
 *   fight before anything else resolves, escaping the shots in flight.
 */
export type CardEffect =
  | { verb: 'hit'; kind: WeaponKind }
  | { verb: 'move'; bands: number; next: boolean }
  | { verb: 'hold'; on: 'both' | 'enemy'; next: boolean; web?: number }
  | { verb: 'block'; amount: number }
  | { verb: 'stop'; kind: WeaponKind; count: number }
  | { verb: 'see'; levels: number }
  | { verb: 'jam'; levels: number }
  | { verb: 'lock'; amount: number }
  | { verb: 'free' }
  | { verb: 'redraw' }
  | { verb: 'escape' };

export type Verb = CardEffect['verb'];

export function cardEffects(c: CardDef): CardEffect[] {
  const out: CardEffect[] = [];
  if (c.kind) out.push({ verb: 'hit', kind: c.kind });
  if (c.move) out.push({ verb: 'move', bands: c.move, next: false });
  if (c.tractor) out.push({ verb: 'move', bands: c.tractor, next: true });
  if (c.anchor) out.push({ verb: 'hold', on: 'both', next: false });
  if (c.web) out.push({ verb: 'hold', on: 'enemy', next: true, web: c.web });
  if (c.scramble) out.push({ verb: 'hold', on: 'enemy', next: true });
  if (c.shield) out.push({ verb: 'block', amount: c.shield });
  const stops = counters(c);
  if (stops) out.push({ verb: 'stop', kind: stops, count: (stops === 'missile' ? c.intercept : c.dodge) ?? 1 });
  if (c.jam) out.push({ verb: 'jam', levels: c.jam }, { verb: 'free' });
  if (c.scan) out.push({ verb: 'see', levels: c.scan });
  if (c.lock) out.push({ verb: 'lock', amount: c.lock });
  return out;
}

/** The actions with no card, always at hand: Thrust (out and in), Brace, Redraw and Disengage, in the buttons' order. */
export const ABILITIES = ['out', 'in', 'brace', 'redraw', 'disengage'] as const;
export type Ability = (typeof ABILITIES)[number];

/** What an ability does, in the same verbs as a card. */
export function abilityEffects(a: Ability): CardEffect[] {
  switch (a) {
    case 'out':
    case 'in':
      return [{ verb: 'move', bands: (a === 'in' ? 1 : -1) * TUNING.thrust.move, next: false }];
    case 'brace':
      return [{ verb: 'block', amount: TUNING.brace.shield }];
    case 'redraw':
      return [{ verb: 'redraw' }];
    case 'disengage':
      return [{ verb: 'escape' }];
  }
}
