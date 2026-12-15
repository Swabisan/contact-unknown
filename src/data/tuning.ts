/**
 * Every card stat and tuning number in the game (SPEC, architecture rule 3).
 * Tune here by hand. No other file holds a gameplay number.
 */

export type CardType = 'maneuver' | 'sensor' | 'shield' | 'weapon' | 'tackle';

/** A weapon's kind sets the ranges it fires at and how long its shots fly (TUNING.weapons). */
export type WeaponKind = 'missile' | 'kinetic' | 'energy';
export const WEAPON_KINDS: readonly WeaponKind[] = ['missile', 'kinetic', 'energy'];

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
  anchor?: boolean; // nobody changes range this turn, Tractor included
  dodge?: number; // kinetic shots landing on you this turn that miss
  // sensor
  scan?: number; // your reveal level next turn
  lock?: number; // + damage on each of your weapons fired this turn
  jam?: number; // enemy sensors fail this turn, their reveal level next turn drops by this, and the Tackle on you breaks
  // shield
  shield?: number; // blocks this much damage landing on you this turn
  pointDefense?: boolean; // destroys every missile landing on you this turn
  // weapon: fires at the ranges its kind allows; its shot lands after the kind's flight time
  kind?: WeaponKind;
  damage?: number;
  // tackle: fires at TUNING.tackle.ranges and lands at once; its effect applies to the enemy next turn
  web?: number; // the enemy's Thrust costs this much more energy
  tractor?: number; // the enemy is pulled this many range bands closer
  scramble?: boolean; // the enemy cannot Thrust, play maneuvers or disengage
}

const CARD_TABLE = {
  // Maneuvers resolve first, so they set the range the weapons fire at.
  afterburner: { name: 'Afterburner', type: 'maneuver', cost: 1, move: 2, text: 'Close {move} range band{s:move}.' },
  reverse: { name: 'Hard Reverse', type: 'maneuver', cost: 1, move: -2, text: 'Open {move} range band{s:move}.' },
  evasive: { name: 'Evasive Roll', type: 'maneuver', cost: 2, dodge: 1, text: 'Dodge {dodge} kinetic shot{s:dodge} landing on you this turn.' },
  stationKeep: { name: 'Station Keep', type: 'maneuver', cost: 1, anchor: true, text: 'Nobody changes range this turn, even by Tractor.' },

  // Sensors resolve second.
  scan: { name: 'Active Scan', type: 'sensor', cost: 1, scan: 1, text: 'Next turn, see {scan} reveal level{s:scan} deeper.' },
  lock: { name: 'Target Lock', type: 'sensor', cost: 1, lock: 1, text: 'Your weapons deal +{lock} damage this turn.' },
  jammer: { name: 'Jammer', type: 'sensor', cost: 1, jam: 1, text: 'Breaks the Tackle on you. Enemy sensors fail this turn, and next turn see {jam} level{s:jam} less.' },

  // Shields resolve third and last for this turn only.
  deflector: { name: 'Deflector', type: 'shield', cost: 1, shield: 3, text: 'Block {shield} damage this turn.' },
  aegis: { name: 'Aegis Screen', type: 'shield', cost: 2, shield: 6, text: 'Block {shield} damage this turn.' },
  pointDefense: { name: 'Point Defense', type: 'shield', cost: 1, shield: 1, pointDefense: true, text: 'Destroy every missile landing on you this turn. Block {shield} damage.' },

  // Weapons fire last, at the range left after maneuvers, and land when their kind's flight time is up.
  laser: { name: 'Pulse Laser', type: 'weapon', kind: 'energy', cost: 1, damage: 2, text: '{damage} damage.' },
  railgun: { name: 'Railgun', type: 'weapon', kind: 'kinetic', cost: 2, damage: 3, text: '{damage} damage.' },
  lance: { name: 'Siege Lance', type: 'weapon', kind: 'energy', cost: 3, damage: 5, text: '{damage} damage.' },
  torpedo: { name: 'Torpedo', type: 'weapon', kind: 'missile', cost: 3, damage: 5, text: '{damage} damage.' },
  autocannon: { name: 'Autocannon', type: 'weapon', kind: 'kinetic', cost: 2, damage: 4, text: '{damage} damage.' },

  // Tackle fires with the weapons and lands at once; its effect holds the enemy next turn.
  web: { name: 'Web', type: 'tackle', cost: 1, web: 1, text: 'Next turn the enemy’s Thrust costs {web} more energy.' },
  tractor: { name: 'Tractor', type: 'tackle', cost: 1, tractor: 1, text: 'Next turn the enemy is pulled {tractor} range band{s:tractor} closer.' },
  scrambler: { name: 'Scrambler', type: 'tackle', cost: 2, scramble: true, text: 'Next turn the enemy cannot Thrust, play maneuvers or disengage.' },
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
    core: ['laser', 'laser', 'autocannon', 'afterburner', 'evasive', 'lock'],
    pool: { autocannon: 2, laser: 1, torpedo: 1, afterburner: 1, evasive: 1, deflector: 2, scan: 1, lock: 2, jammer: 1 },
  },
  frigate: {
    name: 'Frigate',
    hull: 18,
    core: ['laser', 'railgun', 'torpedo', 'deflector', 'scan', 'jammer'],
    pool: { laser: 2, railgun: 2, torpedo: 1, deflector: 2, pointDefense: 1, aegis: 1, afterburner: 1, reverse: 1, scan: 1, lock: 1, jammer: 1 },
  },
  monitor: {
    name: 'Monitor',
    hull: 22,
    core: ['railgun', 'railgun', 'lance', 'aegis', 'deflector', 'pointDefense'],
    pool: { lance: 1, railgun: 1, laser: 1, aegis: 1, deflector: 2, pointDefense: 2, reverse: 2, stationKeep: 2, lock: 1, jammer: 1 },
  },
};

