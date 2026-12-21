/** Variant B of the playtest: picked by PVP.ominous or the dev query, and in a fight against another player, a sting and a line a beat in. */
import { describe, expect, it } from 'vitest';
import { PVP, UI_TIMING } from '../src/data/tuning';
import { Ominous, ominousOn } from '../src/client/ominous';

/** An Ominous with the variant `on`, and the sounds it plays. */
function make(on: boolean) {
  const played: string[] = [];
  return { cue: new Ominous({ play: (id) => void played.push(id) }, on), played };
}

describe('variant B, the ominous cue', () => {
  it('is picked by PVP.ominous, unless the query asks for one variant', () => {
    expect(ominousOn('')).toBe(PVP.ominous);
    expect(ominousOn('?watch')).toBe(PVP.ominous);
    expect(ominousOn('?ominous')).toBe(true);
    expect(ominousOn('?ominous=1')).toBe(true);
    expect(ominousOn('?live&ominous=0')).toBe(false);
  });

  it('plays its sting and shows its line once, a beat after a fight against another player first shows', () => {
    const { cue, played } = make(true);
    cue.reset();
    cue.player(1000);
    expect(cue.update(1000 + UI_TIMING.ominousMs - 1)).toBe(false);
    expect(cue.shown).toBe(false);
    expect(played).toEqual([]);
    expect(cue.update(1000 + UI_TIMING.ominousMs)).toBe(true);
    expect(cue.shown).toBe(true);
    expect(played).toEqual(['ominous']);
    // The fight goes on: the line stays, the sting doesn't come back, even if the fight is told again.
    cue.player(5000);
    expect(cue.update(99999)).toBe(false);
    expect(cue.shown).toBe(true);
    expect(played).toEqual(['ominous']);
  });

  it('says nothing in a fight not against another player (an NPC, or a ghost, which arrives at the ETA), nor in variant A', () => {
    const b = make(true);
    b.cue.reset(); // a fight opens, and never turns out to be against a player
    expect(b.cue.update(99999)).toBe(false);
    const a = make(false);
    a.cue.reset();
    a.cue.player(0);
    expect(a.cue.update(99999)).toBe(false);
    expect(a.cue.shown || b.cue.shown).toBe(false);
    expect([...a.played, ...b.played]).toEqual([]);
  });

  it('starts over with each fight', () => {
    const { cue, played } = make(true);
    cue.player(0);
    cue.update(UI_TIMING.ominousMs);
    cue.reset();
    expect(cue.shown).toBe(false);
    cue.player(0);
    cue.reset(); // the next fight opens before the cue came: it never does
    expect(cue.update(99999)).toBe(false);
    expect(played).toEqual(['ominous']);
  });
});
