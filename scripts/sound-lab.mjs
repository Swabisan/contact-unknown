/**
 * Builds the sound lab: `npm run sound-lab` writes lab/index.html (git ignores lab/).
 *
 * The lab is one HTML page with no server: scripts/sound-lab.html is its page, and this bundles
 * scripts/sound-lab-game.ts (the game's SOUNDS, SYNTH, the timings, and synth.ts's voice) into
 * it with Vite, so the lab plays exactly what the game plays. Each sound's description is the
 * comment on its line in tuning.ts. Rebuild after changing a sound, the synth or those timings.
 */
import { execSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const here = (file) => fileURLToPath(new URL(file, import.meta.url));

const result = await build({
  root,
  configFile: false,
  logLevel: 'error',
  publicDir: false,
  build: {
    write: false,
    minify: false,
    lib: { entry: here('./sound-lab-game.ts'), formats: ['iife'], name: 'GAME', fileName: () => 'game.js' },
  },
});
const outputs = (Array.isArray(result) ? result : [result]).flatMap((r) => r.output);
const code = outputs.find((o) => o.type === 'chunk')?.code;
if (!code) throw new Error('sound-lab: the bundle came out empty');

// Each sound's description: the comment on its line in SOUND_TABLE.
const tuning = await readFile(new URL('../src/data/tuning.ts', import.meta.url), 'utf8');
const table = tuning.slice(tuning.indexOf('const SOUND_TABLE = {'), tuning.indexOf('} satisfies Record<string, SoundDef>'));
const notes = Object.fromEntries([...table.matchAll(/^ {2}(\w+): \{.*\},(?: \/\/ (.*))?$/gm)].map((m) => [m[1], m[2] ?? '']));

const git = (args) => execSync(`git ${args}`, { cwd: root, encoding: 'utf8' }).trim();
const dirty = git('status --porcelain -- src/data/tuning.ts src/client/synth.ts') ? ', with uncommitted changes' : '';
const built = `${git('rev-parse --short HEAD')}${dirty}, ${new Date().toLocaleDateString('en-CA')}`;

const game = `${code}\nGAME.notes = ${JSON.stringify(notes)};\nGAME.built = ${JSON.stringify(built)};`;
const page = (await readFile(here('./sound-lab.html'), 'utf8')).replace('/*GAME*/', () => game.replace(/<\/script/gi, '<\\/script'));
await mkdir(new URL('../lab/', import.meta.url), { recursive: true });
const out = new URL('../lab/index.html', import.meta.url);
await writeFile(out, page);
console.log(`sound-lab: wrote lab/index.html (${Object.keys(notes).length} sounds, game at ${built})`);
