import type { CaptainId, CardId, HullClassId, PersonaId, RangeIndex } from '../data/tuning';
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
  /** Leave the encounter. It resolves before anything else, so the rest of the commit is dropped. */
  disengage: boolean;
}

/**
 * Who flies a ship, hidden from the enemy until their sensors identify it (SPEC: hidden pilot):
 * a person, the AI flying as one of the NPC personas in tuning.ts, or a ghost.
 */
export type Pilot = HumanPilot | NpcPilot | GhostPilot;
/** A person, named by callsign once there is one to show. */
export type HumanPilot = { kind: 'human'; callsign?: string };
export type NpcPilot = { kind: 'npc'; persona: PersonaId };
/**
 * A ghost (SPEC, Multiplayer): the AI flying a real player's build from an earlier run
 * (src/rules/ghost.ts) by `captain`, under the callsign the build was stored with.
 */
export type GhostPilot = { kind: 'ghost'; callsign: string; captain: CaptainId };
/** A pilot as the enemy's sensors show it: a ghost shows as the player it stands for. */
export type SeenPilot = HumanPilot | NpcPilot;

/**
 * What sensors show of a pilot. A ghost shows as a human under its callsign, and its captain stays
 * hidden, so nothing on the screen tells a ghost from a person (SPEC, Multiplayer: hidden pilot).
 */
export function seenPilot(p: Pilot): SeenPilot {
  if (p.kind === 'ghost') return { kind: 'human', callsign: p.callsign };
  return { ...p };
}

/**
 * Tackle holding a ship: what landed on it last resolution, in effect for the turn after. Any of
 * the three also stops the ship's own moves from dodging kinetic shots (dodgesByMove).
 */
export interface TackleEffect {
  web: number; // its Thrust costs this much more energy
  tractor: number; // it is pulled this many range bands closer
  scramble: boolean; // it cannot Thrust, play maneuvers or disengage
}

export interface Ship {
  hullClass: HullClassId;
  hp: number;
  maxHp: number;
  /** Hull at the start of this encounter. In a run a ship starts a fight below its max, so damage taken this fight is startHp − hp. */
  startHp: number;
  energy: number;
  deck: CardId[]; // draw pile; the top is the end of the array
  hand: CardId[];
  /**
   * Each hand card's id, in hand order: the number of cards the ship had drawn before it, so ids
   * are unique within the encounter and a new one is a card just drawn. A screen follows a card
   * from turn to turn by it. Cards in the deck and the discard have none.
   */
  handIds: number[];
  /** How many cards this ship has drawn this encounter: the id of the next card it draws. */
  drawn: number;
  discard: CardId[];
  /** Change to this ship's reveal level next turn (its scans minus enemy jams). */
  revealMod: number;
  /** Tackle on this ship for the next turn. Each resolution replaces it with what landed then. */
  tackle: TackleEffect;
}

/** A weapon's shot in flight. Its damage is fixed at launch, Target Lock included. */
export interface Shot {
  from: Side;
  card: CardId;
  damage: number;
  launched: number; // turn
  lands: number; // the turn it lands
}

/** What a shot did as it landed: the weapons step's verdict, which its event (shotDown, dodged or hit) reports. */
export interface Landing {
  /** What stopped it: Point Defense shot it down, or a dodge (by a card or a move); null when it hit. */
  stop: 'shotDown' | DodgeBy | null;
  /** The damage a shield took off it. */
  blocked: number;
  /** The damage it did to the hull. */
  hull: number;
  /** Its target's move would have dodged it, had Tackle not held the target. */
  pinned: boolean;
}

/**
 * commit: both ships choose face-down.
 * resolve: both commits are in; the turn resolves, and stays here until the next one starts.
 * over: the encounter has ended.
 */
export type Phase = 'commit' | 'resolve' | 'over';

/** A commit with the cards named, for showing after it is revealed. */
export interface Played {
  cards: CardId[];
  thrust: -1 | 0 | 1;
  brace: boolean;
  disengage: boolean;
}

/** Why the rules refuse a commit (validateCommit). Its words are TEXT.rejects's (src/data/text.ts). */
export type CommitError = 'notAList' | 'pickedTwice' | 'notInHand' | 'badThrust' | 'tooClose' | 'scrambledRun' | 'noHull' | 'scrambledMove' | 'energy';

/** Why a ship may not disengage right now. */
export type DisengageBlock =
  | 'range' // too close: TUNING.disengage.closest
  | 'hull' // the toll would take its last hull
  | 'scrambled'; // a Scrambler landed on it last turn

/** What dodged a kinetic shot: a card with a `dodge` (Evasive Roll), or the target's own move (TUNING.moveDodge). */
export type DodgeBy = 'card' | 'move';

export interface Result {
  /** null when nobody won: mutual destruction, or both disengaged. */
  winner: Side | null;
  how: 'hull' | 'disengage' | 'bothDisengage';
  /** Hull at 0. */
  destroyed: [boolean, boolean];
  /** Hull each ship paid to disengage. */
  toll: [number, number];
}

/** A card a log line names, and the ship that played it (null when the event doesn't say). */
export interface NamedCard {
  card: CardId;
  side: Side | null;
}

