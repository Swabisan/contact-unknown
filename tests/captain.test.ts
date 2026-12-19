/**
 * The AI counts a move's dodge (TUNING.moveDodge): when it judges what it can stop, and when it scores a
 * commit. It knows Tackle stops that dodge, for its own ship and for the ship it shoots at.
 */
import { describe, expect, it } from 'vitest';
import { Captain, enemyHull } from '../src/ai/captain';
import { CAPTAINS, CARDS, HULLS, TUNING, type CaptainDef, type CardId, type RangeIndex } from '../src/data/tuning';
import type { CommitAnswer } from '../src/rules/driver';
import { NO_TACKLE } from '../src/rules/encounter';
import { mulberry32 } from '../src/rules/rng';
import type { Commit, Played, Ship } from '../src/rules/types';
import { viewFor } from '../src/rules/view';
import { encounter, exchange, pinBands, pinMoveDodge } from './fixtures';

pinBands();
pinMoveDodge();

const MOVED: Played = { cards: [], thrust: 1, brace: false, disengage: false };

/**
 * The AI flies side 1 at Medium with an empty hand. A Railgun shot lands on it this turn for more
 * than its hull, even after a Brace, so it must run or move to dodge. The enemy holds no cards,
 * so the AI fears nothing else. `over` changes the AI's ship.
 */
async function cornered(def: CaptainDef, lastReveal: [Played, Played] | null = null, over: Partial<Ship> = {}): Promise<CommitAnswer> {
  const hp = TUNING.disengage.toll[1] + 1; // enough to pay the toll at Medium
  expect((CARDS.railgun.damage! - TUNING.brace.shield) * def.threatNoiseMin).toBeGreaterThanOrEqual(hp);
  const e = encounter(1, {}, { hp, maxHp: hp, energy: TUNING.energyPerTurn, ...over });
  e.shots.push({ from: 0, card: 'railgun', damage: CARDS.railgun.damage!, launched: 0, lands: e.turn });
  e.lastReveal = lastReveal;
  return new Captain(def, mulberry32(1)).commit(viewFor(e, 1));
}

describe('the AI and moving dodges', () => {
  it('moves to dodge a kinetic shot it would otherwise have to run from', async () => {
    for (const def of Object.values(CAPTAINS)) {
      const answer = await cornered(def);
      expect(answer).toMatchObject({ disengage: false });
      expect(answer).not.toMatchObject({ thrust: 0 });
    }
  });

  it('runs from it with the count at 0', async () => {
    TUNING.moveDodge = 0;
    for (const def of Object.values(CAPTAINS)) expect(await cornered(def)).toMatchObject({ disengage: true });
  });

  it('moves to dodge even after a turn when both ships moved, when it would otherwise hold still', async () => {
    const answer = await cornered({ ...CAPTAINS.cagey, yieldRate: 1 }, [MOVED, MOVED]);
    expect(answer).not.toMatchObject({ thrust: 0 });
  });

  /**
   * At Close, the enemy's hand shows a Railgun, which would land the turn it fires. With energy for one
   * thing, Bracing is all that helps: a Thrust in at Close goes nowhere, so it dodges nothing.
   * readMoves 0: it expects the enemy to hold still.
   */
  async function railgunAtClose(): Promise<CommitAnswer> {
    TUNING.weapons.kinetic.bands = [1, 1, 1];
    expect(TUNING.weapons.kinetic.flight[2]).toBe(0);
    expect(CARDS.railgun.damage!).toBeGreaterThan(TUNING.brace.shield);
    const e = encounter(2, { hand: ['railgun'] }, { energy: TUNING.thrust.cost });
    return new Captain({ ...CAPTAINS.cagey, readMoves: 0 }, mulberry32(1)).commit(viewFor(e, 1));
  }

  it('at Close, braces against a kinetic shot it fears will land at once: a Thrust in there dodges nothing', async () => {
    expect(await railgunAtClose()).toMatchObject({ disengage: false, thrust: 0, brace: true });
  });

  it('dodges a kinetic shot landing on it by moving where it can go: out from Close, in from Long', async () => {
    for (const [range, thrust] of [
      [2, -1],
      [0, 1],
    ] as const) {
      const e = encounter(range, {}, { energy: TUNING.energyPerTurn });
      e.shots.push({ from: 0, card: 'railgun', damage: CARDS.railgun.damage!, launched: 0, lands: e.turn });
      const answer = await new Captain(CAPTAINS.cagey, mulberry32(1)).commit(viewFor(e, 1));
      expect(answer).toMatchObject({ disengage: false, thrust });
    }
  });
});

