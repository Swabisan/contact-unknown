/**
 * The roster: how each hull class and each NPC persona fares, run by `npm run roster`
 * (scripts/roster.mjs loads this file).
 *
 * Plays the AI-vs-AI simulation (src/ai/sim.ts, seeds 1 to N, a random hull class and
 * persona per side) and reports each hull class's and persona's score, the hull class
 * matchups, each persona's habits as the events show them, and each persona on each hull.
 * Give config changes (HULLS.corvette.hull=14) to compare them with tuning.ts on the same seeds.
 *
 * Score: wins plus half the fights nobody won, as a share of the fights. 50% is even. A
 * hull class's score leaves out fights against its own class, a persona's leaves out
 * fights against itself: each such fight is one win and one loss, or a draw, so it says nothing.
 */
import { simulate, type SimTally } from '../src/ai/sim';
import { getAt, setAt } from '../src/dev/tunables';
import { CARDS, HULLS, PERSONAS, TUNING, type CardId, type HullClassId, type PersonaId } from '../src/data/tuning';
import { bandFactor } from '../src/rules/cards';
import { SIDES, other, type DodgeBy, type Encounter, type Result, type Side } from '../src/rules/types';

const HULL_IDS = Object.keys(HULLS) as HullClassId[];
const PERSONA_IDS = Object.keys(PERSONAS) as PersonaId[];
/** Column width for a hull class's name. */
const HW = Math.max(...HULL_IDS.map((h) => h.length)) + 2;
const pct = (n: number, of: number) => (of ? `${Math.round((100 * n) / of)}%` : '–');
const pad = (s: string | number, n: number) => String(s).padEnd(n);

/** Fights, and the score points from them: 1 a win, 0.5 a fight nobody won. */
interface Score {
  fights: number;
  points: number;
}
const score = (): Score => ({ fights: 0, points: 0 });
const addScore = (s: Score, points: number) => {
  s.fights++;
  s.points += points;
};
const showScore = (s: Score | undefined) => (s?.fights ? pct(s.points, s.fights) : '–');

/** What a persona does, counted from the events, summed over its turns. */
interface Habits {
  fights: number;
  turns: number;
  closer: number; // turns it moved toward the enemy (Thrust in, Afterburner)
  away: number; // turns it moved away (Thrust out, Hard Reverse)
  guard: number; // shield, Point Defense and Evasive Roll cards, and Braces
  fired: number; // weapons
  offBand: number; // weapons fired where they deal less than full damage
  spent: number; // energy, by the cost of what it played
  volleys: number; // turns it fired three or more weapons
  ran: number; // fights it left by disengaging
}
const habits = (): Habits => ({ fights: 0, turns: 0, closer: 0, away: 0, guard: 0, fired: 0, offBand: 0, spent: 0, volleys: 0, ran: 0 });

export interface Stats {
  tally: SimTally;
  hulls: Record<HullClassId, number>; // each class's hull during the run, config changes included
  moveDodge: number; // TUNING.moveDodge during the run
  inTarget: number; // finished fights of 4–6 turns
  kinetic: Record<'hit' | 'pinned' | DodgeBy, number>; // kinetic shots that landed: hit (pinned: of those, the ones a move would have dodged but for Tackle), or dodged by a card (Evasive Roll) or a move
  byHull: Record<HullClassId, Score & { kills: number; ran: number }>;
  matchup: Record<HullClassId, Record<HullClassId, Score>>;
  byPersona: Record<PersonaId, Score>;
  personaOnHull: Record<PersonaId, Record<HullClassId, Score>>;
  habits: Record<PersonaId, Habits>;
}

