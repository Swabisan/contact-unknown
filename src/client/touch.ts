/**
 * Playing by touch: a device whose main pointer can't hover, a phone or a tablet. There the screens
 * show a touch control for what only a key does, and touch words where they would name a key; a
 * button's label drops its key. Under `npm run dev`, ?touch plays any device so, for screenshots. No Phaser.
 */

/** The media query a device matches when its main pointer can't hover. */
const NO_HOVER = '(hover: none)';

/** The key a button's label sets apart with two spaces at its end ('COMMIT  Space'). */
const KEY_AT_END = / {2}\S+$/;

/** Whether a device plays by touch: its main pointer can't hover, or under `npm run dev` the page asks with ?touch. */
export function touchFirst(o: { noHover: boolean; query: string; dev: boolean }): boolean {
  return o.noHover || (o.dev && new URLSearchParams(o.query).has('touch'));
}

/** Whether this device plays by touch; false outside a page, as in the tests. */
export const TOUCH: boolean =
  typeof window !== 'undefined' && touchFirst({ noHover: window.matchMedia(NO_HOVER).matches, query: window.location.search, dev: import.meta.env.DEV });

/** A button's label without the key at its end, for a touch screen, where no key works. */
export const keyless = (label: string): string => label.replace(KEY_AT_END, '');

/** A button's label as this device shows it: without its key on a touch screen. */
export const buttonLabel = (label: string): string => (TOUCH ? keyless(label) : label);

/** The words this device reads: `touch` on a touch screen, else `keys`. */
export const byDevice = <K, T>(keys: K, touch: T): K | T => (TOUCH ? touch : keys);
