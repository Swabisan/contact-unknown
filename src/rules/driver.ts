/**
 * Runs one encounter by asking two controllers for moves (SPEC, architecture rule 2).
 * A controller can be the local player, the AI, or later a remote player; the driver
 * treats them all the same and hands each one only its own view.
 */
import { applyCommits, applyDecisions, applyPayments, disengageCost, resolveTurn, startTurn } from './encounter';
import type { SeededRng } from './rng';
import {
  SIDES,
  type Commit,
  type Decision,
  type DisengagePayment,
  type Encounter,
  type GameEvent,
  type PlayerView,
  type Result,
  type Side,
} from './types';
import { eventsFor, viewFor } from './view';

export interface Controller {
  commit(view: PlayerView): Promise<Commit>;
  decide(view: PlayerView): Promise<Decision>;
  pay(view: PlayerView, cost: number): Promise<DisengagePayment>;
}

/** Where the driver has got to in a turn. A screen paces itself by these. */
export type Step = 'turnStart' | 'committed' | 'decided' | 'resolved' | 'over';

export interface DriverHooks {
  /**
   * Called after each step. The driver waits if it returns a promise, so a screen can pause.
   * `events(side)` is what happened since the previous call, as that side may see it
   * (GameEvent in types.ts): hang sound and animation on these.
   */
  onEvent?(step: Step, view: (side: Side) => PlayerView, events: (side: Side) => GameEvent[]): void | Promise<void>;
  /** Stop after this many turns without a result. For simulations. */
  maxTurns?: number;
}

/** `rng` must be the stream the encounter was made with (or rngFrom(e.rng) for a saved one). */
export async function runEncounter(
  e: Encounter,
  controllers: [Controller, Controller],
  rng: SeededRng,
  hooks: DriverHooks = {},
): Promise<Result | null> {
  if (rng.state !== e.rng) throw new Error('runEncounter needs the encounter’s own random stream: the rng newEncounter got, or rngFrom(e.rng)');
  const view = (s: Side) => viewFor(e, s);
  let sent = e.events.length; // events from before this call are not sent again
  const emit = async (step: Step) => {
    const from = sent;
    sent = e.events.length;
    await hooks.onEvent?.(step, view, (s) => eventsFor(e, s, from));
  };

  while (!e.result) {
    if (hooks.maxTurns && e.turn >= hooks.maxTurns) return null;
    startTurn(e, rng);
    await emit('turnStart');

    const commits = await Promise.all(SIDES.map((s) => controllers[s].commit(view(s))));
    applyCommits(e, commits as [Commit, Commit]);
    await emit('committed');

    const decisions = await Promise.all(SIDES.map((s) => controllers[s].decide(view(s))));
    applyDecisions(e, decisions as [Decision, Decision]);
    await emit('decided');

    if (e.phase === 'pay') {
      const cost = disengageCost(e);
      const payments = await Promise.all(
        SIDES.map((s) => (e.decisions[s] === 'disengage' ? controllers[s].pay(view(s), cost) : Promise.resolve(null))),
      );
      applyPayments(e, payments as [DisengagePayment | null, DisengagePayment | null]);
    } else {
      resolveTurn(e);
      await emit('resolved');
    }
  }
  await emit('over');
  return e.result;
}
