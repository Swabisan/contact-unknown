import { describe, expect, it } from 'vitest';
import { CARDS, HULLS, TUNING, type CardId, type RangeIndex } from '../src/data/tuning';
import { applyCommits, newEncounter, rollBuild, startTurn } from '../src/rules/encounter';
import { cardText } from '../src/rules/describe';
import { mulberry32 } from '../src/rules/rng';
import { viewFor } from '../src/rules/view';
import { commit, encounter, exchange, nextTurn } from './fixtures';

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

describe('commit', () => {
  it('spends energy on cards, Thrust and Brace', () => {
    const e = encounter(0, { hand: ['laser', 'scan'], energy: 4 });
    applyCommits(e, [commit({ cards: [0, 1], thrust: 1, brace: true }), commit()]);
    expect(e.ships[0].energy).toBe(0); // 1 + 1 + 1 + 1
  });

  it('treats an unaffordable commit as committing nothing', () => {
    const e = encounter(0, { hand: ['lance'], energy: 2 });
    applyCommits(e, [commit({ cards: [0] }), commit()]);
    expect(e.commits[0]?.cards).toEqual([]);
    expect(e.ships[0].energy).toBe(2);
  });

  it('keeps the commit hidden until it is revealed', () => {
    const e = encounter(0, {}, { hand: ['railgun'] }); // Long: their deck list and hand are hidden too
    applyCommits(e, [commit(), commit({ cards: [0] })]);
    expect(JSON.stringify(viewFor(e, 0))).not.toContain('railgun');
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
    const e = encounter(0, { hand: ['laser', 'railgun', 'scan'] }, {});
    exchange(e, { cards: [0, 2] }, {});
    expect(e.ships[0].hand).toEqual(['railgun']);
    expect(e.ships[0].discard.sort()).toEqual(['laser', 'scan']);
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

  it('a scan at Close shows the enemy’s stored energy', () => {
    const e = encounter(2, { hand: ['scan'] }, { energy: 5 });
    expect(viewFor(e, 0).enemy.energy).toBeNull();
    exchange(e, { cards: [0] }, {});
    expect(e.ships[0].revealMod).toBe(1);
    expect(viewFor(e, 0).revealLevel).toBe(TUNING.reveal.energy);
    expect(viewFor(e, 0).enemy.energy).toBe(5);
    expect(viewFor(e, 1).enemy.energy).toBeNull();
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
      expect(e.events.find((ev) => ev.type === 'commitRejected')).toMatchObject({ side: 0, reason: 'too close to disengage' });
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

describe('hidden pilot', () => {
  it('stays unknown until Close, then stays identified after pulling back', () => {
    const e = encounter(1);
    expect(viewFor(e, 0).enemy.pilot).toBeNull();
    exchange(e, { thrust: 1 }, {});
    expect(e.range).toBe(2);
    expect(viewFor(e, 0).enemy.pilot).toBe('ghost');
    expect(viewFor(e, 1).enemy.pilot).toBe('human');
    nextTurn(e);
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
