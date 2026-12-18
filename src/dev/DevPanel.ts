/**
 * The dev tuning panel. It exists only under `npm run dev`; the release build leaves it out.
 * Press ` (backtick) to open or close it.
 *
 * It lists every number in src/data/tuning.ts and changes it in the running game,
 * runs the AI-vs-AI simulation on the live numbers next to the numbers in the file,
 * and saves the changes back into tuning.ts through the dev server (vite.config.ts).
 * Unsaved changes are kept in localStorage, so a reload does not lose them.
 */
import type * as Phaser from 'phaser';
import { simulate, type SimTally, type WinCount } from '../ai/sim';
import { CAPTAINS, CARDS, HULLS, RANGE_NAMES, type CardId, type HullClassId } from '../data/tuning';
import { getAt, listTunables, setAt } from './tunables';

const STORE_KEY = 'contact-unknown:dev-tuning';
const OPEN_KEY = 'contact-unknown:dev-open';
/** Config arrays indexed by range band (Long, Medium, Close), whose rows show the band's name. */
const BY_RANGE = new Set(['toll', 'bands', 'byRange']);
const PANEL_WIDTH = 420;
const SIM_ENCOUNTERS = 500;
const STAT_LABELS: Record<string, string> = { damage: 'dmg' };

type Child = Node | string;

function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...children: Child[]) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...children);
  return el;
}

function readStored(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) ?? '{}') as Record<string, number>;
  } catch {
    return {};
  }
}

