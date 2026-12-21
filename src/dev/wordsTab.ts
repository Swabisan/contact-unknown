/**
 * The dev panel's words tab: find any sentence in text.ts by its words or its path, edit it live in the
 * running game, and save it back to the file. An edit must keep the sentence's slots: one that changes
 * them is marked and kept out of the game. Unsaved edits survive a reload: making the tab applies them.
 * Picking from the game takes the next click on it, which the game never sees, and lists the sentences
 * that make up the text clicked.
 */
import type * as Phaser from 'phaser';
import { describeSlotChange, slotChange } from '../rules/slots';
import { button, h, postEdits, readStored, statusLine, type Tab } from './dom';
import { textsAt } from './gameText';
import { takeNextClick } from './nextClick';
import { sentencesIn } from './sentenceMatch';
import { getText, listTexts, setText } from './texts';

const STORE_KEY = 'contact-unknown:dev-text';
/** Sentences listed at once: a narrower search reaches the rest. */
const MAX_SHOWN = 40;
/** About how many characters fit one row of a sentence's box. */
const ROW_CHARS = 52;
/** The root every sentence's path starts from, left off the paths the list shows. */
const ROOT = 'TEXT.';
/** Characters of a picked text the status line quotes. */
const QUOTE_CHARS = 48;

/** Rows a box needs to show `value` whole. */
const rowsFor = (value: string) => value.split('\n').reduce((rows, line) => rows + Math.max(1, Math.ceil(line.length / ROW_CHARS)), 0);

