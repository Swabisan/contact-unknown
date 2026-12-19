import { describe, expect, it } from 'vitest';
import { CARDS, HULLS, PERSONAS, RANGE_NAMES, TUNING, type CardId, type RangeIndex } from '../src/data/tuning';
import { runEncounter, type Controller } from '../src/rules/driver';
import {
  NO_TACKLE,
  applyCommits,
  disengageBlock,
  newEncounter,
  redraw,
  redrawBlock,
  rollBuild,
  rollNpc,
  startTurn,
  validateCommit,
} from '../src/rules/encounter';
import { bestRange, damageAt } from '../src/rules/cards';
import { cardText } from '../src/rules/describe';
import { mulberry32 } from '../src/rules/rng';
import { maxVolley } from '../src/rules/threat';
import type { Commit, Encounter, PlayerView } from '../src/rules/types';
import { viewFor } from '../src/rules/view';
import { NPC, commit, encounter, exchange, human, nextTurn, npc, pinBands, pinMoveDodge } from './fixtures';

pinBands();
pinMoveDodge();

/** A card's damage, so the tests follow tuning.ts. */
const dmg = (id: CardId) => CARDS[id].damage!;

describe('builds', () => {
  it('rolls a full deck with the hull core and no more than the copy limit', () => {
    const rng = mulberry32(1);
    for (let n = 0; n < 60; n++) {
      const b = rollBuild(rng);
      expect(b.cards).toHaveLength(TUNING.deckSize);
      for (const id of HULLS[b.hullClass].core) expect(b.cards).toContain(id);
      const counts = new Map<CardId, number>();
      for (const id of b.cards) counts.set(id, (counts.get(id) ?? 0) + 1);
      for (const c of counts.values()) expect(c).toBeLessThanOrEqual(TUNING.maxCopies);
    }
  });

  it('an NPC flies the hull class and persona it is given, and picks any one of each that is not', () => {
    const rng = mulberry32(3);
    const set = rollNpc(rng, { hullClass: 'monitor', persona: 'quorne' });
    expect(set.build.hullClass).toBe('monitor');
    expect(set.pilot).toEqual({ kind: 'npc', persona: 'quorne' });
    const seen = new Set<string>();
    for (let n = 0; n < 200; n++) {
      const c = rollNpc(rng);
      seen.add(`${c.build.hullClass} ${c.pilot.persona}`);
    }
    expect(seen.size).toBe(Object.keys(HULLS).length * Object.keys(PERSONAS).length);
  });

  it('a ship starts at its class hull, or at the hull its side brings, and its view shows where it started, as the enemy’s does once its sensors show their hull', () => {
    const rng = mulberry32(4);
    const corvette = rollBuild(rng, 'corvette');
    const e = newEncounter([{ ...human(corvette), hull: { hp: 20, maxHp: 36 } }, npc(rollBuild(rng, 'monitor'))], rng);
    expect(e.ships[0]).toMatchObject({ hp: 20, maxHp: 36, startHp: 20 });
    const full = HULLS.monitor.hull;
    expect(e.ships[1]).toMatchObject({ hp: full, maxHp: full, startHp: full });
    e.ships[0].hp = 15; // hit during the fight
    expect(viewFor(e, 0).me).toMatchObject({ hp: 15, maxHp: 36, startHp: 20 });
    e.range = 0;
    expect(viewFor(e, 1).enemy).toMatchObject({ hp: null, maxHp: null, startHp: null });
    e.range = 2;
    expect(viewFor(e, 1).enemy).toMatchObject({ hp: 15, maxHp: 36, startHp: 20 });
  });
});

describe('turn start', () => {
  it('draws to hand size, gains energy, caps it, and starts at Long', () => {
    const rng = mulberry32(2);
    const e = newEncounter([human(rollBuild(rng)), npc(rollBuild(rng))], rng);
    startTurn(e, rng);
    expect(e.range).toBe(0);
    expect(e.ships[0].hand).toHaveLength(TUNING.handSize);
    expect(e.ships[0].energy).toBe(TUNING.energyPerTurn);
    e.ships[0].energy = TUNING.energyMax - 1;
    startTurn(e, rng);
    expect(e.ships[0].energy).toBe(TUNING.energyMax);
  });

  it('reshuffles the discard pile when the deck runs out', () => {
    const e = encounter(0, { deck: ['laser'], discard: ['railgun', 'torpedo', 'scan', 'jammer'] });
    startTurn(e, mulberry32(3));
    expect(e.ships[0].hand).toHaveLength(5);
    expect(e.ships[0].discard).toHaveLength(0);
  });
});

describe('card ids', () => {
  it('a card keeps its id while it stays in hand; every card drawn takes a new one', () => {
    const e = encounter(0, { hand: ['laser', 'scan', 'railgun'], deck: ['torpedo', 'swarm', 'web', 'jammer'] });
    const ship = e.ships[0];
    expect(ship.handIds).toEqual([0, 1, 2]);
    exchange(e, { cards: [1] }, {}); // the Scan goes; the Laser and the Railgun stay
    expect(ship.handIds).toEqual([0, 2]);
    expect(ship.hand).toEqual(['laser', 'railgun']);
    startTurn(e, mulberry32(1));
    expect(ship.handIds).toEqual([0, 2, 3, 4, 5]);
    expect(viewFor(e, 0).me.handIds).toEqual([0, 2, 3, 4, 5]);
  });

  it('a redraw gives the whole new hand new ids', () => {
    const e = encounter(0, { hand: ['laser', 'laser'], deck: ['torpedo', 'swarm', 'web'], energy: TUNING.redraw.cost });
    redraw(e, 0, mulberry32(1));
    expect(e.ships[0].handIds).toEqual([2, 3, 4]);
    expect(e.ships[0].drawn).toBe(5);
  });
});

describe('commit', () => {
  it('spends energy on cards, Thrust and Brace', () => {
    const e = encounter(0, { hand: ['laser', 'scan'], energy: 4 });
    applyCommits(e, [commit({ cards: [0, 1], thrust: 1, brace: true }), commit()]);
    expect(e.ships[0].energy).toBe(0); // 1 + 1 + 1 + 1
  });

  it('treats an unaffordable commit as committing nothing', () => {
    const e = encounter(0, { hand: ['lance'], energy: CARDS.lance.cost - 1 });
    applyCommits(e, [commit({ cards: [0] }), commit()]);
    expect(e.commits[0]?.cards).toEqual([]);
    expect(e.ships[0].energy).toBe(CARDS.lance.cost - 1);
  });

  it('keeps the commit hidden until it is revealed', () => {
    const e = encounter(0, {}, { hand: ['railgun'] }); // Long: their deck list and hand are hidden too
    applyCommits(e, [commit(), commit({ cards: [0] })]);
    expect(JSON.stringify(viewFor(e, 0))).not.toContain('railgun');
  });
});

