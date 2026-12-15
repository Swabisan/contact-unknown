/**
 * Every card stat and tuning number in the game (SPEC, architecture rule 3).
 * Tune here by hand. No other file holds a gameplay number.
 */

export type CardType = 'maneuver' | 'sensor' | 'shield' | 'weapon' | 'decoy';

/** 0 = Long, 1 = Medium, 2 = Close. A higher number is closer. */
export type RangeIndex = 0 | 1 | 2;
export const RANGE_NAMES = ['Long', 'Medium', 'Close'] as const;

export interface CardDef {
  name: string;
  type: CardType;
  cost: number;
  /** {stat} is filled in from this card's stats; {s:stat} adds an s unless the stat is 1. */
  text: string;
  // maneuver
  move?: number; // bands toward the enemy (+) or away (−)
  anchor?: boolean; // nobody changes range this turn
  dodge?: number; // enemy weapons that miss you this turn
  // sensor
  scan?: number; // your reveal level next turn
  lock?: number; // + damage on each of your weapons this turn
  jam?: number; // enemy sensors fail this turn, and their reveal level next turn drops by this
  // shield
  shield?: number;
  pointDefense?: boolean; // shoots down enemy missiles
  // weapon
  damage?: number;
  ranges?: readonly RangeIndex[];
  missile?: boolean;
  // decoy
  fakeSignature?: number; // added to your signature
}

const CARD_TABLE = {
  // Maneuvers resolve first, so they set the range the weapons fire at.
  afterburner: { name: 'Afterburner', type: 'maneuver', cost: 1, move: 2, text: 'Close {move} range band{s:move}.' },
  reverse: { name: 'Hard Reverse', type: 'maneuver', cost: 1, move: -2, text: 'Open {move} range band{s:move}.' },
  evasive: { name: 'Evasive Roll', type: 'maneuver', cost: 2, dodge: 1, text: 'Dodge {dodge} enemy weapon{s:dodge} that would hit you.' },
  stationKeep: { name: 'Station Keep', type: 'maneuver', cost: 1, anchor: true, text: 'Nobody changes range this turn.' },

  // Sensors resolve second.
  scan: { name: 'Active Scan', type: 'sensor', cost: 1, scan: 1, text: 'Next turn, see {scan} reveal level{s:scan} deeper.' },
  lock: { name: 'Target Lock', type: 'sensor', cost: 1, lock: 1, text: 'Your weapons deal +{lock} damage this turn.' },
  jammer: { name: 'Jammer', type: 'sensor', cost: 1, jam: 1, text: 'Enemy sensors fail this turn. Next turn they see {jam} level{s:jam} less.' },

  // Shields resolve third and last for this turn only.
  deflector: { name: 'Deflector', type: 'shield', cost: 1, shield: 3, text: 'Block {shield} damage this turn.' },
  aegis: { name: 'Aegis Screen', type: 'shield', cost: 2, shield: 6, text: 'Block {shield} damage this turn.' },
  pointDefense: { name: 'Point Defense', type: 'shield', cost: 1, shield: 1, pointDefense: true, text: 'Shoot down every enemy missile. Block {shield} damage.' },

  // Weapons resolve last, at the range left after maneuvers.
  laser: { name: 'Pulse Laser', type: 'weapon', cost: 1, damage: 2, ranges: [0, 1, 2], text: '{damage} damage.' },
  railgun: { name: 'Railgun', type: 'weapon', cost: 2, damage: 3, ranges: [0, 1], text: '{damage} damage.' },
  lance: { name: 'Siege Lance', type: 'weapon', cost: 3, damage: 5, ranges: [0], text: '{damage} damage.' },
  torpedo: { name: 'Torpedo', type: 'weapon', cost: 3, damage: 5, ranges: [1, 2], missile: true, text: '{damage} damage. Missile.' },
  autocannon: { name: 'Autocannon', type: 'weapon', cost: 2, damage: 4, ranges: [2], text: '{damage} damage.' },

  // Decoys are the bluff: they do nothing but inflate the signature the enemy sees.
  decoy: { name: 'Decoy Beacon', type: 'decoy', cost: 1, fakeSignature: 2, text: 'Does nothing. Adds {fakeSignature} to your signature.' },
  echo: { name: 'Ghost Echo', type: 'decoy', cost: 0, fakeSignature: 1, text: 'Does nothing. Adds {fakeSignature} to your signature.' },
} satisfies Record<string, CardDef>;

export type CardId = keyof typeof CARD_TABLE;
export const CARDS: Record<CardId, CardDef> = CARD_TABLE;
export const CARD_ORDER = Object.keys(CARDS) as CardId[];

export type HullClassId = 'corvette' | 'frigate' | 'monitor';

export interface HullDef {
  name: string;
  hull: number;
  /** Always in the deck. */
  core: CardId[];
  /** Weights for filling the rest of the deck at random. */
  pool: Partial<Record<CardId, number>>;
}

