/**
 * Screenshots of the running game in a known state: `npm run shots -- --seed 7 --turns 1,3,end`.
 *
 * Starts this checkout's Vite dev server (on its port: 5173 on main, 5173 + NN in slice NN's
 * worktree) and a headless Firefox, plays a seeded encounter, saves a PNG at each chosen turn,
 * and stops both. Plain Node: it drives Firefox over WebDriver BiDi with Node's own WebSocket,
 * so it needs no npm dependency beyond Vite.
 *
 * The same seed gives the same pictures because the page runs on a game clock this script
 * drives: Math.random is seeded, and performance.now, Date.now, requestAnimationFrame and the
 * timers all read that clock. It moves one fixed frame at a time and stands still while this
 * script acts or the page loads, so the frame a picture is taken on never depends on how fast
 * the machine is. scripts/README.md has the options.
 */
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createServer } from 'vite';

// Tooling numbers, not gameplay, so they stay here and out of tuning.ts.
const FRAME_MS = 1000 / 60; // one frame of the game clock
const VIEWPORT = { width: 1280, height: 720 }; // the game's size (src/client/main.ts), one pixel per pixel
const TURN_LIMIT_MS = 120_000; // game time to wait for the next turn before giving up
/** Spaces the title and ship screens may take before a run starts: START, the tutorial offer's Space, LAUNCH, and spare. */
const MENU_KEYS = 5;
/** Game time to wait for a menu screen to close after a Space: one that stays (the title's offer) gets another. */
const MENU_WAIT_MS = 2000;
const REAL_LIMIT_MS = 180_000; // real time to wait for any one step before giving up
const FIREFOX_START_MS = 30_000;
const BOOT_LIMIT_MS = 30_000; // real time for the game to boot and a scene to load its files
/**
 * Game time from a turn to its shot. Long enough for the reveal banner (UI_TIMING.bannerMs, from the
 * start of a resolution) to fade before your prompt is shot; short of watch mode's pause
 * (UI_TIMING.watchPauseMs), after which the AI commits and the turn moves on.
 */
const SETTLE_MS = 800;
const MAX_TURNS = 60; // with --turns end: an encounter still going by then is stuck
/** With --seats 2, game time to wait for the next turn: the jump, the queue and the other seat run in real time while the page's clock runs on. */
const LIVE_LIMIT_MS = 1_800_000;
/**
 * The screens that ?screen= opens with sample data (src/client/sampleScreens.ts): the screens between
 * fights, and the guided first fight at a step (--query step=N).
 */
const SCREENS = ['title', 'first', 'ship', 'loot', 'jump', 'extract', 'destroyed', 'tutorial', 'hyperspace'];

/** WebDriver's codes for keys that aren't one character (WebDriver, "Keyboard actions"). */
const KEY_CODES = {
  Space: ' ',
  Enter: '\uE007',
  Tab: '\uE004',
  Escape: '\uE00C',
  Backspace: '\uE003',
  ArrowLeft: '\uE012',
  ArrowUp: '\uE013',
  ArrowRight: '\uE014',
  ArrowDown: '\uE015',
};

const USAGE = `npm run shots -- [options]

  --seed N        seeds the game's Math.random (default 1). The same seed gives the same pictures.
  --turns LIST    turns to shoot, and "end" for the result screen (default 1): --turns 1,3,end
  --watch         AI against AI (?watch). Without it the script plays your side: at each of
                  your prompts it presses --keys, then Space, so by default you commit nothing.
  --keys LIST     your play, pressed at every prompt before Space, comma- or space-separated:
                  one character (1, q, i) or ${Object.keys(KEY_CODES).join(', ')}.
                  --keys 1,2 plays your first two cards each turn, when you can pay for them.
                  A key that toggles (I, the inspector) flips every turn.
  --screen NAME   a screen between fights instead of a fight: title, first, ship, loot, jump, extract or destroyed,
                  with its sample data (?screen=NAME); one shot, screen-NAME.png. Or tutorial: the guided
                  first fight at the step --query step=N gives (from 0), once that step shows. Or hyperspace:
                  the jump to a live fight, arriving at its ETA (--query interdict=1: torn open 4 s in);
                  --settle picks the moment
  --query Q       more URL parameters: --query palette=greybox
  --settle MS     game time from reaching a turn (and pressing --keys) to its shot (default ${SETTLE_MS})
  --during LIST   also shoot each turn in --turns this many milliseconds of game time after your commit
                  (Space), while the round resolves on screen: --during 300,1500 adds
                  seed-N-turn-T-at-300.png and seed-N-turn-T-at-1500.png
  --out DIR       where the PNGs go, from the checkout's root (default shots, which git ignores)
  --port N        serve on this port instead of the checkout's own (if npm run dev holds it)
  --seats 2       a live fight: a live server in this command, and two players (seeds N and N+1) who
                  join its queue and meet; each seat plays --keys and is shot at --turns, as
                  seat-1-seed-N-turn-T.png and seat-2-...; with end, also the screen its run goes on to
                  (seat-1-seed-N-after.png). Its pictures can differ from run to run: the server runs in real time.`;

