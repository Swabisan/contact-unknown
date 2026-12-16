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
});
