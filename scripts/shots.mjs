/**
 * Screenshots of the running game in a known state: `npm run shots -- --seed 7 --turns 1,3,end`.
 * Starts this checkout's dev server and a headless Firefox, driven over WebDriver BiDi with Node's own
 * WebSocket, plays a seeded encounter and saves a PNG at each chosen turn. scripts/README.md has the options.
 *
 * The same seed gives the same pictures: the page runs on a game clock this script steps one frame at a
 * time, with Math.random seeded, so the frame a picture is taken on never depends on the machine's speed.
 */
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { Bidi, startFirefox, stopFirefox } from './firefox.mjs';
import { options } from './shots-options.mjs';
import { FRAME_MS, VIEWPORT, hideDevTab, installClock, probe } from './shots-in-page.mjs';

// Tooling numbers, not gameplay, so they stay here and out of tuning.ts.
const TURN_LIMIT_MS = 120_000; // game time to wait for the next turn before giving up
/** Spaces the title and ship screens may take before a run starts: START, the tutorial offer's Space, LAUNCH, and spare. */
const MENU_KEYS = 5;
/** Game time to wait for a menu screen to close after a Space: one that stays (the title's offer) gets another. */
const MENU_WAIT_MS = 2000;
const BOOT_LIMIT_MS = 30_000; // real time for the game to boot and a scene to load its files
const MAX_TURNS = 60; // with --turns end: an encounter still going by then is stuck
/** With --seats 2, game time to wait for the next turn: the jump, the queue and the other seat run in real time while the page's clock runs on. */
const LIVE_LIMIT_MS = 1_800_000;

const root = resolve(fileURLToPath(import.meta.url), '../..');

/**
 * With --seats 2: a live server for both seats, in this process. Its HTTP side answers nothing (the
 * ghosts are not its business here); its WebSocket side is the real lobby, at /pvp, attached once
 * Vite can load it (attachLive). It listens first, so the dev server can be told its address.
 */
async function listenLive() {
  const { createServer: createHttp } = await import('node:http');
  const server = createHttp((req, res) => {
    res.writeHead(404);
    res.end();
  });
  await new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(0, '127.0.0.1', ok);
  });
  return server;
}

/** The real lobby on the live server, loaded through Vite from src/server, as `npm run server` runs it. */
async function attachLive(vite, server) {
  const { Lobby } = await vite.ssrLoadModule('/src/server/lobby.ts');
  const { attachPvp } = await vite.ssrLoadModule('/src/server/pvpSocket.ts');
  attachPvp(server, new Lobby({ rng: Math.random }), []);
}

