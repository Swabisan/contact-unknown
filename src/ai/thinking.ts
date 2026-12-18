/**
 * A person's time to commit, for the AI (SPEC, Multiplayer, Hidden pilot; slice 22). An AI commits
 * at once, so with live PvP about, a reveal that comes the moment you commit would name it an NPC.
 * Wrapped in `thinking`, a controller's commit comes no sooner than a random time into each round
 * (PVP.think), counted from the round's first prompt. A redraw still comes at once: nobody sees
 * it before the reveal. Real time, not the encounter's random stream: no rule sees it.
 */
import { PVP } from '../data/tuning';
import type { CommitAnswer, Controller } from '../rules/driver';
import type { PlayerView } from '../rules/types';

/** A person's time to commit, in ms: a random time in PVP.think. */
export const thinkTime = (random: () => number = Math.random) => PVP.think.minMs + (PVP.think.maxMs - PVP.think.minMs) * random();

const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/**
 * `c`, committing no sooner than `think()` ms into each round. `think` is asked once a round, at
 * the round's first prompt.
 */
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
