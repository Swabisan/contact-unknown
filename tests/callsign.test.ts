/** The callsign check both ends run, its blocked words, and typing a callsign on the title. */
import { describe, expect, it } from 'vitest';
import { finishTyping, startTyping, typeValue } from '../src/client/callsignField';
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
  it('starts over the callsign you have', () => {
    expect(startTyping('Pale Moth')).toEqual({ text: 'Pale Moth', refused: null });
  });

  it('keeps letters, digits and single spaces between words, from keys, a paste or a phone keyboard', () => {
    expect(typeValue('Red Leader 5')).toEqual({ text: 'Red Leader 5', refused: null });
    expect(typeValue('  Red   Leader ')).toEqual({ text: 'Red Leader ', refused: null }); // a space at the end waits for the next word
    expect(typeValue('')).toEqual({ text: '', refused: null });
  });

  it('takes out any other character, or what runs past the cap, saying why', () => {
    expect(typeValue('Red-')).toEqual({ text: 'Red', refused: 'chars' });
    expect(typeValue('Iron - Moth!')).toEqual({ text: 'Iron Moth', refused: 'chars' });
    expect(typeValue('Ölund 🚀')).toEqual({ text: 'lund ', refused: 'chars' });
    const full = 'W'.repeat(GHOSTS.callsignMax);
    expect(typeValue(full)).toEqual({ text: full, refused: null });
    expect(typeValue(full + 'W')).toEqual({ text: full, refused: 'long' });
    expect(typeValue(full.slice(1))).toEqual({ text: full.slice(1), refused: null }); // the next change clears it
  });

  it('Enter keeps what you typed, tidied, or says why it can’t be kept', () => {
    expect(finishTyping(typeValue('Red Leader '))).toEqual({ callsign: 'Red Leader' });
    expect(finishTyping(typeValue('   '))).toEqual({ typing: { text: '', refused: 'empty' } });
    expect(finishTyping(typeValue('Big Shit'))).toEqual({ typing: { text: 'Big Shit', refused: 'word' } });
  });
});