const WEB = { ...NO_TACKLE, web: 1 };
const TRACTOR = { ...NO_TACKLE, tractor: 1 };
const TACKLES = ['web', 'tractor', 'scrambler'] as const satisfies readonly CardId[];

describe('the AI held by Tackle', () => {
  it('runs from a kinetic shot it could have moved to dodge', async () => {
    for (const def of Object.values(CAPTAINS)) {
      for (const tackle of [WEB, TRACTOR]) expect(await cornered(def, null, { tackle })).toMatchObject({ disengage: true });
    }
  });

  it('with a Jammer in hand, breaks the Tackle and moves to dodge', async () => {
    for (const def of Object.values(CAPTAINS)) {
      for (const tackle of [WEB, TRACTOR]) {
        const answer = await cornered(def, null, { tackle, hand: ['jammer'] });
        expect(answer).toMatchObject({ disengage: false, cards: [0] });
        expect(answer).not.toMatchObject({ thrust: 0 });
      }
    }
  });

  it('braces against a kinetic shot it survives, rather than count on a move', async () => {
    const answer = async (over: Partial<Ship>) => {
      const e = encounter(2, {}, { energy: TUNING.thrust.cost, ...over });
      e.shots.push({ from: 0, card: 'railgun', damage: CARDS.railgun.damage!, launched: 0, lands: e.turn });
      return new Captain(CAPTAINS.cagey, mulberry32(1)).commit(viewFor(e, 1));
    };
    expect(await answer({})).toMatchObject({ thrust: -1, brace: false });
    expect(await answer({ tackle: TRACTOR })).toMatchObject({ thrust: 0, brace: true });
  });
});