const root = resolve(fileURLToPath(import.meta.url), '../..');

const OPTIONS = {
  seed: { type: 'string', default: '1' },
  turns: { type: 'string', default: '1' },
  watch: { type: 'boolean', default: false },
  screen: { type: 'string' },
  keys: { type: 'string', default: '' },
  query: { type: 'string', default: '' },
  settle: { type: 'string', default: String(SETTLE_MS) },
  during: { type: 'string', default: '' },
  out: { type: 'string', default: 'shots' },
  port: { type: 'string' },
  seats: { type: 'string', default: '1' },
  help: { type: 'boolean', short: 'h', default: false },
};

function options() {
  const fail = (msg) => {
    console.error(`${msg}\n\n${USAGE}`);
    process.exit(2);
  };
  let values;
  try {
    ({ values } = parseArgs({ options: OPTIONS }));
  } catch (err) {
    fail(err.message);
  }
  if (values.help) {
    console.log(USAGE);
    process.exit(0);
  }
  const whole = (name, text, min) => {
    const n = Number(text);
    if (!Number.isInteger(n) || n < min) fail(`--${name} wants a whole number from ${min}, not "${text}".`);
    return n;
  };
  const list = (text) => text.split(/[\s,]+/).filter(Boolean);

  const turns = new Set();
  let end = false;
  for (const t of list(values.turns)) {
    if (t === 'end') end = true;
    else turns.add(whole('turns', t, 1));
  }
  if (turns.size === 0 && !end) fail('--turns names no turn.');
  const keys = list(values.keys).map((k) => {
    if ([...k].length === 1) return k;
    if (k in KEY_CODES) return KEY_CODES[k];
    return fail(`--keys: "${k}" is not one character or a key named here.`);
  });
  if (keys.includes(' ')) fail('--keys: leave Space out; the script presses it after your keys to commit.');
  if (values.watch && keys.length) fail('--keys plays your side, and in --watch the AI plays it.');
  if (values.screen !== undefined && !SCREENS.includes(values.screen)) fail(`--screen wants one of ${SCREENS.join(', ')}.`);
  if (values.screen !== undefined && (values.watch || keys.length)) fail('--screen opens a screen between fights; --watch and --keys play a fight.');
  const during = [...new Set(list(values.during).map((ms) => whole('during', ms, 1)))].sort((a, b) => a - b);
  if (during.length && (values.watch || values.screen !== undefined)) fail('--during shoots after your commit, so it plays your side: not with --watch or --screen.');
  const seats = whole('seats', values.seats, 1);
  if (seats > 2) fail('--seats wants 1 or 2.');
  if (seats > 1 && (values.watch || values.screen !== undefined)) fail('--seats 2 plays a live fight from both seats: not with --watch or --screen.');
  return {
    seed: whole('seed', values.seed, 0),
    turns: [...turns].sort((a, b) => a - b),
    end,
    watch: values.watch,
    screen: values.screen,
    keys,
    query: values.query,
    settle: Math.max(FRAME_MS, whole('settle', values.settle, 0)),
    during,
    out: resolve(root, values.out),
    port: values.port === undefined ? undefined : whole('port', values.port, 1),
    seats,
  };
}

// ── In the page ──────────────────────────────────────────────────────
// These two run in Firefox, not Node: they are sent as source text, so they use nothing from here.

