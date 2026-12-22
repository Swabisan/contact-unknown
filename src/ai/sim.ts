/**
 * AI vs AI: plays many encounters with fixed seeds and counts how they end, so runs with different
 * numbers compare fairly. playRun strings encounters into a run, the AI flying your ship, and
 * simulateRuns plays seeded runs that never extract.
 */
import { PERSONAS, type CardId, type HullClassId, type PersonaId } from '../data/tuning';
import { runEncounter, type DriverHooks } from '../rules/driver';
import { newEncounter, rollNpc, type Combatant } from '../rules/encounter';
import { mulberry32, pick, rngFrom, type Rng } from '../rules/rng';
import { NOTHING_BANKED, applyResult, extract, newRun, nextEncounter, takeLoot, type Run, type RunOutcome } from '../rules/run';
import { SIDES, type Encounter, type Result } from '../rules/types';
import { captainFor, npcCaptain, type Captain } from './captain';

export interface WinCount {
  fights: number;
  wins: number;
}

export interface SimTally {
  encounters: number;
  finished: number;
  unfinished: number;
  turns: number; // summed over finished encounters
  hull: number;
  disengage: number;
  bothDisengage: number;
  side0: number;
  side1: number;
  draws: number;
  byHull: Partial<Record<HullClassId, WinCount>>;
  byCaptain: Record<string, WinCount>;
}

export interface SimOptions {
  /** Fights, with seeds 1 to this, so the same numbers always give the same result. */
  encounters?: number;
  /** A fight still going after this many turns counts as unfinished. */
  maxTurns?: number;
  /** The two ships and their pilots, both NPCs. Default: a random hull class and persona each (rollNpc). */
  combatants?: (rng: Rng) => [Combatant, Combatant];
  /** Sees each encounter when it ends (result null: it ran out of turns), for tallies of its own from the events. */
  onEncounter?: (e: Encounter, result: Result | null) => void;
}

/** AI against AI, each ship flown by its persona's captain. */
export async function simulate(options: SimOptions = {}): Promise<SimTally> {
  const { encounters = 500, maxTurns = 60, combatants = (rng: Rng) => [rollNpc(rng), rollNpc(rng)], onEncounter } = options;
  const t: SimTally = {
    encounters,
    finished: 0,
    unfinished: 0,
    turns: 0,
    hull: 0,
    disengage: 0,
    bothDisengage: 0,
    side0: 0,
    side1: 0,
    draws: 0,
    byHull: {},
    byCaptain: {},
  };
  const count = (table: Record<string, WinCount>, key: string, won: boolean) => {
    const row = (table[key] ??= { fights: 0, wins: 0 });
    row.fights++;
    if (won) row.wins++;
  };

  for (let seed = 1; seed <= encounters; seed++) {
    const rng = mulberry32(seed);
    const e = newEncounter(combatants(rng), rng);
    const sides = e.pilots.map((p) => {
      if (p.kind === 'human') throw new Error('simulate: both pilots must be NPCs or ghosts');
      return captainFor(p, rng);
    }) as [Captain, Captain];
    const result = await runEncounter(e, sides, rng, { maxTurns });
    onEncounter?.(e, result);
    if (!result) {
      t.unfinished++;
      continue;
    }
    t.finished++;
    t[result.how]++;
    t.turns += e.turn;
    if (result.winner === 0) t.side0++;
    else if (result.winner === 1) t.side1++;
    else t.draws++;
    for (const s of SIDES) {
      count(t.byHull as Record<string, WinCount>, e.ships[s].hullClass, result.winner === s);
      count(t.byCaptain, sides[s].def.name, result.winner === s);
    }
  }
  return t;
}

export function formatTally(t: SimTally): string {
  return (
    `sim: ${t.finished}/${t.encounters} finished, avg ${(t.turns / t.finished).toFixed(1)} turns; ` +
    `hull ${t.hull}, disengage ${t.disengage}, both disengage ${t.bothDisengage}; ` +
    `side 0 wins ${t.side0}, side 1 wins ${t.side1}, no winner ${t.draws}`
  );
}

// ── Runs ─────────────────────────────────────────────────────────────

/** Picks a card from a kill's loot, or passes (null). */
export type LootPicker = (loot: CardId[], run: Run) => CardId | null;

export interface FightOnOptions {
  /** A fight still going after this many turns ends the run unfinished. */
  maxTurns?: number;
  /** Takes a card from each kill's loot. Default: passes. */
  pickLoot?: LootPicker;
  /** The driver's hook, called after each step of the fight (your ship is side 0). */
  onEvent?: DriverHooks['onEvent'];
}

/**
 * One encounter of a run, the AI flying your ship: fight, apply the result, take any loot owed.
 * `outcome` is null if the fight ran past maxTurns, leaving the run mid-fight.
 */
