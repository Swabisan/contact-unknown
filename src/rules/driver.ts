/**
 * Runs one encounter by asking two controllers for moves (SPEC, architecture rule 2).
 * A controller can be the local player, the AI, or later a remote player; the driver
 * treats them all the same and hands each one only its own view.
 */
import { EMPTY_COMMIT, applyCommits, readyRoom, resolveTurn, startTurn } from './encounter';
import type { SeededRng } from './rng';
import { SIDES, type Commit, type Encounter, type GameEvent, type PlayerView, type Result, type Side } from './types';
import { eventsFor, viewFor } from './view';

/** An answer to the commit prompt: the commit, or a request to use the Ready Room first. */
export type CommitAnswer = Commit | { readyRoom: true };

/**
 * One prompt a turn: the commit, which may hold a disengage. A controller may answer it
 * with the Ready Room instead; it is then asked again, with its new hand in the view.
 */
export interface Controller {
  commit(view: PlayerView): Promise<CommitAnswer>;
}

const isReadyRoom = (a: CommitAnswer): a is { readyRoom: true } => 'readyRoom' in a && a.readyRoom === true;

/** Where the driver has got to in a turn. A screen paces itself by these. */
export type Step = 'turnStart' | 'committed' | 'resolved' | 'over';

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

    // A second Ready Room request in one turn counts as committing nothing.
    const commitFor = async (s: Side): Promise<Commit> => {
      const first = await controllers[s].commit(view(s));
      if (!isReadyRoom(first)) return first;
      readyRoom(e, s, rng);
      const second = await controllers[s].commit(view(s));
      return isReadyRoom(second) ? { ...EMPTY_COMMIT } : second;
    };
    const commits = await Promise.all(SIDES.map(commitFor));
    applyCommits(e, commits as [Commit, Commit]);
    await emit('committed');

    resolveTurn(e);
    await emit('resolved');
  }
  await emit('over');
  return e.result;
}