/**
 * Installed before the page's own scripts. Seeds Math.random (mulberry32, as src/rules/rng.ts)
 * and puts the page on a game clock that window.__shots drives one frame at a time. Timers and
 * animation frames wait for the clock, so nothing moves while the script isn't running it. It
 * holds still, too, until the game has booted and while a scene is loading files, which take
 * real time.
 */
function installClock(seed, frameMs, bootLimitMs) {
  let s = seed >>> 0;
  Math.random = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const realRaf = window.requestAnimationFrame.bind(window);
  const realSetTimeout = window.setTimeout.bind(window);
  const realNow = performance.now.bind(performance);
  let now = 0;
  let nextId = 1;
  const frames = new Map(); // requestAnimationFrame callbacks, for the next frame
  const timers = new Map(); // setTimeout and setInterval, by id
  const addTimer = (fn, ms, args, repeat) => {
    const wait = Math.max(0, Number(ms) || 0);
    timers.set(nextId, { at: now + wait, every: repeat ? Math.max(frameMs, wait) : 0, fn, args });
    return nextId++;
  };
  window.setTimeout = (fn, ms, ...args) => addTimer(fn, ms, args, false);
  window.setInterval = (fn, ms, ...args) => addTimer(fn, ms, args, true);
  window.clearTimeout = window.clearInterval = (id) => void timers.delete(id);
  window.requestAnimationFrame = (cb) => {
    frames.set(nextId, cb);
    return nextId++;
  };
  window.cancelAnimationFrame = (id) => void frames.delete(id);
  performance.now = () => now;
  const epoch = Date.UTC(2026, 11, 14); // any fixed date will do
  Date.now = () => epoch + Math.floor(now);

  const call = (fn, args) => {
    try {
      if (typeof fn === 'function') fn(...args);
    } catch (err) {
      reportError(err);
    }
  };
  /** One frame: the timers now due, in the order they fall due, then the animation frame callbacks. */
  const frame = () => {
    now += frameMs;
    const due = [...timers].filter(([, t]) => t.at <= now).sort(([a, x], [b, y]) => x.at - y.at || a - b);
    for (const [id, t] of due) {
      if (!timers.has(id)) continue; // cleared by one that ran before it
      if (t.every) t.at += t.every;
      else timers.delete(id);
      call(t.fn, t.args);
    }
    const ready = [...frames.values()];
    frames.clear();
    for (const cb of ready) call(cb, [now]);
  };
  /** Real time is still passing for the page: the game hasn't booted, or a scene is loading files. */
  const busy = () => {
    const game = window.__game;
    if (!game?.isRunning) return true;
    return game.scene.scenes.some((scene) => scene.sys.load?.isLoading());
  };

  // Each frame is its own task, so promises settle between frames as they would in a browser.
  const channel = new MessageChannel();
  let goal = null;
  let busySince = null;
  const tick = () => {
    if (!goal) return;
    if (busy()) {
      busySince ??= realNow();
      if (realNow() - busySince < bootLimitMs) return void realSetTimeout(tick, 10);
      const g = goal;
      goal = null;
      const what = window.__game?.isRunning ? 'a scene is still loading its files' : 'the game has not booted (no window.__game)';
      return g.reject(new Error(`after ${bootLimitMs / 1000} s, ${what}`));
    }
    busySince = null;
    let result;
    try {
      result = goal.check();
    } catch (err) {
      const g = goal;
      goal = null;
      return g.reject(err);
    }
    if (result !== undefined) {
      const g = goal;
      goal = null;
      return g.resolve(result);
    }
    frame();
    channel.port2.postMessage(0);
  };
  channel.port1.onmessage = tick;
  const run = (check) =>
    new Promise((resolve, reject) => {
      if (goal) return reject(new Error('the game clock is already running'));
      goal = { check, resolve, reject };
      tick();
    });

  window.__shots = {
    /** Run the clock until `test()` gives a value (checked before each frame), or 'timeout' after `limitMs`. */
    until: (test, limitMs) => {
      let end = null;
      return run(() => {
        end ??= now + limitMs;
        const r = test();
        if (r !== null && r !== undefined && r !== false) return r;
        if (now >= end) return 'timeout';
      });
    },
    /** Run the clock for `ms`. */
    advance: (ms) => {
      let end = null;
      return run(() => {
        end ??= now + ms - 1e-6;
        if (now >= end) return now;
      });
    },
    /** Wait for the browser to paint what the last frame drew. */
    paint: () => new Promise((r) => realRaf(() => realRaf(() => r(now)))),
  };
}

