/**
 * The game's vocabulary: one word for each mechanic, chosen by the owner (slice 21, 2026-12-18),
 * following the how-to-play panel's words wherever they are true to the rules. Every sentence the
 * player reads (text.ts, and the names and card text in tuning.ts) uses these words, and
 * tests/terms.test.ts fails on a word an entry retires, naming the sentence and the word.
 * WIKI.md prints this list (`npm run wiki`). Code identifiers keep their names: `code` maps them.
 *
 * A retired word or phrase is matched whole, with the sentence's slots taken out: in any case when
 * written in lower case, exactly when written with a capital ('HP'). A pattern (`re`) is matched
 * against the sentence as written, slots and all. `allows` lists phrases that hold a retired word
 * but mean something else: a card that turns over is not a round. Names (cards, hull classes,
 * personas, ranges, callsigns) are never checked.
 *
 * Imports nothing, like text.ts.
 */
export interface Term {
  /** The word the player reads. */
  term: string;
  /** What it means in the rules. */
  means: string;
  /** Its name in the code. */
  code: string;
  /** Words it replaces in player text. */
  retires?: (string | Pattern)[];
  /** Phrases that hold a retired word and stay. */
  allows?: string[];
}

/** A retired form no word can catch: `shown` says it in the wiki. */
export interface Pattern {
  re: RegExp;
  shown: string;
}

