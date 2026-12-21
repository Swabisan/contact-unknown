/** Variant B of the playtest: picked by PVP.ominous or the dev query; in a fight against another player, a sting and a line typed in like dialogue. */
import { describe, expect, it } from 'vitest';
import { TEXT } from '../src/data/text';
import { PVP, UI_TIMING } from '../src/data/tuning';
import { Ominous, ominousOn, typedLine, type Line } from '../src/client/ominous';

const { startMs, charMs, holdMs } = UI_TIMING.ominous;

/** An Ominous with the variant `on` and the draw `rand`, the sounds it plays, and a line on screen for it to write in. */
function make(on: boolean, rand = () => 0) {
  const played: string[] = [];
  const line: Line & { text: string } = { text: '', setText: (words) => (line.text = words) };
  return { cue: new Ominous({ play: (id) => void played.push(id) }, on, rand), played, line };
}

/** The line a fight against another player starts with, `ms` into it, its line drawn by `rand`; '' once it has gone. */
function lineAt(rand: number, ms: number): string {
  const { cue, line } = make(true, () => rand);
  cue.player(0);
  cue.update(startMs);
  cue.place(line, 20, startMs + ms);
  return line.text;
}

describe('variant B, the ominous cue', () => {
  it('is picked by PVP.ominous, unless the query asks for one variant', () => {
    expect(ominousOn('')).toBe(PVP.ominous);
    expect(ominousOn('?watch')).toBe(PVP.ominous);
    expect(ominousOn('?ominous')).toBe(true);
    expect(ominousOn('?ominous=1')).toBe(true);
    expect(ominousOn('?live&ominous=0')).toBe(false);
  });

  it('types a line in a character at a time, scrolls it on once it fills its window, holds it, and scrolls it out', () => {
    const text = 'I have a bad feeling about this...';
    const n = text.length;
    const at = (step: number, plus = 0) => typedLine(text, 20, step * charMs + plus);
    expect([0, 1, 2, 3, 4, 5].map((s) => at(s))).toEqual(['I', 'I ', 'I h', 'I ha', 'I hav', 'I have']);
    expect(at(0, charMs - 1)).toBe('I');
    expect(at(19)).toBe('I have a bad feeling');
    expect(at(20)).toBe(' have a bad feeling ');
    expect(at(21)).toBe('have a bad feeling a');
    const last = text.slice(n - 20);
    expect(at(n - 1)).toBe(last);
    expect(at(n - 1, holdMs - 1)).toBe(last);
    expect(at(n - 1, holdMs)).toBe(last.slice(1));
    expect(at(n - 1, holdMs + charMs)).toBe(last.slice(2));
    expect(at(n - 1, holdMs + 18 * charMs)).toBe(last.slice(19));
    expect(at(n - 1, holdMs + 19 * charMs)).toBe('');
    expect(at(n + 1000)).toBe('');
  });

  it('never scrolls a line that fits its window until it goes', () => {
    const at = (ms: number) => typedLine('Hi.', 20, ms);
    expect([0, charMs, 2 * charMs].map(at)).toEqual(['H', 'Hi', 'Hi.']);
    expect(at(2 * charMs + holdMs - 1)).toBe('Hi.');
    expect([0, 1, 2].map((k) => at(2 * charMs + holdMs + k * charMs))).toEqual(['i.', '.', '']);
  });

  it('plays its sting and starts its line once, a beat after a fight against another player first shows', () => {
    const { cue, played, line } = make(true);
    cue.reset();
    cue.player(1000);
    expect(cue.update(1000 + startMs - 1)).toBe(false);
    expect(cue.started).toBe(false);
    expect(played).toEqual([]);
    expect(cue.update(1000 + startMs)).toBe(true);
    expect(cue.started).toBe(true);
    expect(played).toEqual(['ominous']);
    // Each render hands it the line it drew, which it writes in at once, then each frame as the words move on.
    cue.place(line, 20, 1000 + startMs + 2 * charMs);
    expect(line.text).toBe(typedLine(TEXT.fight.ominous[0], 20, 2 * charMs));
    expect(cue.update(1000 + startMs + 3 * charMs)).toBe(false);
    expect(line.text).toBe(typedLine(TEXT.fight.ominous[0], 20, 3 * charMs));
    // A render whose contact line grew (Close named the pilot) gives it less room: it shows the end that fits.
    cue.place(line, 3, 1000 + startMs + 3 * charMs);
    expect(line.text).toBe(typedLine(TEXT.fight.ominous[0], 3, 3 * charMs));
    // The fight goes on: the sting doesn't come back, even if the fight is told again.
    cue.player(99999);
    cue.update(999999);
    expect(played).toEqual(['ominous']);
    expect(line.text).toBe('');
  });

  it("draws each fight's line from the enemy's challenges and insults, every one of them reachable", () => {
    const lines = TEXT.fight.ominous;
    expect(lines.length).toBeGreaterThan(1);
    const longest = Math.max(...lines.map((l) => l.length));
    const whole = (k: number) => lineAt((k + 0.5) / lines.length, (longest - 1) * charMs);
    lines.forEach((l, k) => expect(whole(k), l).toBe(l.slice(Math.max(0, l.length - 20))));
    expect(lineAt(0.999999, 0)).toBe(lines[lines.length - 1][0]);
  });

  it('says nothing in a fight not against another player (an NPC, or a ghost, which arrives at the ETA), nor in variant A', () => {
    const b = make(true);
    b.cue.reset(); // a fight opens, and never turns out to be against a player
    expect(b.cue.update(99999)).toBe(false);
    const a = make(false);
    a.cue.reset();
    a.cue.player(0);
    expect(a.cue.update(99999)).toBe(false);
    expect(a.cue.started || b.cue.started).toBe(false);
    expect([...a.played, ...b.played]).toEqual([]);
  });

  it('starts over with each fight', () => {
    const { cue, played } = make(true);
    cue.player(0);
    cue.update(startMs);
    cue.reset();
    expect(cue.started).toBe(false);
    cue.player(0);
    cue.reset(); // the next fight opens before the cue came: it never does
    expect(cue.update(99999)).toBe(false);
    expect(played).toEqual(['ominous']);
  });
});
