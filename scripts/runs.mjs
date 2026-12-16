/**
 * Runs the run simulation in scripts/runs-sim.ts: `npm run runs`.
 * The AI flies your ship through the real run loop, never extracting, and the report says how
 * many encounters a run survives and how fights go at each encounter number. Give config
 * changes (PATH=NUMBER, any number in tuning.ts, as the dev panel names it) to compare them
 * with tuning.ts on the same seeds.
 * Options: --runs 1000, --pilot marrow|quorne|rook (default: each in turn), --no-loot.
 * Examples: npm run runs
 *           npm run runs -- RUN.hullScale=4 RUN.contact.arriveMax=0.3 --runs 2000
 *
 * The game code is TypeScript with extensionless imports, which Node cannot load by itself,
 * so this loads it through Vite's module runner, the same way the dev server does.
 */
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { runnerImport } from 'vite';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    runs: { type: 'string', default: '1000' },
    pilot: { type: 'string' },
    'no-loot': { type: 'boolean', default: false },
  },
});
const runs = Number(values.runs);
if (!(Number.isInteger(runs) && runs >= 1)) {
  console.error('runs: --runs must be a whole number, at least 1');
  process.exit(1);
}

const root = fileURLToPath(new URL('..', import.meta.url));
const { module } = await runnerImport(fileURLToPath(new URL('./runs-sim.ts', import.meta.url)), {
  root,
  configFile: false,
  logLevel: 'error',
});
try {
  await module.main({ runs, pilot: values.pilot, loot: !values['no-loot'], args: positionals });
} catch (e) {
  console.error(`runs: ${e.message}`);
  process.exit(1);
}