function collector() {
  const table = <K extends string, V>(keys: readonly K[], make: () => V) => Object.fromEntries(keys.map((k) => [k, make()])) as Record<K, V>;
  const stats: Omit<Stats, 'tally' | 'hulls' | 'moveDodge'> = {
    inTarget: 0,
    kinetic: { hit: 0, pinned: 0, card: 0, move: 0 },
    byHull: table(HULL_IDS, () => ({ ...score(), kills: 0, ran: 0 })),
    matchup: table(HULL_IDS, () => table(HULL_IDS, score)),
    byPersona: table(PERSONA_IDS, score),
    personaOnHull: table(PERSONA_IDS, () => table(HULL_IDS, score)),
    habits: table(PERSONA_IDS, habits),
  };

  const collect = (e: Encounter, result: Result | null) => {
    const hull = (s: Side) => e.ships[s].hullClass;
    const persona = (s: Side): PersonaId => {
      const p = e.pilots[s];
      if (p.kind !== 'npc') throw new Error('roster: both pilots must be NPCs');
      return p.persona;
    };

    // Habits, from what each side revealed and where its weapons fired.
    let range = TUNING.startRange as number;
    for (const ev of e.events) {
      if (ev.type === 'rangeChanged') range = ev.to;
      else if (ev.type === 'revealed') {
        const h = stats.habits[persona(ev.side)];
        const p = ev.played;
        if (p.disengage) continue;
        const defs = p.cards.map((id) => CARDS[id]);
        const move = p.thrust + defs.reduce((m, c) => m + (c.move ?? 0), 0);
        h.turns++;
        if (move > 0) h.closer++;
        if (move < 0) h.away++;
        h.guard += defs.filter((c) => c.shield || c.intercept || c.dodge).length + (p.brace ? 1 : 0);
        const spent =
          defs.reduce((sum, c) => sum + c.cost, 0) + Math.abs(p.thrust) * TUNING.thrust.cost + (p.brace ? TUNING.brace.cost : 0);
        h.spent += spent;
        if (defs.filter((c) => c.type === 'weapon').length >= 3) h.volleys++;
      } else if (ev.type === 'launched') {
        const h = stats.habits[persona(ev.side)];
        h.fired++;
        if (bandFactor(CARDS[ev.card as CardId], range as 0 | 1 | 2) < 1) h.offBand++;
      } else if (ev.type === 'disengaged') stats.habits[persona(ev.side)].ran++;
      else if (ev.type === 'hit' && CARDS[ev.card].kind === 'kinetic') {
        stats.kinetic.hit++;
        if (ev.pinned) stats.kinetic.pinned++;
      } else if (ev.type === 'dodged') stats.kinetic[ev.by]++;
    }
    for (const s of SIDES) stats.habits[persona(s)].fights++;

    if (!result) return;
    if (e.turn >= 4 && e.turn <= 6) stats.inTarget++;
    for (const s of SIDES) {
      const o = other(s);
      const points = result.winner === s ? 1 : result.winner === null ? 0.5 : 0;
      if (hull(s) !== hull(o)) {
        const row = stats.byHull[hull(s)];
        addScore(row, points);
        if (result.how === 'hull' && result.winner === s) row.kills++;
        if (result.how !== 'hull' && result.winner !== s) row.ran++;
        addScore(stats.matchup[hull(s)][hull(o)], points);
      }
      if (persona(s) !== persona(o)) {
        addScore(stats.byPersona[persona(s)], points);
        addScore(stats.personaOnHull[persona(s)][hull(s)], points);
      }
    }
  };
  return { stats, collect };
}

export async function measure(fights: number): Promise<Stats> {
  const { stats, collect } = collector();
  const tally = await simulate({ encounters: fights, onEncounter: collect });
  const hulls = Object.fromEntries(HULL_IDS.map((h) => [h, HULLS[h].hull])) as Record<HullClassId, number>;
  return { ...stats, tally, hulls, moveDodge: TUNING.moveDodge };
}

// ── Config changes from the command line ─────────────────────────────

export type Change = { path: string; apply: () => void; undo: () => void };

/**
 * PATH=NUMBER for any number in tuning.ts (as the dev panel names it), HULLS.<id>.pool.<card>=N
 * for any card (0 takes it out of the pool), or HULLS.<id>.core=card,card,... for a hull's core.
 */
export function parseChange(arg: string): Change {
  const [path, value] = arg.split('=');
  const core = /^HULLS\.(\w+)\.core$/.exec(path);
  const pool = /^HULLS\.(\w+)\.pool\.(\w+)$/.exec(path);
  const hullOf = (id: string) => {
    if (!(id in HULLS)) throw new Error(`no hull class "${id}" (${HULL_IDS.join(', ')})`);
    return HULLS[id as HullClassId];
  };
  const cardOf = (id: string) => {
    if (!(id in CARDS)) throw new Error(`no card "${id}"`);
    return id as CardId;
  };
  if (core) {
    const hull = hullOf(core[1]);
    const cards = (value ?? '').split(',').filter(Boolean).map(cardOf);
    const was = hull.core;
    return { path, apply: () => (hull.core = cards), undo: () => (hull.core = was) };
  }
  const n = Number(value);
  if (value === undefined || value === '' || !Number.isFinite(n)) throw new Error(`${path}: give a number, like ${path}=2`);
  if (pool) {
    const p = hullOf(pool[1]).pool;
    const card = cardOf(pool[2]);
    const had = card in p;
    const was = p[card];
    return { path, apply: () => (p[card] = n), undo: () => (had ? (p[card] = was) : delete p[card]) };
  }
  const was = getAt(path); // throws if there is no number there
  return { path, apply: () => setAt(path, n), undo: () => setAt(path, was) };
}