describe('resolution order: maneuvers, sensors, shields, weapons', () => {
  it('moves before weapons fire, so pulling back dodges a close-range gun', () => {
    const e = encounter(2, { hand: ['laser'] }, { hand: ['reverse'] });
    exchange(e, { cards: [0] }, { cards: [0] });
    expect(e.range).toBe(0);
    expect(e.ships[1].hp).toBe(18);
  });

  it('sums both ships’ thrust and clamps to the range bands', () => {
    const e = encounter(0, {}, {});
    exchange(e, { thrust: 1 }, { thrust: 1 });
    expect(e.range).toBe(2);
    const f = encounter(1, { hand: ['afterburner'] }, {});
    exchange(f, { cards: [0] }, {});
    expect(f.range).toBe(2);
  });

  it('Station Keep stops all range changes', () => {
    const e = encounter(1, { hand: ['stationKeep'] }, { hand: ['afterburner'] });
    exchange(e, { cards: [0] }, { cards: [0] });
    expect(e.range).toBe(1);
  });

  it('shields absorb before hull, and brace adds a small shield', () => {
    const e = encounter(2, { hand: ['lance', 'laser'] }, { hand: ['deflector'] });
    exchange(e, { cards: [0, 1] }, { cards: [0], brace: true });
    expect(e.ships[1].hp).toBe(18 - (dmg('lance') + dmg('laser') - CARDS.deflector.shield! - TUNING.brace.shield));
  });

  it('target lock adds damage, and a jammer cancels it', () => {
    const e = encounter(2, { hand: ['laser', 'lock'] }, {});
    exchange(e, { cards: [0, 1] }, {});
    expect(e.ships[1].hp).toBe(18 - dmg('laser') - CARDS.lock.lock!);
    const f = encounter(2, { hand: ['laser', 'lock'] }, { hand: ['jammer'] });
    exchange(f, { cards: [0, 1] }, { cards: [0] });
    expect(f.ships[1].hp).toBe(18 - dmg('laser'));
  });

  it('weapons on both sides fire at once, so both can die', () => {
    const e = encounter(2, { hand: ['lance'], hp: dmg('lance') }, { hand: ['lance'], hp: dmg('lance') });
    exchange(e, { cards: [0] }, { cards: [0] });
    expect(e.result).toMatchObject({ how: 'hull', winner: null, destroyed: [true, true] });
  });

  it('a hull at 0 ends the encounter with the other ship as the winner', () => {
    const e = encounter(2, { hand: ['lance'] }, { hp: dmg('lance') });
    exchange(e, { cards: [0] }, {});
    expect(e.result).toMatchObject({ how: 'hull', winner: 0, destroyed: [false, true] });
    expect(e.phase).toBe('over');
  });

  it('played cards go to the discard pile and the rest stay in hand', () => {
    const e = encounter(0, { hand: ['laser', 'railgun', 'scan'] }, {});
    exchange(e, { cards: [0, 2] }, {});
    expect(e.ships[0].hand).toEqual(['railgun']);
    expect(e.ships[0].discard.sort()).toEqual(['laser', 'scan']);
  });
});

describe('weapon bands', () => {
  const W = TUNING.weapons;
  const launched = (e: Encounter) =>
    e.events.flatMap((ev) => (ev.type === 'launched' ? [{ card: ev.card, damage: ev.damage }] : []));

  it('with one band per kind, each kind fires only at its own range, at full damage', () => {
    for (const r of [0, 1, 2] as RangeIndex[]) {
      const e = encounter(r, { hand: ['torpedo', 'railgun', 'laser'] }, {});
      exchange(e, { cards: [0, 1, 2] }, {});
      const card = (['torpedo', 'railgun', 'laser'] as const)[r];
      expect(launched(e)).toEqual([{ card, damage: dmg(card) }]);
      expect(e.events.filter((ev) => ev.type === 'outOfRange')).toHaveLength(2);
    }
  });

  it("a kind's band factor scales its damage, rounded and at least 1; 0 means it can't fire there", () => {
    W.missile.bands = [1, 0.5, 0];
    const e = encounter(1, { hand: ['torpedo', 'swarm'] }, {});
    exchange(e, { cards: [0, 1] }, {});
    const half = (id: CardId) => Math.max(1, Math.round(dmg(id) * 0.5));
    expect(launched(e)).toEqual([
      { card: 'torpedo', damage: half('torpedo') },
      { card: 'swarm', damage: half('swarm') },
    ]);
    expect(damageAt(CARDS.torpedo, 1)).toBe(half('torpedo'));
    expect(e.shots.map((s) => s.lands)).toEqual([1 + W.missile.flight[1], 1 + W.missile.flight[1]]); // the flight from Medium, where they fired

    const f = encounter(2, { hand: ['torpedo'] }, {});
    exchange(f, { cards: [0] }, {});
    expect(launched(f)).toEqual([]);
    expect(f.events).toContainEqual(expect.objectContaining({ type: 'outOfRange', card: 'torpedo', range: 2 }));
    expect(f.ships[0].energy).toBe(6 - CARDS.torpedo.cost); // the energy is spent all the same

    W.missile.bands = [1, 0.01, 0];
    expect(damageAt(CARDS.swarm, 1)).toBe(1);
  });

  it('Target Lock adds after the band scaling', () => {
    W.kinetic.bands = [0.5, 1, 0];
    const e = encounter(0, { hand: ['railgun', 'lock'] }, {});
    exchange(e, { cards: [0, 1] }, {});
    expect(launched(e)).toEqual([{ card: 'railgun', damage: Math.round(dmg('railgun') * 0.5) + CARDS.lock.lock! }]);
  });

  it('the threat counts damage at the current band; atOnce counts only shots that land the turn they fire there', () => {
    W.kinetic.bands = [0, 1, 1];
    W.energy.bands = [0, 0.5, 1];
    const hand: CardId[] = ['railgun', 'lance'];
    expect(maxVolley(hand, 1, 9)).toBe(dmg('railgun') + damageAt(CARDS.lance, 1));
    expect(maxVolley(hand, 1, 9, true)).toBe(damageAt(CARDS.lance, 1));
    expect(maxVolley(hand, 2, 9, true)).toBe(dmg('railgun') + dmg('lance')); // kinetic lands at once from Close
    expect(maxVolley(hand, 0, 9)).toBe(0);
  });
});