/**
 * Where the encounter screen is: 'turn' when turn `turn` is waiting for commits (for your
 * commit, outside watch mode), 'over' when the result is up, 'title' or 'ship' while the game
 * waits on its title or ship screen for a run to start, else null. It reads the scenes through the dev hook in
 * src/client/main.ts; if the scenes' fields change, change this.
 */
function probe(turn, watch) {
  if (window.__game?.scene?.isActive?.('title')) return 'title';
  if (window.__game?.scene?.isActive?.('ship')) return 'ship';
  const scene = window.__game?.scene?.getScene?.('encounter');
  const view = scene?.view;
  if (!view) return null;
  if (view.result) return scene.resultReady ? 'over' : null;
  if (view.turn === turn && view.phase === 'commit' && (watch || scene.pending)) return 'turn';
  return null;
}

// ── Firefox over WebDriver BiDi ──────────────────────────────────────

/** A WebDriver BiDi connection: send a command, get its result. */
class Bidi {
  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((ok, fail) => {
      ws.addEventListener('open', ok, { once: true });
      ws.addEventListener('error', () => fail(new Error(`could not connect to Firefox at ${url}`)), { once: true });
    });
    return new Bidi(ws);
  }

  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.waiting = new Map();
    this.listeners = new Map();
    ws.addEventListener('message', (msg) => {
      const m = JSON.parse(msg.data);
      if (m.type === 'event') return this.listeners.get(m.method)?.(m.params);
      const w = this.waiting.get(m.id);
      if (!w) return;
      this.waiting.delete(m.id);
      if (m.type === 'success') w.ok(m.result);
      else w.fail(new Error(`${w.method}: ${m.error}: ${m.message}`));
    });
    ws.addEventListener('close', () => {
      for (const w of this.waiting.values()) w.fail(new Error(`${w.method}: Firefox closed the connection`));
      this.waiting.clear();
    });
  }

  send(method, params = {}, limitMs = REAL_LIMIT_MS) {
    const id = this.nextId++;
    return new Promise((ok, fail) => {
      this.ws.send(JSON.stringify({ id, method, params })); // a closed socket throws here, and the promise fails
      const timer = setTimeout(() => {
        this.waiting.delete(id);
        fail(new Error(`${method}: no answer in ${limitMs / 1000} s`));
      }, limitMs);
      const done = (f) => (x) => {
        clearTimeout(timer);
        f(x);
      };
      this.waiting.set(id, { method, ok: done(ok), fail: done(fail) });
    });
  }

  on(event, fn) {
    this.listeners.set(event, fn);
  }
}

/** Plain prefs for a throwaway profile: no first-run pages, updates or telemetry. */
const PREFS = [
  ['browser.shell.checkDefaultBrowser', false],
  ['browser.aboutwelcome.enabled', false],
  ['browser.startup.page', 0],
  ['app.update.disabledForTesting', true],
  ['datareporting.policy.dataSubmissionEnabled', false],
  ['toolkit.telemetry.reportingpolicy.firstRun', false],
];

/**
 * Headless Firefox with a throwaway HOME and profile in `dir`, listening for WebDriver BiDi on a
 * port it picks. MOZ_DISABLE_CONTENT_SANDBOX: Firefox's own sandbox can't start inside Claude
 * Code's (it needs user namespaces), and the page is this checkout's dev server.
 */
async function startFirefox(dir) {
  const profile = join(dir, 'profile');
  await mkdir(profile);
  await writeFile(join(profile, 'user.js'), PREFS.map(([k, v]) => `user_pref(${JSON.stringify(k)}, ${v});\n`).join(''));
  const firefox = spawn(
    process.env.FIREFOX ?? 'firefox',
    ['--headless', '--no-remote', '--profile', profile, '--remote-debugging-port', '0'],
    {
      env: { ...process.env, HOME: dir, MOZ_DISABLE_CONTENT_SANDBOX: '1', MOZ_CRASHREPORTER_DISABLE: '1' },
      stdio: ['ignore', 'ignore', 'pipe'],
    },
  );
  let said = ''; // the last of what Firefox wrote, for an error message
  const url = await new Promise((ok, fail) => {
    const timer = setTimeout(() => fail(new Error(`Firefox did not start in ${FIREFOX_START_MS / 1000} s:\n${said}`)), FIREFOX_START_MS);
    firefox.stderr.on('data', (chunk) => {
      said = (said + chunk).slice(-4000);
      const m = said.match(/WebDriver BiDi listening on (ws:\/\/\S+)/);
      if (m) {
        clearTimeout(timer);
        ok(m[1]);
      }
    });
    firefox.on('error', (err) => {
      clearTimeout(timer);
      fail(new Error(`could not run Firefox (${err.message}); set FIREFOX to its path`));
    });
    firefox.on('exit', (code) => {
      clearTimeout(timer);
      fail(new Error(`Firefox exited (${code}) before it listened:\n${said}`));
    });
  });
  return { firefox, url };
}

