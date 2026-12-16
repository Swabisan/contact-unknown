/**
 * Weapon band experiments, run by `npm run weapons` (scripts/weapons.mjs loads this file).
 *
 * Plays the AI-vs-AI simulation (src/ai/sim.ts, the same seeds every time) under several
 * layouts of TUNING.weapons[kind].bands, the damage factor each weapon kind has at Long,
 * Medium and Close (0: can't fire there), and compares how the fights go: how long they
 * last, how they end, which hull class wins, and where each kind is fired and how much of
 * the hull damage it deals. Everything else comes from tuning.ts.
 *
 * The layouts are design candidates (SPEC, Open items: weapon ranges), not the game's
 * numbers, so they live here; the chosen one moves to tuning.ts. The AI was tuned with one
 * band per kind, so a layout's numbers include how well the AI copes with it.
 */
import { simulate, type SimTally } from '../src/ai/sim';
import { CARDS, HULLS, RANGE_NAMES, TUNING, WEAPON_KINDS, type HullClassId, type RangeIndex, type WeaponKind } from '../src/data/tuning';
import type { Encounter, Result } from '../src/rules/types';

export type Bands = Record<WeaponKind, number[]>;

export const LAYOUTS: Record<string, { about: string; bands: Bands }> = {
  'one-band': {
    about: 'each kind in its own band only: missile Long, kinetic Medium, energy Close',
    bands: { missile: [1, 0, 0], kinetic: [0, 1, 0], energy: [0, 0, 1] },
  },
  falloff: {
    about: 'every kind fires everywhere, hardest in its own band',
    bands: { missile: [1, 0.75, 0.5], kinetic: [0.75, 1, 0.75], energy: [0.5, 0.75, 1] },
  },
  'two-band': {
    about: 'missile Long and Medium, kinetic Medium and Close, energy Close and Medium',
    bands: { missile: [1, 1, 0], kinetic: [0, 1, 1], energy: [0, 1, 1] },
  },
  'arm-and-fade': {
    about: "missiles can't arm at Close; energy fires everywhere, fading with range",
    bands: { missile: [1, 1, 0], kinetic: [0, 1, 0], energy: [0.5, 0.75, 1] },
  },
  // Not in SPEC: candidates from the first runs, which keep range mattering more than falloff does.
  'neighbor-half': {
    about: 'full damage in its own band, half one band off, none two bands off',
    bands: { missile: [1, 0.5, 0], kinetic: [0.5, 1, 0.5], energy: [0, 0.5, 1] },
  },
  'steep-falloff': {
    about: 'every kind fires everywhere: full in its own band, half one band off, a quarter two off',
    bands: { missile: [1, 0.5, 0.25], kinetic: [0.5, 1, 0.5], energy: [0.25, 0.5, 1] },
  },
};

const RANGES: RangeIndex[] = [0, 1, 2];
const HULL_IDS = Object.keys(HULLS) as HullClassId[];
/** Column width for a hull class's name. */
const HW = Math.max(...HULL_IDS.map((h) => h.length)) + 2;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const pct = (n: number, of: number) => (of ? `${Math.round((100 * n) / of)}%` : '–');
const pad = (s: string | number, n: number) => String(s).padEnd(n);

interface KindStats {
  launches: number[]; // by the band it was fired at
  hull: number; // hull damage its shots dealt
  countered: number; // shot down or dodged
}

interface Stats {
  tally: SimTally;
  kinds: Record<WeaponKind, KindStats>;
  misread: number; // weapon cards played where their kind can't fire, after the range moved that turn
  dumped: number; // weapon cards played where their kind can't fire, with the range unmoved: thrown away to turn the hand over
  turnsInTarget: number; // finished fights that lasted 4–6 turns
  endRange: number[]; // where finished fights ended
}

/** Runs the sim with these bands in TUNING.weapons, then puts tuning.ts's bands back. */
async function measure(bands: Bands, fights: number): Promise<Stats> {
  const kinds = Object.fromEntries(WEAPON_KINDS.map((k) => [k, { launches: [0, 0, 0], hull: 0, countered: 0 }])) as Record<
    WeaponKind,
    KindStats
  >;
  const stats = { kinds, misread: 0, dumped: 0, turnsInTarget: 0, endRange: [0, 0, 0] };
  const collect = (e: Encounter, result: Result | null) => {
    let range: RangeIndex = TUNING.startRange;
    let movedOnTurn = -1;
    for (const ev of e.events) {
      if (ev.type === 'rangeChanged') [range, movedOnTurn] = [ev.to, ev.turn];
      else if (ev.type === 'launched') kinds[CARDS[ev.card].kind!].launches[range]++;
      else if (ev.type === 'hit') kinds[CARDS[ev.card].kind!].hull += ev.damage - ev.blocked;
      else if (ev.type === 'shotDown' || ev.type === 'dodged') kinds[CARDS[ev.card].kind!].countered++;
      else if (ev.type === 'outOfRange' && CARDS[ev.card].type === 'weapon') {
        if (movedOnTurn === ev.turn) stats.misread++;
        else stats.dumped++;
      }
    }
    if (!result) return;
    if (e.turn >= 4 && e.turn <= 6) stats.turnsInTarget++;
    stats.endRange[e.range]++;
  };

  const saved = WEAPON_KINDS.map((k) => TUNING.weapons[k].bands);
  for (const k of WEAPON_KINDS) TUNING.weapons[k].bands = [...bands[k]];
  try {
    const tally = await simulate({ encounters: fights, onEncounter: collect });
    return { ...stats, tally };
  } finally {
    WEAPON_KINDS.forEach((k, i) => (TUNING.weapons[k].bands = saved[i]));
  }
}