describe('weapon timing', () => {
  const W = TUNING.weapons;

  it('a missile lands two turns after launch, wherever the ships are by then', () => {
    const e = encounter(0, { hand: ['torpedo'] }, {});
    exchange(e, { cards: [0] }, {});
    expect(e.shots).toEqual([{ from: 0, card: 'torpedo', damage: dmg('torpedo'), launched: 1, lands: 1 + W.missile.flight[0] }]);
    expect(e.ships[1].hp).toBe(18);
    nextTurn(e);
    exchange(e, { thrust: 1 }, { thrust: 1 }); // range Long → Close
    expect(e.ships[1].hp).toBe(18);
    nextTurn(e);
    exchange(e, {}, {});
    expect(e.ships[1].hp).toBe(18 - dmg('torpedo'));
    expect(e.shots).toEqual([]);
  });

  it('a kinetic shot lands the next turn; an energy shot lands at once', () => {
    const e = encounter(1, { hand: ['railgun'] }, {});
    exchange(e, { cards: [0] }, {});
    expect(e.ships[1].hp).toBe(18);
    nextTurn(e);
    exchange(e, {}, {});
    expect(e.ships[1].hp).toBe(18 - dmg('railgun'));
    const f = encounter(2, { hand: ['laser'] }, {});
    exchange(f, { cards: [0] }, {});
    expect(f.ships[1].hp).toBe(18 - dmg('laser'));
    expect(f.shots).toEqual([]);
  });

  it('shots fired on the way in land together', () => {
    // Maneuvers resolve before weapons, so each shot fires at the band the shooter closes to that turn.
    // The target holds still: a move of its own would dodge the railgun.
    const e = encounter(0, { hand: ['torpedo', 'railgun', 'laser'], energy: 9 }, { hp: 30, maxHp: 30 });
    exchange(e, { cards: [0] }, {}); // torpedo at Long: lands turn 3
    nextTurn(e);
    exchange(e, { cards: [0], thrust: 1 }, {}); // to Medium, railgun: lands turn 3
    nextTurn(e);
    exchange(e, { cards: [0], thrust: 1 }, {}); // to Close, laser: lands at once
    const hits = e.events.filter((ev) => ev.type === 'hit');
    expect(hits.map((h) => [h.turn, h.type === 'hit' && h.card])).toEqual([
      [3, 'torpedo'],
      [3, 'railgun'],
      [3, 'laser'],
    ]);
    expect(e.ships[1].hp).toBe(30 - dmg('torpedo') - dmg('railgun') - dmg('laser'));
  });

  it('a kinetic shot flies by distance: two turns from Long, one from Medium, at once from Close', () => {
    expect(W.kinetic.flight).toEqual([2, 1, 0]);
    W.kinetic.bands = [1, 1, 1];
    for (const r of [0, 1, 2] as RangeIndex[]) {
      const e = encounter(r, { hand: ['railgun'] }, {});
      exchange(e, { cards: [0] }, {});
      expect(e.events).toContainEqual(expect.objectContaining({ type: 'launched', card: 'railgun', lands: 1 + W.kinetic.flight[r] }));
      expect(e.ships[1].hp).toBe(r === 2 ? 18 - dmg('railgun') : 18);
    }
  });

  it('a kinetic shot fired at Close can be dodged the turn it fires only by Evasive Roll, as a guess', () => {
    W.kinetic.bands = [1, 1, 1];
    const fire = (them: Partial<Commit>, hand: CardId[] = []) => {
      const e = encounter(2, { hand: ['railgun'] }, { hand });
      exchange(e, { cards: [0] }, them);
      return e;
    };
    const rolled = fire({ cards: [0] }, ['evasive']);
    expect(rolled.range).toBe(2);
    expect(rolled.ships[1].hp).toBe(18);
    expect(rolled.events).toContainEqual(expect.objectContaining({ type: 'dodged', card: 'railgun', by: 'card' }));
    // A Thrust out that the shooter's Thrust in cancels: the range stays at Close, so the move dodges nothing.
    const chased = encounter(2, { hand: ['railgun'] }, {});
    exchange(chased, { cards: [0], thrust: 1 }, { thrust: -1 });
    expect(chased.range).toBe(2);
    expect(chased.ships[1].hp).toBe(18 - dmg('railgun'));
    expect(chased.events.some((ev) => ev.type === 'dodged')).toBe(false);
    // A Thrust in at Close goes nowhere, so it dodges nothing.
    expect(fire({ thrust: 1 }).ships[1].hp).toBe(18 - dmg('railgun'));
    // Moving out of Close puts the shot at Medium: it flies a turn instead, and lands unless the target moves again.
    const out = fire({ thrust: -1 });
    expect(out.range).toBe(1);
    expect(out.ships[1].hp).toBe(18);
    expect(out.shots).toMatchObject([{ card: 'railgun', lands: 2 }]);
  });

  it('two kinetic shots fired at Close, a shooter keeping pace: Evasive Roll dodges one, the cancelled move neither', () => {
    W.kinetic.bands = [1, 1, 1];
    const e = encounter(2, { hand: ['railgun', 'autocannon'], energy: 9 }, { hand: ['evasive'] });
    exchange(e, { cards: [0, 1], thrust: 1 }, { cards: [0], thrust: -1 }); // their Thrust in holds the range at Close
    expect(e.ships[1].hp).toBe(18 - dmg('autocannon'));
    expect(e.events.filter((ev) => ev.type === 'dodged')).toMatchObject([{ card: 'railgun', by: 'card' }]);
  });

  it('Target Lock is counted at launch', () => {
    const e = encounter(1, { hand: ['railgun', 'lock'] }, {});
    exchange(e, { cards: [0, 1] }, {});
    expect(e.shots[0].damage).toBe(dmg('railgun') + CARDS.lock.lock!);
  });

  it('Point Defense destroys the hardest missile landing that turn, and nothing else', () => {
    expect(CARDS.pointDefense.intercept).toBe(1);
    const e = encounter(0, { hand: ['torpedo', 'swarm'] }, { hand: ['pointDefense', 'pointDefense'], hp: 30, maxHp: 30 });
    exchange(e, { cards: [0, 1] }, { cards: [0] }); // too early: the missiles land on turn 3
    nextTurn(e);
    exchange(e, {}, {});
    nextTurn(e);
    exchange(e, {}, { cards: [0] });
    expect(e.ships[1].hp).toBe(30 - dmg('swarm')); // the Torpedo is destroyed, the Swarm Missile lands
    expect(e.events.filter((ev) => ev.type === 'shotDown')).toMatchObject([{ card: 'torpedo' }]);
    const f = encounter(1, { hand: ['railgun'] }, { hand: ['pointDefense'] });
    exchange(f, { cards: [0] }, {});
    nextTurn(f);
    exchange(f, {}, { cards: [0] });
    expect(f.ships[1].hp).toBe(18 - dmg('railgun')); // a kinetic shot gets through
  });

  it('Evasive Roll dodges the hardest kinetic shot landing that turn, not energy', () => {
    expect(CARDS.evasive.dodge).toBe(1);
    const e = encounter(1, { hand: ['railgun', 'autocannon'], energy: 9 }, { hand: ['evasive'] });
    exchange(e, { cards: [0, 1] }, {});
    nextTurn(e);
    exchange(e, {}, { cards: [0] });
    expect(e.ships[1].hp).toBe(18 - Math.min(dmg('railgun'), dmg('autocannon'))); // the harder one was dodged
    const f = encounter(2, { hand: ['laser'] }, { hand: ['evasive'] });
    exchange(f, { cards: [0] }, { cards: [0] });
    expect(f.ships[1].hp).toBe(18 - dmg('laser'));
  });

  it('shows the shots in flight to both ships: damage and turns to impact', () => {
    const e = encounter(0, { hand: ['torpedo'] }, {});
    exchange(e, { cards: [0] }, {});
    expect(viewFor(e, 1).incoming).toEqual([{ card: 'torpedo', damage: dmg('torpedo'), landsIn: 2 }]);
    expect(viewFor(e, 0).outgoing).toEqual([{ card: 'torpedo', damage: dmg('torpedo'), landsIn: 2 }]);
    expect(viewFor(e, 0).incoming).toEqual([]);
    nextTurn(e);
    expect(viewFor(e, 1).incoming[0].landsIn).toBe(1);
  });

  it('disengaging leaves the shots in flight behind', () => {
    const e = encounter(0, { hand: ['torpedo'] }, {});
    exchange(e, { cards: [0] }, {});
    nextTurn(e);
    exchange(e, {}, { disengage: true });
    expect(e.result).toMatchObject({ how: 'disengage', winner: 0 });
    expect(e.shots).toEqual([]);
    expect(e.events.find((ev) => ev.type === 'disengaged')).toMatchObject({ side: 1, escaped: 1 });
  });
});

