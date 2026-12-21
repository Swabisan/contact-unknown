/**
 * Typing your callsign on the title, as plain data: what is typed so far, and why the last key or
 * Enter was refused. No Phaser, so tests type into it.
 */
import { GHOSTS } from '../data/tuning';
import { callsignChar, checkCallsign, type CallsignError } from '../rules/callsign';

export interface Typing {
  text: string;
  /** The text is the callsign you had, all selected: the first character typed replaces it, and Backspace clears it. */
  fresh: boolean;
  /** Why the last key or Enter was refused, until a key changes the text. */
  refused: CallsignError | null;
}

/** Start typing over the callsign you have. */
export const startTyping = (callsign: string): Typing => ({ text: callsign, fresh: callsign !== '', refused: null });

/**
 * A key, by its KeyboardEvent name. Backspace takes a character off; a letter, digit or space goes on
 * the end, but a space at the start or after a space does nothing. Any other character, or one past
 * GHOSTS.callsignMax, is refused, saying why. Keys that type nothing (Shift, the arrows) change nothing.
 */
export function typeKey(t: Typing, key: string): Typing {
  if (key === 'Backspace') return { text: t.fresh ? '' : t.text.slice(0, -1), fresh: false, refused: null };
  if ([...key].length !== 1) return t;
  if (!callsignChar(key)) return { ...t, refused: 'chars' };
  const text = t.fresh ? '' : t.text;
  if (key === ' ' && (text === '' || text.endsWith(' '))) return t;
  if (text.length >= GHOSTS.callsignMax) return { ...t, refused: 'long' };
  return { text: text + key, fresh: false, refused: null };
}

/** Enter: the callsign to keep, its spaces tidied, or the typing with why it can't be kept. */
export function finishTyping(t: Typing): { callsign: string } | { typing: Typing } {
  const out = checkCallsign(t.text);
  return 'error' in out ? { typing: { ...t, refused: out.error } } : out;
}
