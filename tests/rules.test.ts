import { describe, expect, it } from 'vitest';
import { CARDS, HULLS, TUNING, type CardId, type RangeIndex } from '../src/data/tuning';
import {
  applyCommits,
  applyDecisions,
  applyPayments,
  newEncounter,
  resolveTurn,
  rollBuild,
  signatureOf,
  startTurn,
} from '../src/rules/encounter';
import { cardText } from '../src/rules/describe';
import { mulberry32 } from '../src/rules/rng';
import type { Commit, Decision, Encounter, Ship } from '../src/rules/types';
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

/** Commit, both engage, resolve. */
function exchange(e: Encounter, a: Partial<Commit>, b: Partial<Commit>) {
  applyCommits(e, [commit(a), commit(b)]);
  applyDecisions(e, ['engage', 'engage']);
  resolveTurn(e);
}

function disengageTurn(e: Encounter, decisions: [Decision, Decision], cards: [number[], number[]] = [[], []]) {
  applyCommits(e, [commit(), commit()]);
  applyDecisions(e, decisions);
  expect(e.phase).toBe('pay');
  applyPayments(e, [{ cards: cards[0] }, { cards: cards[1] }]);
}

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
});

describe('turn start', () => {
  it('draws to hand size, gains energy, caps it, and starts at Long', () => {
    const rng = mulberry32(2);
    const e = newEncounter([rollBuild(rng), rollBuild(rng)], rng, ['human', 'ghost']);
    startTurn(e, rng);
    expect(e.range).toBe(0);
    expect(e.ships[0].hand).toHaveLength(TUNING.handSize);
    expect(e.ships[0].energy).toBe(TUNING.energyPerTurn);
    e.ships[0].energy = TUNING.energyMax - 1;
    e.phase = 'resolve';
    startTurn(e, rng);
    expect(e.ships[0].energy).toBe(TUNING.energyMax);
  });

  it('reshuffles the discard pile when the deck runs out', () => {
    const e = encounter(0, { deck: ['laser'], discard: ['railgun', 'torpedo', 'echo', 'decoy'] });
    startTurn(e, mulberry32(3));
    expect(e.ships[0].hand).toHaveLength(5);
    expect(e.ships[0].discard).toHaveLength(0);
  });
});

describe('commit and signature', () => {
  it('shows real energy plus decoy padding as the signature, but only spends real energy', () => {
    const e = encounter(0, { hand: ['laser', 'decoy'], energy: 3 });
    applyCommits(e, [commit({ cards: [0, 1], thrust: 1 }), commit()]);
    expect(e.ships[0].energy).toBe(0); // 1 + 1 + 1
    expect(signatureOf(e, 0)).toBe(5); // 3 spent + 2 from the decoy
  });

  it('treats an unaffordable commit as committing nothing', () => {
    const e = encounter(0, { hand: ['lance'], energy: 2 });
    applyCommits(e, [commit({ cards: [0] }), commit()]);
    expect(e.commits[0]?.cards).toEqual([]);
    expect(e.ships[0].energy).toBe(2);
  });

  it('hides which cards were committed but shows the signature', () => {
    const e = encounter(1, {}, { hand: ['railgun', 'decoy'] });
    applyCommits(e, [commit(), commit({ cards: [0, 1] })]);
    const v = viewFor(e, 0);
    expect(v.enemy.signature).toBe(5);
    expect(v.enemy.committed).toBeNull();
  });
});

