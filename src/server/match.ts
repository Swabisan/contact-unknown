/**
 * Who meets whom: any two players, wherever their runs are, the longest waiting first. A wait runs
 * out after PVP.waitMs. Each join is matched as it comes, so the queue never holds two players who could meet.
 */
import { PVP } from '../data/tuning';

/** A player in the queue: an id the lobby gives them, and when they joined (ms). */
export interface Waiting {
  id: number;
  since: number;
}

/** Whether `w`'s wait has run out at `now`. */
export const waitedOut = (w: Waiting, now: number) => now - w.since >= PVP.waitMs;

/** Who `w` meets in `queue` at `now`: of those still waiting, the one who joined first; null if nobody. */
export function partnerFor(queue: readonly Waiting[], w: Waiting, now: number): Waiting | null {
  let best: Waiting | null = null;
  for (const q of queue) {
    if (q.id === w.id || waitedOut(q, now)) continue;
    if (!best || q.since < best.since) best = q;
  }
  return best;
}

/** `w` joins at `now`: matched with their partner, in joining order, or added to the queue. */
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