/** Applies any unsaved changes, starts the game with `boot`, and adds the panel to the page. */
export function mountDevPanel(boot: () => Phaser.Game) {
  const defaults = new Map(listTunables().map((t) => [t.path, t.value]));
  const overrides = new Map<string, number>();
  const inputs = new Map<string, HTMLInputElement>();

  // Unsaved changes from before the last reload, where the file still differs.
  for (const [path, value] of Object.entries(readStored())) {
    if (defaults.has(path) && defaults.get(path) !== value) {
      setAt(path, value);
      overrides.set(path, value);
    }
  }
  const game = boot();

  // ── Values ─────────────────────────────────────────────────────────

  const store = () => localStorage.setItem(STORE_KEY, JSON.stringify(Object.fromEntries(overrides)));

  const refresh = (path: string) => {
    const box = inputs.get(path)!;
    const changed = overrides.has(path);
    box.classList.toggle('changed', changed);
    box.title = `${path}\ntuning.ts: ${defaults.get(path)}${changed ? '\nEsc resets it' : ''}`;
    if (document.activeElement !== box) box.value = String(getAt(path));
    saveButton.textContent = overrides.size ? `Save ${overrides.size} to tuning.ts` : 'Save to tuning.ts';
  };

  const set = (path: string, value: number) => {
    setAt(path, value);
    if (value === defaults.get(path)) overrides.delete(path);
    else overrides.set(path, value);
    store();
    refresh(path);
  };

  const input = (path: string) => {
    const base = defaults.get(path)!;
    const whole = Number.isInteger(base) && !path.startsWith('CAPTAINS.');
    const box = h('input', { type: 'number', step: whole ? '1' : '0.05' });
    box.value = String(getAt(path));
    box.addEventListener('input', () => {
      const v = Number(box.value);
      if (box.value.trim() === '' || !Number.isFinite(v)) return;
      set(path, whole ? Math.round(v) : v);
    });
    box.addEventListener('change', () => (box.value = String(getAt(path))));
    box.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape') return;
      set(path, base);
      box.value = String(base);
    });
    inputs.set(path, box);
    return box;
  };

  const pathsUnder = (prefix: string) => [...defaults.keys()].filter((p) => p.startsWith(prefix));

  // ── Sections, built from the config itself so new values show up on their own ──

  /** One row per number. An index into one of TUNING's arrays by range band shows as the band's name. */
  const list = (root: string) =>
    h(
      'div',
      { class: 'list' },
      ...pathsUnder(`${root}.`).map((path) => {
        const parts = path.slice(root.length + 1).split('.');
        const label = parts
          .map((part, i) => (/^\d+$/.test(part) && BY_RANGE.has(parts[i - 1]) ? (RANGE_NAMES[Number(part)] ?? part) : part))
          .join(' · ');
        return h('label', {}, h('span', {}, label), input(path));
      }),
    );

  const cards = () =>
    h(
      'div',
      {},
      ...Object.entries(CARDS).map(([id, card]) =>
        h(
          'div',
          { class: 'row' },
          h('span', { class: 'name' }, card.name),
          ...pathsUnder(`CARDS.${id}.`).map((path) => {
            const stat = path.split('.')[2];
            return h('label', {}, STAT_LABELS[stat] ?? stat, input(path));
          }),
        ),
      ),
    );

  const hulls = () =>
    h(
      'div',
      {},
      ...Object.entries(HULLS).flatMap(([id, hull]) => {
        const own = pathsUnder(`HULLS.${id}.`);
        const pool = own.filter((p) => p.includes('.pool.'));
        return [
          h(
            'div',
            { class: 'row' },
            h('span', { class: 'name' }, hull.name),
            ...own.filter((p) => !pool.includes(p)).map((p) => h('label', {}, p.split('.').pop()!, input(p))),
          ),
          h(
            'div',
            { class: 'pool' },
            h('span', { class: 'sub' }, 'deck pool weights'),
            ...pool.map((p) => h('label', {}, CARDS[p.split('.').pop() as CardId].name, input(p))),
          ),
        ];
      }),
    );

  const captains = () => {
    const ids = Object.keys(CAPTAINS) as (keyof typeof CAPTAINS)[];
    const params = pathsUnder(`CAPTAINS.${ids[0]}.`).map((p) => p.split('.')[2]);
    return h(
      'table',
      {},
      h('tr', {}, h('th', {}), ...ids.map((id) => h('th', {}, CAPTAINS[id].name))),
      ...params.map((param) => h('tr', {}, h('td', {}, param), ...ids.map((id) => h('td', {}, input(`CAPTAINS.${id}.${param}`))))),
    );
  };

  const section = (title: string, body: Node, open = true) => {
    const d = h('details', {}, h('summary', {}, title), body);
    d.open = open;
    return d;
  };

  // ── Actions ────────────────────────────────────────────────────────

  const status = h('div', { class: 'status' });
  const say = (text: string) => (status.textContent = text);
  const simOut = h('div', { class: 'sim' });

  /**
   * A fresh encounter of a new run, from whatever screen is showing: the title, a fight, or a
   * screen between fights. It passes no run, and says so with {}: a scene started with no data
   * keeps the data it last started with.
   */
  const restart = () => {
    game.scene.stop('help');
    game.scene.getScenes(true)[0]?.scene.start('encounter', {});
    say('New encounter started.');
  };

  const resetAll = () => {
    for (const path of [...overrides.keys()]) set(path, defaults.get(path)!);
    say('Every value is back to tuning.ts.');
  };

  const runSim = async () => {
    say(`Running ${SIM_ENCOUNTERS} AI-vs-AI encounters…`);
    await new Promise((r) => setTimeout(r, 30)); // let the message show before the page is busy
    const started = performance.now();
    const now = await simulate({ encounters: SIM_ENCOUNTERS });
    let file: SimTally | null = null;
    if (overrides.size) {
      // The simulation never waits on a timer or input, so the game cannot run while the file values are in.
      for (const path of overrides.keys()) setAt(path, defaults.get(path)!);
      try {
        file = await simulate({ encounters: SIM_ENCOUNTERS });
      } finally {
        for (const [path, value] of overrides) setAt(path, value);
      }
    }
    showSim(now, file);
    say(`Simulated in ${Math.round(performance.now() - started)} ms. Same seeds every run, so differences come from the numbers.`);
  };

  const showSim = (now: SimTally, file: SimTally | null) => {
    const rate = (w?: WinCount) => (w?.fights ? `${Math.round((100 * w.wins) / w.fights)}%` : '—');
    const rows: [string, (t: SimTally) => string][] = [
      ['finished', (t) => `${t.finished}/${t.encounters}`],
      ['avg turns', (t) => (t.turns / t.finished).toFixed(1)],
      ['hull reaches 0', (t) => String(t.hull)],
      ['one disengages', (t) => String(t.disengage)],
      ['both disengage', (t) => String(t.bothDisengage)],
      ['no winner', (t) => String(t.draws)],
      ...(Object.keys(HULLS) as HullClassId[]).map((id): [string, (t: SimTally) => string] => [
        `${HULLS[id].name} win rate`,
        (t) => rate(t.byHull[id]),
      ]),
      ...Object.values(CAPTAINS).map((c): [string, (t: SimTally) => string] => [`${c.name} win rate`, (t) => rate(t.byCaptain[c.name])]),
    ];
    const head = file ? ['', 'tuning.ts', 'now'] : ['', 'tuning.ts'];
    simOut.replaceChildren(
      h(
        'table',
        {},
        h('tr', {}, ...head.map((t) => h('th', {}, t))),
        ...rows.map(([label, get]) => {
          const cells = [h('td', {}, label)];
          if (file) cells.push(h('td', {}, get(file)));
          const td = h('td', {}, get(now));
          if (file && get(file) !== get(now)) td.className = 'diff';
          cells.push(td);
          return h('tr', {}, ...cells);
        }),
      ),
    );
  };

  const save = async () => {
    if (!overrides.size) return say('Nothing to save: every value matches tuning.ts.');
    const edits = [...overrides].map(([path, value]) => ({ path, value }));
    say('Saving…');
    localStorage.removeItem(STORE_KEY); // the dev server reloads the page once the file changes
    try {
      const res = await fetch('/__dev/tuning', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ edits }),
      });
      const body = (await res.json()) as { saved?: number; error?: string };
      if (!res.ok) throw new Error(body.error ?? res.statusText);
      say(`Saved ${body.saved} values to tuning.ts. Reloading…`);
    } catch (err) {
      store();
      say(`Save failed: ${(err as Error).message}`);
    }
  };

  const button = (label: string, act: () => unknown) => {
    const b = h('button', { type: 'button' }, label);
    b.addEventListener('click', () => {
      b.blur(); // so Space and Enter go back to the game
      void act();
    });
    return b;
  };
  const saveButton = button('Save to tuning.ts', save);

  // ── Page ───────────────────────────────────────────────────────────

  const panel = h(
    'aside',
    { id: 'dev-panel' },
    h('header', {}, 'DEV TUNING', h('span', { class: 'hint' }, '` hides · Esc in a box resets it')),
    h('div', { class: 'bar' }, button('New encounter', restart), button('Run sim', runSim), saveButton, button('Reset all', resetAll)),
    status,
    simOut,
    section('Rules', list('TUNING')),
    section('Cards', cards()),
    section('Hulls', hulls(), false),
    section('Captains (AI)', captains()),
    section('Run', list('RUN'), false),
    section('Ghosts', list('GHOSTS'), false),
    section('Live PvP', list('PVP'), false),
    section('Screen timing', list('UI_TIMING'), false),
    section('Sound', list('SOUNDS'), false),
    section('Sound layers and juice', list('SYNTH'), false),
    section('Music', list('MUSIC'), false),
  );
  for (const path of inputs.keys()) refresh(path);
  say(overrides.size ? `${overrides.size} unsaved changes from last time are applied.` : 'Changes apply at once; hulls and decks from the next encounter.');

  const tab = h('button', { id: 'dev-tab', type: 'button', title: 'Dev tuning panel (`)' }, 'DEV');
  const style = h('style', {}, CSS.replaceAll('PANEL_WIDTH', `${PANEL_WIDTH}px`));
  document.head.append(style);
  document.body.append(panel, tab);

  const gameBox = document.getElementById('game')!;
  // Phaser re-measures its parent only on a window resize, so fake one after the game area changes width.
  const rescale = () => window.dispatchEvent(new Event('resize'));
  const setOpen = (open: boolean) => {
    panel.hidden = !open;
    tab.hidden = open;
    gameBox.style.width = open ? `calc(100vw - ${PANEL_WIDTH}px)` : '';
    localStorage.setItem(OPEN_KEY, open ? '1' : '');
    rescale();
  };
  tab.addEventListener('click', () => setOpen(true));
  window.addEventListener('keydown', (ev) => {
    if (ev.key !== '`') return;
    ev.preventDefault();
    setOpen(panel.hidden !== false);
  });
  setOpen(localStorage.getItem(OPEN_KEY) === '1');
}

