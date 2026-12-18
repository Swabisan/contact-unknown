/**
 * The vocabulary (src/data/glossary.ts): every sentence the player reads calls each mechanic by
 * the glossary's word. It reads the text file, the card names and their filled-in text, the hull
 * classes' and personas' lines, and the how-to-play panel's words, and fails on a retired word,
 * naming the sentence, the word and the word that replaced it.
 */
import { describe, expect, it } from 'vitest';
import { GLOSSARY, KEEP, NOT_YET, type Term } from '../src/data/glossary';
import { TEXT } from '../src/data/text';
import { CARDS, HULLS, PERSONAS, RANGE_NAMES } from '../src/data/tuning';
import { cardText } from '../src/rules/describe';
import { cheatSheet } from '../src/client/screenText';

/** Every string in a tree of objects and arrays, by its path ("jump.outcomes.kill"). */
function strings(node: unknown, path: string): [string, string][] {
  if (typeof node === 'string') return [[path, node]];
  if (node === null || typeof node !== 'object') return [];
  return Object.entries(node).flatMap(([key, value]) => strings(value, path ? `${path}.${key}` : key));
}

/** Every string the player reads, by where it lives. */
function playerText(): [string, string][] {
  const text = strings(TEXT, '');
  const known = new Set(text.map(([, s]) => s));
  return [
    ...text,
    ...Object.entries(CARDS).flatMap(([id, c]): [string, string][] => [[`CARDS.${id}.text`, cardText(c)]]),
    ...Object.entries(HULLS).map(([id, h]): [string, string] => [`HULLS.${id}.about`, h.about]),
    ...Object.entries(PERSONAS).map(([id, p]): [string, string] => [`PERSONAS.${id}.blurb`, p.blurb]),
    // The panel's words that the text file doesn't hold as they are: filled in, or joined from names.
    ...strings(cheatSheet(), 'cheatSheet').filter(([, s]) => !known.has(s)),
  ];
}

/** Names stay as they are: a card's, a hull class's, a persona's, a range's, a callsign's words. */
const NAMES = [
  ...Object.values(CARDS).map((c) => c.name),
  ...Object.values(HULLS).map((h) => h.name),
  ...Object.values(PERSONAS).map((p) => p.name),
  ...RANGE_NAMES,
  ...TEXT.callsign.first,
  ...TEXT.callsign.second,
].sort((a, b) => b.length - a.length);

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A word or phrase, whole: in any case when written in lower case, else exactly. */
const whole = (w: string) => new RegExp(`(?<!\\w)${escape(w).replace(/ /g, '\\s+')}(?!\\w)`, w === w.toLowerCase() ? 'gi' : 'g');

/** One retired word in one sentence. */
interface Hit {
  path: string;
  /** The word as the sentence has it, in lower case unless the glossary writes it with a capital. */
  word: string;
  term: string;
}

/** The retired words in one sentence. */
function retiredIn(path: string, sentence: string, glossary: readonly Term[] = GLOSSARY): Hit[] {
  let named = sentence;
  for (const n of NAMES) named = named.replace(whole(n), ' ');
  const hits: Hit[] = [];
  for (const t of glossary) {
    let raw = named;
    for (const a of t.allows ?? []) raw = raw.replace(whole(a), ' ');
    const bare = raw.replace(/\{(s:)?\w+\}/g, ' ');
    for (const r of t.retires ?? []) {
      const found = typeof r === 'string' ? bare.match(whole(r)) : raw.match(new RegExp(r.re.source, 'g'));
      const shown = (w: string) => (typeof r === 'string' && r !== r.toLowerCase() ? w : w.toLowerCase());
      for (const w of found ?? []) hits.push({ path, word: shown(w.replace(/\s+/g, ' ')), term: t.term });
    }
  }
  return hits;
}

const key = (path: string, word: string) => `${path} · ${word.toLowerCase()}`;
const all = () => playerText().flatMap(([path, s]) => retiredIn(path, s));

describe('the vocabulary', () => {
  it('reads every kind of text the player sees', () => {
    const paths = playerText().map(([p]) => p);
    for (const p of ['help.spendAll', 'log.hit', 'CARDS.web.text', 'HULLS.corvette.about', 'PERSONAS.marrow.blurb']) expect(paths).toContain(p);
    expect(paths.some((p) => p.startsWith('cheatSheet.'))).toBe(true);
  });

  it('finds a retired word whole, in any case, outside slots, names and allowed phrases', () => {
    const words = (s: string) => retiredIn('x', s).map((h) => h.word);
    expect(words('Next turn the enemy pays.')).toEqual(['turn']);
    expect(words('TURN {turn} · in {turns} turns')).toEqual(['turn', 'turns']);
    expect(words('All cards turn over at once.')).toEqual([]);
    expect(words('Return the Autocannon; the turnstile.')).toEqual([]);
    expect(words('Point Defense shoots it down.')).toEqual([]);
    expect(words('T{turn} {who}{text}')).toEqual(['t{']);
    expect(words('T plays the tutorial')).toEqual([]);
    expect(words('When your HP reaches 0')).toEqual(['HP']);
    expect(words('Both commits resolve, and the enemy commits nothing.')).toEqual(['both commits']);
  });

  it('retires no word that another entry uses as its term', () => {
    const terms = new Set(GLOSSARY.map((t) => t.term.toLowerCase()));
    for (const t of GLOSSARY) for (const r of t.retires ?? []) if (typeof r === 'string') expect(terms.has(r.toLowerCase()), `${t.term} retires ${r}`).toBe(false);
  });

  it('finds no retired word in what the player reads, but those kept or not yet rewritten', () => {
    const allowed = new Set([...KEEP, ...NOT_YET].map((e) => key(e.path, e.word)));
    const left = all()
      .filter((h) => !allowed.has(key(h.path, h.word)))
      .map((h) => `${h.path}: "${h.word}" (the glossary says "${h.term}")`);
    expect(left, 'reword these with the glossary\'s words (src/data/glossary.ts), or list one in KEEP if the word is right there').toEqual([]);
  });

  it('lists in KEEP and NOT_YET only words still there, so the lists only shrink', () => {
    const found = new Set(all().map((h) => key(h.path, h.word)));
    const stale = [...KEEP, ...NOT_YET].filter((e) => !found.has(key(e.path, e.word))).map((e) => `${e.path}: "${e.word}"`);
    expect(stale, 'these sentences no longer use the word: take them out of KEEP or NOT_YET in src/data/glossary.ts').toEqual([]);
  });
});