describe('the AI’s kinetic shots and Tackle', () => {
  // Tackle's own worth and the guards' are out of the way, so what it does for the kinetic shots decides.
  const gunner: CaptainDef = { ...CAPTAINS.cagey, tackleWorth: 0, guardWorth: 0, hurtGuardBonus: 0, redrawBelow: 0 };
  /** The cards the AI plays, flying side 0 at `range` with `hand`, against a ship with an empty hand. */
  async function plays(hand: CardId[], over: { def?: CaptainDef; range?: RangeIndex; energy?: number; shot?: [CardId, number]; enemy?: Partial<Ship> }) {
    const e = encounter(over.range ?? 1, { hand, energy: over.energy ?? TUNING.energyPerTurn }, over.enemy);
    if (over.shot) e.shots.push({ from: 0, card: over.shot[0], damage: CARDS[over.shot[0]].damage!, launched: 0, lands: e.turn + over.shot[1] });
    const answer = (await new Captain(over.def ?? gunner, mulberry32(1)).commit(viewFor(e, 0))) as Commit;
    return answer.cards.map((i) => hand[i]);
  }

  it('lands any Tackle the turn before a kinetic shot in flight lands', async () => {
    for (const id of TACKLES) expect(await plays([id], { shot: ['railgun', 1] }), id).toEqual([id]);
  });

  it('keeps the Tackle when it would pin nothing: no kinetic shot lands next turn, or no dodge to fear', async () => {
    for (const id of TACKLES) {
      expect(await plays([id], {}), id).toEqual([]);
      expect(await plays([id], { shot: ['torpedo', 1] }), id).toEqual([]);
      expect(await plays([id], { shot: ['railgun', 0] }), id).toEqual([]);
      expect(await plays([id], { shot: ['railgun', 2] }), id).toEqual([]);
      expect(await plays([id], { shot: ['railgun', 1], def: { ...gunner, expectDodge: 0 } }), id).toEqual([]);
      TUNING.moveDodge = 0;
      expect(await plays([id], { shot: ['railgun', 1] }), id).toEqual([]);
      TUNING.moveDodge = 1;
    }
  });

  it('fires a kinetic gun at Medium together with a Tackle, and counts it in full only then', async () => {
    // At Medium the Laser deals less than the Autocannon, but more than an Autocannon shot that is likely dodged.
    TUNING.weapons.energy.bands = [0.5, 0.5, 1];
    const enemy = { hp: 30, maxHp: 30 };
    const laser = Math.round(CARDS.laser.damage! / 2);
    expect(CARDS.autocannon.damage!).toBeGreaterThan(laser);
    expect(CARDS.autocannon.damage! * (1 - gunner.expectDodge)).toBeLessThan(laser);
    const still = { ...gunner, readMoves: 0, rangeWorth: 9, closeBias: 0, bankWorth: 0 };
    expect(await plays(['autocannon', 'laser'], { def: still, energy: 1, enemy })).toEqual(['laser']);
    for (const id of TACKLES) {
      const energy = CARDS[id].cost + CARDS.autocannon.cost;
      expect(await plays([id, 'autocannon', 'laser'], { def: { ...still, cycleWorth: 0 }, energy, enemy }), id).toEqual(id === 'scrambler' ? expect.arrayContaining(['autocannon']) : [id, 'autocannon']);
    }
  });

  it('counts a kinetic shot that lands at once in full against a ship held this turn, though it reads it to be moving in', async () => {
    TUNING.weapons.kinetic.bands = [1, 1, 1];
    TUNING.weapons.energy.bands = [0, 0, 1];
    expect(CARDS.autocannon.damage!).toBeGreaterThan(CARDS.laser.damage!);
    // The enemy's Laser wants Close, and the AI is sure it will Thrust in there, where both guns land at once.
    const def = { ...gunner, readMoves: 1, bankWorth: 0 };
    const enemy: Partial<Ship> = { hp: 30, maxHp: 30, hand: ['laser'] };
    expect(await plays(['autocannon', 'laser'], { def, energy: 1, enemy })).toEqual(['laser']);
    expect(await plays(['autocannon', 'laser'], { def, energy: 1, enemy: { ...enemy, tackle: WEB } })).toEqual(['autocannon']);
  });
});

describe("the AI and the enemy's hull, which sensors show only from TUNING.reveal.hull", () => {
  const them = { hullClass: 'corvette' as const, hp: 30, maxHp: 36, startHp: 30 };
  /** The farthest band where sensors hide their hull. */
  const blind = (TUNING.reveal.byRange.findIndex((level) => level >= TUNING.reveal.hull) - 1) as RangeIndex;
  const hitFor = (damage: number) => {
    const e = encounter(blind, {}, them);
    e.shots.push({ from: 0, card: 'railgun', damage, launched: 0, lands: 1 });
    exchange(e, {}, {});
    return viewFor(e, 0);
  };

  it('reads their hull where its sensors show it', () => {
    expect(enemyHull(viewFor(encounter(2, {}, them), 0))).toBe(them.hp);
  });

  it("guesses it elsewhere from what they do show: their class's hull, less the hits it has seen land, and never below 1", () => {
    expect(viewFor(encounter(blind, {}, them), 0).enemy.hp).toBeNull();
    expect(enemyHull(viewFor(encounter(blind, {}, them), 0))).toBe(HULLS.corvette.hull);
    expect(enemyHull(hitFor(5))).toBe(HULLS.corvette.hull - 5);
    expect(enemyHull(hitFor(HULLS.corvette.hull + 1))).toBe(1);
  });
});