const bandsText = (b: Bands) =>
  WEAPON_KINDS.map((k) => `${k} ${RANGES.map((r) => `${RANGE_NAMES[r][0]}${b[k][r]}`).join(' ')}`).join(' · ');

function sameBands(a: Bands, b: Bands): boolean {
  return WEAPON_KINDS.every((k) => RANGES.every((r) => a[k][r] === b[k][r]));
}

/** "missile=1,0.5,0" → ['missile', [1, 0.5, 0]], or an error message. */
function parseOverride(arg: string): [WeaponKind, number[]] | string {
  const [kind, list] = arg.split('=');
  if (!WEAPON_KINDS.includes(kind as WeaponKind)) return `no weapon kind "${kind}" (${WEAPON_KINDS.join(', ')})`;
  const nums = (list ?? '').split(',').map(Number);
  if (nums.length !== 3 || nums.some((n) => !Number.isFinite(n) || n < 0))
    return `${kind}: give three factors for Long, Medium and Close, like ${kind}=1,0.5,0`;
  return [kind as WeaponKind, nums];
}

export async function main(options: { fights: number; args: string[] }) {
  const current: Bands = Object.fromEntries(WEAPON_KINDS.map((k) => [k, [...TUNING.weapons[k].bands]])) as Bands;
  const runs: { name: string; about: string; bands: Bands }[] = [{ name: 'tuning.ts', about: 'the bands in tuning.ts now', bands: current }];

  const overrides = options.args.filter((a) => a.includes('='));
  const names = options.args.filter((a) => !a.includes('='));
  for (const n of names) {
    if (!LAYOUTS[n]) throw new Error(`no layout "${n}" (${Object.keys(LAYOUTS).join(', ')}), or give kind=L,M,C`);
  }
  if (overrides.length) {
    const custom: Bands = structuredClone(current);
    for (const o of overrides) {
      const parsed = parseOverride(o);
      if (typeof parsed === 'string') throw new Error(parsed);
      custom[parsed[0]] = parsed[1];
    }
    runs.push({ name: 'custom', about: `tuning.ts with ${overrides.join(' ')}`, bands: custom });
  }
  for (const n of names.length || overrides.length ? names : Object.keys(LAYOUTS)) {
    if (sameBands(LAYOUTS[n].bands, current)) runs[0].about += ` (= ${n})`;
    else runs.push({ name: n, ...LAYOUTS[n] });
  }

  console.log(`Weapon bands: ${options.fights} AI-vs-AI fights per layout, the same seeds each time.`);
  console.log('Target (SPEC): fights of 4–6 turns, about 1 in 4 ending in a disengage.\n');
  for (const r of runs) console.log(`  ${pad(r.name, 13)} ${bandsText(r.bands)}\n  ${pad('', 13)} ${r.about}`);

  const results: { name: string; s: Stats }[] = [];
  for (const r of runs) results.push({ name: r.name, s: await measure(r.bands, options.fights) });

  console.log(`\nHow fights go (kill: a ship destroyed; both: both destroyed the same turn; wins by hull class: share of the fights that class was in)`);
  console.log(
    `  ${pad('layout', 13)} ${pad('turns', 6)} ${pad('4–6', 5)} ${pad('kill', 5)} ${pad('both', 5)} ${pad('run', 5)} ` +
      HULL_IDS.map((h) => pad(HULLS[h].name.toLowerCase(), HW)).join('') +
      `${pad('ends L/M/C', 13)} misread dumped (per fight)`,
  );
  for (const { name, s } of results) {
    const t = s.tally;
    const hullWins = HULL_IDS.map((h) => pad(pct(t.byHull[h]?.wins ?? 0, t.byHull[h]?.fights ?? 0), HW)).join('');
    const ends = s.endRange.map((n) => Math.round((100 * n) / t.finished)).join('/');
    console.log(
      `  ${pad(name, 13)} ${pad((t.turns / t.finished).toFixed(1), 6)} ${pad(pct(s.turnsInTarget, t.finished), 5)} ` +
        `${pad(pct(t.hull, t.finished), 5)} ${pad(pct(t.draws - t.bothDisengage, t.finished), 5)} ` +
        `${pad(pct(t.disengage + t.bothDisengage, t.finished), 5)} ${hullWins}` +
        `${pad(ends, 13)} ${pad((s.misread / t.encounters).toFixed(2), 8)}${(s.dumped / t.encounters).toFixed(2)}` +
        (t.unfinished ? `  (${t.unfinished} unfinished)` : ''),
    );
  }

  console.log(`\nWhere each kind is fired (share of its launches at L/M/C), launches per fight, and its share of all hull damage`);
  console.log(`  ${pad('layout', 13)} ${WEAPON_KINDS.map((k) => pad(k, 24)).join('')}`);
  for (const { name, s } of results) {
    const allHull = sum(WEAPON_KINDS.map((k) => s.kinds[k].hull));
    const cells = WEAPON_KINDS.map((k) => {
      const ks = s.kinds[k];
      const n = sum(ks.launches);
      const where = n ? ks.launches.map((x) => Math.round((100 * x) / n)).join('/') : '–';
      return pad(`${where} ${(n / s.tally.encounters).toFixed(1)} ${pct(ks.hull, allHull)}`, 24);
    });
    console.log(`  ${pad(name, 13)} ${cells.join('')}`);
  }
  console.log(
    `\nmisread, dumped: weapon cards played where their kind can't fire (the energy is spent all the same), after the range\n` +
      `moved that turn (a misread move), or with the range unmoved (thrown away to turn the hand over).`,
  );
}
