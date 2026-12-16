/** AI vs AI: every encounter has to finish, and the summary is a first look at balance. */
import { describe, expect, it } from 'vitest';
import { formatTally, simulate } from '../src/ai/sim';

describe('AI vs AI', () => {
  // A few seconds, more as fights run longer: past Vitest's default of 5.
  it('500 encounters all finish', { timeout: 30_000 }, async () => {
    const tally = await simulate({ encounters: 500 });
    console.log(formatTally(tally));
    expect(tally.unfinished).toBe(0);
  });
});
