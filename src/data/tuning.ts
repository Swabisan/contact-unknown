/**
 * Every card stat and tuning number in the game (SPEC, architecture rule 3).
 * Tune here by hand. No other file holds a gameplay number.
 */

export type CardType = 'maneuver' | 'sensor' | 'shield' | 'weapon' | 'tackle';

/** A weapon's kind sets what it deals at each range and how long its shots fly (TUNING.weapons). */
export type WeaponKind = 'missile' | 'kinetic' | 'energy';
export const WEAPON_KINDS: readonly WeaponKind[] = ['missile', 'kinetic', 'energy'];

/** 0 = Long, 1 = Medium, 2 = Close. A higher number is closer. */
export type RangeIndex = 0 | 1 | 2;
export const RANGE_NAMES = ['Long', 'Medium', 'Close'] as const;

export interface CardDef {
  name: string;
  type: CardType;
  cost: number;
  /** {stat} is filled in from this card's stats; {s:stat} adds an s unless the stat is 1; {best} is the range where it hits hardest; {pin} says Tackle stops its target's moves from dodging, while moveDodge is on. */
  text: string;
  // maneuver
  move?: number; // bands toward the enemy (+) or away (−)
  anchor?: boolean; // nobody changes range this turn, Tractor included
  dodge?: number; // dodges this many kinetic shots landing on you this turn, the hardest first
  // sensor
  scan?: number; // your reveal level next turn
  lock?: number; // + damage on each of your weapons fired this turn
  jam?: number; // enemy sensors fail this turn, their reveal level next turn drops by this, and the Tackle on you breaks
  // shield
  shield?: number; // blocks this much damage landing on you this turn
  intercept?: number; // destroys this many missiles landing on you this turn, the hardest first
  // weapon: fires where its kind's band factor is above 0; its shot lands after its kind's flight time from the band it fires at
  kind?: WeaponKind;
  damage?: number; // at a band factor of 1
  // tackle: fires at TUNING.tackle.ranges and lands at once; its effect applies to the enemy next turn
  web?: number; // the enemy's Thrust costs this much more energy
  tractor?: number; // the enemy is pulled this many range bands closer
  scramble?: boolean; // the enemy cannot Thrust, play maneuvers or disengage
}

const CARD_TABLE = {
  // Maneuvers resolve first, so they set the range the weapons fire at.
  afterburner: { name: 'Afterburner', type: 'maneuver', cost: 1, move: 2, text: 'Close {move} range band{s:move}.' },
  reverse: { name: 'Hard Reverse', type: 'maneuver', cost: 1, move: -2, text: 'Open {move} range band{s:move}.' },
  evasive: { name: 'Evasive Roll', type: 'maneuver', cost: 1, dodge: 1, text: 'Dodge the {dodge} hardest kinetic shot{s:dodge} landing on you this round.' },
  stationKeep: { name: 'Station Keep', type: 'maneuver', cost: 1, anchor: true, text: 'Nobody changes range this round, even by Tractor.' },

  // Sensors resolve second.
  scan: { name: 'Active Scan', type: 'sensor', cost: 1, scan: 1, text: 'Next round, see {scan} reveal level{s:scan} deeper.' },
  lock: { name: 'Target Lock', type: 'sensor', cost: 1, lock: 1, text: 'Each weapon you fire this round deals +{lock} damage.' },
  jammer: { name: 'Jammer', type: 'sensor', cost: 1, jam: 1, text: 'Breaks the Tackle on you. Enemy sensors fail this round and see {jam} level{s:jam} less next round.' },

  // Shields resolve third, against the shots that land this turn.
  deflector: { name: 'Deflector', type: 'shield', cost: 1, shield: 3, text: 'Block {shield} damage this round.' },
  aegis: { name: 'Aegis Screen', type: 'shield', cost: 2, shield: 6, text: 'Block {shield} damage this round.' },
  pointDefense: { name: 'Point Defense', type: 'shield', cost: 1, intercept: 1, text: 'Shoot down the {intercept} hardest missile{s:intercept} landing on you this round.' },

  // Weapons fire last, at the range left after maneuvers, hardest in their kind's own band, and land when their kind's flight time from that band is up.
  // The slower the kind, the more damage per energy: the target sees it coming.
  swarm: { name: 'Swarm Missile', type: 'weapon', kind: 'missile', cost: 1, damage: 4, text: '{damage} damage at {best}, less elsewhere.' },
  torpedo: { name: 'Torpedo', type: 'weapon', kind: 'missile', cost: 2, damage: 9, text: '{damage} damage at {best}, less elsewhere.' },
  autocannon: { name: 'Autocannon', type: 'weapon', kind: 'kinetic', cost: 1, damage: 4, text: '{damage} damage at {best}, less elsewhere.' },
  railgun: { name: 'Railgun', type: 'weapon', kind: 'kinetic', cost: 2, damage: 7, text: '{damage} damage at {best}, less elsewhere.' },
  laser: { name: 'Pulse Laser', type: 'weapon', kind: 'energy', cost: 1, damage: 3, text: '{damage} damage at {best}, less elsewhere.' },
  lance: { name: 'Siege Lance', type: 'weapon', kind: 'energy', cost: 2, damage: 6, text: '{damage} damage at {best}, less elsewhere.' },

  // Tackle fires with the weapons and lands at once; its effect holds the enemy next turn.
  web: { name: 'Web', type: 'tackle', cost: 1, web: 2, text: "Next round the enemy's Thrust costs {web} more energy.{pin}" },
  tractor: { name: 'Tractor', type: 'tackle', cost: 1, tractor: 1, text: 'Next round the enemy is pulled {tractor} range band{s:tractor} closer.{pin}' },
  scrambler: { name: 'Scrambler', type: 'tackle', cost: 2, scramble: true, text: 'Next round: no enemy Thrust, maneuvers or disengage.' },
} satisfies Record<string, CardDef>;