/** The words tab; `game` is the running game, once it has started. */
export function wordsTab(game: () => Phaser.Game | null): Tab {
  /** Each sentence's words in text.ts. */
  const inFile = new Map(listTexts().map((t) => [t.path, t.value]));
  const edits = new Map<string, string>();

  // Unsaved edits from before the last reload, where the file still differs and the slots still match.
  for (const [path, value] of Object.entries(readStored<string>(STORE_KEY))) {
    const file = inFile.get(path);
    if (file === undefined || file === value || slotChange(file, value)) continue;
    setText(path, value);
    edits.set(path, value);
  }

  const { line: status, say } = statusLine();
  const store = () => localStorage.setItem(STORE_KEY, JSON.stringify(Object.fromEntries(edits)));
  const showCount = () => (saveButton.textContent = edits.size ? `Save ${edits.size} to text.ts` : 'Save to text.ts');

  /** Puts `value` in the game; the edit is dropped when it matches the file's words. */
  const set = (path: string, value: string) => {
    setText(path, value);
    if (value === inFile.get(path)) edits.delete(path);
    else edits.set(path, value);
    store();
    showCount();
  };

  /** One sentence: its path, a box that edits it, and a note while an edit changes its slots. */
  const sentence = (path: string) => {
    const file = inFile.get(path)!;
    const box = h('textarea', { spellcheck: 'false', title: `${path}\ntext.ts: ${file}\nEsc puts it back` });
    const note = h('div', { class: 'note' });
    const mark = () => {
      const change = slotChange(file, box.value);
      note.textContent = change ? `Kept out of the game: it must keep its slots, and this ${describeSlotChange(change)}.` : '';
      box.classList.toggle('refused', change !== null);
      box.classList.toggle('changed', edits.has(path));
      box.rows = rowsFor(box.value);
    };
    box.value = getText(path);
    box.addEventListener('input', () => {
      if (!slotChange(file, box.value)) set(path, box.value);
      mark();
    });
    box.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape') return;
      box.value = file;
      set(path, file);
      mark();
    });
    mark();
    return h('div', { class: 'sentence' }, h('div', { class: 'path' }, path.slice(ROOT.length)), box, note);
  };

  // ── Finding ────────────────────────────────────────────────────────

  const search = h('input', { type: 'search', placeholder: 'Find words or a path: haul, fight.cant' });
  const list = h('div', { class: 'sentences' });
  const show = (paths: string[]) => list.replaceChildren(...paths.slice(0, MAX_SHOWN).map(sentence));

  /** Lists the sentences whose path or words hold the search, or the edited ones while it is empty. */
  const find = () => {
    const words = search.value.trim().toLowerCase();
    const holds = (path: string) => [path, getText(path), inFile.get(path)!].some((s) => s.toLowerCase().includes(words));
    const found = words ? [...inFile.keys()].filter(holds) : [...edits.keys()];
    show(found);
    if (!words) say(edits.size ? `${edits.size} unsaved edits, listed below.` : 'Find a sentence by its words or its path. An edit shows the next time a screen draws it.');
    else if (found.length > MAX_SHOWN) say(`${found.length} sentences hold “${words}”: the first ${MAX_SHOWN} are listed. Search for more words to narrow it.`);
    else say(found.length === 1 ? `1 sentence holds “${words}”.` : `${found.length} sentences hold “${words}”.`);
  };
  search.addEventListener('input', find);

  // ── Picking from the game ──────────────────────────────────────────

  const quote = (words: string) => {
    const line = words.replace(/\s+/g, ' ').trim();
    return `“${line.length > QUOTE_CHARS ? `${line.slice(0, QUOTE_CHARS)}…` : line}”`;
  };

  /** Lists the sentences that make up the topmost text drawn at the page's point (x, y). */
  const pickAt = (x: number, y: number) => {
    const running = game();
    const [words] = running ? textsAt(running, x, y) : [];
    search.value = '';
    if (words === undefined) {
      show([]);
      return say('No text there. Pick again, on the words themselves.');
    }
    // A screen may still show a sentence's words from before an edit, so those count too.
    const before = [...edits.keys()].map((path) => ({ path, value: inFile.get(path)! }));
    const paths = [...new Set(sentencesIn(words, [...listTexts(), ...before]))];
    show(paths);
    if (!paths.length) say(`Picked ${quote(words)}: no sentence in text.ts makes it. Names, card text and blurbs live in tuning.ts.`);
    else say(`Picked ${quote(words)}: ${paths.length === 1 ? 'one sentence makes it' : `${paths.length} sentences make it`}.`);
  };

  const gameBox = document.getElementById('game')!;
  let stopPicking: (() => void) | null = null;
  const picking = (on: boolean) => {
    pickButton.textContent = on ? 'Click a text in the game · Esc' : 'Pick from the game';
    pickButton.classList.toggle('on', on);
    gameBox.classList.toggle('picking', on);
  };

  /** The next click on the game picks the text under it and goes no further; pressing the button again gives up. */
  const pick = () => {
    if (stopPicking) return stopPicking();
    let picked = false;
    picking(true);
    say('Click any text in the game: the click goes no further. Esc gives up.');
    stopPicking = takeNextClick(
      gameBox,
      (x, y) => {
        picked = true;
        pickAt(x, y);
      },
      () => {
        stopPicking = null;
        picking(false);
        if (!picked) say('No pick: the game has its clicks back.');
      },
    );
  };

  // ── Actions ────────────────────────────────────────────────────────

  const resetAll = () => {
    for (const path of [...edits.keys()]) set(path, inFile.get(path)!);
    find();
    say('Every sentence is back to text.ts.');
  };

  const save = async () => {
    if (!edits.size) return say('Nothing to save: every sentence matches text.ts.');
    const changes = [...edits].map(([path, value]) => ({ path, value }));
    say('Saving…');
    localStorage.removeItem(STORE_KEY); // the dev server reloads the page once the file changes
    try {
      const saved = await postEdits('/__dev/text', changes);
      say(`Saved ${saved} sentences to text.ts. Reloading…`);
    } catch (err) {
      store();
      say(`Save failed: ${(err as Error).message}`);
    }
  };

  const saveButton = button('Save to text.ts', save);
  const pickButton = button('Pick from the game', pick);
  const page = h('div', {}, h('div', { class: 'bar' }, saveButton, button('Reset all', resetAll), pickButton), search, status, list);
  showCount();
  find();
  return { name: 'WORDS', page };
}

export const WORDS_CSS = `
#dev-panel input[type=search] { width: 100%; box-sizing: border-box; margin-top: 8px; padding: 4px 6px; }
#dev-panel .sentence { border-top: 1px solid #333; padding: 6px 0; }
#dev-panel .sentence .path { color: #8a8a8a; margin-bottom: 3px; }
#dev-panel textarea { width: 100%; box-sizing: border-box; resize: vertical; line-height: 1.35; }
#dev-panel textarea.refused { border-color: #e06060; color: #ff9a9a; }
#dev-panel .note { color: #ff9a9a; }
#dev-panel .note:empty { display: none; }
#dev-panel .bar button.on { background: #6a5a20; border-color: #e0c060; }
#game.picking, #game.picking canvas { cursor: crosshair !important; }
`;
