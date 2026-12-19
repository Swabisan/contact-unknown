/**
 * The hyperspace jump's timeline (slice 24), no Phaser: which part of the jump shows at a moment,
 * and how far through it that part is. The jump leaves normal space over UI_TIMING.jump.leaveMs,
 * then holds its stretch of hyperspace for as long as the wait runs, and drops out only once it is
 * told when (dropAt), never before the stretch has run its shortest: so it looks whole however
 * soon or late the queue answers, and never shows how it ended (HyperspaceScene.ts draws it).
 */
import { UI_TIMING } from '../data/tuning';

/** A moment of the jump: leaving (p from 0 to 1), the stretch (t ms into it), dropping out (p from 0 to 1), or over. */
export type JumpPart = { part: 'leave'; p: number } | { part: 'stretch'; t: number } | { part: 'drop'; p: number; t: number } | { part: 'done' };

export class JumpClock {
  private dropFrom: number | null = null;

  /** A jump starting at `start`, in the clock's ms. */
  constructor(readonly start: number) {}

  /** When the stretch began. */
  get stretchFrom(): number {
    return this.start + UI_TIMING.jump.leaveMs;
  }

  /** The drop-out begins at `at`, or once the stretch has run its shortest if that is later. The first call holds. */
  dropAt(at: number) {
    const J = UI_TIMING.jump;
    this.dropFrom ??= Math.max(at, this.start + J.leaveMs + J.minStretchMs);
  }

  /** Where the jump is at `now`. */
  at(now: number): JumpPart {
    const J = UI_TIMING.jump;
    const t = now - this.start;
    if (t < J.leaveMs) return { part: 'leave', p: Math.max(0, t / J.leaveMs) };
    if (this.dropFrom === null || now < this.dropFrom) return { part: 'stretch', t: t - J.leaveMs };
    const p = (now - this.dropFrom) / J.dropMs;
    return p < 1 ? { part: 'drop', p, t: now - this.stretchFrom } : { part: 'done' };
  }
}
