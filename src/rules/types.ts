import type { CardId, HullClassId, RangeIndex } from '../data/tuning';
import type { RngState } from './rng';

/** The two ships. The rules never act on which one is a human; they only carry the pilot label for sensors to reveal. */
export type Side = 0 | 1;
export const SIDES = [0, 1] as const;
export const other = (s: Side): Side => (s === 0 ? 1 : 0);

/** What a ship puts face-down in the commit step. */
export interface Commit {
  cards: number[]; // indices into the hand
  thrust: -1 | 0 | 1; // +1 toward the enemy, −1 away
  brace: boolean;
}

export type Decision = 'engage' | 'disengage';

/** Who flies a ship. Hidden from the enemy until their sensors identify it (SPEC: hidden pilot). */
export type PilotKind = 'human' | 'ghost';

/** Hand indices to give up. The rest of the disengage cost comes off max HP. */
export interface DisengagePayment {
  cards: number[];
}

export interface Ship {
  hullClass: HullClassId;
  hp: number;
  maxHp: number;
  energy: number;
  deck: CardId[]; // draw pile; the top is the end of the array
  hand: CardId[];
  discard: CardId[];
  /** Change to this ship's reveal level next turn (its scans minus enemy jams). */
  revealMod: number;
}

/**
 * commit: both ships choose face-down.
 * decide: signatures are visible; both choose to engage or disengage.
 * resolve: both engaged and the exchange has played out.
 * pay: someone disengaged and owes the disengage cost.
 * over: the encounter has ended.
 */
export type Phase = 'commit' | 'decide' | 'resolve' | 'pay' | 'over';

/** A commit with the cards named, for showing after it is revealed. */
export interface Played {
  cards: CardId[];
  thrust: -1 | 0 | 1;
  brace: boolean;
}

export interface Payment {
  cards: CardId[];
  maxHp: number;
}

export interface Result {
  /** null when nobody won: mutual destruction, or both disengaged. */
  winner: Side | null;
  how: 'hull' | 'disengage' | 'bothDisengage';
  /** Hull at 0, or max HP worn to 0 by disengaging. */
  destroyed: [boolean, boolean];
  paid: [Payment | null, Payment | null];
  /** Cards the winner takes from the ship that disengaged. */
  loot: CardId[];
}

/** One log line. `actor` is the ship it is about; text reads from that ship's side. */
export interface LogLine {
  turn: number;
  actor: Side | null;
  text: string;
}

/**
 * Every gameplay moment, as data. The rules record one each time something happens
 * (Encounter.events); the log text is written from them (describeEvent), and screens
 * hang sound and animation on them (the driver's onEvent hook).
 *
 * `side` is the ship the event is about, as in the log: for a shot, the ship that fired.
 * Every event is public: both ships may see it. A private fact (the cards a ship draws)
 * must not go in an event unless eventsFor in view.ts filters it out.
 */
export type EventBody =
  | { type: 'turnStarted' }
  | { type: 'commitRejected'; side: Side; reason: string }
  /** Signatures are public once both ships have committed. */
  | { type: 'committed'; side: Side; signature: number }
  | { type: 'decided'; side: Side; decision: Decision }
  | { type: 'disengaged'; side: Side; paid: Payment }
  /** The winner takes the cards a disengaging ship paid with (`side` is the winner). */
  | { type: 'looted'; side: Side; from: Side; cards: CardId[] }
  | { type: 'revealed'; side: Side; played: Played }
  /** Station Keep stopped a range change. */
  | { type: 'rangeHeld' }
  | { type: 'rangeChanged'; from: RangeIndex; to: RangeIndex }
  | { type: 'sensorsJammed'; side: Side }
  | { type: 'shieldsUp'; side: Side; shield: number }
  | { type: 'outOfRange'; side: Side; card: CardId; range: RangeIndex }
  | { type: 'shotDown'; side: Side; target: Side; card: CardId }
  | { type: 'dodged'; side: Side; target: Side; card: CardId }
  /** `damage` before shields; the hull takes damage − blocked. */
  | { type: 'hit'; side: Side; target: Side; card: CardId; damage: number; blocked: number }
  /** A ship's sensors now see deeper or shallower (TUNING.reveal) for next turn. */
  | { type: 'revealLevelChanged'; side: Side; from: number; to: number }
  /** Side `side` has identified the enemy pilot. Happens once per side. */
  | { type: 'identified'; side: Side }
  /** Hull at 0, or max HP worn to 0 by disengaging. */
  | { type: 'destroyed'; side: Side; cause: 'hull' | 'maxHp' }
  | { type: 'encounterOver'; result: Result };

export type GameEvent = EventBody & { turn: number };
export type EventType = GameEvent['type'];

/**
 * The whole state of one encounter, as plain data: JSON.stringify saves it and
 * JSON.parse brings it back (tests/state.test.ts holds that true). Keep every piece
 * of encounter state here, not in closures, class instances or module variables.
 */
export interface Encounter {
  turn: number;
  range: RangeIndex;
  phase: Phase;
  ships: [Ship, Ship];
  pilots: [PilotKind, PilotKind];
  /** identified[s]: side s has seen the enemy pilot. Once true, it stays true for the encounter. */
  identified: [boolean, boolean];
  commits: [Commit | null, Commit | null];
  decisions: [Decision | null, Decision | null];
  lastReveal: [Played, Played] | null;
  /** Everything that has happened, in order. The log is written from this. */
  events: GameEvent[];
  result: Result | null;
  /** The random stream this encounter draws from, shared with the AI captains in it. */
  rng: RngState;
}

/** Everything one ship is allowed to know. Controllers and screens only ever get this. */
export interface PlayerView {
  side: Side;
  turn: number;
  phase: Phase;
  range: RangeIndex;
  disengageCost: number;
  revealLevel: number;
  me: {
    hullClass: HullClassId;
    hp: number;
    maxHp: number;
    energy: number;
    hand: CardId[];
    build: CardId[];
    deckCount: number;
    discardCount: number;
    commit: Commit | null;
    signature: number | null;
    decision: Decision | null;
  };
  enemy: {
    hullClass: HullClassId | null;
    pilot: PilotKind | null;
    hp: number;
    maxHp: number;
    handCount: number;
    deckList: CardId[] | null;
    hand: CardId[] | null;
    committed: Played | null;
    signature: number | null;
    decision: Decision | null;
  };
  lastReveal: { mine: Played; theirs: Played } | null;
  log: LogLine[];
  result: Result | null;
}