// ── Report ───────────────────────────────────────────────────────────

function printRun(name: string, s: Stats) {
  const t = s.tally;
  console.log(`\n── ${name} ──`);
  console.log(
    `${(t.turns / t.finished).toFixed(1)} turns, ${pct(s.inTarget, t.finished)} last 4–6; ` +
      `${pct(t.hull, t.finished)} end in a kill, ${pct(t.draws - t.bothDisengage, t.finished)} with both destroyed, ` +
      `${pct(t.disengage + t.bothDisengage, t.finished)} in a disengage` +
      (t.unfinished ? `; ${t.unfinished} unfinished` : ''),
  );
  const k = s.kinetic;
  const landed = k.hit + k.card + k.move;
  console.log(
    `Kinetic shots landing: ${landed}; ${pct(k.hit, landed)} hit (${pct(k.pinned, landed)} a ship that moved but was held by Tackle), ${pct(k.move, landed)} dodged by a move, ` +
      `${pct(k.card, landed)} by Evasive Roll (moving dodges ${s.moveDodge})`,
  );

  console.log(`\nHull classes (against other classes; kills and ran away: share of its fights)`);
  console.log(`  ${pad('', HW)} ${pad('hull', 5)} ${pad('score', 6)} ${pad('kills', 6)} ${pad('ran', 5)} ${HULL_IDS.map((h) => pad(`v ${h}`, HW + 2)).join('')}`);
  for (const h of HULL_IDS) {
    const r = s.byHull[h];
    const vs = HULL_IDS.map((o) => pad(o === h ? '·' : showScore(s.matchup[h][o]), HW + 2)).join('');
    console.log(`  ${pad(h, HW)} ${pad(s.hulls[h], 5)} ${pad(showScore(r), 6)} ${pad(pct(r.kills, r.fights), 6)} ${pad(pct(r.ran, r.fights), 5)} ${vs}`);
  }

  console.log(`\nPersonas (score against other personas, and on each hull class)`);
  console.log(`  ${pad('', 22)} ${pad('score', 6)} ${HULL_IDS.map((h) => pad(h, HW)).join('')}`);
  for (const p of PERSONA_IDS) {
    const label = `${PERSONAS[p].name} (${PERSONAS[p].captain})`;
    const onHull = HULL_IDS.map((h) => pad(showScore(s.personaOnHull[p][h]), HW)).join('');
    console.log(`  ${pad(label, 22)} ${pad(showScore(s.byPersona[p]), 6)} ${onHull}`);
  }

  console.log(
    `\nPersona habits, per turn (closer, away: turns it moved that way; guard: shields, counters and Braces;\n` +
      `fired: weapons, off-band: share fired where they deal less than full; spent: energy; volley: turns firing 3+ weapons; ran: fights)`,
  );
  console.log(`  ${pad('', 22)} ${['closer', 'away', 'guard', 'fired', 'off-band', 'spent', 'volley', 'ran'].map((c) => pad(c, 9)).join('')}`);
  for (const p of PERSONA_IDS) {
    const h = s.habits[p];
    const per = (n: number) => (n / Math.max(1, h.turns)).toFixed(2);
    const cells = [pct(h.closer, h.turns), pct(h.away, h.turns), per(h.guard), per(h.fired), pct(h.offBand, h.fired), per(h.spent), pct(h.volleys, h.turns), pct(h.ran, h.fights)];
    console.log(`  ${pad(PERSONAS[p].name, 22)} ${cells.map((c) => pad(c, 9)).join('')}`);
  }
}

export async function main(options: { fights: number; args: string[] }) {
  const changes = options.args.map(parseChange);
  console.log(`Roster: ${options.fights} AI-vs-AI fights per run, seeds 1–${options.fights}, a random hull class and persona per side.`);
  console.log(`Score: wins plus half the fights nobody won, as a share of fights; 50% is even.`);
  const each = Math.round((options.fights * 2 * (1 - 1 / HULL_IDS.length)) / HULL_IDS.length);
  console.log(`Each hull class is in about ${each} fights against other classes: ±${Math.round(50 / Math.sqrt(each))} points is noise (one standard error).`);

  const runs: [string, Stats][] = [['tuning.ts', await measure(options.fights)]];
  if (changes.length) {
    for (const c of changes) c.apply();
    try {
      runs.push([`with ${options.args.join(' ')}`, await measure(options.fights)]);
    } finally {
      for (const c of [...changes].reverse()) c.undo();
    }
  }
  for (const [name, s] of runs) printRun(name, s);
}
