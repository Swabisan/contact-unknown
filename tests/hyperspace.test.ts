/** The hyperspace jump's timeline: the stretch held while the queue runs, the countdown, arriving or being interdicted, and the short jump with no server. */
import { describe, expect, it } from 'vitest';
import { TEXT } from '../src/data/text';
import { PVP, UI_TIMING } from '../src/data/tuning';
import { JumpClock } from '../src/client/hyperspace';
import { arrivingText } from '../src/client/screenText';
import { fill } from '../src/rules/words';

const J = UI_TIMING.jump;
const ETA = PVP.waitMs;

describe('the hyperspace jump', () => {
  it('leaves normal space first, however soon the wait answers', () => {
    const clock = new JumpClock(1000, ETA);
    clock.dropAt(1000);
    expect(clock.at(1000)).toEqual({ part: 'leave', p: 0 });
    expect(clock.at(1000 + J.leaveMs / 2)).toEqual({ part: 'leave', p: 0.5 });
    expect(clock.at(1000 + J.leaveMs).part).toBe('stretch');
  });

  it('holds the stretch until it is told when to drop out', () => {
    const clock = new JumpClock(0, ETA);
    const long = J.leaveMs + 10 * ETA;
    expect(clock.at(long)).toEqual({ part: 'stretch', t: long - J.leaveMs, torn: null });
    clock.dropAt(long);
    expect(clock.at(long)).toEqual({ part: 'drop', p: 0, t: long - J.leaveMs });
    expect(clock.at(long + J.dropMs / 2)).toMatchObject({ part: 'drop', p: 0.5 });
    expect(clock.at(long + J.dropMs)).toEqual({ part: 'done' });
  });

  it('runs the stretch its shortest before dropping out, when the wait answers at once', () => {
    const clock = new JumpClock(0, ETA);
    clock.dropAt(0);
    const from = J.leaveMs + J.minStretchMs;
    expect(clock.at(from - 1).part).toBe('stretch');
    expect(clock.at(from)).toMatchObject({ part: 'drop', p: 0 });
  });

  it('keeps the first drop-out it is told', () => {
    const clock = new JumpClock(0, ETA);
    const at = J.leaveMs + J.minStretchMs + 500;
    clock.dropAt(at);
    clock.dropAt(at + 5000);
    clock.interdict(at + 100);
    expect(clock.interdicted).toBe(false);
    expect(clock.at(at)).toMatchObject({ part: 'drop', p: 0 });
  });
});

describe('arriving at the ETA', () => {
  it('drops out at the ETA when nobody came, however soon the queue said so', () => {
    const clock = new JumpClock(500, ETA);
    clock.arrive(500 + 3000);
    expect(clock.at(500 + ETA - 1).part).toBe('stretch');
    expect(clock.at(500 + ETA)).toMatchObject({ part: 'drop', p: 0 });
    expect(clock.at(500 + ETA + J.dropMs)).toEqual({ part: 'done' });
  });

  it('drops out at once when the queue answers past the ETA', () => {
    const clock = new JumpClock(0, ETA);
    clock.arrive(ETA + 700);
    expect(clock.at(ETA + 699).part).toBe('stretch');
    expect(clock.at(ETA + 700)).toMatchObject({ part: 'drop', p: 0 });
  });

  it('counts down to the arrival, the drop-out included, and never to nothing while the queue runs late', () => {
    const clock = new JumpClock(0, ETA);
    const first = Math.ceil((ETA + J.dropMs) / 1000);
    expect(clock.secondsLeft(0)).toBe(first);
    expect(clock.secondsLeft(1000)).toBe(first - 1);
    // Past the ETA with no answer yet: a drop-out from now is still to come.
    expect(clock.secondsLeft(ETA + 5000)).toBe(Math.ceil(J.dropMs / 1000));
    clock.arrive(ETA + 5000);
    expect(clock.secondsLeft(ETA + 5000 + J.dropMs)).toBe(0);
  });

  it('shows the countdown as minutes and seconds', () => {
    expect(arrivingText(12)).toBe(fill(TEXT.hyperspace.arriving, { countdown: '00:12' }));
    expect(arrivingText(75)).toBe(fill(TEXT.hyperspace.arriving, { countdown: '01:15' }));
  });
});

describe('the short jump with no server', () => {
  it('counts down from its short arrival, told at once, and the count runs out as it arrives', () => {
    const clock = new JumpClock(0, J.offlineEtaMs);
    clock.arrive(0); // nothing to wait for
    const arrival = Math.max(J.offlineEtaMs, J.leaveMs + J.minStretchMs) + J.dropMs;
    expect(clock.secondsLeft(0)).toBe(Math.ceil(arrival / 1000));
    expect(clock.at(arrival - J.dropMs)).toMatchObject({ part: 'drop', p: 0 });
    expect(clock.secondsLeft(arrival - 1)).toBe(1);
    expect(clock.secondsLeft(arrival)).toBe(0);
    expect(clock.at(arrival)).toEqual({ part: 'done' });
  });
});

describe('an interdiction', () => {
  it('tears the stretch open for tearMs, then drops out', () => {
    const clock = new JumpClock(0, ETA);
    const at = J.leaveMs + 2000;
    clock.interdict(at);
    expect(clock.interdicted).toBe(true);
    expect(clock.at(at - 1)).toMatchObject({ part: 'stretch', torn: null });
    expect(clock.at(at)).toMatchObject({ part: 'stretch', torn: 0 });
    expect(clock.at(at + J.tearMs / 2)).toMatchObject({ part: 'stretch', torn: 0.5 });
    expect(clock.at(at + J.tearMs)).toMatchObject({ part: 'drop', p: 0 });
    expect(clock.secondsLeft(at)).toBe(Math.ceil((J.tearMs + J.dropMs) / 1000));
  });

  it('waits for the stretch to tear, when a player is found while the ship is still leaving', () => {
    const clock = new JumpClock(0, ETA);
    clock.interdict(100);
    expect(clock.at(J.leaveMs - 1).part).toBe('leave');
    expect(clock.at(J.leaveMs)).toMatchObject({ part: 'stretch', torn: 0 });
    expect(clock.at(J.leaveMs + J.tearMs)).toMatchObject({ part: 'drop', p: 0 });
  });

  it('keeps the first word: an interdiction after the jump was told to arrive changes nothing', () => {
    const clock = new JumpClock(0, ETA);
    clock.arrive(3000);
    clock.interdict(4000);
    expect(clock.interdicted).toBe(false);
    expect(clock.at(ETA)).toMatchObject({ part: 'drop', p: 0 });
  });
});
