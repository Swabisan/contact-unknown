/**
 * Runs the weapon band experiments in scripts/weapons-sim.ts: `npm run weapons`.
 * With no arguments it compares tuning.ts with every candidate layout. Name layouts to run
 * only those, and give kind=L,M,C to try tuning.ts with one kind's band factors changed.
 * Options: --fights 500 (per layout).
 * Examples: npm run weapons -- two-band falloff
 *           npm run weapons -- missile=1,1,0 energy=0.5,0.75,1 --fights 1000
 *
 * The game code is TypeScript with extensionless imports, which Node cannot load by itself,
 * so this loads it through Vite's module runner, the same way the dev server does.
 */
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { runnerImport } from 'vite';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { fights: { type: 'string', default: '500' } },
});
const fights = Number(values.fights);
if (!(Number.isInteger(fights) && fights >= 1)) {
  console.error('weapons: --fights must be a whole number, at least 1');
  process.exit(1);
}

const root = fileURLToPath(new URL('..', import.meta.url));
const { module } = await runnerImport(fileURLToPath(new URL('./weapons-sim.ts', import.meta.url)), {
  root,
  configFile: false,
  logLevel: 'error',
});
try {
  await module.main({ fights, args: positionals });
} catch (e) {
  console.error(`weapons: ${e.message}`);
  process.exit(1);
}
