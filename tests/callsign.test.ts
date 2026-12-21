/** The callsign check both ends run, its blocked words, and typing a callsign on the title. */
import { describe, expect, it } from 'vitest';
import { finishTyping, startTyping, typeKey, type Typing } from '../src/client/callsignField';
import { BLOCKED } from '../src/data/blockedWords';
import { GHOSTS } from '../src/data/tuning';
import { checkCallsign, hasBlockedWord, tidyCallsign } from '../src/rules/callsign';
import { callsigns } from '../src/rules/ghost';

describe('checkCallsign', () => {
  it('passes letters, digits and spaces, up to GHOSTS.callsignMax, its spaces tidied', () => {
    expect(checkCallsign('Kestrel 7')).toEqual({ callsign: 'Kestrel 7' });
    expect(checkCallsign('  red   LEADER ')).toEqual({ callsign: 'red LEADER' });
    expect(checkCallsign('X')).toEqual({ callsign: 'X' });
    const longest = 'W'.repeat(GHOSTS.callsignMax);
    expect(checkCallsign(longest)).toEqual({ callsign: longest });
    expect(checkCallsign(` ${longest}  `)).toEqual({ callsign: longest }); // the spaces trimmed don't count
    expect(tidyCallsign(' a  b ')).toBe('a b');
  });

  it('refuses nothing, too much, another character or a blocked word, saying which', () => {
    const cases: [unknown, string][] = [
      ['', 'empty'],
      ['    ', 'empty'],
      [undefined, 'empty'],
      [42, 'empty'],
      ['W'.repeat(GHOSTS.callsignMax + 1), 'long'],
      ['Iron-Moth', 'chars'],
      ['Iron_Moth', 'chars'],
      ['Ölund', 'chars'],
      ['Iron\tMoth', 'chars'],
      ['<script>', 'chars'],
      ['Big Shit', 'word'],
    ];
    for (const [raw, error] of cases) expect(checkCallsign(raw), String(raw)).toEqual({ error });
  });

  it('passes every callsign the word lists roll', () => {
    for (const c of callsigns()) expect(checkCallsign(c), c).toEqual({ callsign: c });
  });
});

describe('blocked words', () => {
  it('are written in lower case, letters and digits only, each once', () => {
    const all = [...BLOCKED.anywhere, ...BLOCKED.whole];
    for (const w of all) expect(w, w).toMatch(/^[a-z0-9]+$/);
    expect(new Set(all).size).toBe(all.length);
  });

  it('every one is caught as it is written, in any case', () => {
    for (const w of [...BLOCKED.anywhere, ...BLOCKED.whole]) {
      expect(hasBlockedWord(w), w).toBe(true);
      expect(hasBlockedWord(w.toUpperCase()), w).toBe(true);
    }
  });

  it('an anywhere word is caught inside a word, across spaces, repeated, or spelled with digits', () => {
    for (const s of ['Shitstorm', 'Big Shit', 'Fu Ck', 'S H I T', 'Shiiiit', 'Sh1t', '5hit', 'Fvck', 'N4z1', 'Rogue 1488']) {
      expect(hasBlockedWord(s), s).toBe(true);
    }
  });

  it('a whole word only when whole words spell it, with an s or more after, so the innocent words it hides in pass', () => {
    for (const s of ['Ass', 'Bad Ass', 'A S S', 'Cock Pit', 'Tits', 'Rapes']) expect(hasBlockedWord(s), s).toBe(true);
    const innocent = [
      'Cockpit', 'Peacock', 'Hancock', 'Assassin', 'Bass', 'Classic', 'Compass', 'Grape Shot', 'Drape', 'Sextant',
      'Essex', 'Analog', 'Canal', 'Uranus', 'Janus', 'Therapist', 'Torpedo', 'Raccoon', 'Cumulus', 'Montenegro',
      'Shoe', 'Swank', 'Japan', 'Spice', 'Dickens', 'Prickly', 'Klaxon', 'Pakistan', 'Hello',
    ];
    for (const s of innocent) expect(hasBlockedWord(s), s).toBe(false);
  });
});

describe('typing a callsign on the title', () => {
  const type = (t: Typing, keys: string[]) => keys.reduce(typeKey, t);
  const typed = (keys: string) => type(startTyping(''), [...keys]);

  it('starts over the callsign you have, all selected: a letter replaces it, Backspace clears it', () => {
    const t = startTyping('Pale Moth');
    expect(t).toEqual({ text: 'Pale Moth', fresh: true, refused: null });
    expect(typeKey(t, 'K')).toEqual({ text: 'K', fresh: false, refused: null });
    expect(typeKey(t, 'Backspace')).toEqual({ text: '', fresh: false, refused: null });
    expect(typeKey(t, 'Shift')).toBe(t);
    expect(startTyping('').fresh).toBe(false);
  });

  it('takes letters, digits and single spaces between words, and Backspace takes one off', () => {
    expect(typed(' Red  Leader 5').text).toBe('Red Leader 5');
    expect(type(typed('Red5'), ['Backspace', 'Backspace']).text).toBe('Re');
    expect(type(startTyping(''), ['Backspace']).text).toBe('');
  });

  it('refuses another character, or one past the cap, saying why, until a key changes the text', () => {
    const dash = typeKey(typed('Red'), '-');
    expect(dash).toEqual({ text: 'Red', fresh: false, refused: 'chars' });
    expect(typeKey(dash, 'X')).toEqual({ text: 'RedX', fresh: false, refused: null });
    const full = typed('W'.repeat(GHOSTS.callsignMax));
    expect(typeKey(full, 'W')).toEqual({ ...full, refused: 'long' });
    expect(typeKey(typeKey(full, 'W'), 'Backspace').refused).toBeNull();
  });

  it('Enter keeps what you typed, tidied, or says why it can’t be kept', () => {
    expect(finishTyping(typed('Red Leader '))).toEqual({ callsign: 'Red Leader' });
    expect(finishTyping(typed('   '))).toEqual({ typing: { text: '', fresh: false, refused: 'empty' } });
    expect(finishTyping(typed('Big Shit'))).toEqual({ typing: { text: 'Big Shit', fresh: false, refused: 'word' } });
  });
});