describe('moving dodges kinetic shots (TUNING.moveDodge)', () => {
  /** Shots from ship 0 that land on ship 1 when this turn resolves, at their cards' full damage, in this order. */
  const landing = (e: Encounter, ...cards: CardId[]) => {
    for (const card of cards) e.shots.push({ from: 0, card, damage: dmg(card), launched: 0, lands: e.turn });
    return e;
  };
  const dodges = (e: Encounter) => e.events.flatMap((ev) => (ev.type === 'dodged' ? [[ev.card, ev.by]] : []));
  const hp = (e: Encounter) => e.ships[1].hp;
  /** The kinetic shots that hit a ship whose move would have dodged them, had Tackle not held it. */
  const pinnedHits = (e: Encounter) => e.events.flatMap((ev) => (ev.type === 'hit' && ev.pinned ? [ev.card] : []));
  const WEB = { ...NO_TACKLE, web: 2 };
  const TRACTOR = { ...NO_TACKLE, tractor: 1 };
  const SCRAMBLER = { ...NO_TACKLE, scramble: true };

  it('a ship whose own commit moves it dodges the hardest kinetic shot landing that turn', () => {
    expect(dmg('railgun')).toBeGreaterThan(dmg('autocannon'));
    const moves: [CardId[], Partial<Commit>][] = [
      [[], { thrust: 1 }],
      [[], { thrust: -1 }],
      [['afterburner'], { cards: [0] }],
      [['reverse'], { cards: [0] }],
    ];
    for (const [hand, move] of moves) {
      const e = landing(encounter(1, {}, { hand }), 'autocannon', 'railgun');
      exchange(e, {}, move);
      expect(hp(e)).toBe(18 - dmg('autocannon'));
      expect(dodges(e)).toEqual([['railgun', 'move']]);
    }
  });

  it('a ship that holds still is hit: Brace and Station Keep are not moves', () => {
    const still: [CardId[], Partial<Commit>][] = [
      [[], {}],
      [[], { brace: true }],
      [['stationKeep'], { cards: [0] }],
    ];
    for (const [hand, c] of still) {
      const e = landing(encounter(1, {}, { hand }), 'railgun');
      exchange(e, {}, c);
      expect(dodges(e)).toEqual([]);
      expect(e.events).toContainEqual(expect.objectContaining({ type: 'hit', target: 1, card: 'railgun' }));
    }
  });

  it('moving never dodges missiles or energy shots', () => {
    const e = landing(encounter(0), 'torpedo', 'swarm');
    exchange(e, {}, { thrust: 1 }); // a Thrust in from Long: a real move
    expect(hp(e)).toBe(18 - dmg('torpedo') - dmg('swarm'));
    const f = encounter(2, { hand: ['laser'] }, {});
    exchange(f, { cards: [0], thrust: 1 }, { thrust: -1 }); // a Thrust out from Close that the shooter cancels: the laser still fires there
    expect(f.range).toBe(2);
    expect(hp(f)).toBe(18 - dmg('laser'));
    expect([...dodges(e), ...dodges(f)]).toEqual([]);
  });

  it('a Tractor pull is not a move', () => {
    const e = landing(encounter(1, {}, { tackle: { ...NO_TACKLE, tractor: 1 } }), 'railgun');
    exchange(e, {}, {});
    expect(e.range).toBe(2);
    expect(hp(e)).toBe(18 - dmg('railgun'));
    expect(dodges(e)).toEqual([]);
    expect(pinnedHits(e)).toEqual([]); // the pull is not a move Tackle kept from dodging, either
  });

  it('a move must point somewhere the ship can go from where the turn started: in at Close, out at Long, or moves that cancel each other dodge nothing', () => {
    const inAtClose = landing(encounter(2), 'railgun');
    exchange(inAtClose, {}, { thrust: 1 });
    const outAtLong = landing(encounter(0), 'railgun');
    exchange(outAtLong, {}, { thrust: -1 });
    const afterburnerAtClose = landing(encounter(2, {}, { hand: ['afterburner'] }), 'railgun');
    exchange(afterburnerAtClose, {}, { cards: [0] });
    const both = landing(encounter(1, {}, { hand: ['afterburner', 'reverse'], energy: 9 }), 'railgun');
    exchange(both, {}, { cards: [0, 1] });
    for (const e of [inAtClose, outAtLong, afterburnerAtClose, both]) {
      expect(hp(e)).toBe(18 - dmg('railgun'));
      expect(dodges(e)).toEqual([]);
    }
    const outAtClose = landing(encounter(2), 'railgun');
    exchange(outAtClose, {}, { thrust: -1 });
    const inAtLong = landing(encounter(0), 'railgun');
    exchange(inAtLong, {}, { thrust: 1 });
    const pastTheEdge = landing(encounter(1, {}, { hand: ['afterburner'] }), 'railgun'); // +2 from Medium stops at Close: it still moved
    exchange(pastTheEdge, {}, { cards: [0] });
    for (const e of [outAtClose, inAtLong, pastTheEdge]) expect(dodges(e)).toEqual([['railgun', 'move']]);
  });

  it('a move dodges nothing when the enemy’s move cancels it or Station Keep holds the range: the range must change', () => {
    const cancelled = landing(encounter(1), 'railgun');
    exchange(cancelled, { thrust: 1 }, { thrust: -1 });
    const held = landing(encounter(1, { hand: ['stationKeep'] }), 'railgun');
    exchange(held, { cards: [0] }, { thrust: -1 });
    const heldAtClose = landing(encounter(2), 'railgun');
    exchange(heldAtClose, { thrust: 1 }, { thrust: -1 });
    expect([cancelled.range, held.range, heldAtClose.range]).toEqual([1, 1, 2]);
    for (const e of [cancelled, held, heldAtClose]) {
      expect(hp(e)).toBe(18 - dmg('railgun'));
      expect(dodges(e)).toEqual([]);
    }
  });

  it('adds to Evasive Roll: the card dodges the hardest, the move the next', () => {
    const e = landing(encounter(1, {}, { hand: ['evasive'] }), 'autocannon', 'railgun', 'autocannon');
    exchange(e, {}, { cards: [0], thrust: 1 });
    expect(hp(e)).toBe(18 - dmg('autocannon'));
    expect(dodges(e)).toEqual([
      ['autocannon', 'move'],
      ['railgun', 'card'],
    ]); // in the order they land
  });

  it('the count is how many a move dodges, the hardest first', () => {
    TUNING.moveDodge = 2;
    const e = landing(encounter(1), 'autocannon', 'railgun', 'railgun');
    exchange(e, {}, { thrust: 1 });
    expect(hp(e)).toBe(18 - dmg('autocannon'));
    expect(dodges(e)).toEqual([
      ['railgun', 'move'],
      ['railgun', 'move'],
    ]);
  });

  it('a Scrambled ship cannot dodge by moving, unless a Jammer breaks the Scrambler', () => {
    const scrambled = { tackle: { ...NO_TACKLE, scramble: true } };
    const e = landing(encounter(1, {}, scrambled), 'railgun');
    exchange(e, {}, { thrust: 1 });
    expect(e.events).toContainEqual(expect.objectContaining({ type: 'commitRejected', side: 1 }));
    expect(hp(e)).toBe(18 - dmg('railgun'));
    const f = landing(encounter(1, {}, { ...scrambled, hand: ['jammer'] }), 'railgun');
    exchange(f, {}, { cards: [0], thrust: 1 });
    expect(hp(f)).toBe(18);
    expect(dodges(f)).toEqual([['railgun', 'move']]);
  });

  it('with the count at 0, nothing changes: a move dodges nothing, and Evasive Roll dodges as many as before', () => {
    TUNING.moveDodge = 0;
    const e = landing(encounter(1), 'railgun');
    exchange(e, {}, { thrust: 1 });
    expect(hp(e)).toBe(18 - dmg('railgun'));
    const f = landing(encounter(1, {}, { hand: ['evasive'] }), 'railgun', 'autocannon');
    exchange(f, {}, { cards: [0], thrust: 1 });
    expect(hp(f)).toBe(18 - dmg('autocannon'));
    expect([...dodges(e), ...dodges(f)]).toEqual([['railgun', 'card']]);
    const g = landing(encounter(1, {}, { tackle: WEB }), 'railgun');
    exchange(g, {}, { thrust: 1 });
    expect(pinnedHits(g)).toEqual([]); // no dodge for the Web to stop
  });

  it('a Webbed or Tractored ship that moves is hit: Tackle pins it', () => {
    const moves: [CardId[], Partial<Commit>][] = [
      [[], { thrust: 1 }],
      [[], { thrust: -1 }],
      [['afterburner'], { cards: [0] }],
      [['reverse'], { cards: [0] }],
    ];
    for (const tackle of [WEB, TRACTOR]) {
      for (const [hand, move] of moves) {
        const e = landing(encounter(1, {}, { hand: [...hand], tackle }), 'autocannon', 'railgun');
        exchange(e, {}, move);
        expect(e.events.some((ev) => ev.type === 'commitRejected')).toBe(false);
        expect(hp(e)).toBe(18 - dmg('autocannon') - dmg('railgun'));
        expect(dodges(e)).toEqual([]);
        expect(pinnedHits(e)).toEqual(['railgun']); // the one the move would have dodged
      }
    }
  });

  it('Evasive Roll still dodges under a Web or a Tractor; only the move’s dodge is lost', () => {
    for (const tackle of [WEB, TRACTOR]) {
      const still = landing(encounter(1, {}, { hand: ['evasive'], tackle }), 'railgun');
      exchange(still, {}, { cards: [0] });
      expect(hp(still)).toBe(18);
      expect(dodges(still)).toEqual([['railgun', 'card']]);
      const moving = landing(encounter(1, {}, { hand: ['evasive'], tackle }), 'autocannon', 'railgun');
      exchange(moving, {}, { cards: [0], thrust: 1 });
      expect(hp(moving)).toBe(18 - dmg('autocannon'));
      expect(dodges(moving)).toEqual([['railgun', 'card']]);
      expect(pinnedHits(moving)).toEqual(['autocannon']);
    }
  });

  it('a ship that breaks its Tackle with a Jammer dodges by moving again', () => {
    for (const tackle of [WEB, TRACTOR, SCRAMBLER]) {
      const e = landing(encounter(1, {}, { hand: ['jammer'], tackle }), 'railgun');
      exchange(e, {}, { cards: [0], thrust: -1 });
      expect(hp(e)).toBe(18);
      expect(dodges(e)).toEqual([['railgun', 'move']]);
      expect(pinnedHits(e)).toEqual([]);
    }
  });

  it('a hit is pinned only when the move would have dodged it: not a ship holding still, nor a move that goes nowhere', () => {
    const still = landing(encounter(1, {}, { tackle: WEB }), 'railgun');
    exchange(still, {}, { brace: true });
    const nowhere = landing(encounter(2, {}, { tackle: WEB }), 'railgun');
    exchange(nowhere, {}, { thrust: 1 });
    for (const e of [still, nowhere]) {
      expect(e.events).toContainEqual(expect.objectContaining({ type: 'hit', target: 1, card: 'railgun' }));
      expect(pinnedHits(e)).toEqual([]);
    }
  });

  it('Web plus Railgun at Medium: the Web holds the target the turn the Railgun lands, and no longer', () => {
    const e = encounter(1, { hand: ['web', 'railgun'], energy: 9 });
    exchange(e, { cards: [0, 1] }, {});
    nextTurn(e);
    exchange(e, {}, { thrust: 1 }); // the target runs in, and the Web holds it: the Railgun hits
    expect(e.range).toBe(2);
    expect(pinnedHits(e)).toEqual(['railgun']);
    expect(hp(e)).toBe(18 - dmg('railgun'));
    nextTurn(e);
    landing(e, 'railgun');
    exchange(e, {}, { thrust: -1 }); // a turn later the Web is gone, and moving dodges again
    expect(dodges(e)).toEqual([['railgun', 'move']]);
    expect(hp(e)).toBe(18 - dmg('railgun'));
  });

  it('a hit is pinned when Tackle kept the move from dodging (a Tractor pull too), not when the shooter kept pace', () => {
    TUNING.weapons.kinetic.bands = [1, 1, 1];
    // At Close, a Webbed ship's Thrust out that the shooter's Thrust in cancels: the chase lands the Railgun, not the Web.
    const chased = encounter(2, { hand: ['railgun'], energy: 9 }, { tackle: WEB, energy: 9 });
    exchange(chased, { cards: [0], thrust: 1 }, { thrust: -1 });
    // A Tractored ship's Thrust out that the pull cancels: the Tractor lands it.
    const pulled = encounter(2, { hand: ['railgun'] }, { tackle: TRACTOR });
    exchange(pulled, { cards: [0] }, { thrust: -1 });
    for (const e of [chased, pulled]) {
      expect(e.events.some((ev) => ev.type === 'commitRejected')).toBe(false);
      expect(e.range).toBe(2);
      expect(hp(e)).toBe(18 - dmg('railgun'));
    }
    expect(pinnedHits(chased)).toEqual([]);
    expect(pinnedHits(pulled)).toEqual(['railgun']);
  });
});

