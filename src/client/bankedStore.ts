/**
 * What outlasts a run, the best score and the stash (Banked in src/rules/run.ts), kept in the
 * browser under one localStorage key (SPEC, Goal), with the hull class you flew last beside them,
 * which the ship screen focuses first and which changes no rule. The run in progress is not
 * saved: a reload starts a new one (LATER.md: saving a run in progress).
 */
import { CARDS, HULLS, type CardId, type HullClassId } from '../data/tuning';
import { NOTHING_BANKED, type Banked } from '../rules/run';

const BANKED_KEY = 'contact-unknown:banked';

/** What the key holds, as read: anything may be missing or wrong. */
type Stored = { best?: unknown; stash?: unknown; lastClass?: unknown } | null;

function read(): Stored {
  try {
    return JSON.parse(localStorage.getItem(BANKED_KEY) ?? 'null') as Stored;
  } catch {
    return null;
  }
}

/** Save `patch` over what the key holds, keeping the rest. */
function write(patch: { best?: number; stash?: CardId | null; lastClass?: HullClassId }) {
  try {
    const raw = read();
    const kept = raw && typeof raw === 'object' ? raw : {};
    localStorage.setItem(BANKED_KEY, JSON.stringify({ ...kept, ...patch }));
  } catch {
    // Storage refused (a private window, say): it lasts until the page closes.
  }
}

/** The saved best score and stash, or nothing banked if there are none or they don't read as such. */
export function loadBanked(): Banked {
  try {
    const raw = read();
    const best = typeof raw?.best === 'number' && Number.isFinite(raw.best) && raw.best > 0 ? Math.floor(raw.best) : 0;
    const stash = typeof raw?.stash === 'string' && Object.hasOwn(CARDS, raw.stash) ? (raw.stash as CardId) : null;
    return { best, stash };
  } catch {
    return { ...NOTHING_BANKED };
  }
}

export function saveBanked(b: Banked) {
  write({ best: b.best, stash: b.stash });
}

/** The hull class you last launched a run in, or null if none was saved. */
export function loadLastClass(): HullClassId | null {
  const raw = read();
  return typeof raw?.lastClass === 'string' && Object.hasOwn(HULLS, raw.lastClass) ? (raw.lastClass as HullClassId) : null;
}

export function saveLastClass(hullClass: HullClassId) {
  write({ lastClass: hullClass });
}