async function main() {
  const o = options();
  const dir = await mkdtemp(join(tmpdir(), 'contact-shots-'));
  let vite = null;
  let firefox = null;
  let bidi = null;
  let live = null; // the live server, with --seats 2
  let stopping = null;
  const stop = () =>
    (stopping ??= (async () => {
      if (firefox) await stopFirefox(firefox, bidi);
      await vite?.close();
      live?.closeAllConnections();
      live?.close();
      await rm(dir, { recursive: true, force: true });
    })());
  process.once('SIGINT', () => void stop().finally(() => process.exit(130)));

  try {
    if (o.seats > 1) {
      // Both seats join this command's own live server, at an address the page is built with.
      live = await listenLive();
      process.env.VITE_GHOSTS_URL = `http://127.0.0.1:${live.address().port}`;
      delete process.env.VITE_PVP;
    } else {
      // Live PvP off, so a jump never waits on a queue and the same command gives the same pictures
      // whether or not a server runs here (src/client/pvp.ts). Ghosts stay as they were.
      process.env.VITE_PVP = 'off';
    }
    vite = await createServer({
      root,
      logLevel: 'warn',
      // No hot reload: the page stays the one this run started, whatever changes meanwhile. Two seats
      // load it from two hosts (127.0.0.1 and localhost), so each keeps its own callsign and saves.
      server: { hmr: false, ...(o.seats > 1 ? { host: '127.0.0.1' } : {}), ...(o.port ? { port: o.port, strictPort: true } : {}) },
      // The live server's ws package loads from node_modules, as Node's own: the build bundles it (vite.config.ts).
      // That changes Vite's prebundled dependencies, so they go in this run's own folder, not the checkout's.
      ...(o.seats > 1 ? { plugins: [{ name: 'shots-live', config: (c) => void (c.ssr = { ...c.ssr, noExternal: [] }) }], cacheDir: join(dir, 'vite') } : {}),
    });
    await vite.listen().catch((err) => {
      throw new Error(`${err.message}. Is npm run dev running here? Stop it, or pass --port with a free port.`);
    });
    if (live) await attachLive(vite, live);
    const url = new URL(vite.resolvedUrls.local[0]);
    for (const [k, v] of o.query) url.searchParams.set(k, v);
    if (o.watch) url.searchParams.set('watch', '');
    if (o.screen) url.searchParams.set('screen', o.screen);
    console.log(`${url.href}, seed ${o.seed}${o.seats > 1 ? `, and ${o.seed + 1} in seat 2; live server at ${process.env.VITE_GHOSTS_URL}` : ''}`);

    let bidiUrl;
    ({ firefox, url: bidiUrl } = await startFirefox(dir));
    bidi = await Bidi.connect(`${bidiUrl}/session`);
    await bidi.send('session.new', { capabilities: {} });
    await bidi.send('session.subscribe', { events: ['log.entryAdded'] });
    bidi.on('log.entryAdded', (e) => {
      if (e.level === 'error') console.error(`page error: ${e.text}`);
    });
    const { contexts } = await bidi.send('browsingContext.getTree');
    const contextIds = [contexts[0].context];
    if (o.seats > 1) contextIds.push((await bidi.send('browsingContext.create', { type: 'window' })).context);
    for (const [i, context] of contextIds.entries()) {
      await bidi.send('browsingContext.setViewport', { context, viewport: VIEWPORT, devicePixelRatio: 1 });
      const clock = { functionDeclaration: `() => (${installClock})(${o.seed + i}, ${FRAME_MS}, ${BOOT_LIMIT_MS})` };
      await bidi.send('script.addPreloadScript', o.seats > 1 ? { ...clock, contexts: [context] } : clock);
    }
    if (o.clean) await bidi.send('script.addPreloadScript', { functionDeclaration: `() => (${hideDevTab})()` });
    await mkdir(o.out, { recursive: true });
    const pages = contextIds.map((context, i) => {
      const at = new URL(url);
      if (i === 1) at.hostname = 'localhost';
      return pageIn(bidi, context, o, o.seats > 1 ? `seat-${i + 1}` : '', at);
    });
    for (const page of pages) await bidi.send('browsingContext.navigate', { context: page.context, url: page.url.href, wait: 'complete' });

    // A screen between fights: wait for it to open, let it settle, shoot it.
    if (o.screen) {
      const page = pages[0];
      const scene = { first: 'title', extract: 'jump', tutorial: 'encounter' }[o.screen] ?? o.screen;
      // The tutorial is ready once the fight screen shows the step asked for (tutorialReady, in EncounterScene.ts).
      const ready = o.screen === 'tutorial' ? `() => window.__game?.scene?.getScene?.('encounter')?.tutorialReady` : `() => window.__game?.scene?.isActive?.('${scene}')`;
      const at = await page.inPage(`(limit) => window.__shots.until(${ready}, limit)`, TURN_LIMIT_MS);
      if (at === 'timeout') throw new Error(`the ${o.screen} screen did not open in ${TURN_LIMIT_MS / 1000} s of game time`);
      await page.settle();
      if (o.keys.length || o.point) {
        // Past the screen's input delay, so the keys reach it; then it settles again.
        await page.input(o.keys);
        await page.settle();
      }
      await page.shoot();
      return;
    }

    await Promise.all(pages.map((page) => playFight(page, o)));
  } finally {
    await stop();
  }
}

/**
 * A picture's file name: the page it shows (the seat, watch mode, the screen, the --query parameters,
 * the seed) and the moment in it (a turn, a time after the commit, the end), so pictures of two
 * different pages never share a name.
 */
function pictureName(o, seat, moment) {
  const query = [...o.query].map(([k, v]) => (v ? `${k}-${v}` : k)).join('-').replace(/[^a-z0-9]+/gi, '-');
  const parts = [seat, o.watch && 'watch', o.screen && `screen-${o.screen}`, query, `seed-${o.seed}`, moment];
  return `${parts.filter(Boolean).join('-')}.png`;
}

/**
 * The page in one browsing context: run a function in it, press keys in it, let it settle, and
 * shoot it, its pictures' names starting with `seat` in a live fight.
 */