describe('tackle', () => {
  it('fires only at TUNING.tackle.ranges, and its effect holds the next turn only', () => {
    expect(TUNING.tackle.ranges).toEqual([1, 2]);
    const e = encounter(0, { hand: ['web'] }, {});
    exchange(e, { cards: [0] }, {});
    expect(e.ships[1].tackle).toEqual(NO_TACKLE);
    const f = encounter(1, { hand: ['web'] }, {});
    exchange(f, { cards: [0] }, {});
    expect(f.ships[1].tackle).toEqual({ ...NO_TACKLE, web: CARDS.web.web });
    nextTurn(f);
    exchange(f, {}, {});
    expect(f.ships[1].tackle).toEqual(NO_TACKLE);
  });

  it('Web makes the enemy’s Thrust cost more', () => {
    const e = encounter(1, { hand: ['web'] }, { energy: 1 });
    exchange(e, { cards: [0] }, {});
    nextTurn(e);
    applyCommits(e, [commit(), commit({ thrust: -1 })]);
    expect(e.events.at(-2)).toMatchObject({ type: 'commitRejected', side: 1, reason: 'energy' });
  });

  it('Tractor pulls the enemy closer, unless Station Keep holds the range', () => {
    const e = encounter(1, { hand: ['tractor'] }, {});
    exchange(e, { cards: [0] }, {});
    expect(e.range).toBe(1);
    nextTurn(e);
    exchange(e, {}, {});
    expect(e.range).toBe(2);
    const f = encounter(0, { hand: ['tractor'] }, { hand: ['stationKeep'] });
    f.range = 1;
    exchange(f, { cards: [0] }, {});
    nextTurn(f);
    exchange(f, {}, { cards: [0] });
    expect(f.range).toBe(1);
  });

  it('Scrambler stops the enemy’s Thrust, maneuvers and disengage', () => {
    const e = encounter(1, { hand: ['scrambler'] }, { hand: ['afterburner'] });
    exchange(e, { cards: [0] }, {});
    expect(viewFor(e, 1).disengage.blocked).toBe('scrambled');
    for (const c of [{ thrust: 1 as const }, { cards: [0] }, { disengage: true }]) {
      expect(validateCommit(e.ships[1], commit(c), disengageBlock(e, 1))).toMatch(/^scrambled/);
    }
  });

  it('cannot stop a disengage the turn it lands', () => {
    const e = encounter(1, { hand: ['scrambler'] }, {});
    exchange(e, { cards: [0] }, { disengage: true });
    expect(e.result).toMatchObject({ how: 'disengage', winner: 0 });
  });

  it('a Jammer breaks the Tackle on its own ship for that turn', () => {
    const e = encounter(1, { hand: ['scrambler'] }, { hand: ['jammer'], energy: 2 });
    exchange(e, { cards: [0] }, {});
    nextTurn(e);
    exchange(e, {}, { cards: [0], thrust: 1 });
    expect(e.range).toBe(2);
    expect(e.events.some((ev) => ev.type === 'tackleBroken' && ev.side === 1)).toBe(true);
    const f = encounter(1, { hand: ['web'] }, { hand: ['jammer'], energy: 2 });
    exchange(f, { cards: [0] }, {});
    nextTurn(f);
    applyCommits(f, [commit(), commit({ cards: [0], thrust: 1 })]); // Jammer 1 + Thrust 1: the Web is broken
    expect(f.ships[1].energy).toBe(0);
  });
});

