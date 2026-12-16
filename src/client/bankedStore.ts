/**
 * What outlasts a run, the best score and the stash (Banked in src/rules/run.ts), kept in the
 * browser under one localStorage key (SPEC, Goal). The run in progress is not saved: a reload
 * starts a new one (LATER.md: saving a run in progress).
 */
import { CARDS, type CardId } from '../data/tuning';
import { NOTHING_BANKED, type Banked } from '../rules/run';

const BANKED_KEY = 'contact-unknown:banked';

/** The saved best score and stash, or nothing banked if there are none or they don't read as such. */
export function loadBanked(): Banked {
  try {
    const raw = JSON.parse(localStorage.getItem(BANKED_KEY) ?? 'null') as { best?: unknown; stash?: unknown } | null;
    const best = typeof raw?.best === 'number' && Number.isFinite(raw.best) && raw.best > 0 ? Math.floor(raw.best) : 0;
    const stash = typeof raw?.stash === 'string' && Object.hasOwn(CARDS, raw.stash) ? (raw.stash as CardId) : null;
    return { best, stash };
  } catch {
    return { ...NOTHING_BANKED };
  }
}

export function saveBanked(b: Banked) {
  try {
    localStorage.setItem(BANKED_KEY, JSON.stringify({ best: b.best, stash: b.stash }));
  } catch {
    // Storage refused (a private window, say): the score lasts until the page closes.
  }
}
