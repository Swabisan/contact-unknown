/**
 * Makes the AI commit on a person's time. An AI commits at once, so with live players about, an
 * instant reveal would give it away. A redraw still comes at once: nobody sees it before the reveal.
 * It uses real time and Math.random, not the encounter's stream, since no rule reads it.
 */
import { PVP } from '../data/tuning';
import type { CommitAnswer, Controller } from '../rules/driver';
import type { PlayerView } from '../rules/types';

/** A person's time to commit, in ms: a random time in PVP.think. */
export const thinkTime = (random: () => number = Math.random) => PVP.think.minMs + (PVP.think.maxMs - PVP.think.minMs) * random();

const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** `c`, committing no sooner than `think()` ms after each round's first prompt. */
export function thinking(c: Controller, think: () => number = thinkTime, now: () => number = Date.now): Controller {
  let round: { turn: number; at: number } | null = null;
  return {
    async commit(view: PlayerView): Promise<CommitAnswer> {
      if (round?.turn !== view.turn) round = { turn: view.turn, at: now() + think() };
      const answer = await c.commit(view);
      const left = round.at - now();
      if (!('redraw' in answer) && left > 0) await sleep(left);
      return answer;
    },
  };
}