/** One log line. `actor` is the ship it is about; text reads from that ship's side. */
export interface LogLine {
  turn: number;
  actor: Side | null;
  text: string;
  /** The cards its text names, in the order it names them, so a screen can show each one's details. */
  cards: NamedCard[];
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
  | { type: 'commitRejected'; side: Side; reason: CommitError }
  /** The ship has locked in its commit. What it holds stays hidden until 'revealed'. */
  | { type: 'committed'; side: Side }
  | { type: 'revealed'; side: Side; played: Played }
  /** The ship redrew while committing: it drew `drawn` new cards and discarded its old hand. */
  | { type: 'redraw'; side: Side; drawn: number }
  /** The ship left the encounter, paying `toll` hull. `escaped`: shots in flight toward it, now lost. */
  | { type: 'disengaged'; side: Side; toll: number; escaped: number }
  /** A Jammer broke the Tackle on `side` before it took effect. */
  | { type: 'tackleBroken'; side: Side }
  /** A Tractor pulled `side` closer during the maneuvers. */
  | { type: 'pulled'; side: Side; bands: number }
  /** Station Keep stopped a range change. */
  | { type: 'rangeHeld' }
  | { type: 'rangeChanged'; from: RangeIndex; to: RangeIndex }
  | { type: 'sensorsJammed'; side: Side }
  | { type: 'shieldsUp'; side: Side; shield: number }
  | { type: 'outOfRange'; side: Side; card: CardId; range: RangeIndex }
  /** A weapon fired. Its shot lands on turn `lands` (this turn for energy weapons). */
  | { type: 'launched'; side: Side; target: Side; card: CardId; damage: number; lands: number }
  /** A Tackle card landed on `target`; its effect holds next turn. */
  | { type: 'tackled'; side: Side; target: Side; card: CardId }
  /** Point Defense destroyed a missile as it landed. */
  | { type: 'shotDown'; side: Side; target: Side; card: CardId }
  /** A kinetic shot dodged as it landed: `by` a card (Evasive Roll), or by the target's own move (TUNING.moveDodge). */
  | { type: 'dodged'; side: Side; target: Side; card: CardId; by: DodgeBy }
  /**
   * A shot landed. `damage` before shields; the hull takes damage − blocked. `pinned`: a kinetic shot
   * the target's own move would have dodged, had Tackle not held it.
   */
  | { type: 'hit'; side: Side; target: Side; card: CardId; damage: number; blocked: number; pinned: boolean }
  /** A ship's sensors now see deeper or shallower (TUNING.reveal) for next turn. */
  | { type: 'revealLevelChanged'; side: Side; from: number; to: number }
  /** Side `side` has identified the enemy pilot, `pilot`, as its sensors show it (seenPilot). Happens once per side. */
  | { type: 'identified'; side: Side; pilot: SeenPilot }
  /** Hull at 0. */
  | { type: 'destroyed'; side: Side }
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
  pilots: [Pilot, Pilot];
  /** identified[s]: side s has seen the enemy pilot. Once true, it stays true for the encounter. */
  identified: [boolean, boolean];
  commits: [Commit | null, Commit | null];
  /** redrawUsed[s]: side s has redrawn this turn. */
  redrawUsed: [boolean, boolean];
  /** Every shot in flight, oldest first. A shot leaves the list when it lands. */
  shots: Shot[];
  lastReveal: [Played, Played] | null;
  /** Everything that has happened, in order. The log is written from this. */
  events: GameEvent[];
  result: Result | null;
  /** The random stream this encounter draws from, shared with the AI captains in it. */
  rng: RngState;
}

/** How many of one card a pile holds. */
export interface CardCount {
  card: CardId;
  count: number;
}

/** A shot in flight as a ship sees it. Shots in flight are always fully visible. */
export interface ShotView {
  card: CardId;
  damage: number;
  /** Turns from the current turn until it lands: 0 lands when this turn resolves. */
  landsIn: number;
}

/** Everything one ship is allowed to know. Controllers and screens only ever get this. */
export interface PlayerView {
  side: Side;
  turn: number;
  phase: Phase;
  range: RangeIndex;
  /** What disengaging costs this ship now, in hull, and what stops it, if anything. */
  disengage: { toll: number; blocked: DisengageBlock | null };
  revealLevel: number;
  me: {
    hullClass: HullClassId;
    hp: number;
    maxHp: number;
    /** Hull at the start of this encounter (Ship.startHp). */
    startHp: number;
    energy: number;
    hand: CardId[];
    /** Each hand card's id (Ship.handIds): the same card keeps it from turn to turn. */
    handIds: number[];
    build: CardId[];
    deckCount: number;
    discardCount: number;
    /** The draw pile and the discard pile, grouped by card in card order, so the draw order stays hidden. */
    drawPile: CardCount[];
    discardPile: CardCount[];
    commit: Commit | null;
    /** Tackle holding this ship this turn (between turns: next turn). */
    tackle: TackleEffect;
    /** What a redraw costs in energy, and whether this ship has redrawn this turn. */
    redraw: { cost: number; used: boolean };
  };
  enemy: {
    hullClass: HullClassId | null;
    /** Their pilot once your sensors identify it, as sensors show it: a ghost shows as a human (seenPilot). */
    pilot: SeenPilot | null;
    /**
     * Their hull, its max and what they started the encounter with: sensor information, null below
     * reveal level TUNING.reveal.hull, so the bar names no pilot from afar (a player arrives with their
     * run's hull, a contact partly damaged).
     */
    hp: number | null;
    maxHp: number | null;
    startHp: number | null;
    /** Hull they have lost to your hits this encounter: public, since every hit is (the 'hit' events). */
    taken: number;
    handCount: number;
    deckList: CardId[] | null;
    hand: CardId[] | null;
    /** Their stored energy: what they can spend this turn (reveal level TUNING.reveal.energy). */
    energy: number | null;
    /**
     * The most damage their hand could launch this turn at the current range: needs their
     * hand (TUNING.reveal.hand), and is capped by their energy once that shows.
     */
    threat: number | null;
    tackle: TackleEffect;
  };
  /** Shots in flight toward this ship, and from it, soonest first. */
  incoming: ShotView[];
  outgoing: ShotView[];
  lastReveal: { mine: Played; theirs: Played } | null;
  log: LogLine[];
  result: Result | null;
}
