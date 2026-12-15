/**
 * An encounter's whole state is one plain object (Encounter in src/rules/types.ts).
 * Saved as JSON partway through and loaded again, it plays on exactly as the original does.
 * If this fails, some state has moved outside the object: a closure, a class instance, a Map.
 */
import { describe, expect, it } from 'vitest';
import { CAPTAINS, type CaptainDef } from '../src/data/tuning';
import { Captain } from '../src/ai/captain';
import { runEncounter } from '../src/rules/driver';
import { newEncounter, rollBuild } from '../src/rules/encounter';
import { mulberry32, pick, rngFrom, type Rng } from '../src/rules/rng';
import type { Encounter } from '../src/rules/types';

const SAVE_AT_TURN = 3;

describe('state in one object', () => {
  it('an encounter saved as JSON mid-fight plays on exactly like the original', async () => {
    let checked = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const rng = mulberry32(seed);
      const e = newEncounter([rollBuild(rng), rollBuild(rng)], rng, ['ghost', 'ghost']);
      const defs: CaptainDef[] = [pick(Object.values(CAPTAINS), rng), pick(Object.values(CAPTAINS), rng)];
      const crew = (r: Rng): [Captain, Captain] => [new Captain(defs[0], r), new Captain(defs[1], r)];
      if (await runEncounter(e, crew(rng), rng, { maxTurns: SAVE_AT_TURN })) continue; // over before the save point

      const saved = JSON.parse(JSON.stringify(e)) as Encounter;
      const loaded = rngFrom(saved.rng);
      const original = await runEncounter(e, crew(rng), rng, { maxTurns: 60 });
      const reloaded = await runEncounter(saved, crew(loaded), loaded, { maxTurns: 60 });

      expect(reloaded, `seed ${seed}`).toEqual(original);
      expect(saved, `seed ${seed}`).toEqual(e);
      checked++;
    }
    expect(checked).toBeGreaterThan(20);
  });

  it('refuses a random stream that is not the encounter’s own', async () => {
    const rng = mulberry32(1);
    const e = newEncounter([rollBuild(rng), rollBuild(rng)], rng, ['ghost', 'ghost']);
    const other = mulberry32(1);
    await expect(runEncounter(e, [new Captain(CAPTAINS.cagey, other), new Captain(CAPTAINS.cagey, other)], other)).rejects.toThrow(
      /random stream/,
    );
  });
});