function pageIn(bidi, context, o, seat, url) {
  const inPage = async (fn, ...args) => {
    const r = await bidi
      .send('script.callFunction', {
        functionDeclaration: String(fn),
        arguments: args.map((value) => ({ type: typeof value, value })),
        awaitPromise: true,
        target: { context },
      })
      .catch((err) => {
        // Firefox wraps an error thrown in the page in its own words: keep the page's.
        throw new Error(`in the page: ${err.message.replace(/^.*exception: (?:Error: )?/s, '')}`);
      });
    if (r.type === 'exception') throw new Error(`in the page: ${r.exceptionDetails.text}`);
    return r.result.value;
  };
  const press = async (keys) => {
    if (keys.length === 0) return;
    const actions = keys.flatMap((value) => [
      { type: 'keyDown', value },
      { type: 'keyUp', value },
    ]);
    await bidi.send('input.performActions', { context, actions: [{ type: 'key', id: 'keyboard', actions }] });
  };
  /** Your input: press `keys`, then move the pointer to --point, by way of the corner so it always arrives there anew. */
  const input = async (keys) => {
    await press(keys);
    if (!o.point) return;
    const actions = [
      { type: 'pointerMove', x: 0, y: 0 },
      { type: 'pointerMove', ...o.point },
    ];
    await bidi.send('input.performActions', { context, actions: [{ type: 'pointer', id: 'mouse', parameters: { pointerType: 'mouse' }, actions }] });
  };
  const settle = () => inPage(`(ms) => window.__shots.advance(ms)`, o.settle);
  /** Shoot the page as it is now; `moment` names a fight's turn or end, and a screen has none. */
  const shoot = async (moment) => {
    await inPage(`() => window.__shots.paint()`);
    const { data } = await bidi.send('browsingContext.captureScreenshot', { context, origin: 'viewport' });
    const file = join(o.out, pictureName(o, seat, moment));
    await writeFile(file, Buffer.from(data, 'base64'));
    console.log(relative(process.cwd(), file));
  };
  return { context, url, inPage, press, input, settle, shoot };
}

/**
 * Play the fight in one page, turn by turn up to the last one wanted. Every turn gets the same keys
 * and the same settle, shot or not, so a turn's picture doesn't depend on which other turns are shot.
 * In a live fight (--seats 2), the end is followed on to the screen the run goes to next.
 */
async function playFight(page, o) {
  const { inPage, press, input, settle, shoot } = page;
  // A live fight waits on the other seat and the server, in real time, while this page's clock runs on.
  const limit = o.seats > 1 ? LIVE_LIMIT_MS : TURN_LIMIT_MS;
  const last = o.end ? MAX_TURNS : o.turns.at(-1);
  let menuKeys = 0; // Spaces pressed on the title and ship screens
  for (let turn = 1; turn <= last; turn++) {
    const at = await inPage(`(turn, watch, limit) => window.__shots.until(() => (${probe})(turn, watch), limit)`, turn, o.watch, limit);
    if (at === 'title' || at === 'ship') {
      // The game opens on its title, which on a first launch offers the tutorial (Space again
      // goes on to the run), and START opens the ship screen, where Space launches the class
      // picked (or --ship's). Answer each as a player would, once it takes keys. The hyperspace jump to the
      // fight plays out on its own; the next look finds the turn.
      if (++menuKeys > MENU_KEYS) throw new Error(`Space on the ${at} screen did not start a run`);
      await settle();
      if (at === 'ship' && o.ship) {
        await press([String(o.ship)]);
        await settle();
      }
      await press([' ']);
      await inPage(`(scene, limit) => window.__shots.until(() => !window.__game.scene.isActive(scene), limit)`, at, MENU_WAIT_MS);
      turn--;
      continue;
    }
    if (at === 'timeout') throw new Error(`turn ${turn} did not come in ${limit / 1000} s of game time`);
    if (at === 'over') {
      // An end that comes before a turn asked for is shot too, so the run shows why it stopped.
      const missed = o.turns.filter((t) => t >= turn);
      if (missed.length) console.log(`The encounter ended on turn ${turn - 1}: no turn ${missed.join(', ')}.`);
      await settle();
      await shoot('end');
      if (o.seats > 1) {
        // The run took the fight's end: CONTINUE opens loot, the jump or the destroyed screen.
        await press([' ']);
        await inPage(`(limit) => window.__shots.until(() => !window.__game.scene.isActive('encounter'), limit)`, MENU_WAIT_MS);
        await settle();
        await shoot('after');
      }
      return;
    }
    await input([...o.keys, ...(o.keysAt.get(turn) ?? [])]);
    await settle();
    if (o.turns.includes(turn)) await shoot(`turn-${turn}`);
    if (!o.watch) await press([' ']);
    // The round resolving on screen, at set times after the commit. The clock stands still while
    // a shot is taken, so the turns after play the same whether or not these were shot.
    if (!o.turns.includes(turn)) continue;
    let since = 0;
    for (const ms of o.during) {
      await inPage(`(ms) => window.__shots.advance(ms)`, ms - since);
      since = ms;
      await shoot(`turn-${turn}-at-${ms}`);
    }
  }
  if (o.end) throw new Error(`the encounter had not ended by turn ${MAX_TURNS}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