export const HULLS: Record<HullClassId, HullDef> = {
  corvette: {
    name: 'Corvette',
    hull: 14,
    core: ['laser', 'laser', 'autocannon', 'afterburner', 'evasive', 'decoy'],
    pool: { autocannon: 2, laser: 1, torpedo: 1, afterburner: 1, evasive: 1, deflector: 2, scan: 1, lock: 2, jammer: 1, echo: 1 },
  },
  frigate: {
    name: 'Frigate',
    hull: 18,
    core: ['laser', 'railgun', 'torpedo', 'deflector', 'scan', 'decoy'],
    pool: { laser: 2, railgun: 2, torpedo: 1, deflector: 2, pointDefense: 1, aegis: 1, afterburner: 1, reverse: 1, scan: 1, lock: 1, jammer: 1, echo: 1 },
  },
  monitor: {
    name: 'Monitor',
    hull: 22,
    core: ['railgun', 'railgun', 'lance', 'aegis', 'deflector', 'echo'],
    pool: { lance: 1, railgun: 1, laser: 1, aegis: 1, deflector: 2, pointDefense: 2, reverse: 2, stationKeep: 2, lock: 1, jammer: 1, decoy: 1 },
  },
};

export const TUNING = {
  deckSize: 12,
  maxCopies: 3,
  handSize: 5, // draw up to this many at the start of each turn
  energyPerTurn: 3, // gained each turn; unspent energy carries over
  energyMax: 6,
  startRange: 0 as RangeIndex,
  disengageCost: [1, 2, 3], // by range: Long, Medium, Close
  thrust: { cost: 1, move: 1 },
  brace: { cost: 1, shield: 2 },
  reveal: {
    byRange: [1, 2, 3], // base reveal level at Long, Medium, Close
    min: 1,
    max: 4,
    // what each level shows of the enemy
    hullClass: 1,
    deckList: 2,
    hand: 3,
    pilot: 3, // whether the enemy pilot is a human or a ghost; once seen, it stays known
    committed: 4, // their face-down cards, before you engage or disengage
  },
};

/** Every number the AI decides by (src/ai/captain.ts). The dev panel shows them side by side. */
export interface CaptainDef {
  name: string;
  bluffRate: number; // chance to play decoys when its hand is weak
  bluffBelow: number; // its hand is weak below this much weapon damage committed
  closeBias: number; // damage it would give up to fight one range band closer; picks the range it heads for
  burnRate: number; // chance to use a maneuver card, not Thrust, to head there
  shieldBias: number; // chance to spend on defense
  hurtBelow: number; // counts as hurt below this share of max HP
  hurtShieldBonus: number; // added to shieldBias while hurt
  dodgeWorth: number; // shield points a dodge card counts as, when it picks its defense card
  scanRate: number; // chance to play sensors
  lockRate: number; // chance to add Target Lock when it has weapons to fire
  anchorRate: number; // chance to play Station Keep once it is at the range it wants
  disengageAt: number; // disengages when expected damage ≥ this × current hull
  threatPerSignature: number; // damage it expects per point of enemy signature
  threatNoiseMin: number; // it misjudges incoming damage by a factor from threatNoiseMin
  threatNoiseSpread: number; // up to threatNoiseMin + threatNoiseSpread
  payInCards: number; // chance to pay the disengage cost in cards rather than max HP
  cardWorthPerDamage: number; // pays with the cards worth least: cost + damage × this (decoys 0)
}

export const CAPTAINS: Record<'reckless' | 'cagey', CaptainDef> = {
  reckless: {
    name: 'Reckless',
    bluffRate: 0.45,
    bluffBelow: 4,
    closeBias: 0.4,
    burnRate: 0.7,
    shieldBias: 0.2,
    hurtBelow: 0.5,
    hurtShieldBonus: 0.3,
    dodgeWorth: 4,
    scanRate: 0.2,
    lockRate: 0.6,
    anchorRate: 0.4,
    disengageAt: 1.2,
    threatPerSignature: 1.4,
    threatNoiseMin: 0.75,
    threatNoiseSpread: 0.5,
    payInCards: 0.3,
    cardWorthPerDamage: 0.5,
  },
  cagey: {
    name: 'Cagey',
    bluffRate: 0.15,
    bluffBelow: 4,
    closeBias: 0.15,
    burnRate: 0.7,
    shieldBias: 0.6,
    hurtBelow: 0.5,
    hurtShieldBonus: 0.3,
    dodgeWorth: 4,
    scanRate: 0.5,
    lockRate: 0.6,
    anchorRate: 0.4,
    disengageAt: 0.7,
    threatPerSignature: 1.6,
    threatNoiseMin: 0.75,
    threatNoiseSpread: 0.5,
    payInCards: 0.8,
    cardWorthPerDamage: 0.5,
  },
};

export const UI_TIMING = {
  resolvePauseMs: 600, // pause after each exchange resolves
  watchPauseMs: 900, // extra pause per step in ?watch mode (AI vs AI)
  watchRestartMs: 3000,
};