export type CardId = keyof typeof CARD_TABLE;
export const CARDS: Record<CardId, CardDef> = CARD_TABLE;
export const CARD_ORDER = Object.keys(CARDS) as CardId[];

export type HullClassId = 'corvette' | 'frigate' | 'monitor' | 'interdictor' | 'ironclad';

export interface HullDef {
  name: string;
  /** Its role in a sentence or two: how it means to fight (WIKI.md). */
  about: string;
  hull: number;
  /** Always in the deck. */
  core: CardId[];
  /** Weights for filling the rest of the deck at random. */
  pool: Partial<Record<CardId, number>>;
}

export const HULLS: Record<HullClassId, HullDef> = {
  corvette: {
    name: 'Corvette',
    about: 'A brawler: rushes to Close, holds the enemy there, and burns it.',
    hull: 12,
    core: ['laser', 'laser', 'lance', 'afterburner', 'tractor', 'evasive'],
    pool: { laser: 2, lance: 2, scrambler: 1, web: 1, evasive: 1, afterburner: 1, lock: 2, deflector: 1, autocannon: 1, jammer: 1, pointDefense: 1 },
  },
  frigate: {
    name: 'Frigate',
    about: 'Mixed: kinetic guns at Medium, with Tackle, a missile, and lasers for a brawler that gets past.',
    hull: 16,
    core: ['railgun', 'railgun', 'autocannon', 'swarm', 'web', 'laser'],
    pool: { railgun: 1, autocannon: 2, swarm: 1, torpedo: 1, laser: 2, scrambler: 1, evasive: 1, deflector: 2, pointDefense: 3, jammer: 1, lock: 1, scan: 1 },
  },
  monitor: {
    name: 'Monitor',
    about: 'A missile boat: stays at Long and lands its volleys two rounds out. It holds Long with Thrust, so a brawler with an Afterburner can still reach it.',
    hull: 13,
    core: ['torpedo', 'torpedo', 'swarm', 'swarm', 'pointDefense', 'deflector', 'scan'],
    pool: { torpedo: 1, swarm: 1, aegis: 2, deflector: 1, pointDefense: 1, reverse: 1, stationKeep: 1, jammer: 1, railgun: 1 },
  },
  interdictor: {
    name: 'Interdictor',
    about: 'A Tackle ship: Webs and Scramblers hold the enemy, and kinetic guns grind it down at Medium.',
    hull: 17,
    core: ['railgun', 'railgun', 'autocannon', 'laser', 'web', 'scrambler'],
    pool: { railgun: 1, autocannon: 1, laser: 2, lance: 1, web: 1, scrambler: 1, tractor: 1, stationKeep: 1, lock: 1, deflector: 2, jammer: 1, evasive: 1, pointDefense: 3 },
  },
  ironclad: {
    name: 'Ironclad',
    about: 'A shield ship: Aegis Screen, Deflector and Point Defense stop what lands, and one big gun of each kind lets it fight at any range.',
    hull: 13,
    core: ['aegis', 'deflector', 'pointDefense', 'torpedo', 'railgun', 'lance'],
    pool: { aegis: 1, deflector: 2, pointDefense: 1, evasive: 1, stationKeep: 1, torpedo: 1, railgun: 1, lance: 1, lock: 2, scan: 1, jammer: 1 },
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
  /**
   * Moving dodges kinetic shots (a prototype, slice 08): a ship whose own commit would move it from where
   * the turn started (Thrust, Afterburner, Hard Reverse) dodges this many of the hardest kinetic shots
   * landing on it that turn, after any Evasive Roll's. A move that can't go anywhere (in at Close, out at
   * Long) dodges nothing, nor does one the enemy's move cancels or Station Keep holds: the range must
   * change (2026-12-18). A Tractor pull is not a move. Moving never dodges missiles or energy shots. 0 turns the rule off.
   * Tackle pins a ship (slice 15): while a Web, Tractor or Scrambler holds it, its moves dodge nothing,
   * unless it plays a Jammer, which breaks the Tackle. Evasive Roll dodges as ever.
   */
  moveDodge: 1,
  /**
   * Each weapon kind's rules for the range bands. `bands` scales the card's damage at
   * Long, Medium and Close: 1 full, 0.5 half (rounded, at least 1), 0 can't fire there.
   * Target Lock adds after the scaling. `flight` is turns from launch to impact when fired at
   * Long, Medium and Close (0: the same turn).
   * Steep falloff (decided 2026-12-15): every kind fires everywhere, full in its own band,
   * half one band off, a quarter two off. Kinetic flight by distance (slice 08, 2026-12-16):
   * 2 turns from Long, 1 from Medium, at once from Close, where only a dodge can meet it.
   */
  weapons: {
    missile: { bands: [1, 0.5, 0.25], flight: [2, 2, 2] },
    kinetic: { bands: [0.5, 1, 0.5], flight: [2, 1, 0] },
    energy: { bands: [0.25, 0.5, 1], flight: [0, 0, 0] },
  },
  tackle: { ranges: [1, 2] as RangeIndex[] }, // where Tackle cards fire
  brace: { cost: 1, shield: 2 },
  redraw: { cost: 2 }, // a base action while committing: draw a whole new hand, then discard the old one; once a turn
  reveal: {
    byRange: [1, 2, 3], // base reveal level at Long, Medium, Close
    min: 1,
    max: 4,
    // what each level shows of the enemy
    hullClass: 1,
    deckList: 2,
    hand: 3,
    pilot: 3, // whether the enemy pilot is a human or a ghost; once seen, it stays known
    hull: 2, // the enemy's hull: what it has left, its max and what it started the fight with (an Active Scan shows it from Long)
    energy: 4, // their stored energy: how much they can spend this turn
  },
};

/**
 * Every number the AI decides by (src/ai/captain.ts). The dev panel shows them side by side.
 * It scores every commit it can afford; the ...Worth numbers are what each thing is worth to it,
 * in points of damage dealt.
 */
export interface CaptainDef {
  name: string;
  closeBias: number; // damage it would give up to fight one range band closer; picks the range it heads for
  planAhead: number; // weight on what its whole deck fires at a range, against what its hand can fire there now
  rangeWorth: number; // per band it ends the turn away from the range it heads for
  readMoves: number; // how sure it is the enemy will thrust toward the range its cards favor, when it plans where the turn ends
  yieldRate: number; // chance to hold still and fight where it is, after a turn when both ships moved (pulling apart or overshooting together), unless a move would dodge a kinetic shot landing now
  guardWorth: number; // per point of damage its shields, Point Defense and dodges (a move's too) stop
  hurtBelow: number; // counts as hurt below this share of max HP
  hurtGuardBonus: number; // added to guardWorth while hurt
  closeFear: number; // share of the enemy's volley that lands at once (energy weapons) it expects where it ends, when it cannot see their hand
  bankWorth: number; // per point of energy it carries into next turn (energy the cap would waste is worth nothing)
  finishWorth: number; // for a commit whose shots landing this turn would destroy the enemy
  expectDodge: number; // chance it expects the enemy to move out of the way of a kinetic shot in flight; none on a turn Tackle holds the enemy, so this is what Tackle is worth to its kinetic shots
  tackleWorth: number; // for landing a Scrambler, for the movement it stops; a Web counts half, a Tractor half when it wants them closer
  scanWorth: number; // for seeing one reveal level deeper next turn
  jamWorth: number; // for jamming the enemy's sensors
  cycleWorth: number; // per card played, so a hand it cannot use turns over
  holdWorth: number; // share of a weapon's best damage it counts for keeping the card in hand, rather than firing it where it hits softer
  redrawBelow: number; // uses the Redraw when its hand can fire less damage than this where it is or where it heads
  runHorizon: number; // thinks of running only with fewer turns than this of hull left, at the damage it is taking
  courage: number; // runs when the enemy would destroy it this many times faster than it destroys them
  priorTurns: number; // turns' worth of weight its read of a deck gets, against the damage it has seen dealt
  threatNoiseMin: number; // it misjudges the enemy's damage by a factor from threatNoiseMin
  threatNoiseSpread: number; // up to threatNoiseMin + threatNoiseSpread
}

export type CaptainId = 'reckless' | 'cagey' | 'patient';

export const CAPTAINS: Record<CaptainId, CaptainDef> = {
  reckless: {
    name: 'Reckless',
    closeBias: 0.6,
    planAhead: 0.3,
    rangeWorth: 1,
    readMoves: 0.4,
    yieldRate: 0.4,
    guardWorth: 0.6,
    hurtBelow: 0.4,
    hurtGuardBonus: 0.3,
    closeFear: 0.5,
    bankWorth: 0.3,
    finishWorth: 20,
    expectDodge: 0.4,
    tackleWorth: 3,
    scanWorth: 0.5,
    jamWorth: 0.3,
    cycleWorth: 0.1,
    holdWorth: 0,
    redrawBelow: 2,
    runHorizon: 1,
    courage: 3,
    priorTurns: 1,
    threatNoiseMin: 0.75,
    threatNoiseSpread: 0.5,
  },
  cagey: {
    name: 'Cagey',
    closeBias: 0.1,
    planAhead: 0.6,
    rangeWorth: 0.8,
    readMoves: 0.7,
    yieldRate: 0.7,
    guardWorth: 0.9,
    hurtBelow: 0.6,
    hurtGuardBonus: 0.4,
    closeFear: 0.8,
    bankWorth: 0.6,
    finishWorth: 20,
    expectDodge: 0.7,
    tackleWorth: 2,
    scanWorth: 1,
    jamWorth: 0.6,
    cycleWorth: 0.1,
    holdWorth: 0,
    redrawBelow: 1,
    runHorizon: 1.5,
    courage: 2,
    priorTurns: 1,
    threatNoiseMin: 0.75,
    threatNoiseSpread: 0.5,
  },
  patient: {
    name: 'Patient',
    closeBias: 0.3,
    planAhead: 0.8,
    rangeWorth: 1,
    readMoves: 0.6,
    yieldRate: 0.5,
    guardWorth: 0.7,
    hurtBelow: 0.5,
    hurtGuardBonus: 0.3,
    closeFear: 0.7,
    bankWorth: 0.6,
    finishWorth: 20,
    expectDodge: 0.6,
    tackleWorth: 2,
    scanWorth: 0.8,
    jamWorth: 0.5,
    cycleWorth: 0,
    holdWorth: 0.5,
    redrawBelow: 2,
    runHorizon: 1.2,
    courage: 2.5,
    priorTurns: 1,
    threatNoiseMin: 0.75,
    threatNoiseSpread: 0.5,
  },
};

/**
 * The NPC pilots (SPEC, Multiplayer: hidden pilot). A persona is the name the enemy's sensors
 * reveal at Close and the captain it flies by, so its habits are tells a player can learn.
 * Any persona can fly any hull class: an encounter picks the two apart (rollNpc).
 */
export interface PersonaDef {
  name: string;
  captain: CaptainId;
  /** Its habits in one line, for the log when its pilot is identified. */
  blurb: string;
}

export type PersonaId = 'marrow' | 'quorne' | 'rook';

export const PERSONAS: Record<PersonaId, PersonaDef> = {
  marrow: { name: 'Kesh Marrow', captain: 'reckless', blurb: 'Pushes in, fires everything, and seldom shields or disengages.' },
  quorne: { name: 'Ilse Quorne', captain: 'cagey', blurb: 'Rarely moves, fires from any range, and disengages early when hurt.' },
  rook: { name: 'Tamsin Rook', captain: 'patient', blurb: 'Saves weapons for the range where they hit hardest, and shields until then.' },
};

/** One step of escalation: from encounter `from` on, contacts are drawn from these hull classes and personas. */
export interface TierDef {
  from: number;
  hulls: HullClassId[];
  personas: PersonaId[];
}

/**
 * A run (SPEC, Run, Goal and Progression; src/rules/run.ts): encounters strung together with one
 * build. Hull lost stays lost. The encounter number, won or disengaged, sets the tier the contact is
 * drawn from: new patterns at each tier's first encounter, not more hull. A kill pays more every encounter. First guesses from 2026-12-16 (slice 10), to tune on day 5.
 */
export interface RunDef {
  hullScale: number; // your max hull: this times your hull class's
  contact: {
    hullScale: number; // a contact's max hull: this times its hull class's, the same scale as yours
    arriveMin: number; // it arrives with a random share of its max hull, as if mid-run: at least this
    arriveMax: number; // and at most this
  };
  haul: {
    first: number; // what a kill at encounter 1 adds to the haul
    growth: number; // times this for each encounter after: a kill at encounter n pays first × growth^(n − 1), rounded
  };
  stash: boolean; // extracting stashes one card, added to every new run until the next extraction replaces it; false banks the score only
  lootChoices: number; // a kill offers this many different cards of the enemy's deck, drawn at random (all of them if it has fewer), to take one of
  /** Which hull classes and personas each encounter number draws its contact from, earliest first. */
  tiers: TierDef[];
}

export const RUN: RunDef = {
  hullScale: 3,
  contact: { hullScale: 3, arriveMin: 0.15, arriveMax: 0.25 },
  haul: { first: 100, growth: 1.3 },
  stash: true,
  lootChoices: 4,
  tiers: [
    // Single-type decks: a missile boat that stays at Long, a brawler that rushes to Close.
    { from: 1, hulls: ['monitor', 'corvette'], personas: ['marrow', 'quorne'] },
    // Mixed decks and Tackle.
    { from: 3, hulls: ['monitor', 'corvette', 'frigate', 'interdictor'], personas: ['marrow', 'quorne'] },
    // Everything, and the patient captain who banks for a big turn.
    { from: 5, hulls: ['monitor', 'corvette', 'frigate', 'interdictor', 'ironclad'], personas: ['marrow', 'quorne', 'rook'] },
  ],
};

/**
 * Ghosts (SPEC, Multiplayer; slice 14): a real player's build from an earlier run, flown by the AI
 * under the callsign it was stored with. A small server (src/server/) stores the build of every run
 * that ends and hands a few back; the client fetches them ahead of time and hands one to the run
 * (Run.ghost in src/rules/run.ts). A build with no server address (VITE_GHOSTS_URL) meets none.
 * First guesses from 2026-12-17, to tune.
 */
export const GHOSTS = {
  from: 2, // the first encounter number whose contact may be a ghost
  share: 0.5, // from then on, the chance a contact is a ghost, when the run has one at hand
  timeoutMs: 3000, // the client gives up on the server after this long and plays on without it
  server: {
    cap: 500, // builds the server keeps; past this, the oldest goes first
    handOut: 4, // builds it hands out at a time, those whose run reached nearest the encounter asked about first
    maxBody: 4096, // bytes: it refuses a longer request body
    maxCards: 40, // it refuses a longer deck
    maxReached: 999, // and an encounter number past this
  },
};

/**
 * Live PvP (SPEC, Multiplayer; slice 22): two players in runs at the same time meet in a fight the
 * server runs (src/server/). Each jump waits the same time, matched or not, so the wait never tells
 * a human from an NPC; and with a server live, NPCs and ghosts take a human's time to commit.
 * First guesses from 2026-12-18, to tune.
 */
export const PVP = {
  waitMs: 10000, // the queue: a player nobody meets by then fights the contact they'd have met anyway
  turnMs: 30000, // the round timer: a ship whose player hasn't committed by then commits the actions they had picked
  stepMs: 20000, // the server waits at most this long for a screen to play a step before going on
  connectMs: 3000, // the client gives up joining the queue after this long, and plays on without the server
  think: {
    minMs: 2500, // with a server live, an NPC or ghost commits no sooner than this into the round
    maxMs: 12000, // and no later than this: a random time between, as a person takes
  },
  server: {
    joinMs: 5000, // it closes a connection that hasn't asked to join by then
    pingMs: 10000, // it pings each connection this often, and drops one that didn't answer the last
    maxMessage: 4096, // bytes: it drops a connection that sends a longer message
    maxPlayers: 200, // connections it takes at once
  },
};

/** One side of the guided first fight: its hull class, its hull, and its deck in the order it is dealt, first card first. */
export interface TutorialSide {
  hullClass: HullClassId;
  hull: number;
  deck: CardId[];
}

/** A commit the tutorial's enemy plays: its cards by name, and its Thrust (+1 in, −1 out, 0 none). */
export interface TutorialPlay {
  cards: CardId[];
  thrust: -1 | 0 | 1;
}

/**
 * The guided first fight (SPEC, Screen, Tutorial; src/client/tutorialFight.ts): the same fight every
 * time. Both decks are dealt in this order and never shuffled, and each deck has just the cards the
 * fight draws, so neither runs out. The enemy plays `plays`, one a turn; the steps choose yours.
 * Change a card or a number here and tests/tutorial.test.ts says whether the script still plays.
 */
export const TUTORIAL: { you: TutorialSide; enemy: TutorialSide & { persona: PersonaId; plays: TutorialPlay[] } } = {
  you: {
    hullClass: 'frigate',
    hull: 16,
    deck: ['swarm', 'torpedo', 'pointDefense', 'web', 'railgun', 'swarm', 'laser', 'lance', 'autocannon', 'deflector', 'evasive', 'jammer'],
  },
  enemy: {
    hullClass: 'frigate',
    persona: 'marrow',
    hull: 30,
    deck: ['swarm', 'railgun', 'laser', 'lance', 'deflector', 'autocannon', 'swarm', 'scan', 'torpedo', 'web', 'railgun', 'pointDefense'],
    plays: [
      { cards: ['swarm', 'railgun'], thrust: 0 }, // from Long: both land on turn 3
      { cards: ['autocannon'], thrust: 0 }, // from Long: lands on turn 4
      { cards: ['deflector'], thrust: 0 }, // against your missiles landing on turn 3
      { cards: ['laser'], thrust: 1 }, // the Web holds it, so the move won't dodge your Railgun
      { cards: ['lance'], thrust: 0 },
    ],
  },
};

export const UI_TIMING = {
  resolvePauseMs: 600, // pause after each exchange resolves
  watchPauseMs: 900, // extra pause per step in ?watch mode (AI vs AI)
  watchRestartMs: 3000,
  roundWarnMs: 10000, // in a live fight, the round timer along COMMIT turns danger red with this long left
  roundPulseMs: 2400, // in a live fight, the screen's edge glows and dims this slowly while the round timer runs (once a second, with the countdown, once it turns red)
  effectGapMs: 140, // between one effect of a resolving turn and the next
  moveMs: 450, // the enemy silhouette and the shots in flight sliding along the grid
  flashMs: 380, // a hit, shield or interception flash
  floatMs: 900, // a damage number rising and fading
  bannerMs: 1400, // what the enemy revealed, shown across the viewport
  shakeMs: 220, // the view shaking when you are hit
  bandHoverMs: 160, // a band label's details fading in under the pointer, and back to a ghost when it leaves
  // Motion in the viewport that never stops.
  ambient: {
    starDrift: 5, // pixels a second the nearest stars drift; farther ones drift slower
    twinkleMs: 2800, // one twinkle of a bright star
    bobMs: 3600, // one bob of the enemy ship, up and back down
    pulseMs: 1800, // one pulse running out along the active band's line
    landingMs: 520, // one beat of the pulse on a shot that lands on you this turn
    landingTicks: 3, // the first beats of it each turn tick (the incoming sound); the rest beat silently
    staticStepMs: 90, // sensor static moves on a step this often
    staticCrawl: 36, // pixels a second sensor static crawls sideways
    blinkMs: 1500, // the enemy's running lights blink, one side then the other
    strobeMs: 2400, // its strobe double-flashes this often
    strobeFlashMs: 50, // one flash of the strobe; the second follows two flashes' time after the first ends
    engineMs: 700, // its engine glow swells and dims
    projectionMs: 1600, // a hovered or focused card's effect, projected on the viewport, brightens and dims
  },
  // Combat effects (src/client/fx.ts), each played from the event it shows. They overlap: only
  // effectGapMs separates one event's effect from the next.
  fx: {
    missileOutMs: 750, // your missile climbing away after launch, to come down when it lands
    tracerMs: 300, // one kinetic tracer crossing the view
    tracerGapMs: 70, // between the tracers of one burst
    chargeMs: 280, // an energy weapon gathering its charge at launch
    arriveMs: 240, // a missile or kinetic shot closing the last stretch before it lands
    beamMs: 420, // an energy beam, from flash to fade
    sparkMs: 520, // hit sparks flying out and fading
    shieldMs: 1200, // a shield shimmering up, holding while the shots land, and fading
    rippleMs: 420, // a shot stopped on a shield
    netMs: 700, // Tackle closing round the enemy ship
    jinkMs: 220, // the enemy ship jinking aside from a dodged shot
    explodeMs: 1600, // a ship blowing apart, from the flash to the last smoke
    explodeHoldMs: 700, // how long the result waits for the explosion
  },
  // The screens around the fights: title, loot, jump, destroyed, and the how-to-play panel (src/client/ui.ts).
  // The hyperspace jump between fights with a live server (src/client/HyperspaceScene.ts): it holds its
  // stretch for as long as the queue runs, and drops out only once the fight's start is known.
  jump: {
    leaveMs: 1600, // your drive charging and the stars streaking, until the flash into hyperspace
    minStretchMs: 600, // the shortest stretch of hyperspace, when the queue answers at once
    dropMs: 1500, // dropping out: the tunnel rushes, a flash, the stars snap back to points
    ringMs: 230, // a ring of the tunnel passes this often
    ringLifeMs: 1900, // one ring, from the screen's edge to the vanishing point behind your ship
    fadeMs: 300, // the fade to the fight at the end
    flashMs: 380, // the flash into hyperspace, dying away
    waveMs: 700, // the ring of light that runs out from your ship at each flash
    dashMs: 900, // a dash of light, from the screen's edge to the vanishing point (quicker than a ring)
    rushMs: 900, // how far ahead the tunnel races as you drop out, in its own time
    pulseMs: 1000, // your drive's glow swelling and dimming in hyperspace
    flashAt: 0.45, // where in the drop-out the flash and the thump come, as a share of dropMs
    tearMs: 900, // an interdiction: the tunnel buckles and tears in the enemy's color this long before the drop-out
    tearPulseMs: 160, // the violet light from the tear, and the hologram, stuttering while it tears
    holoMs: 400, // the navigation hologram flickering on as the jump begins
  },
  screens: {
    fadeMs: 250, // a screen fading in from the page color
    inputDelayMs: 350, // a new screen ignores keys and clicks this long, so a press meant for the last screen doesn't choose on this one
  },
  // Cards moving (src/client/cardTable.ts): dealt into your hand, lifting, flying to the
  // face-off in the middle of the viewport, and theirs turning face-up there at the reveal.
  cards: {
    dealMs: 320, // one card flying from your deck into your hand, or one of theirs from their ship into the face-off
    dealGapMs: 80, // between one card dealt and the next
    discardMs: 280, // a card flying to your discard pile: a Redraw's old hand, or your commit after the face-off
    liftMs: 110, // a card lifting under the pointer or the keyboard focus, and settling back
    pickMs: 120, // a card rising as you pick it, and dropping as you put it back
    slideMs: 220, // the cards you hold closing up when others leave the hand
    toCommitMs: 380, // your commit flying up into the face-off
    flipMs: 300, // one of their cards turning face-up
    flipGapMs: 140, // between one of their cards turning and the next
    holdMs: 800, // the face-off staying up after their last card turns, before the turn resolves on screen
    awayMs: 380, // the face-off clearing: your cards to your discard pile, theirs back into their ship
  },
  // The guided first fight's steps (src/client/TutorialOverlay.ts).
  tutorial: {
    fadeMs: 220, // a step's dim and sentence fading in after the fight has played on screen
    nudgeMs: 260, // the sentence's box shaking when you try something the step doesn't ask for
    spotPulseMs: 1400, // one breath of the frame round the part of the screen a step points at
  },
};

/**
 * One synthesized sound (src/client/synth.ts): a tone that slides from `from` to `to` Hz over
 * `ms` on a `wave`, with noise mixed in by `noise` (0–1), at `volume` (0–1). The layers after
 * `bright` are optional, each 0 when left out, and SYNTH.juice scales them all; SYNTH says what
 * one unit of each does.
 */
export interface SoundDef {
  from: number;
  to: number;
  ms: number;
  noise: number;
  volume: number;
  wave?: 'square' | 'sawtooth' | 'triangle' | 'sine'; // square when left out
  bright?: number; // the noise's lowpass follows the tone's pitch times this; SYNTH.bright when left out
  click?: number; // a burst of bright noise at the start: the transient you feel
  body?: number; // a sine an octave below the tone, under it: weight
  hold?: number; // ms at full volume before the decay starts
  drive?: number; // saturation: crunch, and louder without a higher peak
  echo?: number; // a short echo
  vary?: number; // the pitch moves by up to this share each time it plays, so repeats differ
  weight?: number; // a hit's damage moves it: bigger hits lower, longer and louder
  duck?: number; // how far the music dips under it (1: to silence)
}

/** Synthesized sound effects (src/client/sfx.ts), tried out in the sound lab (`npm run sound-lab`). */
const SOUND_TABLE = {
  launch: { from: 520, to: 880, ms: 160, noise: 0.2, volume: 0.25 }, // a weapon firing, on either ship
  hitMissile: { from: 110, to: 35, ms: 420, noise: 0.8, volume: 0.5, wave: 'sawtooth', bright: 3, click: 0.6, body: 0.9, hold: 30, drive: 0.4, echo: 0.3, vary: 0.05, weight: 1, duck: 0.6 }, // a missile reaching your hull: a boom
  hitKinetic: { from: 320, to: 70, ms: 170, noise: 0.6, volume: 0.45, bright: 5, click: 1, body: 0.4, hold: 8, drive: 0.5, echo: 0.15, vary: 0.06, weight: 1, duck: 0.4 }, // a kinetic shot reaching your hull: a crack
  hitEnergy: { from: 1800, to: 220, ms: 260, noise: 0.35, volume: 0.3, wave: 'sawtooth', bright: 6, click: 0.3, body: 0.2, hold: 20, drive: 0.6, echo: 0.2, vary: 0.05, weight: 1, duck: 0.4 }, // an energy weapon reaching your hull: a sizzle
  hitEnemy: { from: 260, to: 120, ms: 180, noise: 0.5, volume: 0.3 }, // your shot reaching their hull
  deflect: { from: 1500, to: 1250, ms: 280, noise: 0.1, volume: 0.2, wave: 'triangle', click: 0.5, echo: 0.4, vary: 0.05 }, // a shot the shield stops all of, on either ship
  incoming: { from: 880, to: 860, ms: 70, noise: 0, volume: 0.12, wave: 'triangle', click: 0.2, echo: 0.2 }, // a beat of the pulse on a shot landing on you this turn
  shield: { from: 1200, to: 900, ms: 140, noise: 0, volume: 0.18 }, // a shield going up, on either ship
  intercept: { from: 900, to: 300, ms: 120, noise: 0.6, volume: 0.3 }, // Point Defense shooting a missile down
  dodge: { from: 400, to: 700, ms: 200, noise: 0.4, volume: 0.2 }, // a shot dodged, by Evasive Roll or a move
  tackle: { from: 90, to: 110, ms: 300, noise: 0.1, volume: 0.25 }, // a Web, Tractor or Scrambler landing
  move: { from: 70, to: 140, ms: 350, noise: 0.3, volume: 0.15 }, // the range changing
  identify: { from: 1000, to: 1000, ms: 90, noise: 0, volume: 0.15 }, // your sensors naming their pilot
  destroyed: { from: 120, to: 30, ms: 900, noise: 0.9, volume: 0.6 }, // a ship blowing apart
  disengage: { from: 600, to: 80, ms: 600, noise: 0.2, volume: 0.3 }, // a ship escaping
  commit: { from: 700, to: 700, ms: 50, noise: 0, volume: 0.1 }, // you locking in your commit
  redraw: { from: 300, to: 600, ms: 220, noise: 0.3, volume: 0.2 }, // a Redraw: a new hand
  deal: { from: 1800, to: 1100, ms: 45, noise: 0.6, volume: 0.06 }, // a card landing in your hand
  flip: { from: 500, to: 1300, ms: 90, noise: 0.5, volume: 0.12 }, // one of their cards turning face-up
  threat: { from: 120, to: 50, ms: 320, noise: 0.35, volume: 0.35 }, // one of their weapons turning face-up
  jumpDrive: { from: 55, to: 330, ms: 1400, noise: 0.3, volume: 0.22, wave: 'sawtooth', bright: 2, body: 0.7, hold: 200, drive: 0.25, echo: 0.25, duck: 0.35 }, // your drive spooling up into the hyperspace jump
  jumpDrop: { from: 150, to: 30, ms: 700, noise: 0.6, volume: 0.45, wave: 'sine', bright: 2, click: 0.9, body: 1, hold: 30, drive: 0.4, echo: 0.4, duck: 0.6 }, // dropping out of hyperspace: a thump
  jumpInterdict: { from: 440, to: 45, ms: 900, noise: 0.55, volume: 0.4, wave: 'sawtooth', bright: 3, click: 0.7, body: 0.8, hold: 120, drive: 0.7, echo: 0.35, duck: 0.7 }, // another player tearing your jump open: a wrench
} satisfies Record<string, SoundDef>;
export type SoundId = keyof typeof SOUND_TABLE;
export const SOUNDS: Record<SoundId, SoundDef> = SOUND_TABLE;

/** What one unit of each of a sound's layers does (SoundDef), and the juice that scales them all. */
export const SYNTH = {
  juice: 1, // multiplies every sound's layers, click to duck: 0 plays the bare tones, 2 doubles the layers
  bright: 4, // the noise's lowpass follows the tone's pitch times this, for a sound that sets no `bright`
  clickMs: 12, // the click: a burst of noise this long
  clickHz: 1800, // the click's noise, from this pitch up
  clickGain: 2.2, // the click's peak per unit, as a share of the sound's volume
  echoMs: 120, // from one echo to the next
  echoFeedback: 0.6, // the share of each echo that comes back, per unit of echo
  echoWet: 0.5, // how loud the echoes are, per unit of echo
  echoHz: 2400, // the echoes lose their top above this
  drive: 5, // how hard one unit of drive saturates
  weightDamage: 4, // a hit of this much damage plays as written; weight moves harder and softer ones
  weightSpan: 5, // damage past weightDamage that gets one unit of weight's full move
  weightOctaves: 0.5, // that full move: this many octaves lower,
  weightLength: 0.4, // this share longer,
  weightVolume: 0.35, // and this share louder
  duckInMs: 30, // the music dipping under a sound with `duck`
  duckOutMs: 750, // and coming back after it
};

/** The music loop (src/client/music.ts), at `volume` (0–1). */
export const MUSIC = {
  volume: 0.35,
  fadeInMs: 2000, // when the loop first starts
  muteFadeMs: 150, // when M turns it off or back on
  crossfadeMs: 1500, // from one screen's music to the next
  // A fight opens on the bridge and turns to the battle song once it heats up: the first hull damage
  // on either ship, shots in flight at you worth incomingShare of your hull (0: any shot), or their
  // revealed hand able to take threatShare of it in one turn.
  heat: { incomingShare: 0, threatShare: 0.25, fadeMs: 400 },
  battle: {
    // Its loudness beside the theme (1: the same gain). The song and the theme measure about as loud
    // (RMS −19 dBFS), so a level above 1 plays the fights louder than the title, over the sound effects.
    level: 1.6,
    startAt: 0, // seconds into the song where it starts as the fight heats up
    loopStart: 0, // seconds: where it loops back to after reaching loopEnd
    loopEnd: 0, // seconds: where it loops; 0 plays to the end of the file
  },
  bridge: {
    // The battle song's ambient bridge (from about 2:52), looped on the screens between fights and as a fight opens.
    // The song is 131 BPM, so a bar is 1.832 s; these guess bar 94 and eight bars after it.
    level: 1.8, // its loudness beside the theme (1: the same gain); the bridge measures 5 dB under the song
    startAt: 172.2, // seconds into the song where it starts
    loopStart: 172.2, // seconds: where it loops back to
    loopEnd: 186.9, // seconds: where it loops
  },
};