describe('threat', () => {
  it('needs the enemy hand, then shows the most it could launch at this range, capped by energy once seen', () => {
    const them = { hand: ['laser', 'lance', 'lock', 'torpedo'] as CardId[], energy: 2 };
    const all = CARDS.laser.cost + CARDS.lance.cost + CARDS.lock.cost;
    expect(all).toBeLessThanOrEqual(TUNING.energyMax);
    expect(viewFor(encounter(1, {}, them), 0).enemy.threat).toBeNull();
    // Energy hidden: up to TUNING.energyMax, so the Laser, Lance and Lock (the Torpedo cannot fire at Close).
    expect(viewFor(encounter(2, {}, them), 0).enemy.threat).toBe(dmg('laser') + dmg('lance') + 2 * CARDS.lock.lock!);
    const scanned = encounter(2, { revealMod: 1 }, them);
    expect(viewFor(scanned, 0).enemy.energy).toBe(2);
    expect(viewFor(scanned, 0).enemy.threat).toBe(maxVolley(['laser', 'lance', 'lock'], 2, 2));
    expect(maxVolley(['lance'], 2, 2)).toBe(dmg('lance'));
  });
});

describe('sensors and range reveal', () => {
  it('Long shows the hull class only, Medium adds the deck list, Close adds the hand', () => {
    const them = { hand: ['laser'] as CardId[], deck: ['railgun'] as CardId[] };
    const long = viewFor(encounter(0, {}, them), 0).enemy;
    expect(long.hullClass).toBe('frigate');
    expect(long.deckList).toBeNull();
    expect(long.hand).toBeNull();
    const medium = viewFor(encounter(1, {}, them), 0).enemy;
    expect(medium.deckList?.sort()).toEqual(['laser', 'railgun']);
    expect(medium.hand).toBeNull();
    const close = viewFor(encounter(2, {}, them), 0).enemy;
    expect(close.hand).toEqual(['laser']);
  });

  it('a scan at Close shows the enemy’s stored energy', () => {
    const e = encounter(2, { hand: ['scan'] }, { energy: 5 });
    expect(viewFor(e, 0).enemy.energy).toBeNull();
    exchange(e, { cards: [0] }, {});
    expect(e.ships[0].revealMod).toBe(1);
    expect(viewFor(e, 0).revealLevel).toBe(TUNING.reveal.energy);
    expect(viewFor(e, 0).enemy.energy).toBe(5);
    expect(viewFor(e, 1).enemy.energy).toBeNull();
  });

  /** The bands where your sensors show their hull, and the farthest where they don't, from tuning.ts. */
  const R = TUNING.reveal;
  const hullBand = R.byRange.findIndex((level) => level >= R.hull) as RangeIndex;
  const blindBand = (hullBand - 1) as RangeIndex;

  it('their hull, its max and where it started show from TUNING.reveal.hull on: from Medium, or at Long after a scan; a jammer hides them again', () => {
    const them = { hp: 11, maxHp: 30, startHp: 14 };
    const hidden = { hp: null, maxHp: null, startHp: null };
    const shown = (e: Encounter) => (viewFor(e, 0).revealLevel >= R.hull ? them : hidden);
    expect(R.hull).toBe(R.deckList); // the owner's choice (2026-12-19): their hull shows with their deck list, at Medium
    expect(blindBand).toBeGreaterThanOrEqual(0); // somewhere it is hidden
    for (const r of [0, 1, 2] as RangeIndex[]) {
      const e = encounter(r, {}, them);
      expect(viewFor(e, 0).enemy, RANGE_NAMES[r]).toMatchObject(shown(e));
    }
    expect(viewFor(encounter(blindBand, {}, them), 0).enemy).toMatchObject(hidden);
    expect(viewFor(encounter(hullBand, {}, them), 0).enemy).toMatchObject(them);
    const scanned = encounter(blindBand, { hand: ['scan'] }, them);
    exchange(scanned, { cards: [0] }, {});
    expect(viewFor(scanned, 0).revealLevel).toBe(R.hull);
    expect(viewFor(scanned, 0).enemy).toMatchObject(them);
    const jammed = encounter(hullBand, {}, { ...them, hand: ['jammer'] });
    exchange(jammed, {}, { cards: [0] });
    expect(viewFor(jammed, 0).enemy).toMatchObject(hidden);
  });

  it('their hull lost to your hits shows at every range, as the hits do: what their shields let through', () => {
    const e = encounter(blindBand, {}, { hp: 15 });
    e.shots.push({ from: 0, card: 'railgun', damage: 5, launched: 0, lands: 1 });
    exchange(e, {}, { brace: true });
    const v = viewFor(e, 0).enemy;
    expect(v.hp).toBeNull();
    expect(v.taken).toBe(5 - Math.min(5, TUNING.brace.shield));
    expect(e.ships[1].hp).toBe(15 - v.taken);
    expect(viewFor(e, 1).enemy.taken).toBe(0);
  });

  it('a jammer lowers the enemy reveal level next turn', () => {
    const e = encounter(1, {}, { hand: ['jammer'] });
    exchange(e, {}, { cards: [0] });
    expect(viewFor(e, 0).revealLevel).toBe(1);
    expect(viewFor(e, 0).enemy.deckList).toBeNull();
  });
});

