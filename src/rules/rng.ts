/** Seeded random numbers so tests and replays are repeatable. */
export type Rng = () => number;

/**
 * Where a random stream has got to, as plain data, so it can sit inside saved state
 * (Encounter.rng). mulberry32 advances `counter` by a fixed step on every draw.
 */
export interface RngState {
  counter: number;
}

/** A stream whose position lives in `state`, so the state can be saved and the stream picked up again. */
export interface SeededRng extends Rng {
  readonly state: RngState;
}

/** A stream that reads and advances `state`. Use it to carry on from a saved state. */
export function rngFrom(state: RngState): SeededRng {
  const next = () => {
    state.counter = (state.counter + 0x6d2b79f5) >>> 0;
    let t = state.counter;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Object.assign(next, { state });
}

export function mulberry32(seed: number): SeededRng {
  return rngFrom({ counter: seed >>> 0 });
}

export function shuffle<T>(items: T[], rng: Rng): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export function pick<T>(items: readonly T[], rng: Rng): T {
  return items[Math.floor(rng() * items.length)];
}
