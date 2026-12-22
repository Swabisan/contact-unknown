/**
 * The projected numbers: what this turn would do with the commit you are drafting if the enemy plays
 * nothing. It plays your view through the rules' own applyCommits and resolveTurn, so a projection
 * can't disagree with the resolution. A turn the enemy sits out reads nothing your view hides.
 */
import { CARDS, type CardId, type RangeIndex } from '../data/tuning';
import { lockOf } from './cards';
import { EMPTY_COMMIT, applyCommits, commitCost, ownMove, resolveTurn, revealLevel, type Landed } from './encounter';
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
  /** What each shot in PlayerView.incoming does as it lands this turn; null for one that doesn't land now. */
  incoming: (Landing | null)[];
  /** The same for your shots in flight (PlayerView.outgoing). */
  outgoing: (Landing | null)[];
  /** The threat number at `range` (threatAt). */
  threat: number | null;
  /** Why the rules would refuse your commit (validateCommit), or null. A refused commit plays as nothing. */
  refused: CommitError | null;
  /** Why they would refuse theirs: the cards a projection has them play (WhatIf.theirs). */
  theirsRefused: CommitError | null;
  /** A Station Keep held the range where it was, stopping a move. */
  held: boolean;
  /** Your sensors' reveal level next round: at the band the maneuvers leave, with the scans and Jammers played. */
  reveal: number;
  /** What each shot fired this turn that lands at once does as it lands: yours (`mine`) and theirs, by its card. */
  atOnce: { mine: boolean; card: CardId; landing: Landing }[];
}

/** Cards added to the forecast's commits, whatever they cost, for a card's projection. */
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
  const landing = (l: Landed): Landing => ({ stop: l.stop, blocked: l.blocked, hull: l.hull, pinned: l.pinned });
  const verdict = (s: Shot): Landing | null => {
    const l = landed.find((x) => x.shot === s);
    return l ? landing(l) : null;
  };
  const inFlight = new Set([...incoming, ...outgoing]);
  return {
    range: e.range,
    why: e.range === v.range ? null : moved ? 'move' : 'pull',
    lock: event(e, 'sensorsJammed', me) ? 0 : lockOf(played[me].cards),
    shield: event(e, 'shieldsUp', me)?.shield ?? 0,
    incoming: incoming.map(verdict),
    outgoing: outgoing.map(verdict),
    threat: threatAt(v.enemy.hand, e.range, v.enemy.energy),
    refused: event(e, 'commitRejected', me)?.reason ?? null,
    theirsRefused: event(e, 'commitRejected', foe)?.reason ?? null,
    held: e.events.some((ev) => ev.type === 'rangeHeld'),
    reveal: revealLevel(e, me),
    atOnce: landed.filter((l) => !inFlight.has(l.shot)).map((l) => ({ mine: l.shot.from === me, card: l.shot.card, landing: landing(l) })),
  };
}

/** The turn as it stands, nothing projected: what the screen shows while no commit is being drafted. */
export function asItStands(v: PlayerView): Forecast {
  const none = (shots: ShotView[]) => shots.map(() => null);
  return { range: v.range, why: null, lock: 0, shield: 0, incoming: none(v.incoming), outgoing: none(v.outgoing), threat: v.enemy.threat, refused: null, theirsRefused: null, held: false, reveal: v.revealLevel, atOnce: [] };
}

/** The enemy's hull in the forecast: more than any turn deals, so the true one, perhaps hidden, never enters it. */
const STAND_IN = { hp: Number.MAX_SAFE_INTEGER, maxHp: Number.MAX_SAFE_INTEGER, startHp: Number.MAX_SAFE_INTEGER };

/** A ship as your view shows it, with what a resolution never reads left empty. */
function seat(s: Pick<Ship, 'hullClass' | 'hp' | 'maxHp' | 'startHp' | 'energy' | 'hand' | 'tackle'>): Ship {
  const { hullClass, hp, maxHp, startHp, energy, hand, tackle } = s;
  return { hullClass, hp, maxHp, startHp, energy, hand: [...hand], handIds: hand.map((_, i) => i), drawn: hand.length, deck: [], discard: [], revealMod: 0, tackle: { ...tackle } };
}

/** A shot in flight as the view shows it; a resolution doesn't read its launch turn, which the view lacks. */
const shot = (v: PlayerView, from: Side, s: ShotView): Shot => ({ from, card: s.card, damage: s.damage, launched: v.turn, lands: v.turn + s.landsIn });

/** The first event of `type` about `side` this turn. */
function event<T extends GameEvent['type']>(e: Encounter, type: T, side: Side): Extract<GameEvent, { type: T }> | undefined {
  return e.events.find((ev): ev is Extract<GameEvent, { type: T }> => ev.type === type && 'side' in ev && ev.side === side);
}
