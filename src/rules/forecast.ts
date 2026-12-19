/**
 * The projected numbers (SPEC, Screen, Projected numbers): what this turn would do with the commit
 * you are drafting, if the enemy holds still and plays nothing. Nothing here predicts anything by
 * itself. `forecast` sets your view's table out as an encounter and plays the turn through the
 * rules' own steps (applyCommits, then resolveTurn's order of operations), the enemy committing
 * nothing. So a projection can't disagree with the resolution, and a new card needs no new code here.
 *
 * Your view holds everything a turn reads when the enemy plays nothing: the range, your hull, both
 * ships' Tackle, your hand and energy, and every shot in flight. What it hides (their deck, and their
 * hand short of Close) a turn they sit out never reads. Their hull a turn reads only to see whether it
 * hits 0, which no projected number shows, so they sit at a stand-in (STAND_IN) whether your sensors
 * show their hull or not: nothing here can let the true one through. tests/forecast.test.ts holds the
 * forecast to resolveTurn on the full encounter, turn by turn through AI fights.
 */
import { CARDS, type CardId, type RangeIndex } from '../data/tuning';
import { lockOf } from './cards';
import { EMPTY_COMMIT, applyCommits, commitCost, ownMove, resolveTurn } from './encounter';
import { threatAt } from './threat';
import { SIDES, other, type Commit, type CommitError, type Encounter, type GameEvent, type Landing, type PlayerView, type Ship, type Shot, type ShotView, type Side } from './types';

/** Why the forecast's band isn't the one the ships are in: a ship's own move, or a Tractor pull alone. */
export type Why = 'move' | 'pull';

export interface Forecast {
  /** The band after the maneuvers. Every shot this turn fires from it, theirs too. */
  range: RangeIndex;
  /** Why `range` isn't the band the ships are in now; null when it is. */
  why: Why | null;
  /** What Target Locks add to each of your weapons fired this turn. */
  lock: number;
  /** The shield your commit raises this turn. */
  shield: number;
  /**
   * What each shot in flight toward you (PlayerView.incoming) does as it lands this turn, in the
   * same order; null for one that lands on a later turn, or doesn't land (a disengage).
   */
  incoming: (Landing | null)[];
  /** The same for your shots in flight (PlayerView.outgoing). */
  outgoing: (Landing | null)[];
  /** The threat number at `range` (threatAt). */
  threat: number | null;
  /** Why the rules would refuse your commit (validateCommit), or null. A refused commit plays as nothing. */
  refused: CommitError | null;
}

/** Cards played on top of the forecast's commits, whatever they cost: what a card's projection asks. */
export interface WhatIf {
  /** Yours, added to your draft. */
  mine?: readonly CardId[];
  /** Theirs: the enemy plays these instead of nothing. */
  theirs?: readonly CardId[];
}

/** What this turn would do with your commit `draft` if the enemy holds still (or plays only `what.theirs`). */
export function forecast(v: PlayerView, draft: Commit, what: WhatIf = {}): Forecast {
  const me = v.side;
  const foe = other(me);
  const added = what.mine ?? [];
  const theirs = what.theirs ?? [];
  const hand = [...v.me.hand, ...added];
  const commits: Commit[] = [];
  commits[me] = { ...draft, cards: [...draft.cards, ...added.map((_, i) => v.me.hand.length + i)] };
  commits[foe] = { ...EMPTY_COMMIT, cards: theirs.map((_, i) => i) };
  const ships: Ship[] = [];
  const energy = added.length ? Math.max(v.me.energy, commitCost(hand, commits[me], v.me.tackle)) : v.me.energy;
  ships[me] = seat({ ...v.me, hand, energy });
  ships[foe] = seat({ ...v.enemy, ...STAND_IN, hullClass: v.enemy.hullClass ?? v.me.hullClass, hand: [...theirs], energy: commitCost(theirs, commits[foe], v.enemy.tackle) });
  const incoming = v.incoming.map((s) => shot(v, foe, s));
  const outgoing = v.outgoing.map((s) => shot(v, me, s));
  const e: Encounter = {
    turn: v.turn,
    range: v.range,
    phase: 'commit',
    ships: ships as [Ship, Ship],
    pilots: [{ kind: 'human' }, { kind: 'human' }], // read only to identify a pilot: both already are
    identified: [true, true],
    commits: [null, null],
    redrawUsed: [true, true],
    shots: [...incoming, ...outgoing],
    lastReveal: null,
    events: [],
    result: null,
    rng: { counter: 0 }, // a resolution draws nothing at random
  };
  applyCommits(e, commits as [Commit, Commit]);
  const landed = resolveTurn(e);

  const played = e.lastReveal!;
  const moved = SIDES.some((s) => ownMove(played[s].thrust, played[s].cards.map((id) => CARDS[id])) !== 0);
  const verdict = (s: Shot): Landing | null => {
    const l = landed.find((x) => x.shot === s);
    return l ? { stop: l.stop, blocked: l.blocked, hull: l.hull, pinned: l.pinned } : null;
  };
  return {
    range: e.range,
    why: e.range === v.range ? null : moved ? 'move' : 'pull',
    lock: event(e, 'sensorsJammed', me) ? 0 : lockOf(played[me].cards),
    shield: event(e, 'shieldsUp', me)?.shield ?? 0,
    incoming: incoming.map(verdict),
    outgoing: outgoing.map(verdict),
    threat: threatAt(v.enemy.hand, e.range, v.enemy.energy),
    refused: event(e, 'commitRejected', me)?.reason ?? null,
  };
}

/** The turn as it stands, nothing projected: what the screen shows while no commit is being drafted. */
export function asItStands(v: PlayerView): Forecast {
  const none = (shots: ShotView[]) => shots.map(() => null);
  return { range: v.range, why: null, lock: 0, shield: 0, incoming: none(v.incoming), outgoing: none(v.outgoing), threat: v.enemy.threat, refused: null };
}

/** The enemy's hull in the forecast: more than any turn deals, so they are never destroyed in it. Not a number anyone sees. */
const STAND_IN = { hp: Number.MAX_SAFE_INTEGER, maxHp: Number.MAX_SAFE_INTEGER, startHp: Number.MAX_SAFE_INTEGER };

/** A ship as your view shows it. What a resolution never reads (its draw and discard piles, next turn's reveal change) is left empty. */
function seat(s: Pick<Ship, 'hullClass' | 'hp' | 'maxHp' | 'startHp' | 'energy' | 'hand' | 'tackle'>): Ship {
  const { hullClass, hp, maxHp, startHp, energy, hand, tackle } = s;
  return { hullClass, hp, maxHp, startHp, energy, hand: [...hand], handIds: hand.map((_, i) => i), drawn: hand.length, deck: [], discard: [], revealMod: 0, tackle: { ...tackle } };
}

/** A shot in flight as the view shows it. The turn it was launched isn't shown, and a resolution doesn't read it. */
const shot = (v: PlayerView, from: Side, s: ShotView): Shot => ({ from, card: s.card, damage: s.damage, launched: v.turn, lands: v.turn + s.landsIn });

/** The first event of `type` about `side` this turn. */
function event<T extends GameEvent['type']>(e: Encounter, type: T, side: Side): Extract<GameEvent, { type: T }> | undefined {
  return e.events.find((ev): ev is Extract<GameEvent, { type: T }> => ev.type === type && 'side' in ev && ev.side === side);
}
