/**
 * Writes WIKI.md, the reference page of every game object, from src/data/tuning.ts:
 * `npm run wiki`. Run it after changing tuning.ts; tests/wiki.test.ts fails until you do.
 *
 * The game code is TypeScript with extensionless imports, which Node cannot load by itself,
 * so this loads it through Vite's module runner, the same way the dev server does.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const { module } = await runnerImport(fileURLToPath(new URL('./wiki-page.ts', import.meta.url)), {
  root,
  configFile: false,
  logLevel: 'error',
});
const text = module.wiki(readFileSync(new URL('../src/data/tuning.ts', import.meta.url), 'utf8'));
writeFileSync(new URL('../WIKI.md', import.meta.url), text);
console.log(`wiki: wrote WIKI.md (${text.split('\n').length} lines)`);
