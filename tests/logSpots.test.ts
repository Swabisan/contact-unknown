/** The fight log as the screen lays it out (src/client/logSpots.ts): each line's id and tone, and each named card across wrapped lines. */
import { describe, expect, it } from 'vitest';
import { TEXT } from '../src/data/text';
import { CARDS } from '../src/data/tuning';
import { P } from '../src/client/palette';
import { lineTone, logIds, placeNames } from '../src/client/logSpots';
import type { LogLine } from '../src/rules/types';

const line = (turn: number, actor: LogLine['actor'], text = ''): LogLine => ({ turn, actor, text, cards: [] });

describe("the log's lines", () => {
  it('are named by their round and their place in it, so an id stays put as the log grows', () => {
    const log = [line(1, 0), line(1, 1), line(2, null), line(2, 0)];
    expect(logIds(log)).toEqual(['log:1:0', 'log:1:1', 'log:2:0', 'log:2:1']);
    expect(logIds([...log, line(3, 1)]).slice(0, 4)).toEqual(logIds(log));
  });

  it('name and color the ship each is about, or neither when it is about no ship', () => {
    expect(lineTone(line(1, 0), 0)).toEqual({ who: TEXT.fight.logYou, tone: P.you });
    expect(lineTone(line(1, 1), 0)).toEqual({ who: TEXT.fight.logEnemy, tone: P.enemy });
    expect(lineTone(line(1, null), 0)).toEqual({ who: '', tone: P.dim });
  });
});

describe('the cards a line names', () => {
  const laser = CARDS.laser.name;
  const railgun = CARDS.railgun.name;

  it('are found in order, each after the one before, on the line they fall on', () => {
    const text = `${laser} and ${laser}`;
    const placed = placeNames(text, [text], [{ card: 'laser', side: 0 }, { card: 'laser', side: 1 }]);
    expect(placed).toEqual([
      { card: 'laser', side: 0, k: 0, pieces: [{ line: 0, from: 0, to: laser.length - 1 }] },
      { card: 'laser', side: 1, k: 1, pieces: [{ line: 0, from: laser.length + 5, to: 2 * laser.length + 4 }] },
    ]);
  });

  it('split into a piece a line where wrapping breaks a name', () => {
    const text = `Hit by ${railgun}`;
    const cut = text.length - 3;
    const placed = placeNames(text, [text.slice(0, cut), text.slice(cut)], [{ card: 'railgun', side: 1 }]);
    expect(placed?.[0].pieces).toEqual([
      { line: 0, from: 7, to: cut - 1 },
      { line: 1, from: 0, to: 2 },
    ]);
  });

  it('skip a name the text lacks, keeping the rest in their places', () => {
    const placed = placeNames(railgun, [railgun], [{ card: 'laser', side: 0 }, { card: 'railgun', side: 1 }]);
    expect(placed?.map((p) => p.k)).toEqual([1]);
  });

  it('stay plain when wrapping changed more than the line breaks', () => {
    expect(placeNames(`${laser} fires`, [laser, 'fires'], [{ card: 'laser', side: 0 }])).toBeNull();
  });
});
