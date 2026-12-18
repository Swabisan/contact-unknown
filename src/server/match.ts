/**
 * Who meets whom (SPEC, Multiplayer, Queue; slice 22), as plain functions on plain data, so tests
 * call them with the clock they choose. The lobby (lobby.ts) keeps the queue and calls these.
 *
 * - Two players waiting to start encounters a and b may meet when |a − b| ≤ PVP.matchWithin.
 *   Encounters count from 1, as Run.encounter + 1 does.
 * - A player joining meets, of those they may meet, the one who has waited longest.
 * - A player nobody has met within PVP.waitMs leaves the queue, to fight the contact their run
 *   would have met anyway (nextEncounter in src/rules/run.ts).
 *
 * Each join is matched as it comes, so the queue never holds two players who may meet.
 */
import { PVP } from '../data/tuning';

/** A player in the queue: an id the lobby gives them, the encounter they are about to start, and when they joined (ms). */
export interface Waiting {
  id: number;
  encounter: number;
  since: number;
}

/** Whether players about to start encounters `a` and `b` may meet. */
export const mayMeet = (a: number, b: number) => Math.abs(a - b) <= PVP.matchWithin;

/** Whether `w`'s wait has run out at `now`. */
export const waitedOut = (w: Waiting, now: number) => now - w.since >= PVP.waitMs;

/** Who `w` meets in `queue` at `now`: of those still waiting that `w` may meet, the one who joined first; null if nobody. */
export function partnerFor(queue: readonly Waiting[], w: Waiting, now: number): Waiting | null {
  let best: Waiting | null = null;
  for (const q of queue) {
    if (q.id === w.id || waitedOut(q, now) || !mayMeet(q.encounter, w.encounter)) continue;
    if (!best || q.since < best.since) best = q;
  }
  return best;
}

/**
 * `w` joins at `now`: matched with their partner, who leaves the queue with them, or added to it.
 * The pair is in joining order: the one who waited first.
 */
export function join(queue: readonly Waiting[], w: Waiting, now: number): { queue: Waiting[]; match: [Waiting, Waiting] | null } {
  const partner = partnerFor(queue, w, now);
  if (!partner) return { queue: [...queue.filter((q) => q.id !== w.id), w], match: null };
  return { queue: queue.filter((q) => q.id !== partner.id && q.id !== w.id), match: [partner, w] };
}

/** Those whose wait has run out at `now`, and the queue without them. */
export function expire(queue: readonly Waiting[], now: number): { queue: Waiting[]; expired: Waiting[] } {
  return { queue: queue.filter((q) => !waitedOut(q, now)), expired: queue.filter((q) => waitedOut(q, now)) };
}

/** The queue without player `id`: they left, or their connection dropped. */
export const leave = (queue: readonly Waiting[], id: number): Waiting[] => queue.filter((q) => q.id !== id);