export async function fightOn(
  run: Run,
  pilot: PersonaId,
  options: FightOnOptions = {},
): Promise<{ run: Run; encounter: Encounter; outcome: RunOutcome | null }> {
  const { maxTurns = 60, pickLoot = () => null, onEvent } = options;
  const next = nextEncounter(run);
  const e = next.encounter;
  const rng = rngFrom(e.rng);
  const result = await runEncounter(e, [npcCaptain(pilot, rng), captainFor(next.contact.pilot, rng)], rng, { maxTurns, onEvent });
  if (!result) return { run: next.run, encounter: e, outcome: null };
  const after = applyResult(next.run, e, 0);
  const looted = after.run.loot ? takeLoot(after.run, pickLoot(after.run.loot, after.run)) : after.run;
  return { run: looted, encounter: e, outcome: after.outcome };
}

/** At a jump between encounters: extract, stashing the card named (none keeps the stash as it was), or fight on (null). */
export type Extractor = (run: Run) => { stash?: CardId } | null;

/**
 * How a played run ended. destroyed: its hull hit 0; extracted: the extractor banked it; stopped: alive at
 * a jump when `stop` ended it; unfinished: a fight ran past maxTurns, leaving the run mid-fight.
 */
export type RunEnd = 'destroyed' | 'extracted' | 'stopped' | 'unfinished';

export interface PlayRunOptions extends FightOnOptions {
  /** Asked at each jump whether to extract. Default: never. */
  extract?: Extractor;
  /** Asked at each jump, before the extractor, whether to end the run there. Default: never. */
  stop?: (run: Run) => boolean;
  /** Sees each finished fight: the run before it, the encounter, the outcome, and the run after it and its loot pick. */
  onEncounter?: (before: Run, e: Encounter, outcome: RunOutcome, after: Run) => void;
}

/**
 * One run, the AI flying your ship: it fights the encounter it is about to start, then at each jump
 * stops, extracts or fights on, until it ends.
 */
export async function playRun(run: Run, pilot: PersonaId, options: PlayRunOptions = {}): Promise<{ run: Run; ended: RunEnd }> {
  const { extract: extractor = () => null, stop = () => false, onEncounter, ...fight } = options;
  for (;;) {
    const step = await fightOn(run, pilot, fight);
    if (!step.outcome) return { run: step.run, ended: 'unfinished' };
    onEncounter?.(run, step.encounter, step.outcome, step.run);
    run = step.run;
    if (run.status === 'destroyed') return { run, ended: 'destroyed' };
    if (stop(run)) return { run, ended: 'stopped' };
    const choice = extractor(run);
    if (choice) return { run: extract(run, choice.stash), ended: 'extracted' };
  }
}

/** How one simulated run ended. */
export interface RunRecord {
  seed: number;
  pilot: PersonaId;
  hullClass: HullClassId;
  /** Encounters it came through alive. */
  survived: number;
  streak: number;
  /** The haul it had at the end; a destroyed run lost it. */
  haul: number;
  /** stopped: still alive after maxEncounters. simulateRuns never extracts. */
  ended: RunEnd;
}

export interface RunSimOptions {
  /** Runs, with seeds 1 to this. */
  runs?: number;
  /** Who flies your ship. Default: the personas in turn, run by run. */
  pilot?: PersonaId;
  /** A run still alive after this many encounters stops there. */
  maxEncounters?: number;
  maxTurns?: number;
  /** Take a random card from each kill's loot (true), or pass on every pick. */
  loot?: boolean;
  /** Sees each encounter when it ends, with the run as it was before and the outcome. */
  onEncounter?: (before: Run, e: Encounter, outcome: RunOutcome) => void;
}

/** Seeded runs that never extract: the AI flies your ship through the real run loop until its hull is gone. */
export async function simulateRuns(options: RunSimOptions = {}): Promise<RunRecord[]> {
  const { runs = 300, maxEncounters = 100, maxTurns = 60, loot = true, onEncounter } = options;
  const personas = Object.keys(PERSONAS) as PersonaId[];
  const records: RunRecord[] = [];
  for (let seed = 1; seed <= runs; seed++) {
    const pilot = options.pilot ?? personas[(seed - 1) % personas.length];
    const lootRng = mulberry32(seed ^ 0x5eed);
    let lost = 0;
    const { run, ended } = await playRun(newRun(NOTHING_BANKED, seed), pilot, {
      maxTurns,
      pickLoot: (cards) => (loot ? pick(cards, lootRng) : null),
      stop: (r) => r.encounter >= maxEncounters,
      onEncounter: (before, e, outcome) => {
        lost = outcome.lost;
        onEncounter?.(before, e, outcome);
      },
    });
    const dead = ended === 'destroyed';
    records.push({
      seed,
      pilot,
      hullClass: run.build.hullClass,
      survived: dead ? run.encounter - 1 : run.encounter,
      streak: run.streak,
      haul: dead ? lost : run.haul,
      ended,
    });
  }
  return records;
}
