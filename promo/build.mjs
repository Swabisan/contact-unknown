/**
 * The itch page's pictures, built from this checkout into promo/: `npm run promo` builds them all,
 * or name the steps: `npm run promo -- shots art stars`.
 *
 *   shots  the screenshots, taken by scripts/shots.mjs with no DEV tab and no ghost server
 *   art    the pictures promo/render draws with the game's own code (covers, banner, logo,
 *          favicon), and the social card laid out over screenshot 01
 *   stars  the starfield backgrounds (promo/starfield.mjs)
 *
 * The same checkout gives the same pictures. How the logo and favicon read where they will be
 * shown (small, on white, on black) goes to shots/promo/, which git ignores, for a person to judge.
 */
import { spawnSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { Bidi, startFirefox, stopFirefox } from '../scripts/firefox.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = join(here, '..');
const checks = join(root, 'shots', 'promo');
const READY_LIMIT_MS = 30_000; // real time for a page to draw its picture
const POLL_MS = 100;

/** Each screenshot: its file in promo/, and the shots options that take it (scripts/README.md, Screenshots). */
const SHOTS = [
  { file: 'screenshots/01-close-their-laser.png', args: ['--seed', '7', '--keys', '1,ArrowUp,ArrowRight,ArrowRight,ArrowRight,ArrowRight', '--turns', '3'] },
  { file: 'screenshots/02-close-your-missile.png', args: ['--seed', '5', '--ship', '3', '--keys', '1,Tab,Tab', '--turns', '3'] },
  { file: 'screenshots/03-long-volleys.png', args: ['--seed', '2', '--ship', '3', '--keys', '1,2', '--turns', '2'] },
  { file: 'screenshots/04-title-cheat-sheet.png', args: ['--screen', 'first'] },
  { file: 'screenshots/05-loot.png', args: ['--screen', 'loot'] },
  { file: 'screenshots/06-jump.png', args: ['--screen', 'jump'] },
  { file: 'screenshots/07-destroyed.png', args: ['--screen', 'destroyed'] },
];

/** Each drawn picture: its file in promo/, its size, and what draws it: a picture of render/art.ts, or a page of its own. */
const ART = [
  { file: 'wide-cover-2520x1080.png', size: [2520, 1080], asset: 'wide' },
  { file: 'cover-630x500-gameplay.png', size: [630, 500], asset: 'coverGameplay' },
  { file: 'cover-630x500-emblem.png', size: [630, 500], asset: 'coverEmblem' },
  { file: 'banner-960x200.png', size: [960, 200], asset: 'banner' },
  { file: 'logo.png', size: [2400, 560], asset: 'logo' },
  { file: 'favicon-512.png', size: [512, 512], asset: 'favicon' },
  { file: 'social-card-1200x630.png', size: [1200, 630], page: 'social.html' },
];

/** Each starfield: promo/starfield.mjs's options. */
const STARS = [['--size', '1920x1080'], ['--size', '1920x1080', '--transparent'], ['--size', '2560x1440']];

const STEPS = { shots, art, stars };

const said = (file) => console.log(relative(process.cwd(), file));

/** Run a Node script of this checkout, failing if it fails; its output goes to ours. */
function node(script, args, env = {}) {
  const run = spawnSync(process.execPath, [join(root, script), ...args], { cwd: root, stdio: 'inherit', env: { ...process.env, ...env } });
  if (run.status !== 0) throw new Error(`${script} ${args.join(' ')} failed`);
}

async function shots() {
  const dir = await mkdtemp(join(tmpdir(), 'promo-shots-'));
  try {
    for (const [i, shot] of SHOTS.entries()) {
      const out = join(dir, String(i));
      // VITE_GHOSTS_URL empty: no ghost server, so no contact and no callsign depend on one running.
      node('scripts/shots.mjs', [...shot.args, '--clean', '--out', out], { VITE_GHOSTS_URL: '' });
      const [png] = await readdir(out);
      await copyFile(join(out, png), join(here, shot.file));
      said(join(here, shot.file));
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Ask the page `expression` until it gives a value, and give that. */
async function whenReady(bidi, context, expression) {
  for (let waited = 0; waited < READY_LIMIT_MS; waited += POLL_MS) {
    const { result } = await bidi.send('script.evaluate', { expression, target: { context }, awaitPromise: false });
    if (result.type === 'string' && result.value) return result.value;
    await new Promise((ok) => setTimeout(ok, POLL_MS));
  }
  throw new Error(`the page drew nothing in ${READY_LIMIT_MS / 1000} s`);
}

const png = (dataUrl) => Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');

/** Open each picture's page at its size and save what it draws. */
async function drawAll(bidi, context, base) {
  await mkdir(checks, { recursive: true });
  for (const { file, size: [w, h], asset, page } of ART) {
    await bidi.send('browsingContext.setViewport', { context, viewport: { width: w, height: h }, devicePixelRatio: 1 });
    const url = new URL(`promo/render/${page ?? `index.html?asset=${asset}&w=${w}&h=${h}`}`, base);
    await bidi.send('browsingContext.navigate', { context, url: url.href, wait: 'complete' });
    if (page) {
      await whenReady(bidi, context, `window.__promoReady ? 'yes' : ''`);
      const { data } = await bidi.send('browsingContext.captureScreenshot', { context, origin: 'viewport' });
      await writeFile(join(here, file), Buffer.from(data, 'base64'));
    } else {
      const drawn = JSON.parse(await whenReady(bidi, context, `window.__promo ? JSON.stringify(window.__promo) : ''`));
      await writeFile(join(here, file), png(drawn.png));
      if (drawn.check) await writeFile(join(checks, file), png(drawn.check));
    }
    said(join(here, file));
  }
}

async function art() {
  const vite = await createServer({ root, logLevel: 'warn', server: { hmr: false } });
  const dir = await mkdtemp(join(tmpdir(), 'promo-art-'));
  let firefox = null;
  let bidi = null;
  try {
    await vite.listen();
    let url;
    ({ firefox, url } = await startFirefox(dir));
    bidi = await Bidi.connect(`${url}/session`);
    await bidi.send('session.new', { capabilities: {} });
    await bidi.send('session.subscribe', { events: ['log.entryAdded'] });
    bidi.on('log.entryAdded', (e) => e.level === 'error' && console.error(`page error: ${e.text}`));
    const { contexts } = await bidi.send('browsingContext.getTree');
    await drawAll(bidi, contexts[0].context, vite.resolvedUrls.local[0]);
  } finally {
    if (firefox) await stopFirefox(firefox, bidi);
    await vite.close();
    await rm(dir, { recursive: true, force: true });
  }
}

async function stars() {
  for (const args of STARS) node('promo/starfield.mjs', args);
}

const asked = process.argv.slice(2);
const unknown = asked.filter((step) => !(step in STEPS));
if (unknown.length) {
  console.error(`npm run promo -- [${Object.keys(STEPS).join('] [')}]: no step ${unknown.join(', ')}.`);
  process.exit(2);
}
try {
  for (const step of asked.length ? asked : Object.keys(STEPS)) await STEPS[step]();
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}
