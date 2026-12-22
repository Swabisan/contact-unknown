/**
 * The dev panel, under `npm run dev` only (` toggles it): every number in tuning.ts and every sentence
 * in text.ts, each tab changing them live in the running game and saving them back to the file.
 */
import type * as Phaser from 'phaser';
import { button, h } from './dom';
import { NUMBERS_CSS, numbersTab } from './numbersTab';
import { WORDS_CSS, wordsTab } from './wordsTab';

const OPEN_KEY = 'contact-unknown:dev-open';
const TAB_KEY = 'contact-unknown:dev-tab';
const PANEL_WIDTH = 420;

/** Applies any unsaved changes, starts the game with `boot`, and adds the panel to the page. */
export function mountDevPanel(boot: () => Phaser.Game) {
  let game: Phaser.Game | null = null;
  /** A fresh encounter of a new run, from any screen. It passes {}, since a scene started with no data keeps its last. */
  const restart = () => {
    game?.scene.stop('help');
    game?.scene.getScenes(true)[0]?.scene.start('encounter', {});
  };
  // Each tab applies its unsaved changes as it is made, so they are in before the game starts.
  const tabs = [numbersTab(restart), wordsTab(() => game)];
  game = boot();

  const tabButtons = tabs.map((tab, i) => button(tab.name, () => show(i)));
  const show = (i: number) => {
    tabs.forEach((tab, j) => (tab.page.hidden = j !== i));
    tabButtons.forEach((b, j) => b.classList.toggle('on', j === i));
    localStorage.setItem(TAB_KEY, String(i));
  };
  const panel = h(
    'aside',
    { id: 'dev-panel' },
    h('header', {}, h('span', { class: 'tabs' }, ...tabButtons), h('span', { class: 'hint' }, '` hides · Esc in a box resets it')),
    ...tabs.map((tab) => tab.page),
  );
  show(Math.min(Number(localStorage.getItem(TAB_KEY)) || 0, tabs.length - 1));
  // The game reads keys from the window: keys typed into the panel's boxes stop here, so typing never plays it.
  panel.addEventListener('keydown', (ev) => {
    if (ev.target instanceof HTMLInputElement || ev.target instanceof HTMLTextAreaElement) ev.stopPropagation();
  });

  const tab = h('button', { id: 'dev-tab', type: 'button', title: 'Dev panel (`)' }, 'DEV');
  const style = h('style', {}, (PANEL_CSS + NUMBERS_CSS + WORDS_CSS).replaceAll('PANEL_WIDTH', `${PANEL_WIDTH}px`));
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

const PANEL_CSS = `
#dev-panel { position: fixed; top: 0; right: 0; width: PANEL_WIDTH; height: 100vh; overflow-y: auto; box-sizing: border-box;
  padding: 10px 12px 40px; background: #121212; border-left: 1px solid #464646; color: #cfcfcf; z-index: 10;
  font: 12px ui-monospace, Menlo, Consolas, "DejaVu Sans Mono", monospace; }
#dev-panel[hidden], #dev-tab[hidden], #dev-panel [hidden] { display: none; }
#dev-panel header { display: flex; justify-content: space-between; align-items: center; color: #fff; font-size: 13px; margin-bottom: 8px; }
#dev-panel .tabs { display: flex; gap: 4px; }
#dev-panel .tabs button { background: none; border-color: #333; color: #8a8a8a; }
#dev-panel .tabs button.on { background: #484848; border-color: #7a7a7a; color: #fff; }
#dev-panel .hint, #dev-panel .status, #dev-panel .sub, #dev-panel th { color: #8a8a8a; }
#dev-panel button, #dev-tab { font: inherit; background: #484848; color: #fff; border: 1px solid #7a7a7a; padding: 4px 8px; cursor: pointer; }
#dev-tab { position: fixed; right: 0; top: 50%; transform: translateY(-50%); writing-mode: vertical-rl; padding: 8px 1px; z-index: 10; font: 11px ui-monospace, monospace; opacity: 0.6; }
#dev-panel .status { margin: 8px 0; min-height: 1.2em; }
#dev-panel input, #dev-panel textarea { font: inherit; background: #202020; color: #cfcfcf; border: 1px solid #464646; padding: 1px 3px; }
#dev-panel input.changed, #dev-panel textarea.changed { border-color: #e0c060; color: #ffe08a; }
`;
