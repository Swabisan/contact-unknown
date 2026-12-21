/** Ghosts in the rules: the build check, the callsigns, a run meeting its ghost as a person, and saving it as JSON. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { captainFor } from '../src/ai/captain';
import { fightOn } from '../src/ai/sim';
import { TEXT } from '../src/data/text';
import { CAPTAINS, GHOSTS, HULLS, PERSONAS, RUN, TUNING, type CardId } from '../src/data/tuning';
import { logLines } from '../src/rules/describe';
import { asGhost, callsigns, checkGhost, isCallsign, rollCallsign, type GhostBuild } from '../src/rules/ghost';
import { mulberry32 } from '../src/rules/rng';
import { NOTHING_BANKED, newRun, nextEncounter, tierAt, withGhost, type Run } from '../src/rules/run';
import type { Encounter, GameEvent } from '../src/rules/types';
import { viewFor } from '../src/rules/view';
import { fill } from '../src/rules/words';
import { exchange } from './fixtures';

/** A real run's first deck, stored as a ghost that reached `reached`. */
function ghostOf(seed: number, reached = 4): GhostBuild {
  const run = newRun({ best: 0, stash: 'railgun' }, seed);
  return { callsign: callsigns()[seed % callsigns().length], hullClass: run.build.hullClass, cards: run.build.cards, reached };
}

/** A run between encounters, about to fight encounter `n`. */
const runBefore = (n: number, seed = 3): Run => ({ ...newRun(NOTHING_BANKED, seed), encounter: n - 1 });

/** Make every contact that may be a ghost one, for the tests that need a ghost to come. */
function alwaysGhosts() {
  const saved = GHOSTS.share;
  beforeEach(() => void (GHOSTS.share = 1));
  afterEach(() => void (GHOSTS.share = saved));
}

describe('callsigns', () => {
  it('are a word from each list, and a roll is one of them, other than the one it replaces', () => {
    const { first, second } = TEXT.callsign;
    expect(callsigns()).toHaveLength(first.length * second.length);
    expect(new Set(callsigns()).size).toBe(callsigns().length);
    const rng = mulberry32(5);
    for (let i = 0; i < 50; i++) {
      const s = rollCallsign(rng);
      expect(isCallsign(s)).toBe(true);
      expect(rollCallsign(rng, s)).not.toBe(s);
    }
    expect(isCallsign('Free Text')).toBe(true);
    expect(isCallsign(' Free  Text')).toBe(false); // passes checkCallsign, but not as it stands
    expect(isCallsign('Free-Text')).toBe(false);
    expect(isCallsign(7)).toBe(false);
  });
});

describe('checkGhost', () => {
  it("passes a real run's deck, stash card included, and keeps only the build's four fields", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const g = ghostOf(seed, 1);
      expect(checkGhost(g), `seed ${seed}`).toEqual({ ghost: g });
    }
    const out = asGhost({ ...ghostOf(2), ip: '10.0.0.1', note: 'hello' });
    expect(Object.keys(out!).sort()).toEqual(['callsign', 'cards', 'hullClass', 'reached']);
  });

  it('refuses a build that does not fit the rules, saying why', () => {
    const g = ghostOf(4);
    const core = HULLS[g.hullClass].core;
    const without = (id: CardId) => g.cards.filter((c) => c !== id);
    const most = Math.min(GHOSTS.server.maxCards, Math.max(TUNING.deckSize, core.length) + (RUN.stash ? 1 : 0) + g.reached);
    const cases: [unknown, string][] = [
      [null, 'notAnObject'],
      [[g], 'notAnObject'],
      [{ ...g, callsign: 'Kestrel-One' }, 'callsign'],
      [{ ...g, callsign: 'W'.repeat(GHOSTS.callsignMax + 1) }, 'callsign'],
      [{ ...g, callsign: 'Shit Hawk' }, 'callsign'],
      [{ ...g, callsign: '   ' }, 'callsign'],
      [{ ...g, callsign: undefined }, 'callsign'],
      [{ ...g, hullClass: 'battleship' }, 'hullClass'],
      [{ ...g, hullClass: 'toString' }, 'hullClass'],
      [{ ...g, cards: 'laser' }, 'cards'],
      [{ ...g, cards: [...g.cards, 'nuke'] }, 'unknownCard'],
      [{ ...g, cards: [...g.cards, 3] }, 'unknownCard'],
      [{ ...g, cards: without(core[0]) }, 'core'],
      [{ ...g, cards: [...core, ...Array(most - core.length + 1).fill('laser')] }, 'deckSize'],
      [{ ...g, reached: 0 }, 'reached'],
      [{ ...g, reached: 2.5 }, 'reached'],
      [{ ...g, reached: GHOSTS.server.maxReached + 1 }, 'reached'],
      [{ ...g, reached: '4' }, 'reached'],
    ];
    for (const [raw, error] of cases) expect(checkGhost(raw), JSON.stringify(raw)).toEqual({ error });
    // As many cards as a run reaching that far can hold is fine.
    expect(checkGhost({ ...g, cards: [...core, ...Array(most - core.length).fill('laser')] })).toHaveProperty('ghost');
  });

  it('passes a callsign a player typed, its spaces tidied', () => {
    const g = ghostOf(5);
    expect(checkGhost({ ...g, callsign: ' Kestrel   One 7 ' })).toEqual({ ghost: { ...g, callsign: 'Kestrel One 7' } });
  });
});

