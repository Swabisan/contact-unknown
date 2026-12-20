/**
 * The how-to-play panel lists the steps a round resolves in (RESOLVE_STEPS). This holds that list to
 * resolveTurn: each event belongs to the step that records it, so the events of a round show the order
 * its steps ran in. Reorder the rules and this fails until the panel follows.
 */
import { describe, expect, it } from 'vitest';
import { TUNING } from '../src/data/tuning';
import { RESOLVE_STEPS, type ResolveStep } from '../src/client/screenText';
import type { Encounter, GameEvent } from '../src/rules/types';
import { encounter, exchange } from './fixtures';

/** The step of resolveTurn that records each event, or null for one recorded outside its steps. */
const STEP_OF: Record<GameEvent['type'], ResolveStep | null> = {
  turnStarted: null,
  commitRejected: null,
  committed: null,
  redraw: null,
  revealed: null,
  disengaged: 'disengage',
  tackleBroken: 'maneuvers',
  pulled: 'maneuvers',
  rangeHeld: 'maneuvers',
  rangeChanged: 'maneuvers',
  sensorsJammed: 'sensors',
  shieldsUp: 'shields',
  outOfRange: 'weapons',
  tackled: 'weapons',
  launched: 'weapons',
  shotDown: 'weapons',
  dodged: 'weapons',
  hit: 'weapons',
  revealLevelChanged: null,
  identified: null,
  destroyed: 'hull',
  encounterOver: null,
};

/** The steps a round's events came from, in the order they came: one step's events in a row count once. */
function stepsTaken(e: Encounter): ResolveStep[] {
  const steps = e.events.map((ev) => STEP_OF[ev.type]).filter((s) => s !== null);
  return steps.filter((s, i) => s !== steps[i - 1]);
}

/** The same steps in the panel's order. */
const inPanelOrder = (steps: ResolveStep[]) => [...steps].sort((a, b) => RESOLVE_STEPS.indexOf(a) - RESOLVE_STEPS.indexOf(b));

/**
 * A round at Medium where every step but disengage has something to do: you move in, Brace, and jam
 * their Target Lock, and their Torpedo, launched last round, lands for one more than your Brace stops.
 */
function everyStepButDisengage(): Encounter {
  const e = encounter(1, { hand: ['jammer'], hp: 1 }, { hand: ['lock'] });
  e.shots = [{ from: 1, card: 'torpedo', damage: TUNING.brace.shield + 1, launched: e.turn - 1, lands: e.turn }];
  exchange(e, { cards: [0], thrust: 1, brace: true }, { cards: [0] });
  return e;
}

/** A round at Long you disengage from while they move in and Brace, which would show if disengage didn't come first. */
function disengaging(): Encounter {
  const e = encounter(0);
  exchange(e, { disengage: true }, { thrust: 1, brace: true });
  return e;
}

describe("the how-to-play panel's resolve steps", () => {
  it('come in the order resolveTurn takes them', () => {
    const rounds = [everyStepButDisengage(), disengaging()].map(stepsTaken);
    for (const steps of rounds) expect(steps, 'the steps as resolveTurn took them: put RESOLVE_STEPS (src/client/screenText.ts) in this order').toEqual(inPanelOrder(steps));
    expect(new Set(rounds.flat()), 'the rounds above should take every step on the panel between them').toEqual(new Set(RESOLVE_STEPS));
  });
});