const CSS = `
#dev-panel { position: fixed; top: 0; right: 0; width: PANEL_WIDTH; height: 100vh; overflow-y: auto; box-sizing: border-box;
  padding: 10px 12px 40px; background: #121212; border-left: 1px solid #464646; color: #cfcfcf; z-index: 10;
  font: 12px ui-monospace, Menlo, Consolas, "DejaVu Sans Mono", monospace; }
#dev-panel[hidden], #dev-tab[hidden] { display: none; }
#dev-panel header { display: flex; justify-content: space-between; color: #fff; font-size: 13px; margin-bottom: 8px; }
#dev-panel .hint, #dev-panel .status, #dev-panel .sub, #dev-panel th { color: #8a8a8a; }
#dev-panel .bar { display: flex; flex-wrap: wrap; gap: 6px; }
#dev-panel button, #dev-tab { font: inherit; background: #484848; color: #fff; border: 1px solid #7a7a7a; padding: 4px 8px; cursor: pointer; }
#dev-tab { position: fixed; left: 8px; bottom: 8px; z-index: 10; font: 12px ui-monospace, monospace; opacity: 0.6; }
#dev-panel .status { margin: 8px 0; min-height: 1.2em; }
#dev-panel details { border-top: 1px solid #333; padding: 6px 0; }
#dev-panel summary { cursor: pointer; color: #fff; margin-bottom: 4px; }
#dev-panel input { width: 52px; font: inherit; background: #202020; color: #cfcfcf; border: 1px solid #464646; padding: 1px 3px; }
#dev-panel input.changed { border-color: #e0c060; color: #ffe08a; }
#dev-panel .list label, #dev-panel .pool label { display: flex; justify-content: space-between; align-items: center; padding: 1px 0; }
#dev-panel .row { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; padding: 2px 0; }
#dev-panel .row label { display: flex; align-items: center; gap: 4px; }
#dev-panel .name { width: 110px; color: #fff; }
#dev-panel .pool { display: grid; grid-template-columns: 1fr 1fr; gap: 1px 12px; padding: 0 0 8px 12px; }
#dev-panel .sub { grid-column: 1 / -1; }
#dev-panel table { border-collapse: collapse; width: 100%; }
#dev-panel td, #dev-panel th { padding: 1px 4px; text-align: left; font-weight: normal; }
#dev-panel .sim { margin-bottom: 8px; }
#dev-panel .sim td + td, #dev-panel .sim th + th { text-align: right; }
#dev-panel .sim .diff { color: #ffe08a; }
`;
