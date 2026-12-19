/**
 * The hyperspace jump's timeline (slice 24), no Phaser: which part of the jump shows at a moment,
 * how far through it that part is, and when the jump arrives. The jump leaves normal space over
 * UI_TIMING.jump.leaveMs, then holds its stretch of hyperspace until it is told how it ends:
 *
 * - arrive: nobody interdicted it. The drop-out begins at the ETA, the queue's wait (PVP.waitMs),
 *   or at once if the wait ran past it. The countdown the hologram shows runs down to it.
 * - interdict: another player pulls the ship out early (the owner, 2026-12-19: PvP as an
 *   interdiction). The tunnel tears for UI_TIMING.jump.tearMs, then drops out.
 *
 * Either way the stretch runs its shortest first, so the jump looks whole however soon the queue
 * answers. HyperspaceScene.ts draws it.
 */
import { UI_TIMING } from '../data/tuning';

/**
 * A moment of the jump: leaving (p from 0 to 1); the stretch (t ms into it, and `torn` from 0 to 1
 * while an interdiction tears it); dropping out (p from 0 to 1); or over.
 */
export type JumpPart = { part: 'leave'; p: number } | { part: 'stretch'; t: number; torn: number | null } | { part: 'drop'; p: number; t: number } | { part: 'done' };

export class JumpClock {
  private dropFrom: number | null = null;
  private tornFrom: number | null = null;

  /** A jump starting at `start`, in the clock's ms, due to arrive `etaMs` later if nothing interdicts it (plus its drop-out). */
  constructor(
    readonly start: number,
    readonly etaMs: number,
  ) {}

  /** When the stretch began. */
  get stretchFrom(): number {
    return this.start + UI_TIMING.jump.leaveMs;
  }

  /** Whether another player interdicted the jump. */
  get interdicted(): boolean {
    return this.tornFrom !== null;
  }

  /** The drop-out begins at `at`, or once the stretch has run its shortest if that is later. The first word holds. */
  dropAt(at: number) {
    const J = UI_TIMING.jump;
    this.dropFrom ??= Math.max(at, this.start + J.leaveMs + J.minStretchMs);
  }

  /** Nobody interdicted the jump, as of `now`: it drops out at its ETA, or at once if that has passed. */
  arrive(now: number) {
    this.dropAt(Math.max(now, this.start + this.etaMs));
  }

  /** Another player pulls the ship out at `now`: the tunnel tears (from the stretch, if it is still leaving), then drops out. The first word holds. */
  interdict(now: number) {
    if (this.dropFrom !== null) return;
    this.tornFrom = Math.max(now, this.stretchFrom);
    this.dropAt(this.tornFrom + UI_TIMING.jump.tearMs);
  }

  /** When the jump arrives, as reckoned at `now`: the end of its drop-out, set or due at the ETA (or later, while the wait runs past it). */
  arrival(now: number): number {
    const J = UI_TIMING.jump;
    const from = this.dropFrom ?? Math.max(now, this.start + this.etaMs, this.start + J.leaveMs + J.minStretchMs);
    return from + J.dropMs;
  }

  /** Whole seconds until the jump arrives, rounded up: the hologram's countdown. */
  secondsLeft(now: number): number {
    return Math.max(0, Math.ceil((this.arrival(now) - now) / 1000));
  }

  /** Where the jump is at `now`. */
  at(now: number): JumpPart {
    const J = UI_TIMING.jump;
    const t = now - this.start;
    if (t < J.leaveMs) return { part: 'leave', p: Math.max(0, t / J.leaveMs) };
    if (this.dropFrom === null || now < this.dropFrom) {
      const torn = this.tornFrom !== null && now >= this.tornFrom ? Math.min(1, (now - this.tornFrom) / J.tearMs) : null;
      return { part: 'stretch', t: t - J.leaveMs, torn };
    }
    const p = (now - this.dropFrom) / J.dropMs;
    return p < 1 ? { part: 'drop', p, t: now - this.stretchFrom } : { part: 'done' };
  }
}