describe('disengage', () => {
  const D = TUNING.disengage;

  it('costs more hull as range closes, and is not allowed closer than TUNING.disengage.closest', () => {
    for (const r of [0, 1, 2] as RangeIndex[]) {
      const v = viewFor(encounter(r), 0);
      expect(v.disengage.toll).toBe(D.toll[r]);
      expect(v.disengage.blocked).toBe(r > D.closest ? 'range' : null);
    }
  });

  it('resolves first: the ship leaves paying its toll in hull, nothing else resolves, and the other wins', () => {
    const e = encounter(1, { hand: ['railgun'] }, { hand: ['railgun', 'afterburner'] });
    exchange(e, { disengage: true }, { cards: [0, 1] });
    expect(e.result).toMatchObject({ how: 'disengage', winner: 1, destroyed: [false, false] });
    expect(e.result?.toll).toEqual([D.toll[1], 0]);
    expect(e.ships[0].hp).toBe(18 - D.toll[1]); // the toll, and no railgun hit
    expect(e.range).toBe(1); // the Afterburner never resolved
    expect(e.phase).toBe('over');
  });

  it('drops the rest of a disengaging ship’s commit, and spends no energy', () => {
    const e = encounter(0, { hand: ['lance'], energy: 3 }, {});
    exchange(e, { cards: [0], thrust: 1, disengage: true }, {});
    expect(e.lastReveal?.[0]).toEqual({ cards: [], thrust: 0, brace: false, disengage: true });
    expect(e.ships[0].energy).toBe(3);
  });

  it('both disengage: both pay, and nobody wins', () => {
    const e = encounter(0);
    exchange(e, { disengage: true }, { disengage: true });
    expect(e.result).toMatchObject({ how: 'bothDisengage', winner: null, toll: [D.toll[0], D.toll[0]] });
  });

  it('is refused closer than TUNING.disengage.closest, and the ship commits nothing', () => {
    const closest = D.closest;
    D.closest = 1;
    try {
      const e = encounter(2, { hand: ['laser'] }, {});
      exchange(e, { disengage: true }, {});
      expect(e.result).toBeNull();
      expect(e.events.find((ev) => ev.type === 'commitRejected')).toMatchObject({ side: 0, reason: 'tooClose' });
    } finally {
      D.closest = closest;
    }
  });

  it('is refused when the toll would take the last hull', () => {
    const e = encounter(0, { hp: D.toll[0] }, {});
    expect(viewFor(e, 0).disengage.blocked).toBe('hull');
    exchange(e, { disengage: true }, {});
    expect(e.result).toBeNull();
    expect(e.ships[0].hp).toBe(D.toll[0]);
  });
});