describe('a ghost contact', () => {
  alwaysGhosts();

  it('comes from GHOSTS.from on: the stored build on the run’s hull scale, flown by a captain from the tier, and meeting it uses it up', () => {
    const g = ghostOf(6, 5);
    const { run, encounter: e, contact } = nextEncounter(withGhost(runBefore(GHOSTS.from), g));
    expect(contact.pilot).toMatchObject({ kind: 'ghost', callsign: g.callsign });
    expect(contact.build).toEqual({ hullClass: g.hullClass, cards: g.cards });
    const maxHp = Math.round(HULLS[g.hullClass].hull * RUN.contact.hullScale);
    expect(contact.hull.maxHp).toBe(maxHp);
    expect(contact.hull.hp).toBeGreaterThanOrEqual(Math.round(maxHp * RUN.contact.arriveMin));
    expect(contact.hull.hp).toBeLessThanOrEqual(Math.round(maxHp * RUN.contact.arriveMax));
    if (contact.pilot.kind !== 'ghost') throw new Error('expected a ghost');
    expect(tierAt(GHOSTS.from).personas.map((p) => PERSONAS[p].captain)).toContain(contact.pilot.captain);
    expect(captainFor(contact.pilot, mulberry32(1)).def).toBe(CAPTAINS[contact.pilot.captain]);
    expect(e.pilots[1]).toEqual(contact.pilot);
    expect(e.ships[1].hp).toBe(contact.hull.hp);
    expect(run.ghost).toBeNull();
  });

  it('never comes before GHOSTS.from, nor with GHOSTS.share at 0: the run plays as it would with none, and keeps the ghost', () => {
    const g = ghostOf(7);
    for (let n = 1; n < GHOSTS.from; n++) {
      const plain = nextEncounter(runBefore(n));
      const held = nextEncounter(withGhost(runBefore(n), g));
      expect(held.contact).toEqual(plain.contact);
      expect(held.encounter).toEqual(plain.encounter);
      expect(held.run.ghost).toEqual(g);
    }
    GHOSTS.share = 0;
    const held = nextEncounter(withGhost(runBefore(GHOSTS.from), g));
    expect(held.contact.pilot.kind).toBe('npc');
    expect(held.run.ghost).toEqual(g);
  });

  it('comes for sure with meetGhost, at any encounter and any share; with no ghost held, meetGhost changes nothing', () => {
    GHOSTS.share = 0;
    const g = ghostOf(5);
    const met = nextEncounter(withGhost(runBefore(1), g), { meetGhost: true });
    expect(met.contact.pilot).toMatchObject({ kind: 'ghost', callsign: g.callsign });
    expect(met.contact.build).toEqual({ hullClass: g.hullClass, cards: g.cards });
    expect(met.run.ghost).toBeNull();
    expect(nextEncounter(runBefore(1), { meetGhost: true })).toEqual(nextEncounter(runBefore(1)));
  });

  it('meets the share it is given, about', () => {
    GHOSTS.share = 0.33;
    let met = 0;
    for (let seed = 1; seed <= 600; seed++) if (nextEncounter(withGhost(runBefore(GHOSTS.from, seed), ghostOf(1))).contact.pilot.kind === 'ghost') met++;
    expect(met / 600).toBeGreaterThan(0.27);
    expect(met / 600).toBeLessThan(0.39);
  });

  it('a run is never handed a build checkGhost refuses', () => {
    expect(withGhost(runBefore(1), { ...ghostOf(1), cards: ['nuke' as CardId] }).ghost).toBeNull();
    expect(withGhost(runBefore(1), null).ghost).toBeNull();
  });
});

describe('Close names a ghost', () => {
  alwaysGhosts();

  /** An encounter against a ghost, closed to Close in one exchange. */
  function closed(): { e: Encounter; g: GhostBuild } {
    const g = ghostOf(8);
    const { encounter: e } = nextEncounter(withGhost(runBefore(GHOSTS.from), g));
    e.turn = 1;
    e.range = 1;
    e.ships.forEach((s) => Object.assign(s, { hand: [], energy: TUNING.energyMax }));
    exchange(e, { thrust: 1 }, {});
    return { e, g };
  }

  it('by callsign, as a person: the event, the view and the log say no more', () => {
    const { e, g } = closed();
    const seen = { kind: 'human', callsign: g.callsign };
    const identified = e.events.filter((ev): ev is Extract<GameEvent, { type: 'identified' }> => ev.type === 'identified');
    expect(identified.find((ev) => ev.side === 0)?.pilot).toEqual(seen);
    const view = viewFor(e, 0);
    expect(view.enemy.pilot).toEqual(seen);
    // The captain it flies by stays in the encounter: not in its view, nor in any event.
    expect(JSON.stringify(view)).not.toContain('captain');
    expect(JSON.stringify(e.events)).not.toContain('captain');
    expect(JSON.stringify(e.events)).not.toContain('ghost');
    const line = logLines(e.events).find((l) => l.actor === 0 && l.text.includes(g.callsign));
    expect(line?.text).toBe(fill(TEXT.log.identified, { pilot: fill(TEXT.pilot.callsign, { callsign: g.callsign }), habits: '' }));
  });

  it('not before Close', () => {
    const g = ghostOf(9);
    const { encounter: e } = nextEncounter(withGhost(runBefore(GHOSTS.from), g));
    expect(viewFor(e, 0).enemy.pilot).toBeNull();
  });
});

describe('a run holding a ghost, in one object', () => {
  alwaysGhosts();

  it('saved as JSON between encounters, plays on exactly like the original', async () => {
    for (let seed = 1; seed <= 6; seed++) {
      const run = withGhost(runBefore(GHOSTS.from, seed), ghostOf(seed));
      const saved = JSON.parse(JSON.stringify(run)) as Run;
      expect(saved).toEqual(run);
      const original = await fightOn(run, 'quorne');
      const reloaded = await fightOn(saved, 'quorne');
      expect(original.encounter.pilots[1].kind).toBe('ghost');
      expect(reloaded).toEqual(original);
    }
  });
});
