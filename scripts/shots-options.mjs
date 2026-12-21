/** The shots script's command line (scripts/shots.mjs): its options, their checks, and the usage it prints. */
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { FRAME_MS, VIEWPORT } from './shots-in-page.mjs';

/** The ship screen's classes, picked with its number keys 1 to 5 (--ship). */
const SHIP_CLASSES = 5;
/**
 * Game time from a turn to its shot. Long enough for the reveal banner (UI_TIMING.bannerMs, from the
 * start of a resolution) to fade before your prompt is shot; short of watch mode's pause
 * (UI_TIMING.watchPauseMs), after which the AI commits and the turn moves on.
 */
const SETTLE_MS = 800;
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
                  A key that toggles (I, the inspector) flips every turn. On a --screen, they are
                  pressed once it has settled, and it settles again before its shot: --keys h.
  --keys-at T:LIST
                  keys pressed at turn T alone, after --keys: --keys-at 3:1,2 plays your first two
                  cards at turn 3 and at no other. Give it again for another turn.
  --point X,Y     after the keys, move the pointer to X,Y on the ${VIEWPORT.width}×${VIEWPORT.height} page, to point at
                  a card: at every prompt in a fight, once on a --screen
  --ship N        on the ship screen, pick class N (1 to 5, its number keys) before launching;
                  without it, the run launches in the class the screen picks first
  --clean         hide the dev server's DEV tab, for pictures that go on a store page
  --screen NAME   a screen between fights instead of a fight: title, first, ship, loot, jump, extract or destroyed,
                  with its sample data (?screen=NAME); one shot, screen-NAME.png. Or tutorial: the guided
                  first fight at the step --query step=N gives (from 0), once that step shows. Or hyperspace:
                  the jump to a live fight, arriving at its ETA (--query interdict=1: torn open 4 s in;
                  --query offline=1: the short jump with no server); --settle picks the moment
  --query Q       more URL parameters, as many as you like: --query palette=greybox --query seed=3.
                  Every picture's name carries them: screen-ship-seed-3-seed-1.png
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

/** The checkout's root, which --out is from. */
const root = resolve(fileURLToPath(import.meta.url), '../..');

const OPTIONS = {
  seed: { type: 'string', default: '1' },
  turns: { type: 'string', default: '1' },
  watch: { type: 'boolean', default: false },
  screen: { type: 'string' },
  keys: { type: 'string', default: '' },
  'keys-at': { type: 'string', multiple: true, default: [] },
  point: { type: 'string' },
  ship: { type: 'string' },
  clean: { type: 'boolean', default: false },
  query: { type: 'string', multiple: true, default: [] },
  settle: { type: 'string', default: String(SETTLE_MS) },
  during: { type: 'string', default: '' },
  out: { type: 'string', default: 'shots' },
  port: { type: 'string' },
  seats: { type: 'string', default: '1' },
  help: { type: 'boolean', short: 'h', default: false },
};

export function options() {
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
  /** A spot on the page, as --point takes it: X,Y in its pixels. */
  const spot = (text) => {
    const [x, y] = text.split(',').map(Number);
    const on = (n, size) => Number.isInteger(n) && n >= 0 && n < size;
    if (!on(x, VIEWPORT.width) || !on(y, VIEWPORT.height)) fail(`--point wants X,Y on the ${VIEWPORT.width}×${VIEWPORT.height} page, not "${text}".`);
    return { x, y };
  };
  const whole = (name, text, min) => {
    const n = Number(text);
    if (!Number.isInteger(n) || n < min) fail(`--${name} wants a whole number from ${min}, not "${text}".`);
    return n;
  };
  const list = (text) => text.split(/[\s,]+/).filter(Boolean);
  // Every --query as one set of URL parameters: a later value for the same name wins.
  const query = new URLSearchParams();
  for (const q of values.query) for (const [k, v] of new URLSearchParams(q)) query.set(k, v);

  const turns = new Set();
  let end = false;
  for (const t of list(values.turns)) {
    if (t === 'end') end = true;
    else turns.add(whole('turns', t, 1));
  }
  if (turns.size === 0 && !end) fail('--turns names no turn.');
  const keyList = (name, text) =>
    list(text).map((k) => {
      if ([...k].length === 1) return k;
      if (k in KEY_CODES) return KEY_CODES[k];
      return fail(`--${name}: "${k}" is not one character or a key named here.`);
    });
  const keys = keyList('keys', values.keys);
  // The keys each --keys-at presses at its turn alone, by turn.
  const keysAt = new Map();
  for (const spec of values['keys-at']) {
    const at = /^(\d+):(.+)$/s.exec(spec);
    if (!at) fail(`--keys-at wants a turn and its keys, as 3:1,2, not "${spec}".`);
    const turn = whole('keys-at', at[1], 1);
    keysAt.set(turn, [...(keysAt.get(turn) ?? []), ...keyList('keys-at', at[2])]);
  }
  const played = [keys, ...keysAt.values()].flat();
  if (values.screen === undefined && played.includes(' ')) fail('--keys, --keys-at: leave Space out; the script presses it after your keys to commit.');
  if (values.watch && played.length) fail('--keys and --keys-at play your side, and in --watch the AI plays it.');
  const lastShot = Math.max(...turns);
  const late = [...keysAt.keys()].filter((t) => !end && t > lastShot);
  if (late.length) fail(`--keys-at ${late.join(', ')}: past the last turn shot (${lastShot}), so it would change no picture.`);
  if (values.screen !== undefined && !SCREENS.includes(values.screen)) fail(`--screen wants one of ${SCREENS.join(', ')}.`);
  if (values.screen !== undefined && (values.watch || keysAt.size)) fail('--screen opens a screen between fights; --watch and --keys-at play a fight.');
  const point = values.point === undefined ? undefined : spot(values.point);
  const ship = values.ship === undefined ? undefined : whole('ship', values.ship, 1);
  if (ship > SHIP_CLASSES) fail(`--ship wants 1 to ${SHIP_CLASSES}, the ship screen's number keys.`);
  if (ship !== undefined && (values.watch || values.screen !== undefined)) fail('--ship picks the class a run launches in: not with --watch or --screen.');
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
    keysAt,
    point,
    ship,
    clean: values.clean,
    query,
    settle: Math.max(FRAME_MS, whole('settle', values.settle, 0)),
    during,
    out: resolve(root, values.out),
    port: values.port === undefined ? undefined : whole('port', values.port, 1),
    seats,
  };
}