export const GLOSSARY: Term[] = [
  // ── A round ──
  {
    term: 'round',
    means: 'One cycle: both ships draw and gain energy, play and commit their actions face-down, and the actions resolve together. Shots land a number of rounds after they fire.',
    code: 'turn (Encounter.turn, startTurn, resolveTurn)',
    retires: ['turn', 'turns', 'exchange', { re: /\bT\{/, shown: 'T before a round number (T3)' }],
    allows: ['turn over', 'turns over', 'turning over', 'turn face-up', 'turns face-up', 'turning face-up'],
  },
  {
    term: 'action',
    means: 'Anything you play in a round: a card or an ability.',
    code: "a Commit's cards, thrust, brace and disengage; redraw",
  },
  {
    term: 'ability',
    means: 'An action with no card, always at hand: Thrust, Brace, Redraw and Disengage.',
    code: 'base action (Commit.thrust, brace, disengage; redraw)',
    retires: ['base action', 'base actions'],
  },
  {
    term: 'card',
    means: 'A card in a deck, hand, discard pile or loot. Where any action is meant, say action.',
    code: 'CardId, CardDef',
  },
  {
    term: 'play',
    means: 'Choose an action for this round: pick a card, or press an ability.',
    code: 'building a Commit (LocalController)',
  },
  {
    term: 'commit',
    means: 'The verb and the button: lock in your actions. Both ships commit face-down, then their actions reveal and resolve together. Not a noun: what you commit is your actions.',
    code: 'Commit, applyCommits',
    retires: ['your commit', 'their commit', 'the commit', 'a commit', 'its commit', 'both commits', 'in commit', 'commit rejected'],
  },
  {
    term: 'energy',
    means: 'What actions cost. You gain some each round and keep up to a cap; pips show it.',
    code: 'Ship.energy, TUNING.energyPerTurn, energyMax',
  },

  // ── The steps a round resolves in (TEXT.help.steps; resolveTurn's order) ──
  {
    term: 'disengage',
    means: 'The ability that leaves the fight before anything else resolves: pay its toll in hull, escape the shots in flight, and the enemy wins. Escape says what it does.',
    code: 'Commit.disengage, disengagePhase',
    retires: ['runs', 'ran', 'running', 'flee', 'flees', 'fled'],
  },
  {
    term: 'Thrust',
    means: 'The ability that moves one band in (IN) or out (OUT). The THRUST step resolves every move, maneuver cards and Tractor pulls included.',
    code: 'Commit.thrust, maneuverPhase',
  },
  {
    term: 'move',
    means: 'What your own actions do to the range: Thrust, Afterburner, Hard Reverse. A move dodges a kinetic shot only if the range changes and no Tackle holds you.',
    code: 'ownMove, dodgesByMove',
  },
  {
    term: 'maneuver',
    means: 'A card type: Afterburner, Hard Reverse, Evasive Roll, Station Keep.',
    code: "CardType 'maneuver'",
  },
  {
    term: 'sensors',
    means: 'What your ship sees of the enemy, set by range (the reveal level); the card type (Active Scan, Target Lock, Jammer); and the SENSORS step.',
    code: "revealLevel, CardType 'sensor', sensorPhase",
  },
  {
    term: 'defend',
    means: 'The DEFEND step: shields, Point Defense and dodges are set before any shot lands.',
    code: 'shieldPhase, Guard',
    retires: ['guard', 'guards'],
  },
  {
    term: 'shield',
    means: 'Damage blocked this round: Brace, Deflector, Aegis Screen. Also the card type, Point Defense included.',
    code: "shield, CardType 'shield'",
  },
  {
    term: 'block',
    means: 'What a shield does to the damage that lands.',
    code: 'blocked',
  },
  {
    term: 'shot',
    means: "What a weapon fires: it carries its damage, and lands at once or rounds later, wherever the ships are then. ATTACK is the weapons step's name.",
    code: 'Shot',
    retires: ['attack', 'attacks'],
  },
  {
    term: 'fire',
    means: 'A weapon or Tackle card firing, at the range the moves left.',
    code: 'firesAt, the launched event',
    retires: ['launch', 'launches', 'launched', 'launching'],
  },
  {
    term: 'land',
    means: 'A shot arriving. Point Defense, dodges and shields meet it then.',
    code: 'Shot.lands, landsIn',
  },
  {
    term: 'shoot down',
    means: 'What Point Defense does to the hardest missile landing on you.',
    code: 'intercept, the shotDown event',
    retires: ['intercept', 'intercepts', 'intercepted', 'cancel', 'cancels'],
  },
  {
    term: 'dodge',
    means: 'What Evasive Roll and a move do to the hardest kinetic shot landing on you.',
    code: 'dodge, moveDodge, the dodged event',
  },
  {
    term: 'stop',
    means: 'Shoot down or dodge: what meets a shot as it lands, before shields.',
    code: 'counters, counterCard',
  },
  {
    term: 'Tackle',
    means: 'The card type (Web, Tractor, Scrambler), and its effect: it lands at once and holds the enemy the next round. A Jammer breaks it.',
    code: "CardType 'tackle', Ship.tackle",
  },
  {
    term: 'hold',
    means: "What Tackle does to a ship: the Web holds them, and their moves don't dodge kinetic shots. Station Keep holds the range.",
    code: 'isHeld, anchor',
    retires: ['pin', 'pins', 'pinned'],
  },

  // ── The ships ──
  {
    term: 'hull',
    means: "A ship's health: what a ship loses stays lost for the run, and a ship at 0 is destroyed. Also the ship's type, its hull class.",
    code: 'Ship.hp, HullDef.hull, HullClassId',
    retires: ['HP'],
  },
  {
    term: 'range',
    means: 'The distance between the two ships, which both share: Long, Medium or Close.',
    code: 'Encounter.range, RangeIndex',
  },
  {
    term: 'band',
    means: 'One step of range: Long, Medium or Close. Each weapon kind hits hardest in its own band.',
    code: 'RangeIndex, TUNING.weapons[kind].bands',
  },
  {
    term: 'enemy',
    means: 'The other ship in a fight. Contact is its name on your sensors.',
    code: 'side 1, other(side)',
    retires: ['opponent', 'opponents'],
  },
  {
    term: 'threat',
    means: "The most damage the enemy's hand could fire at you this round.",
    code: 'threatAt',
  },
  {
    term: 'destroyed',
    means: 'A ship whose hull reaches 0. A kill is destroying the enemy: only a kill pays haul and loot.',
    code: "Result.how 'hull', the destroyed event",
  },

  // ── The run ──
  {
    term: 'encounter',
    means: 'One fight of a run, counted from 1. Fight means the same.',
    code: 'Encounter, Run.encounter',
  },
  {
    term: 'run',
    means: 'Encounters fought with one ship, from the ship screen until you extract or are destroyed.',
    code: 'Run',
  },
  {
    term: 'haul',
    means: 'What your kills this run are worth: lost if you are destroyed, banked as your score when you extract.',
    code: 'Run.haul',
  },
  {
    term: 'loot',
    means: 'The card you take from a kill.',
    code: 'Run.loot, takeLoot',
  },
  {
    term: 'stash',
    means: 'One card you extract with, added to every new run until the next extraction replaces it.',
    code: 'Banked.stash',
  },
];

/** A retired word that is right where it stands: the sentence's path, the word, and why. */
export interface Kept {
  path: string;
  word: string;
  why: string;
}

/** Retired words that stay, each in the one sentence named. */
export const KEEP: Kept[] = [
  { path: 'help.runTitle', word: 'HP', why: 'introduces hull to players who know HP' },
  { path: 'help.steps.weapons', word: 'attack', why: "the weapons step's name, ATTACK" },
  { path: 'ship.launch', word: 'launch', why: 'launching your ship, not firing' },
  { path: 'ship.footer', word: 'launches', why: 'launching your ship, not firing' },
];

/**
 * The owner's sentences that still use a retired word, until they rewrite them: slice 21's
 * Hand-back lists each with a proposed fix. The test fails once a word here is gone, so the list
 * only shrinks: take the entry out with the rewrite.
 */
export const NOT_YET: { path: string; word: string }[] = [
  { path: 'help.incoming', word: 'turns' },
  { path: 'help.shieldsNote', word: 'cancel' },
  { path: 'help.shieldsNote', word: 'attack' },
  { path: 'help.noRepair', word: 'HP' },
  { path: 'help.loot', word: 'opponents' },
  { path: 'help.fightOn', word: 'opponents' },
  { path: 'tutorial.steps.disengage', word: 'attack' },
  { path: 'tutorial.steps.won', word: 'attacks' },
];
