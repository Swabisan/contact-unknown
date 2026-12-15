/** Every gameplay moment is recorded as an event, and the log is written from them. */
import { describe, expect, it } from 'vitest';
import { CAPTAINS, type RangeIndex } from '../src/data/tuning';
import { Captain } from '../src/ai/captain';
import { logLines } from '../src/rules/describe';
import { runEncounter } from '../src/rules/driver';
import { applyCommits, applyDecisions, applyPayments, newEncounter, resolveTurn, rollBuild } from '../src/rules/encounter';
import { mulberry32 } from '../src/rules/rng';
import type { Commit, Encounter, EventType, GameEvent, Ship } from '../src/rules/types';
import { viewFor } from '../src/rules/view';

function ship(over: Partial<Ship> = {}): Ship {
  return { hullClass: 'frigate', hp: 18, maxHp: 18, energy: 6, deck: [], hand: [], discard: [], revealMod: 0, ...over };
}

function encounter(range: RangeIndex, a: Partial<Ship> = {}, b: Partial<Ship> = {}): Encounter {
  return {
    turn: 1,
    range,
    phase: 'commit',
    ships: [ship(a), ship(b)],
    pilots: ['human', 'ghost'],
    identified: [false, false],
    commits: [null, null],
    decisions: [null, null],
    lastReveal: null,
    events: [],
    result: null,
    rng: { counter: 0 },
  };
}

const commit = (c: Partial<Commit> = {}): Commit => ({ cards: [], thrust: 0, brace: false, ...c });

function exchange(e: Encounter, a: Partial<Commit>, b: Partial<Commit>) {
  applyCommits(e, [commit(a), commit(b)]);
  applyDecisions(e, ['engage', 'engage']);
  resolveTurn(e);
}

const ofType = <T extends EventType>(e: Encounter, type: T) =>
  e.events.filter((ev): ev is Extract<GameEvent, { type: T }> => ev.type === type);

