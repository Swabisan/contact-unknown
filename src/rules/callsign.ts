/**
 * The check every callsign passes, typed on the title or sent to the server: other players see it on
 * a ghost or in a live fight, so the game and the server hold it to the same rule. A callsign is 1 to
 * GHOSTS.callsignMax letters, digits and spaces, with no blocked word (src/data/blockedWords.ts).
 */
import { BLOCKED } from '../data/blockedWords';
import { GHOSTS } from '../data/tuning';

/** Why checkCallsign refuses a callsign. A code: the title words each reason in TEXT.title.callsignRefused. */
export type CallsignError = 'empty' | 'long' | 'chars' | 'word';

/** The characters a callsign may hold. */
const ALLOWED = /^[A-Za-z0-9 ]*$/;

/** Whether `ch` is one character a callsign may hold. */
export const callsignChar = (ch: string) => ch.length === 1 && ALLOWED.test(ch);

/** A callsign as typed, its spaces tidied: none at either end, one between words. */
export const tidyCallsign = (s: string) => s.trim().replace(/ +/g, ' ');

/** Digits that stand in for letters ("sh1t"), and a letter that stands in for another ("fvck"). */
const LOOKALIKE: Record<string, string> = { a: '4', b: '8', e: '3', g: '96', i: '1', l: '1', o: '0', s: '5', t: '7', u: 'v' };

/** A blocked word as a pattern: each letter, or what stands in for it, once or more. */
const pattern = (word: string) => [...word].map((ch) => `[${ch}${LOOKALIKE[ch] ?? ''}]+`).join('');

const ANYWHERE = new RegExp(BLOCKED.anywhere.map(pattern).join('|'));
const WHOLE = new RegExp(`^(?:${BLOCKED.whole.map(pattern).join('|')})[s5]*$`);

/** Every run of one or more words in a row, squashed together: "A S S" gives "ass" among them. */
function runs(words: readonly string[]): string[] {
  return words.flatMap((_, from) => words.slice(from).map((_, n) => words.slice(from, from + n + 1).join('')));
}

/** Whether a callsign holds a blocked word: an `anywhere` word in its letters with the spaces taken out, or a `whole` word its words spell. */
export function hasBlockedWord(callsign: string): boolean {
  const words = callsign.toLowerCase().split(' ').filter(Boolean);
  return ANYWHERE.test(words.join('')) || runs(words).some((run) => WHOLE.test(run));
}

/** Checks a callsign from outside: returns it with its spaces tidied, or why not. */
export function checkCallsign(raw: unknown): { callsign: string } | { error: CallsignError } {
  const callsign = typeof raw === 'string' ? tidyCallsign(raw) : '';
  if (!callsign) return { error: 'empty' };
  if (!ALLOWED.test(callsign)) return { error: 'chars' };
  if (callsign.length > GHOSTS.callsignMax) return { error: 'long' };
  if (hasBlockedWord(callsign)) return { error: 'word' };
  return { callsign };
}
