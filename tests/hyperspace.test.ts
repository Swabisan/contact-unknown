import { describe, expect, it } from 'vitest';
import { PVP, UI_TIMING } from '../src/data/tuning';
import { JumpClock } from '../src/client/hyperspace';
import { jumpTail, type QueueAnswer } from '../src/client/pvp';

const J = UI_TIMING.jump;

describe('the hyperspace jump', () => {
  it('leaves normal space first, however soon the wait answers', () => {
    const clock = new JumpClock(1000);
    clock.dropAt(1000);
    expect(clock.at(1000)).toEqual({ part: 'leave', p: 0 });
    expect(clock.at(1000 + J.leaveMs / 2)).toEqual({ part: 'leave', p: 0.5 });
    expect(clock.at(1000 + J.leaveMs).part).toBe('stretch');
  });

  it('holds the stretch until it is told when to drop out', () => {
    const clock = new JumpClock(0);
    const long = J.leaveMs + 10 * PVP.waitMs;
    expect(clock.at(long)).toEqual({ part: 'stretch', t: long - J.leaveMs });
    clock.dropAt(long);
    expect(clock.at(long)).toEqual({ part: 'drop', p: 0, t: long - J.leaveMs });
    expect(clock.at(long + J.dropMs / 2)).toMatchObject({ part: 'drop', p: 0.5 });
    expect(clock.at(long + J.dropMs)).toEqual({ part: 'done' });
  });

  it('runs the stretch its shortest before dropping out, when the wait answers at once', () => {
    const clock = new JumpClock(0);
    clock.dropAt(0);
    const from = J.leaveMs + J.minStretchMs;
    expect(clock.at(from - 1).part).toBe('stretch');
    expect(clock.at(from)).toMatchObject({ part: 'drop', p: 0 });
  });

  it('keeps the first drop-out it is told', () => {
    const clock = new JumpClock(0);
    const at = J.leaveMs + J.minStretchMs + 500;
    clock.dropAt(at);
    clock.dropAt(at + 5000);
    expect(clock.at(at)).toMatchObject({ part: 'drop', p: 0 });
  });

  it('lasts as long whoever you meet: every queue that answers drops out between waitMs and twice it', () => {
    // When each answer comes, in ms from the jump's start, and how long after it the drop-out begins.
    const unmatched = (r: number) => PVP.waitMs + jumpTail({ kind: 'none' }, () => r);
    const fight = {} as Extract<QueueAnswer, { kind: 'match' }>['fight'];
    const matched = (joinedAt: number) => joinedAt + jumpTail({ kind: 'match', fight, startIn: PVP.waitMs });
    const drops = [unmatched(0), unmatched(0.99), unmatched(0.6), matched(0), matched(PVP.waitMs / 3), matched(PVP.waitMs)];
    for (const at of drops) {
      const clock = new JumpClock(0);
      clock.dropAt(at);
      expect(clock.at(at - 1).part).toBe('stretch');
      expect(clock.at(at).part).toBe('drop');
      expect(at).toBeGreaterThanOrEqual(PVP.waitMs);
      expect(at).toBeLessThanOrEqual(2 * PVP.waitMs);
    }
  });
});
