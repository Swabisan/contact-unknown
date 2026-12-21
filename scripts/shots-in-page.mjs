/**
 * What the shots script (scripts/shots.mjs) runs inside the page. Each function is sent to Firefox as
 * source text, so it uses nothing from this module or Node: its arguments are all it has.
 */

/** One frame of the page's game clock. */
export const FRAME_MS = 1000 / 60;
/** The page's size: the game's (src/client/main.ts), one pixel per pixel. */
export const VIEWPORT = { width: 1280, height: 720 };

/**
 * Installed before the page's own scripts. Seeds Math.random (mulberry32, as src/rules/rng.ts)
 * and puts the page on a game clock that window.__shots drives one frame at a time. Timers and
 * animation frames wait for the clock, so nothing moves while the script isn't running it. It
 * holds still, too, until the game has booted and while a scene is loading files, which take
 * real time.
 */
export function installClock(seed, frameMs, bootLimitMs) {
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

/** Hides the dev server's DEV tab (src/dev/DevPanel.ts), for pictures that go on a store page. */
export function hideDevTab() {
  addEventListener('DOMContentLoaded', () => {
    const style = document.createElement('style');
    style.textContent = '#dev-tab { display: none !important; }';
    document.head.append(style);
  });
}

/**
 * Where the encounter screen is: 'turn' when turn `turn` is waiting for commits (for your
 * commit, outside watch mode), 'over' when the result is up, 'title' or 'ship' while the game
 * waits on its title or ship screen for a run to start, else null. It reads the scenes through the dev hook in
 * src/client/main.ts; if the scenes' fields change, change this.
 */
export function probe(turn, watch) {
  if (window.__game?.scene?.isActive?.('title')) return 'title';
  if (window.__game?.scene?.isActive?.('ship')) return 'ship';
  const scene = window.__game?.scene?.getScene?.('encounter');
  const view = scene?.view;
  if (!view) return null;
  if (view.result) return scene.resultReady ? 'over' : null;
  if (view.turn === turn && view.phase === 'commit' && (watch || scene.pending)) return 'turn';
  return null;
}
