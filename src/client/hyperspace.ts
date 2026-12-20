/**
 * The hyperspace jump's timeline, no Phaser: it leaves normal space, holds its stretch until told it
 * arrives (at the ETA) or is interdicted (torn open early), then drops out. The stretch always runs its
 * shortest, so the jump looks whole however soon the queue answers.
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

  /** Another player pulls the ship out at `now`: the tunnel tears, then drops out. The first word holds. */
  interdict(now: number) {
    if (this.dropFrom !== null) return;
    this.tornFrom = Math.max(now, this.stretchFrom);
    this.dropAt(this.tornFrom + UI_TIMING.jump.tearMs);
  }

  /** When the jump arrives, as reckoned at `now`: the end of its drop-out. */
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
