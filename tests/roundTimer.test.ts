import { describe, expect, it } from 'vitest';
import { bothCommitted, newRoundClock, promptOpened, ranOut, roundIsUp, roundTime, serverTimer } from '../src/client/roundTimer';
import { PVP, UI_TIMING } from '../src/data/tuning';

describe("a fight's own round timer", () => {
  it("starts with the round's first prompt, and a redraw's prompt leaves it running", () => {
    const first = promptOpened(newRoundClock(true), 1, 1000);
    expect(first.ends).toBe(1000 + PVP.turnMs);
    expect(promptOpened(first, 1, 5000).ends).toBe(first.ends);
    expect(promptOpened(first, 2, 40000).ends).toBe(40000 + PVP.turnMs);
  });

  it('commits your open prompt once it runs out, and says so until the next prompt', () => {
    const clock = promptOpened(newRoundClock(true), 1, 0);
    expect(roundIsUp(clock, PVP.turnMs - 1)).toBe(false);
    expect(roundIsUp(clock, PVP.turnMs)).toBe(true);
    const out = ranOut(clock);
    expect(out.timedOut).toBe(true);
    expect(roundIsUp(out, PVP.turnMs + 1)).toBe(false);
    expect(promptOpened(out, 2, PVP.turnMs + 5000).timedOut).toBe(false);
  });

  it('stops once both ships have committed', () => {
    const clock = bothCommitted(promptOpened(newRoundClock(true), 1, 0));
    expect(clock.ends).toBeNull();
    expect(roundIsUp(clock, 2 * PVP.turnMs)).toBe(false);
  });
});

describe("the server's round timer", () => {
  it('runs from what the server says is left, and never commits on its own', () => {
    const clock = promptOpened(serverTimer(newRoundClock(false), 1000, 12000), 3, 1000);
    expect(clock.ends).toBe(13000);
    expect(roundIsUp(clock, 20000)).toBe(false);
  });
});

describe('the round timer on screen', () => {
  it('drains from full as the round goes, and stays empty past its end', () => {
    expect(roundTime(PVP.turnMs, 0).share).toBe(1);
    expect(roundTime(PVP.turnMs, PVP.turnMs / 2).share).toBeCloseTo(0.5);
    expect(roundTime(PVP.turnMs, PVP.turnMs + 500)).toMatchObject({ left: 0, share: 0 });
  });

  it('warns near the end, counting whole seconds down, each beat fading as its second goes', () => {
    const ends = PVP.turnMs;
    expect(roundTime(ends, ends - UI_TIMING.roundWarnMs - 1).warn).toBe(false);
    expect(roundTime(ends, ends - UI_TIMING.roundWarnMs)).toMatchObject({ warn: true, seconds: Math.ceil(UI_TIMING.roundWarnMs / 1000) });
    expect(roundTime(ends, ends - 8500)).toMatchObject({ seconds: 9, beat: 0.5 });
  });
});