export const TUNING = {
  deckSize: 12,
  maxCopies: 3,
  handSize: 5, // draw up to this many at the start of each turn
  energyPerTurn: 3, // gained each turn; unspent energy carries over
  energyMax: 6,
  startRange: 0 as RangeIndex,
  disengage: {
    toll: [1, 2, 3], // hull it costs to disengage, by range: Long, Medium, Close
    closest: 2, // the closest range band where disengaging is allowed: 0 Long, 1 Medium, 2 Close (anywhere)
  },
  thrust: { cost: 1, move: 1 },
  /** Where each weapon kind fires, and how many turns after launch its shot lands (0: the same turn). */
  weapons: {
    missile: { ranges: [0] as RangeIndex[], flight: 2 },
    kinetic: { ranges: [1] as RangeIndex[], flight: 1 },
    energy: { ranges: [2] as RangeIndex[], flight: 0 },
  },
  tackle: { ranges: [1, 2] as RangeIndex[] }, // where Tackle cards fire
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
    energy: 4, // their stored energy: how much they can spend this turn
  },
};

/** Every number the AI decides by (src/ai/captain.ts). The dev panel shows them side by side. */
export interface CaptainDef {
  name: string;
  closeBias: number; // damage it would give up to fight one range band closer; picks the range it heads for
  planAhead: number; // weight on what its whole deck fires at a range, against what its hand can fire there now
  burnRate: number; // chance to use a maneuver card, not Thrust, to head there
  yieldRate: number; // chance to hold still and fight where it is, after a turn when both ships moved (pulling apart or overshooting together)
  shieldBias: number; // chance to spend on defense
  hurtBelow: number; // counts as hurt below this share of max HP
  hurtShieldBonus: number; // added to shieldBias while hurt
  dodgeWorth: number; // shield points a dodge card counts as, when it picks its defense card
  scanRate: number; // chance to play sensors
  lockRate: number; // chance to add Target Lock when it has weapons to fire
  anchorRate: number; // chance to play Station Keep once it is at the range it wants
  disengageAt: number; // disengages when expected damage ≥ this × current hull
  threatNoiseMin: number; // it misjudges incoming damage by a factor from threatNoiseMin
  threatNoiseSpread: number; // up to threatNoiseMin + threatNoiseSpread
}

export const CAPTAINS: Record<'reckless' | 'cagey', CaptainDef> = {
  reckless: {
    name: 'Reckless',
    closeBias: 0.4,
    planAhead: 0.3,
    burnRate: 0.7,
    yieldRate: 0.4,
    shieldBias: 0.2,
    hurtBelow: 0.5,
    hurtShieldBonus: 0.3,
    dodgeWorth: 4,
    scanRate: 0.2,
    lockRate: 0.6,
    anchorRate: 0.4,
    disengageAt: 1.2,
    threatNoiseMin: 0.75,
    threatNoiseSpread: 0.5,
  },
  cagey: {
    name: 'Cagey',
    closeBias: 0.15,
    planAhead: 0.6,
    burnRate: 0.7,
    yieldRate: 0.7,
    shieldBias: 0.6,
    hurtBelow: 0.5,
    hurtShieldBonus: 0.3,
    dodgeWorth: 4,
    scanRate: 0.5,
    lockRate: 0.6,
    anchorRate: 0.4,
    disengageAt: 0.7,
    threatNoiseMin: 0.75,
    threatNoiseSpread: 0.5,
  },
};

export const UI_TIMING = {
  resolvePauseMs: 600, // pause after each exchange resolves
  watchPauseMs: 900, // extra pause per step in ?watch mode (AI vs AI)
  watchRestartMs: 3000,
};
