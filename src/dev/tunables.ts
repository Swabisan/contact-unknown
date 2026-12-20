/**
 * Every number in the game config, addressed by its path in src/data/tuning.ts
 * (for example CARDS.laser.damage). The dev panel reads and changes values through these.
 * Changing a value changes the live config object, so the game uses it at once.
 */
import { CAPTAINS, CARDS, GHOSTS, HULLS, MUSIC, PVP, RUN, SOUNDS, SYNTH, TUNING, UI_TIMING } from '../data/tuning';
import { leaves, parentAt, type Leaf } from './paths';

/** The config objects the panel edits, by the names they have in tuning.ts. */
export const ROOTS = { TUNING, CARDS, HULLS, CAPTAINS, RUN, GHOSTS, PVP, UI_TIMING, SOUNDS, SYNTH, MUSIC } as const;

/** Keys that hold numbers that are not quantities: a weapon's ranges are a set of range bands. */
const SKIP = new Set(['ranges']);

export type Tunable = Leaf<number>;

export function listTunables(): Tunable[] {
  return leaves(ROOTS, (v): v is number => typeof v === 'number', SKIP);
}

export function getAt(path: string): number {
  const [obj, key] = parentAt(ROOTS, path);
  const v = obj[key];
  if (typeof v !== 'number') throw new Error(`no number at ${path}`);
  return v;
}

export function setAt(path: string, value: number) {
  const [obj, key] = parentAt(ROOTS, path);
  if (typeof obj[key] !== 'number') throw new Error(`no number at ${path}`);
  obj[key] = value;
}