describe('resolution order: maneuvers, sensors, shields, weapons', () => {
  it('moves before weapons fire, so pulling back dodges a close-range gun', () => {
    const e = encounter(2, { hand: ['autocannon'] }, { hand: ['reverse'] });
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
    const e = encounter(1, { hand: ['railgun', 'laser'] }, { hand: ['deflector'] });
    exchange(e, { cards: [0, 1] }, { cards: [0], brace: true });
    expect(e.ships[1].hp).toBe(18 - (3 + 2 - 3 - 2));
  });

  it('point defense shoots down torpedoes; evasive dodges the first hit', () => {
    const e = encounter(1, { hand: ['torpedo'] }, { hand: ['pointDefense'] });
    exchange(e, { cards: [0] }, { cards: [0] });
    expect(e.ships[1].hp).toBe(18);
    const f = encounter(1, { hand: ['railgun', 'laser'] }, { hand: ['evasive'] });
    exchange(f, { cards: [0, 1] }, { cards: [0] });
    expect(f.ships[1].hp).toBe(16); // railgun dodged, laser hits
  });

  it('target lock adds damage, and a jammer cancels it', () => {
    const e = encounter(1, { hand: ['laser', 'lock'] }, {});
    exchange(e, { cards: [0, 1] }, {});
    expect(e.ships[1].hp).toBe(15);
    const f = encounter(1, { hand: ['laser', 'lock'] }, { hand: ['jammer'] });
    exchange(f, { cards: [0, 1] }, { cards: [0] });
    expect(f.ships[1].hp).toBe(16);
  });

  it('weapons on both sides fire at once, so both can die', () => {
    const e = encounter(0, { hand: ['lance'], hp: 3 }, { hand: ['lance'], hp: 3 });
    exchange(e, { cards: [0] }, { cards: [0] });
    expect(e.result).toMatchObject({ how: 'hull', winner: null, destroyed: [true, true] });
  });

  it('a hull at 0 ends the encounter with the other ship as the winner', () => {
    const e = encounter(0, { hand: ['lance'] }, { hp: 4 });
    exchange(e, { cards: [0] }, {});
    expect(e.result).toMatchObject({ how: 'hull', winner: 0, destroyed: [false, true] });
    expect(e.phase).toBe('over');
  });

  it('played cards go to the discard pile and the rest stay in hand', () => {
    const e = encounter(0, { hand: ['laser', 'railgun', 'echo'] }, {});
    exchange(e, { cards: [0, 2] }, {});
    expect(e.ships[0].hand).toEqual(['railgun']);
    expect(e.ships[0].discard.sort()).toEqual(['echo', 'laser']);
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
    expect(medium.deckList).toEqual(['laser', 'railgun']);
    expect(medium.hand).toBeNull();
    const close = viewFor(encounter(2, {}, them), 0).enemy;
    expect(close.hand).toEqual(['laser']);
  });

  it('a scan at Close shows the enemy commitment before you engage or disengage', () => {
    const e = encounter(2, { hand: ['scan'] }, { hand: ['laser', 'laser'] });
    exchange(e, { cards: [0] }, {});
    expect(e.ships[0].revealMod).toBe(1);
    e.phase = 'commit';
    applyCommits(e, [commit(), commit({ cards: [0] })]);
    expect(viewFor(e, 0).enemy.committed?.cards).toEqual(['laser']);
  });

  it('a jammer lowers the enemy reveal level next turn', () => {
    const e = encounter(1, {}, { hand: ['jammer'] });
    exchange(e, {}, { cards: [0] });
    expect(viewFor(e, 0).revealLevel).toBe(1);
    expect(viewFor(e, 0).enemy.deckList).toBeNull();
  });
});

describe('disengage', () => {
  it('costs more as range closes', () => {
    for (const r of [0, 1, 2] as RangeIndex[]) {
      const e = encounter(r, {}, {});
      applyCommits(e, [commit(), commit()]);
      applyDecisions(e, ['disengage', 'engage']);
      expect(viewFor(e, 0).disengageCost).toBe(TUNING.disengageCost[r]);
    }
  });

  it('the ship that disengages pays in cards (looted) and max HP (lost); the other wins', () => {
    const e = encounter(2, { hand: ['laser', 'decoy', 'railgun'] }, {});
    disengageTurn(e, ['disengage', 'engage'], [[1], []]);
    expect(e.result).toMatchObject({ how: 'disengage', winner: 1, loot: ['decoy'] });
    expect(e.ships[0].maxHp).toBe(16); // cost 3: one card, two max HP
    expect(e.ships[0].hand).toEqual(['laser', 'railgun']);
  });

  it('both disengage: both pay and nobody loots', () => {
    const e = encounter(1, { hand: ['laser'] }, { hand: ['railgun'] });
    disengageTurn(e, ['disengage', 'disengage'], [[0], [0]]);
    expect(e.result).toMatchObject({ how: 'bothDisengage', winner: null, loot: [] });
    expect(e.ships[0].maxHp).toBe(17);
    expect(e.ships[1].maxHp).toBe(17);
  });

  it('a ship with no cards pays in max HP, and max HP worn to 0 destroys it', () => {
    const e = encounter(2, { hand: [], hp: 2, maxHp: 2 }, {});
    disengageTurn(e, ['disengage', 'engage']);
    expect(e.ships[0].maxHp).toBe(0);
    expect(e.result).toMatchObject({ how: 'disengage', winner: 1, destroyed: [true, false] });
  });

  it('cannot pay more cards than the cost', () => {
    const e = encounter(0, { hand: ['laser', 'railgun', 'torpedo'] }, {});
    disengageTurn(e, ['disengage', 'engage'], [[0, 1, 2], []]);
    expect(e.result?.loot).toEqual(['laser']);
  });
});

describe('hidden pilot', () => {
  it('stays unknown until Close, then stays identified after pulling back', () => {
    const e = encounter(1);
    expect(viewFor(e, 0).enemy.pilot).toBeNull();
    exchange(e, { thrust: 1 }, {});
    expect(e.range).toBe(2);
    expect(viewFor(e, 0).enemy.pilot).toBe('ghost');
    expect(viewFor(e, 1).enemy.pilot).toBe('human');
    e.phase = 'commit';
    exchange(e, { thrust: -1 }, {});
    expect(e.range).toBe(1);
    expect(viewFor(e, 0).enemy.pilot).toBe('ghost');
  });
});

describe('card text', () => {
  it('fills in every stat, with plurals', () => {
    for (const c of Object.values(CARDS)) expect(cardText(c)).not.toMatch(/[{}]/);
    expect(cardText(CARDS.laser)).toBe(`${CARDS.laser.damage} damage.`);
    expect(cardText({ ...CARDS.reverse, move: -1 })).toBe('Open 1 range band.');
    expect(cardText({ ...CARDS.reverse, move: -3 })).toBe('Open 3 range bands.');
  });
});
