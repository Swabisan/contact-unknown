/** Hand-built encounters for the rules tests. */
import type { RangeIndex } from '../src/data/tuning';
import { NO_TACKLE, applyCommits, resolveTurn } from '../src/rules/encounter';
import type { Commit, Encounter, Ship } from '../src/rules/types';

export function ship(over: Partial<Ship> = {}): Ship {
  return {
    hullClass: 'frigate',
    hp: 18,
    maxHp: 18,
    energy: 6,
    deck: [],
    hand: [],
    discard: [],
    revealMod: 0,
    tackle: { ...NO_TACKLE },
    ...over,
  };
}

/** Turn 1 at `range`, waiting for commits. Neither ship draws unless the test starts a turn. */
export function encounter(range: RangeIndex, a: Partial<Ship> = {}, b: Partial<Ship> = {}): Encounter {
  return {
    turn: 1,
    range,
    phase: 'commit',
    ships: [ship(a), ship(b)],
    pilots: ['human', 'ghost'],
    identified: [false, false],
    commits: [null, null],
    readyRoomUsed: [false, false],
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
