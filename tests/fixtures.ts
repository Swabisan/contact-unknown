/** Hand-built encounters for the rules tests. */
import { afterEach, beforeEach } from 'vitest';
import { TUNING, WEAPON_KINDS, type RangeIndex, type WeaponKind } from '../src/data/tuning';
import { NO_TACKLE, applyCommits, resolveTurn, type Build, type Combatant } from '../src/rules/encounter';
import type { Commit, Encounter, NpcPilot, Ship } from '../src/rules/types';

/** The layout the rules tests are written against: each weapon kind fires in one band only, at full damage. */
export const ONE_BAND: Record<WeaponKind, number[]> = { missile: [1, 0, 0], kinetic: [0, 1, 0], energy: [0, 0, 1] };

/** The flight times the rules tests are written against, from Long, Medium and Close: missiles 2, kinetic by distance, energy at once. */
export const FLIGHT: Record<WeaponKind, number[]> = { missile: [2, 2, 2], kinetic: [2, 1, 0], energy: [0, 0, 0] };

/**
 * Give every test in the calling file these weapon bands and flight times, and put tuning.ts's
 * back after each, so band and flight experiments in tuning.ts don't break tests about other rules.
 */
export function pinBands(bands: Record<WeaponKind, number[]> = ONE_BAND, flight: Record<WeaponKind, number[]> = FLIGHT) {
  const saved = WEAPON_KINDS.map((k) => ({ bands: TUNING.weapons[k].bands, flight: TUNING.weapons[k].flight }));
  beforeEach(() => {
    for (const k of WEAPON_KINDS) {
      TUNING.weapons[k].bands = [...bands[k]];
      TUNING.weapons[k].flight = [...flight[k]];
    }
  });
  afterEach(() => {
    WEAPON_KINDS.forEach((k, i) => Object.assign(TUNING.weapons[k], saved[i]));
  });
}

/**
 * Give every test in the calling file this TUNING.moveDodge (the kinetic shots a move dodges), and put
 * tuning.ts's back after each. The rules tests are written with the rule on, whatever tuning.ts says.
 */
export function pinMoveDodge(count = 1) {
  const saved = TUNING.moveDodge;
  beforeEach(() => {
    TUNING.moveDodge = count;
  });
  afterEach(() => {
    TUNING.moveDodge = saved;
  });
}

/** The NPC the hand-built encounters fly against. */
export const NPC: NpcPilot = { kind: 'npc', persona: 'marrow' };

/** One side of newEncounter: a human, or the NPC above. */
export const human = (build: Build): Combatant => ({ build, pilot: { kind: 'human' } });
export const npc = (build: Build): Combatant => ({ build, pilot: { ...NPC } });

/** A ship for a hand-built encounter. Its hand's cards take ids 0, 1, 2… as if just drawn. */
export function ship(over: Partial<Ship> = {}): Ship {
  const hand = over.hand ?? [];
  return {
    hullClass: 'frigate',
    hp: 18,
    maxHp: 18,
    energy: 6,
    deck: [],
    hand: [],
    handIds: hand.map((_, i) => i),
    drawn: hand.length,
    discard: [],
    revealMod: 0,
    tackle: { ...NO_TACKLE },
    ...over,
    startHp: over.startHp ?? over.hp ?? 18, // the fight starts at the hull the test gives
  };
}

/** Turn 1 at `range`, waiting for commits. Neither ship draws unless the test starts a turn. */
export function encounter(range: RangeIndex, a: Partial<Ship> = {}, b: Partial<Ship> = {}): Encounter {
  return {
    turn: 1,
    range,
    phase: 'commit',
    ships: [ship(a), ship(b)],
    pilots: [{ kind: 'human' }, { ...NPC }],
    identified: [false, false],
    commits: [null, null],
    redrawUsed: [false, false],
    shots: [],
    lastReveal: null,
    events: [],
    result: null,
    rng: { counter: 0 },
  };
}

export const commit = (c: Partial<Commit> = {}): Commit => ({ cards: [], thrust: 0, brace: false, disengage: false, ...c });

/** Both commit, and the turn resolves. */
export function exchange(e: Encounter, a: Partial<Commit>, b: Partial<Commit>) {
  applyCommits(e, [commit(a), commit(b)]);
  resolveTurn(e);
}

/** Get ready for another exchange without drawing or gaining energy. */
export function nextTurn(e: Encounter) {
  e.turn++;
  e.phase = 'commit';
}
