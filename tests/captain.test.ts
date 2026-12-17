/** The AI counts a move's dodge (TUNING.moveDodge): when it judges what it can stop, and when it scores a commit. */
import { describe, expect, it } from 'vitest';
import { Captain } from '../src/ai/captain';
import { CAPTAINS, CARDS, TUNING, type CaptainDef } from '../src/data/tuning';
import type { CommitAnswer } from '../src/rules/driver';
import { mulberry32 } from '../src/rules/rng';
import type { Played } from '../src/rules/types';
import { viewFor } from '../src/rules/view';
import { encounter, pinBands, pinMoveDodge } from './fixtures';

pinBands();
pinMoveDodge();

const MOVED: Played = { cards: [], thrust: 1, brace: false, disengage: false };

/**
 * The AI flies side 1 at Medium with an empty hand. A Railgun shot lands on it this turn for more
 * than its hull, even after a Brace, so it must run or move to dodge. The enemy holds no cards,
 * so the AI fears nothing else.
 */
async function cornered(def: CaptainDef, lastReveal: [Played, Played] | null = null): Promise<CommitAnswer> {
  const hp = TUNING.disengage.toll[1] + 1; // enough to pay the toll at Medium
  expect((CARDS.railgun.damage! - TUNING.brace.shield) * def.threatNoiseMin).toBeGreaterThanOrEqual(hp);
  const e = encounter(1, {}, { hp, maxHp: hp, energy: TUNING.energyPerTurn });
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