/** Close Firefox, and kill it if it hasn't gone in a few seconds. */
async function stopFirefox(firefox, bidi) {
  if (firefox.exitCode !== null || firefox.signalCode !== null) return;
  const gone = new Promise((r) => firefox.once('exit', r));
  await bidi?.send('browser.close', {}, 5000).catch(() => {});
  const timer = setTimeout(() => firefox.kill('SIGKILL'), 5000);
  await gone;
  clearTimeout(timer);
}

// ── The run ──────────────────────────────────────────────────────────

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
    for (const [k, v] of new URLSearchParams(o.query)) url.searchParams.set(k, v);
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
    await mkdir(o.out, { recursive: true });
    const pages = contextIds.map((context, i) => {
      const at = new URL(url);
      if (i === 1) at.hostname = 'localhost';
      return pageIn(bidi, context, o, o.seats > 1 ? `seat-${i + 1}-` : '', at);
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
      await page.shoot(o.screen);
      return;
    }

    await Promise.all(pages.map((page) => playFight(page, o)));
  } finally {
    await stop();
  }
}

/**
 * The page in one browsing context: run a function in it, press keys in it, let it settle, and
 * shoot it, its pictures' names starting with `prefix`.
 */
function pageIn(bidi, context, o, prefix, url) {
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
  const settle = () => inPage(`(ms) => window.__shots.advance(ms)`, o.settle);
  const shoot = async (name) => {
    await inPage(`() => window.__shots.paint()`);
    const { data } = await bidi.send('browsingContext.captureScreenshot', { context, origin: 'viewport' });
    // --query goes in a screen's name, so a step or a palette doesn't overwrite another's picture.
    const query = o.query ? `-${o.query.replace(/[^a-z0-9]+/gi, '-')}` : '';
    const file = join(o.out, prefix + (o.screen ? `screen-${o.screen}${query}-seed-${o.seed}.png` : `${o.watch ? 'watch-' : ''}seed-${o.seed}-${name}.png`));
    await writeFile(file, Buffer.from(data, 'base64'));
    console.log(relative(process.cwd(), file));
  };
  return { context, url, inPage, press, settle, shoot };
}

/**
 * Play the fight in one page, turn by turn up to the last one wanted. Every turn gets the same keys
 * and the same settle, shot or not, so a turn's picture doesn't depend on which other turns are shot.
 * In a live fight (--seats 2), the end is followed on to the screen the run goes to next.
 */
async function playFight(page, o) {
  const { inPage, press, settle, shoot } = page;
  // A live fight waits on the other seat and the server, in real time, while this page's clock runs on.
  const limit = o.seats > 1 ? LIVE_LIMIT_MS : TURN_LIMIT_MS;
  const last = o.end ? MAX_TURNS : o.turns.at(-1);
  let menuKeys = 0; // Spaces pressed on the title and ship screens
  for (let turn = 1; turn <= last; turn++) {
    const at = await inPage(`(turn, watch, limit) => window.__shots.until(() => (${probe})(turn, watch), limit)`, turn, o.watch, limit);
    if (at === 'title' || at === 'ship') {
      // The game opens on its title, which on a first launch offers the tutorial (Space again
      // goes on to the run), and START opens the ship screen, where Space launches the class
      // picked. Answer each as a player would, once it takes keys; the next look finds the turn.
      if (++menuKeys > MENU_KEYS) throw new Error(`Space on the ${at} screen did not start a run`);
      await settle();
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
    await press(o.keys);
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
