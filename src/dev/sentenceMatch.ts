/**
 * Which of text.ts's sentences make up some words the game shows: each sentence becomes a pattern its
 * filled-in words match (a slot matches any words, `{s:name}` an s or none), read without regard to case
 * or line breaks, since screens capitalize and wrap what they draw.
 */
import { SLOT } from '../rules/slots';
import type { Sentence } from './texts';

/** Letters and digits a sentence's own words must hold to be found inside longer words, not only as all of them. */
const MIN_LETTERS = 4;

interface Found {
  path: string;
  /** Where the sentence's own words start in the shown words. */
  at: number;
  /** The places of the sentence's own words in them, spaces aside, not its slots'. */
  own: number[];
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const oneLine = (s: string) => s.replace(/\s+/g, ' ');
const wordy = /[\p{L}\p{N}]/u;

/** A run of a sentence's own words as a group; a space at either end may be missing where it is drawn alone. */
function runPattern(run: string): string {
  const words = run.trim();
  if (!words) return ' ?';
  return `${run.startsWith(' ') ? ' ?' : ''}(${escape(words)})${run.endsWith(' ') ? ' ?' : ''}`;
}

/**
 * The patterns a sentence's filled-in words match, somewhere in a text and as all of it, each run of
 * the sentence's own words a group; and how many letters and digits those runs hold.
 */
function patternsOf(sentence: string): { within: RegExp; whole: RegExp; letters: number } {
  const parts = oneLine(sentence).split(/(\{(?:s:)?\w+\})/);
  const runs = parts.filter((_, i) => i % 2 === 0);
  const source = parts
    .map((p, i) => (i % 2 === 0 ? (p ? runPattern(p) : '') : p.startsWith('{s:') ? '(?:s?)' : '(?:[\\s\\S]*?)'))
    .join('');
  // A sentence that starts or ends with a word starts or ends on a word's edge.
  const start = wordy.test(runs[0].trim()[0] ?? '') ? '(?<![\\p{L}\\p{N}])' : '';
  const end = wordy.test(runs.at(-1)!.trim().at(-1) ?? '') ? '(?![\\p{L}\\p{N}])' : '';
  const letters = runs.join('').match(/[\p{L}\p{N}]/gu)?.length ?? 0;
  return { within: new RegExp(`${start}${source}${end}`, 'iud'), whole: new RegExp(`^${source}$`, 'iu'), letters };
}

/** Where `sentence` shows in `words`, or null. */
function find(path: string, sentence: string, words: string): (Found & { letters: number; whole: boolean }) | null {
  if (!sentence.replace(SLOT, '').trim()) return null; // all slots: it could be anything
  const { within, whole, letters } = patternsOf(sentence);
  const m = within.exec(words);
  if (!m?.indices) return null;
  const own = m.indices
    .slice(1)
    .flatMap((span) => (span ? Array.from({ length: span[1] - span[0] }, (_, k) => span[0] + k) : []))
    .filter((i) => words[i] !== ' ');
  return { path, at: own[0] ?? m.index, own, letters, whole: whole.test(words) };
}

/**
 * The paths of the sentences that make up `shown`, in the order they appear in it. A sentence whose
 * words are part of a longer one's own words is left out; one filled into another's slot is kept, and
 * so is each of several sentences with the very same words, since any of them may be the one shown.
 */
export function sentencesIn(shown: string, sentences: readonly Sentence[]): string[] {
  const words = oneLine(shown).trim();
  if (!words) return [];
  const found = sentences
    .map((s) => find(s.path, s.value, words))
    .filter((f): f is NonNullable<typeof f> => f !== null && (f.whole || f.letters >= MIN_LETTERS))
    .sort((a, b) => b.own.length - a.own.length);
  const claimed = new Set<number>();
  const kept: Found[] = [];
  for (const f of found) {
    const twin = kept.some((k) => k.own.join() === f.own.join());
    if (!twin && f.own.some((i) => claimed.has(i))) continue;
    for (const i of f.own) claimed.add(i);
    kept.push(f);
  }
  return kept.sort((a, b) => a.at - b.at).map((f) => f.path);
}
