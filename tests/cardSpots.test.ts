/**
 * The cards on the fight screen that show their details (src/client/cardSpots.ts): which one shows, under
 * the pointer, the focus or a tutorial step's pin, where its panel docks, and what its projection compares.
 */
import { describe, expect, it } from 'vitest';
import { cardPlay, dockY, handIndex, shownSpot, spotAt, type Picking, type Spot } from '../src/client/cardSpots';
import { DETAILS, LOG } from '../src/client/fightLayout';
import { forecast } from '../src/rules/forecast';
import { viewFor } from '../src/rules/view';
import { commit, encounter } from './fixtures';

const spot = (id: string, x: number, y: number, card: Spot['card'] = 'laser', w = 100, h = 40): Spot => ({ id, x, y, w, h, card, owner: 0, project: true });
const cover = (x: number, y: number, w: number, h: number): Spot => ({ id: '', x, y, w, h, card: null, owner: null, project: false });

const hand = [spot('card:0', 0, 500, 'laser'), spot('card:1', 120, 500, 'railgun')];
const list = spot('list:0', 0, 100, 'torpedo', 200, 18);
const nobody: Picking = { pinned: null, mode: null, focused: null, pointer: null };

describe('the spot under the pointer', () => {
  it('is the topmost one there', () => {
    const under = spot('them:0', 0, 500, 'torpedo');
    expect(spotAt([...hand, under], { x: 10, y: 510 })).toBe(under);
    expect(spotAt(hand, { x: 130, y: 510 })?.id).toBe('card:1');
  });

  it('is none under something drawn over the cards, or off every card', () => {
    expect(spotAt([...hand, cover(0, 400, 300, 200)], { x: 10, y: 510 })).toBeNull();
    expect(spotAt(hand, { x: 500, y: 10 })).toBeNull();
  });
});

describe('the spot whose details show', () => {
  it("is a tutorial step's pinned card in your hand, wherever the pointer is", () => {
    const pinned: Picking = { ...nobody, pinned: 'railgun', mode: 'hover', pointer: { x: 10, y: 110 } };
    expect(shownSpot([list, ...hand], pinned)?.id).toBe('card:1');
    expect(shownSpot([list], { ...pinned, pinned: 'torpedo' })).toBeNull();
  });

  it('follows the focus once it moved by key, onto a card only', () => {
    expect(shownSpot([list, ...hand], { ...nobody, mode: 'focus', focused: 'list:0' })).toBe(list);
    expect(shownSpot([list, ...hand], { ...nobody, mode: 'focus', focused: null })).toBeNull();
    expect(shownSpot([cover(0, 0, 10, 10)], { ...nobody, mode: 'focus', focused: '' })).toBeNull();
  });

  it('follows the pointer while it is over the screen, and none after a commit hid them', () => {
    expect(shownSpot(hand, { ...nobody, mode: 'hover', pointer: { x: 10, y: 510 } })?.id).toBe('card:0');
    expect(shownSpot(hand, { ...nobody, mode: 'hover', pointer: null })).toBeNull();
    expect(shownSpot(hand, { ...nobody, pointer: { x: 10, y: 510 } })).toBeNull();
  });
});

describe("the details panel's dock", () => {
  const h = 200;
  const top = LOG.y + DETAILS.top;

  it('is at the top of the log column for a card anywhere else', () => {
    expect(dockY(hand[0], h)).toBe(top);
  });

  it('drops to the bottom of the column for a log name it would cover, and stays up for one below it', () => {
    expect(dockY(spot('log:1:0:0', LOG.x + 12, top + 50, 'laser', 60, 14), h)).toBe(LOG.y + LOG.h - DETAILS.inset - h);
    expect(dockY(spot('log:5:0:0', LOG.x + 12, top + h + 40, 'laser', 60, 14), h)).toBe(top);
  });
});

describe("a card's projection", () => {
  const v = viewFor(encounter(1, { hand: ['laser', 'railgun'], energy: 6 }, { hand: ['torpedo'] }), 0);

  it('reads your hand index from its spot', () => {
    expect(handIndex('card:3')).toBe(3);
    expect(handIndex('list:3')).toBe(-1);
  });

  it('adds your card to your draft, or takes a picked one out of it', () => {
    const draft = commit({ cards: [0] });
    expect(cardPlay(v, hand[1], draft, true)).toEqual({ base: forecast(v, draft), with: forecast(v, draft, { mine: ['railgun'] }) });
    expect(cardPlay(v, hand[0], draft, true)).toEqual({ base: forecast(v, commit()), with: forecast(v, draft) });
  });

  it('plays their card alone against your draft', () => {
    const theirs = spot('them:0', 0, 300, 'torpedo');
    expect(cardPlay(v, theirs, commit(), false)).toEqual({ base: forecast(v, commit()), with: forecast(v, commit(), { theirs: ['torpedo'] }) });
  });
});
