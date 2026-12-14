/** AI vs AI: every encounter has to finish, and the summary is a first look at balance. */
import { describe, expect, it } from 'vitest';
import { Captain } from '../src/ai/captain';
import { CAPTAINS } from '../src/data/tuning';
import { runEncounter } from '../src/rules/driver';
import { newEncounter, rollBuild } from '../src/rules/encounter';
import { mulberry32, pick } from '../src/rules/rng';

describe('AI vs AI', () => {
  it('500 encounters all finish', async () => {
    const tally = { hull: 0, disengage: 0, bothDisengage: 0, unfinished: 0, turns: 0, side0: 0, side1: 0, draws: 0 };
    for (let seed = 1; seed <= 500; seed++) {
      const rng = mulberry32(seed);
      const e = newEncounter([rollBuild(rng), rollBuild(rng)], rng, ['ghost', 'ghost']);
      const captains = Object.values(CAPTAINS);
      const result = await runEncounter(
        e,
        [new Captain(pick(captains, rng), rng), new Captain(pick(captains, rng), rng)],
        rng,
        { maxTurns: 60 },
      );
      if (!result) {
        tally.unfinished++;
        continue;
      }
      tally[result.how]++;
      tally.turns += e.turn;
      if (result.winner === 0) tally.side0++;
      else if (result.winner === 1) tally.side1++;
      else tally.draws++;
    }
    const finished = 500 - tally.unfinished;
    console.log(
      `sim: ${finished}/500 finished, avg ${(tally.turns / finished).toFixed(1)} turns; ` +
        `hull ${tally.hull}, disengage ${tally.disengage}, both disengage ${tally.bothDisengage}; ` +
        `side 0 wins ${tally.side0}, side 1 wins ${tally.side1}, no winner ${tally.draws}`,
    );
    expect(tally.unfinished).toBe(0);
  });
});