describe('events', () => {
  it('a hit records damage, what shields blocked, and who was hit', () => {
    const e = encounter(1, { hand: ['railgun', 'laser'] }, { hand: ['deflector'] });
    exchange(e, { cards: [0, 1] }, { cards: [0] });
    expect(ofType(e, 'shieldsUp')).toMatchObject([{ side: 1, shield: 3 }]);
    expect(ofType(e, 'hit')).toMatchObject([
      { side: 0, target: 1, card: 'railgun', damage: 3, blocked: 3 },
      { side: 0, target: 1, card: 'laser', damage: 2, blocked: 0 },
    ]);
  });

  it('misses: out of range, shot down, dodged', () => {
    const e = encounter(0, { hand: ['autocannon'] }, {});
    exchange(e, { cards: [0] }, {});
    expect(ofType(e, 'outOfRange')).toMatchObject([{ side: 0, card: 'autocannon', range: 0 }]);
    const f = encounter(1, { hand: ['torpedo', 'railgun'] }, { hand: ['pointDefense', 'evasive'] });
    exchange(f, { cards: [0, 1] }, { cards: [0, 1] });
    expect(ofType(f, 'shotDown')).toMatchObject([{ side: 0, target: 1, card: 'torpedo' }]);
    expect(ofType(f, 'dodged')).toMatchObject([{ side: 0, target: 1, card: 'railgun' }]);
  });

  it('maneuvers and sensors: range change, Station Keep, jamming', () => {
    const e = encounter(0, {}, {});
    exchange(e, { thrust: 1 }, {});
    expect(ofType(e, 'rangeChanged')).toMatchObject([{ from: 0, to: 1 }]);
    const f = encounter(1, { hand: ['stationKeep', 'lock'] }, { hand: ['afterburner', 'jammer'] });
    exchange(f, { cards: [0, 1] }, { cards: [0, 1] });
    expect(ofType(f, 'rangeHeld')).toHaveLength(1);
    expect(ofType(f, 'sensorsJammed')).toMatchObject([{ side: 0 }]);
  });

  it('closing to Close raises the reveal level and identifies the pilot, once', () => {
    const e = encounter(1);
    exchange(e, { thrust: 1 }, {});
    expect(ofType(e, 'revealLevelChanged')).toMatchObject([
      { side: 0, from: 2, to: 3 },
      { side: 1, from: 2, to: 3 },
    ]);
    expect(ofType(e, 'identified')).toMatchObject([{ side: 0 }, { side: 1 }]);
    e.phase = 'commit';
    exchange(e, {}, {});
    expect(ofType(e, 'identified')).toHaveLength(2);
  });

  it('death by hull ends the encounter', () => {
    const e = encounter(0, { hand: ['lance'] }, { hp: 4 });
    exchange(e, { cards: [0] }, {});
    expect(ofType(e, 'destroyed')).toMatchObject([{ side: 1, cause: 'hull' }]);
    expect(e.events.at(-1)).toMatchObject({ type: 'encounterOver', result: { how: 'hull', winner: 0 } });
  });

  it('disengaging: payment, loot for the winner, and death by max HP', () => {
    const e = encounter(2, { hand: ['laser', 'decoy', 'railgun'] }, {});
    applyCommits(e, [commit(), commit()]);
    applyDecisions(e, ['disengage', 'engage']);
    applyPayments(e, [{ cards: [1] }, null]);
    expect(ofType(e, 'decided')).toMatchObject([
      { side: 0, decision: 'disengage' },
      { side: 1, decision: 'engage' },
    ]);
    expect(ofType(e, 'disengaged')).toMatchObject([{ side: 0, paid: { cards: ['decoy'], maxHp: 2 } }]);
    expect(ofType(e, 'looted')).toMatchObject([{ side: 1, from: 0, cards: ['decoy'] }]);
    expect(e.events.at(-1)).toMatchObject({ type: 'encounterOver', result: { how: 'disengage', winner: 1 } });

    const f = encounter(2, { hp: 2, maxHp: 2 }, {});
    applyCommits(f, [commit(), commit()]);
    applyDecisions(f, ['disengage', 'engage']);
    applyPayments(f, [{ cards: [] }, null]);
    expect(ofType(f, 'destroyed')).toMatchObject([{ side: 0, cause: 'maxHp' }]);
    expect(ofType(f, 'looted')).toHaveLength(0);
  });

  it('a rejected commit and each signature are recorded', () => {
    const e = encounter(0, { hand: ['lance'], energy: 2 }, { hand: ['laser', 'decoy'] });
    applyCommits(e, [commit({ cards: [0] }), commit({ cards: [0, 1] })]);
    expect(ofType(e, 'commitRejected')).toMatchObject([{ side: 0, reason: 'not enough energy' }]);
    expect(ofType(e, 'committed')).toMatchObject([
      { side: 0, signature: 0 },
      { side: 1, signature: 4 },
    ]);
  });

  it('the log is written from the events', () => {
    const e = encounter(1, { hand: ['railgun', 'laser'] }, { hand: ['deflector'] });
    exchange(e, { cards: [0, 1] }, { cards: [0], brace: true });
    expect(viewFor(e, 0).log).toEqual(logLines(e.events));
    expect(viewFor(e, 0).log.map((l) => l.text)).toEqual([
      'reveals Railgun, Pulse Laser',
      'reveals Deflector, Brace',
      'shields up: 5',
      'Railgun hits for 3 (3 blocked)',
      'Pulse Laser hits for 2 (2 blocked)',
    ]);
  });

  it('the driver hands every event to the screen exactly once, in order', async () => {
    const rng = mulberry32(7);
    const e = newEncounter([rollBuild(rng), rollBuild(rng)], rng, ['ghost', 'ghost']);
    const seen: GameEvent[] = [];
    const steps: string[] = [];
    await runEncounter(e, [new Captain(CAPTAINS.reckless, rng), new Captain(CAPTAINS.cagey, rng)], rng, {
      maxTurns: 60,
      onEvent: (step, _view, events) => {
        steps.push(step);
        seen.push(...events(0));
      },
    });
    expect(steps.at(-1)).toBe('over');
    expect(seen).toEqual(e.events);
    expect(seen.filter((ev) => ev.type === 'turnStarted')).toHaveLength(e.turn);
  });
});
