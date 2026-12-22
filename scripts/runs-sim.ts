/**
 * Runs through the real run loop, run by `npm run runs` (scripts/runs.mjs loads this file).
 *
 * The AI flies your ship (simulateRuns in src/ai/sim.ts): from a new run, it fights on against
 * each contact (RUN.tiers in tuning.ts) and never extracts, until its hull is gone. It reports how
 * many encounters a run survives, overall, by who flies your ship and by your hull class, and how
 * fights go at each encounter number. Give config changes (RUN.hullScale=4) to compare them with
 * tuning.ts on the same seeds.
 *
 * Survived: encounters a run came through alive, so a run destroyed in its first fight survived 0.
 * Percentiles are nearest-rank: the 10th of 1000 sorted runs is the 100th.
 */
import { simulateRuns, type RunRecord } from '../src/ai/sim';
import { HULLS, PERSONAS, type HullClassId, type PersonaId } from '../src/data/tuning';
import { getAt, setAt } from '../src/dev/tunables';
import type { Run, RunOutcome } from '../src/rules/run';
import type { Encounter } from '../src/rules/types';

const HULL_IDS = Object.keys(HULLS) as HullClassId[];
const PERSONA_IDS = Object.keys(PERSONAS) as PersonaId[];
const KINDS: RunOutcome['kind'][] = ['kill', 'enemyRan', 'youRan', 'bothRan', 'destroyed'];
/** Encounter numbers shown one per row; later ones share the last row. */
const ROWS = 10;
const pct = (n: number, of: number) => (of ? `${Math.round((100 * n) / of)}%` : '–');
const pad = (s: string | number, n: number) => String(s).padEnd(n);
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** The value at quantile q (0–1] of xs, nearest-rank. */
function quantile(xs: number[], q: number): number {
  const sorted = [...xs].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(q * sorted.length) - 1)] ?? 0;
}

/** Median, 10th and 90th percentiles, and the share reaching encounter 5 (surviving 4), of these runs' survived counts. */
function spread(records: RunRecord[]): string[] {
  const s = records.map((r) => r.survived);
  return [records.length, quantile(s, 0.5), quantile(s, 0.1), quantile(s, 0.9), pct(s.filter((n) => n >= 4).length, s.length)].map(String);
}

/** One encounter, as the report counts it. */
interface Fight {
  n: number;
  kind: RunOutcome['kind'];
  turns: number;
  hullBefore: number; // share of max
  hullLost: number;
}

interface Measured {
  records: RunRecord[];
  fights: Fight[];
}

async function measure(options: Options): Promise<Measured> {
  const fights: Fight[] = [];
  const onEncounter = (before: Run, e: Encounter, outcome: RunOutcome) =>
    fights.push({ n: before.encounter + 1, kind: outcome.kind, turns: e.turn, hullBefore: before.hp / before.maxHp, hullLost: outcome.hullLost });
  const records = await simulateRuns({ runs: options.runs, pilot: options.pilot, loot: options.loot, onEncounter });
  return { records, fights };
}

function report(name: string, { records, fights }: Measured) {
  console.log(`\n── ${name} ──`);
  const ended = (e: RunRecord['ended']) => records.filter((r) => r.ended === e).length;
  const [, median, p10, p90, reach5] = spread(records);
  console.log(`Encounters survived: median ${median}, 10th percentile ${p10}, 90th ${p90}; ${reach5} reach encounter 5.`);
  const extra = [ended('stopped') && `${ended('stopped')} still alive at the cap`, ended('unfinished') && `${ended('unfinished')} with a fight that never ended`].filter(Boolean);
  console.log(
    `Streak at the end: median ${quantile(records.map((r) => r.streak), 0.5)}; haul lost: median ${quantile(records.map((r) => r.haul), 0.5)}, ` +
      `90th percentile ${quantile(records.map((r) => r.haul), 0.9)}.${extra.length ? ` ${extra.join('; ')}.` : ''}`,
  );

  const head = ['runs', 'median', 'p10', 'p90', 'reach 5'];
  console.log(`\nBy who flies your ship`);
  console.log(`  ${pad('', 24)}${head.map((h) => pad(h, 9)).join('')}`);
  for (const p of PERSONA_IDS) {
    const mine = records.filter((r) => r.pilot === p);
    if (mine.length) console.log(`  ${pad(`${PERSONAS[p].name} (${PERSONAS[p].captain})`, 24)}${spread(mine).map((c) => pad(c, 9)).join('')}`);
  }
  console.log(`\nBy your hull class`);
  console.log(`  ${pad('', 24)}${head.map((h) => pad(h, 9)).join('')}`);
  for (const h of HULL_IDS) {
    const mine = records.filter((r) => r.hullClass === h);
    if (mine.length) console.log(`  ${pad(HULLS[h].name, 24)}${spread(mine).map((c) => pad(c, 9)).join('')}`);
  }

  console.log(`\nBy encounter: how fights end (share of that encounter's fights), turns, and your hull going in and lost`);
  const cols = ['fights', 'kill', 'they ran', 'you ran', 'both ran', 'destroyed', 'turns', 'hull in', 'hull lost'];
  console.log(`  ${pad('enc', 6)}${cols.map((c) => pad(c, 10)).join('')}`);
  for (let n = 1; n <= ROWS; n++) {
    const at = fights.filter((f) => (n === ROWS ? f.n >= n : f.n === n));
    if (!at.length) break;
    const cells = [
      at.length,
      ...KINDS.map((k) => pct(at.filter((f) => f.kind === k).length, at.length)),
      avg(at.map((f) => f.turns)).toFixed(1),
      pct(avg(at.map((f) => f.hullBefore)), 1),
      avg(at.map((f) => f.hullLost)).toFixed(1),
    ];
    console.log(`  ${pad(n === ROWS ? `${n}+` : n, 6)}${cells.map((c) => pad(c, 10)).join('')}`);
  }
}

/** A config change from the command line: PATH=NUMBER, any number the dev panel can reach. */
function parseChange(arg: string) {
  const [path, value] = arg.split('=');
  const n = Number(value);
  if (value === undefined || value === '' || !Number.isFinite(n)) throw new Error(`${arg}: give PATH=NUMBER, like RUN.hullScale=4`);
  const was = getAt(path); // throws if there is no number there
  return { apply: () => setAt(path, n), undo: () => setAt(path, was) };
}

interface Options {
  runs: number;
  pilot?: PersonaId;
  loot: boolean;
}

export async function main(options: Options & { args: string[] }) {
  if (options.pilot && !(options.pilot in PERSONAS)) throw new Error(`--pilot must be one of ${PERSONA_IDS.join(', ')}`);
  const changes = options.args.map(parseChange);
  const who = options.pilot ? PERSONAS[options.pilot].name : 'each persona in turn';
  console.log(
    `Runs: ${options.runs} runs that never extract, seeds 1–${options.runs}. The AI flies your ship (${who}); ` +
      `${options.loot ? 'each kill loots a random card of the enemy deck' : 'no loot taken'}.`,
  );
  console.log(`Survived: encounters a run came through alive. Reach 5: the share that lived to fight encounter 5.`);
  const runs: [string, Measured][] = [['tuning.ts', await measure(options)]];
  if (changes.length) {
    for (const c of changes) c.apply();
    try {
      runs.push([`with ${options.args.join(' ')}`, await measure(options)]);
    } finally {
      for (const c of [...changes].reverse()) c.undo();
    }
  }
  for (const [name, m] of runs) report(name, m);
}
