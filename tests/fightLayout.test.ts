import { describe, expect, it } from 'vitest';
import { AREA, BAND_Y, CONTACT, CX, OMINOUS, ominousRoom, PANEL, SHOT, shotLine, shotPlace, THEIR_HAND, theirHandArea, VIEW } from '../src/client/fightLayout';
import { TEXT } from '../src/data/text';
import { HULLS } from '../src/data/tuning';
import { fill } from '../src/rules/words';
import type { Rect } from '../src/client/geometry';

describe('shots in flight on the grid', () => {
  it('waits on the line of the round it lands: theirs fall toward you, yours climb toward them', () => {
    expect([2, 1, 0].map((landsIn) => shotLine(landsIn, false))).toEqual([0, 1, 2]);
    expect([2, 1, 0].map((landsIn) => shotLine(landsIn, true))).toEqual([2, 1, 0]);
    expect(shotLine(5, false)).toBe(0);
  });

  it('puts theirs right of the middle and yours left, growing theirs as they near', () => {
    const far = shotPlace(false, 0, 0, 2);
    const near = shotPlace(false, 2, 0, 0);
    const mine = shotPlace(true, 0, 0, 0);
    expect(far.x).toBeGreaterThan(CX);
    expect(mine.x + SHOT.w * mine.scale).toBeLessThan(CX);
    expect(near.scale).toBeGreaterThan(far.scale);
    expect(far.y).toBe(BAND_Y[0] + SHOT.below);
  });

  it('stacks marks sharing a line two deep, then in columns', () => {
    const [a, b, c] = [0, 1, 2].map((lane) => shotPlace(false, 1, lane, 1));
    expect(b.x).toBe(a.x);
    expect(b.y).toBe(a.y + SHOT.rowGap);
    expect(c.x).toBe(a.x + SHOT.colGap);
    expect(c.y).toBe(a.y);
  });
});

const inside = (r: Rect, box: Rect) => r.x >= box.x && r.y >= box.y && r.x + r.w <= box.x + box.w && r.y + r.h <= box.y + box.h;

describe('the areas the fight draws and the tutorial lights', () => {
  it('keeps each area in its part of the screen', () => {
    for (const r of [AREA.theirDeck, AREA.theirHull, AREA.threat, AREA.onThem, AREA.bands, AREA.inspector, theirHandArea(5)]) expect(inside(r, VIEW)).toBe(true);
    for (const r of [AREA.yourHull, AREA.yourEnergy]) expect(inside(r, PANEL)).toBe(true);
  });

  it("frames their hand's label and every card in it, and one card's room when the hand is empty", () => {
    const area = theirHandArea(3);
    const last = { x: THEIR_HAND.x + 2 * THEIR_HAND.step, y: THEIR_HAND.y, w: THEIR_HAND.w, h: THEIR_HAND.h };
    expect(inside(last, area)).toBe(true);
    expect(area.x).toBeLessThan(THEIR_HAND.label.x);
    expect(theirHandArea(0)).toEqual(theirHandArea(1));
  });
});

describe('the ominous line beside the contact', () => {
  const F = TEXT.fight;
  const charW = (size: number) => size * 0.6021;
  /** How many characters of the line fit beside a contact line of `chars` characters. */
  const roomBeside = (chars: number) => ominousRoom(CONTACT.x + chars * charW(CONTACT.size) + OMINOUS.gap, charW(OMINOUS.size));

  it('shows as many characters as fit before their hull, a gap short of it', () => {
    for (const x of [300, 400, 500]) {
      const room = ominousRoom(x, charW(OMINOUS.size));
      expect(x + room * charW(OMINOUS.size)).toBeLessThanOrEqual(AREA.theirHull.x - OMINOUS.gap);
      expect(x + (room + 1) * charW(OMINOUS.size)).toBeGreaterThan(AREA.theirHull.x - OMINOUS.gap);
    }
  });

  it('has about 34 characters beside an unidentified pilot, and 18 or more beside the longest contact line a player can show', () => {
    const callsigns = TEXT.callsign.first.flatMap((first) => TEXT.callsign.second.map((second) => fill(TEXT.callsign.format, { first, second })));
    const pilots = [...callsigns.map((c) => c.toUpperCase()), TEXT.pilot.humanTag, F.unknownPilot];
    const hulls = [...Object.values(HULLS).map((h) => h.name.toUpperCase()), F.unknownHull];
    const longest = Math.max(...pilots.flatMap((pilot) => hulls.map((hull) => fill(F.contact, { pilot, hull }).length)));
    expect(roomBeside(fill(F.contact, { pilot: F.unknownPilot, hull: 'CORVETTE' }).length)).toBeGreaterThanOrEqual(33);
    expect(roomBeside(longest)).toBeGreaterThanOrEqual(18);
  });
});
