/**
 * Typing your callsign on the title, as plain data: what is typed so far, and why the last change or
 * Enter was refused. No Phaser, so tests type into it.
 */
import { GHOSTS } from '../data/tuning';
import { callsignChar, checkCallsign, type CallsignError } from '../rules/callsign';

export interface Typing {
  text: string;
  /** Why the last change or Enter was refused, until the next change. */
  refused: CallsignError | null;
}

/** Start typing over the callsign you have. */
export const startTyping = (callsign: string): Typing => ({ text: callsign, refused: null });

/**
 * What the field holds once `value` comes in, typed, pasted or deleted: letters, digits and spaces, a
 * space at the start or after a space dropped, and no more than GHOSTS.callsignMax characters. Any other
 * character, or what runs past the cap, is taken out, saying why.
 */
export function typeValue(value: string): Typing {
  const typed = [...value];
  const kept = typed.filter(callsignChar).join('');
  const spaced = kept.replace(/^ +/, '').replace(/ +/g, ' ');
  const text = spaced.slice(0, GHOSTS.callsignMax);
  const refused = kept.length < typed.length ? 'chars' : text.length < spaced.length ? 'long' : null;
  return { text, refused };
}

/** Enter: the callsign to keep, its spaces tidied, or the typing with why it can't be kept. */
export function finishTyping(t: Typing): { callsign: string } | { typing: Typing } {
  const out = checkCallsign(t.text);
  return 'error' in out ? { typing: { ...t, refused: out.error } } : out;
}
