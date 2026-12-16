/**
 * AI vs AI: plays many encounters with fixed seeds and counts how they end.
 * The test suite uses it as a first look at balance, and the dev panel runs it
 * against whatever values are live, so two runs with different numbers compare fairly.
 */
import type { HullClassId } from '../data/tuning';
import { runEncounter } from '../rules/driver';
import { newEncounter, rollNpc, type Combatant } from '../rules/encounter';
import { mulberry32, type Rng } from '../rules/rng';
import { SIDES, type Encounter, type Result } from '../rules/types';
import { npcCaptain, type Captain } from './captain';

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
      if (p.kind !== 'npc') throw new Error('simulate: both pilots must be NPCs');
      return npcCaptain(p.persona, rng);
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
