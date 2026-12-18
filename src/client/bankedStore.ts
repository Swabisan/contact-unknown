/**
 * What outlasts a run, the best score and the stash (Banked in src/rules/run.ts), and your callsign
 * (slice 14), kept in the browser under one localStorage key (SPEC, Goal), with the hull class you
 * flew last beside them, which the ship screen focuses first and which changes no rule, and where
 * you stand on the guided first fight (slice 18). The run in progress is not saved: a reload starts
 * a new one (LATER.md: saving a run in progress).
 */
import { CARDS, HULLS, type CardId, type HullClassId } from '../data/tuning';
import { isCallsign, rollCallsign } from '../rules/ghost';
import { mulberry32 } from '../rules/rng';
import type { Banked } from '../rules/run';

const BANKED_KEY = 'contact-unknown:banked';

/** The saved record as it was stored, or an empty one if there is none or it doesn't read as one. */
function stored(): Record<string, unknown> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(BANKED_KEY) ?? 'null');
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** Store `changes` over the saved record, keeping the rest of it. */
function store(changes: Record<string, unknown>) {
  try {
    localStorage.setItem(BANKED_KEY, JSON.stringify({ ...stored(), ...changes }));
  } catch {
    // Storage refused (a private window, say): it lasts until the page closes.
  }
}

/** The saved best score and stash, or nothing banked if there are none or they don't read as such. */
export function loadBanked(): Banked {
  const raw = stored();
  const best = typeof raw.best === 'number' && Number.isFinite(raw.best) && raw.best > 0 ? Math.floor(raw.best) : 0;
  const stash = typeof raw.stash === 'string' && Object.hasOwn(CARDS, raw.stash) ? (raw.stash as CardId) : null;
  return { best, stash };
}

export function saveBanked(b: Banked) {
  store({ best: b.best, stash: b.stash });
}

/** The hull class you last launched a run in, or null if none was saved. */
export function loadLastClass(): HullClassId | null {
  const raw = stored().lastClass;
  return typeof raw === 'string' && Object.hasOwn(HULLS, raw) ? (raw as HullClassId) : null;
}

export function saveLastClass(hullClass: HullClassId) {
  store({ lastClass: hullClass });
}

const roll = (not?: string) => rollCallsign(mulberry32((Math.random() * 2 ** 32) >>> 0), not);

/**
 * Your callsign: the saved one, or a new one from the word lists, saved, when there is none or the
 * lists no longer make it (src/rules/ghost.ts).
 */
export function loadCallsign(): string {
  const saved = stored().callsign;
  if (isCallsign(saved)) return saved;
  const fresh = roll();
  store({ callsign: fresh });
  return fresh;
}

/** Roll another callsign, save it and return it. */
export function newCallsign(): string {
  const fresh = roll(loadCallsign());
  store({ callsign: fresh });
  return fresh;
}

/** Where you stand on the guided first fight: offered (a run or the tutorial started), done, or neither yet. */
export type TutorialSeen = 'offered' | 'done' | null;

export function loadTutorial(): TutorialSeen {
  const t = stored().tutorial;
  return t === 'offered' || t === 'done' ? t : null;
}

/** Save where you stand on the guided first fight. Done stays done. */
export function saveTutorial(seen: Exclude<TutorialSeen, null>) {
  if (loadTutorial() === 'done') return;
  store({ tutorial: seen });
}

/**
 * A first launch, which offers the tutorial before the first run: it was never offered, and no run
 * has left anything saved (a best score, a stash, a class launched in). The callsign doesn't count:
 * the title saves one the first time it opens.
 */
export function firstLaunch(): boolean {
  const saved = stored();
  return loadTutorial() === null && !('best' in saved || 'stash' in saved || 'lastClass' in saved);
}
