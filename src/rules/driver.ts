/**
 * Runs one encounter by asking two controllers for moves (SPEC, architecture rule 2).
 * A controller can be the local player, the AI, or later a remote player; the driver
 * treats them all the same and hands each one only its own view.
 */
import { applyCommits, applyDecisions, applyPayments, disengageCost, resolveTurn, startTurn } from './encounter';
import type { Rng } from './rng';
import { SIDES, type Commit, type Decision, type DisengagePayment, type Encounter, type PlayerView, type Result, type Side } from './types';
import { viewFor } from './view';

export interface Controller {
  commit(view: PlayerView): Promise<Commit>;
  decide(view: PlayerView): Promise<Decision>;
  pay(view: PlayerView, cost: number): Promise<DisengagePayment>;
}

export type EncounterEvent = 'turnStart' | 'committed' | 'decided' | 'resolved' | 'over';

export interface DriverHooks {
  /** Called after each step. The driver waits if it returns a promise, so a screen can pause. */
  onEvent?(event: EncounterEvent, view: (side: Side) => PlayerView): void | Promise<void>;
  /** Stop after this many turns without a result. For simulations. */
  maxTurns?: number;
}

export async function runEncounter(
  e: Encounter,
  controllers: [Controller, Controller],
  rng: Rng,
  hooks: DriverHooks = {},
): Promise<Result | null> {
  const view = (s: Side) => viewFor(e, s);
  const emit = async (event: EncounterEvent) => hooks.onEvent?.(event, view);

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