describe('Redraw', () => {
  const cost = TUNING.redraw.cost;

  it('pays its energy, draws a new hand, then discards the old one', () => {
    const e = encounter(0, { hand: ['laser', 'laser'], deck: ['torpedo', 'swarm', 'web'], discard: [], energy: cost + 1 });
    expect(redraw(e, 0, mulberry32(1))).toBe(true);
    const ship = e.ships[0];
    expect(ship.energy).toBe(1);
    expect(ship.hand.sort()).toEqual(['swarm', 'torpedo', 'web']); // the old hand cannot come straight back
    expect(ship.discard).toEqual(['laser', 'laser']);
    expect(e.events.at(-1)).toMatchObject({ type: 'redraw', side: 0, drawn: 3 });
  });

  it('is once a turn, needs the energy, and only while committing', () => {
    const e = encounter(0, { hand: ['laser'], deck: ['torpedo', 'swarm'], energy: 2 * cost });
    expect(redraw(e, 0, mulberry32(1))).toBe(true);
    expect(redrawBlock(e, 0)).toBe('already used this turn');
    expect(redraw(e, 0, mulberry32(1))).toBe(false);
    const f = encounter(0, { hand: ['laser'], deck: ['torpedo'], energy: cost - 1 });
    expect(redraw(f, 0, mulberry32(1))).toBe(false);
    expect(f.ships[0].hand).toEqual(['laser']);
    const g = encounter(0, { hand: ['laser'], deck: ['torpedo'], energy: cost });
    applyCommits(g, [commit(), commit()]);
    expect(redrawBlock(g, 0)).toBe('only while committing');
  });

  it('the driver asks again with the new hand, and a second request commits nothing', async () => {
    const rng = mulberry32(5);
    const e = newEncounter([human(rollBuild(rng)), npc(rollBuild(rng))], rng);
    const seen: PlayerView[] = [];
    let asks = 0;
    const roomOnce: Controller = {
      async commit(v) {
        seen.push(v);
        asks++;
        return asks === 1 ? { redraw: true } : { ...commit(), cards: [] };
      },
    };
    const roomTwice: Controller = { commit: async () => ({ redraw: true }) };
    await runEncounter(e, [roomOnce, roomTwice], rng, { maxTurns: 1 });
    expect(seen).toHaveLength(2);
    expect(seen[1].me.redraw.used).toBe(true);
    expect(seen[1].me.energy).toBe(seen[0].me.energy - cost);
    expect(e.events.filter((ev) => ev.type === 'redraw').map((ev) => ev.type === 'redraw' && ev.side)).toEqual([0, 1]);
    expect(e.lastReveal?.[1]).toEqual({ cards: [], thrust: 0, brace: false, disengage: false });
  });
});

describe('deck inspector', () => {
  it('shows your draw pile and discard grouped by card, never their order', () => {
    const a = encounter(0, { deck: ['laser', 'torpedo', 'laser', 'web'], discard: ['scan', 'scan'] });
    const b = encounter(0, { deck: ['web', 'laser', 'laser', 'torpedo'], discard: ['scan', 'scan'] });
    const me = viewFor(a, 0).me;
    expect(me.drawPile).toEqual([
      { card: 'torpedo', count: 1 },
      { card: 'laser', count: 2 },
      { card: 'web', count: 1 },
    ]);
    expect(me.discardPile).toEqual([{ card: 'scan', count: 2 }]);
    expect(viewFor(b, 0)).toEqual(viewFor(a, 0));
  });
});

describe('hidden pilot', () => {
  it('stays unknown until Close, then stays identified after pulling back', () => {
    const e = encounter(1);
    expect(viewFor(e, 0).enemy.pilot).toBeNull();
    exchange(e, { thrust: 1 }, {});
    expect(e.range).toBe(2);
    expect(viewFor(e, 0).enemy.pilot).toEqual(NPC);
    expect(viewFor(e, 1).enemy.pilot).toEqual({ kind: 'human' });
    nextTurn(e);
    exchange(e, { thrust: -1 }, {});
    expect(e.range).toBe(1);
    expect(viewFor(e, 0).enemy.pilot).toEqual(NPC);
  });
});

describe('card text', () => {
  // The cards' own words live in tuning.ts, and may be rewritten: these give each card a text of their own.
  it('fills in every stat, with plurals', () => {
    for (const c of Object.values(CARDS)) expect(cardText(c)).not.toMatch(/[{}]/);
    for (const id of ['laser', 'torpedo', 'railgun'] as const) {
      const c = CARDS[id];
      expect(cardText({ ...c, text: '{damage} at {best}.' })).toBe(`${c.damage} at ${RANGE_NAMES[bestRange(c)]}.`);
    }
    expect(cardText({ ...CARDS.reverse, text: 'Open {move} band{s:move}.', move: -1 })).toBe('Open 1 band.');
    expect(cardText({ ...CARDS.reverse, text: 'Open {move} band{s:move}.', move: -3 })).toBe('Open 3 bands.');
  });

  it('refuses a slot for a stat the card lacks, rather than show it raw', () => {
    expect(() => cardText({ ...CARDS.reverse, text: 'Deals {damage}.' })).toThrow('{damage}');
  });
});
