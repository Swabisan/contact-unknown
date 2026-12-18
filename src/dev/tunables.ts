/**
 * Every number in the game config, addressed by its path in src/data/tuning.ts
 * (for example CARDS.laser.damage). The dev panel reads and changes values through these.
 * Changing a value changes the live config object, so the game uses it at once.
 */
import { CAPTAINS, CARDS, GHOSTS, HULLS, MUSIC, PVP, RUN, SOUNDS, SYNTH, TUNING, UI_TIMING } from '../data/tuning';

/** The config objects the panel edits, by the names they have in tuning.ts. */
export const ROOTS = { TUNING, CARDS, HULLS, CAPTAINS, RUN, GHOSTS, PVP, UI_TIMING, SOUNDS, SYNTH, MUSIC } as const;

/** Keys that hold numbers that are not quantities: a weapon's ranges are a set of range bands. */
const SKIP = new Set(['ranges']);

export interface Tunable {
  path: string;
  value: number;
}

export function listTunables(): Tunable[] {
  const out: Tunable[] = [];
  const walk = (v: unknown, path: string) => {
    if (typeof v === 'number') out.push({ path, value: v });
    else if (v && typeof v === 'object') {
      for (const [key, child] of Object.entries(v)) if (!SKIP.has(key)) walk(child, `${path}.${key}`);
    }
  };
  for (const [name, root] of Object.entries(ROOTS)) walk(root, name);
  return out;
}

function parentOf(path: string): [Record<string, unknown>, string] {
  const [root, ...keys] = path.split('.');
  const last = keys.pop();
  let obj: unknown = ROOTS[root as keyof typeof ROOTS];
  for (const k of keys) obj = (obj as Record<string, unknown> | undefined)?.[k];
  if (!obj || typeof obj !== 'object' || last === undefined) throw new Error(`no config value at ${path}`);
  return [obj as Record<string, unknown>, last];
}

export function getAt(path: string): number {
  const [obj, key] = parentOf(path);
  const v = obj[key];
  if (typeof v !== 'number') throw new Error(`no number at ${path}`);
  return v;
}

export function setAt(path: string, value: number) {
  const [obj, key] = parentOf(path);
  if (typeof obj[key] !== 'number') throw new Error(`no number at ${path}`);
  obj[key] = value;
}
