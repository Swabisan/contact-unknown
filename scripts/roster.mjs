/**
 * Runs the roster report in scripts/roster-sim.ts: `npm run roster`.
 * Each hull class's and persona's score, the hull class matchups and each persona's habits,
 * over the same seeded AI-vs-AI fights. Give config changes to compare them with tuning.ts:
 *   PATH=NUMBER                  any number in tuning.ts, as the dev panel names it
 *   HULLS.<id>.pool.<card>=N     a deck pool weight, for any card (0 takes it out)
 *   HULLS.<id>.core=card,card    a hull class's core cards
 * Options: --fights 2000.
 * Examples: npm run roster -- --fights 4000
 *           npm run roster -- HULLS.corvette.hull=14 HULLS.corvette.pool.scrambler=2
 *
 * The game code is TypeScript with extensionless imports, which Node cannot load by itself,
 * so this loads it through Vite's module runner, the same way the dev server does.
 */
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { runnerImport } from 'vite';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { fights: { type: 'string', default: '2000' } },
});
const fights = Number(values.fights);
if (!(Number.isInteger(fights) && fights >= 1)) {
  console.error('roster: --fights must be a whole number, at least 1');
  process.exit(1);
}

const root = fileURLToPath(new URL('..', import.meta.url));
const { module } = await runnerImport(fileURLToPath(new URL('./roster-sim.ts', import.meta.url)), {
  root,
  configFile: false,
  logLevel: 'error',
});
try {
  await module.main({ fights, args: positionals });
} catch (e) {
  console.error(`roster: ${e.message}`);
  process.exit(1);
}
