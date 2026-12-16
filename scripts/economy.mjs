/**
 * Runs the economy simulation in scripts/economy-sim.ts: `npm run economy`.
 * Options: --minutes 10 (per session), --sessions 200 (per player), --show 1 (whose timeline to print).
 * Example: npm run economy -- --minutes 20 --show 3
 *
 * The game code is TypeScript with extensionless imports, which Node cannot load by itself,
 * so this loads it through Vite's module runner, the same way the dev server does.
 */
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { runnerImport } from 'vite';

const { values } = parseArgs({
  options: {
    minutes: { type: 'string', default: '10' },
    sessions: { type: 'string', default: '200' },
    show: { type: 'string', default: '1' },
  },
});
const options = { minutes: Number(values.minutes), sessions: Number(values.sessions), show: Number(values.show) };
if (!(options.minutes > 0 && options.sessions >= 1 && options.show >= 1 && options.show <= options.sessions)) {
  console.error('economy: --minutes must be above 0, --sessions at least 1, and --show between 1 and --sessions');
  process.exit(1);
}

const root = fileURLToPath(new URL('..', import.meta.url));
const { module } = await runnerImport(fileURLToPath(new URL('./economy-sim.ts', import.meta.url)), {
  root,
  configFile: false,
  logLevel: 'error',
});
await module.main(options);
