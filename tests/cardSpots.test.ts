/**
 * The cards and ability buttons on the fight screen that show their details (src/client/cardSpots.ts):
 * which one shows, under the pointer, the focus or a tutorial step's pin, where its panel docks, and what
 * its projection compares.
 */
import { describe, expect, it } from 'vitest';
import { CARDS, TUNING } from '../src/data/tuning';
import { abilityCost, abilityPlay, cardPlay, dockY, handIndex, lostDodges, revealedBy, shownSpot, spotAt, withAbility, withoutAbility, type Picking, type Spot } from '../src/client/cardSpots';
import { hiddenPanels } from '../src/client/fightPanels';
import { DETAILS, LOG } from '../src/client/fightLayout';
import type { Ability } from '../src/rules/cards';
import { NO_TACKLE } from '../src/rules/encounter';
import { forecast } from '../src/rules/forecast';
import type { Commit, Shot } from '../src/rules/types';
import { viewFor } from '../src/rules/view';
import { commit, encounter, pinBands, pinMoveDodge } from './fixtures';

const spot = (id: string, x: number, y: number, card: Spot['card'] = 'laser', w = 100, h = 40): Spot => ({ id, x, y, w, h, card, ability: null, owner: 0, project: true });
const button = (a: Ability, x: number): Spot => ({ id: `btn:${a}`, x, y: 650, w: 110, h: 44, card: null, ability: a, owner: 0, project: true });
const cover = (x: number, y: number, w: number, h: number): Spot => ({ id: '', x, y, w, h, card: null, ability: null, owner: null, project: false });

const hand = [spot('card:0', 0, 500, 'laser'), spot('card:1', 120, 500, 'railgun')];
const list = spot('list:0', 0, 100, 'torpedo', 200, 18);
const nobody: Picking = { pinned: null, mode: null, focused: null, pointer: null, tapped: null };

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

  it("is an ability's button, as a card is", () => {
    const brace = button('brace', 272);
    expect(spotAt([...hand, brace], { x: 300, y: 660 })).toBe(brace);
  });
});

describe('the spot whose details show', () => {
  it("is a tutorial step's pinned card in your hand, wherever the pointer is", () => {
    const pinned: Picking = { ...nobody, pinned: 'railgun', mode: 'hover', pointer: { x: 10, y: 110 } };
    expect(shownSpot([list, ...hand], pinned)?.id).toBe('card:1');
    expect(shownSpot([list], { ...pinned, pinned: 'torpedo' })).toBeNull();
  });

  it("follows the focus once it moved by key, onto a card or an ability's button only", () => {
    expect(shownSpot([list, ...hand], { ...nobody, mode: 'focus', focused: 'list:0' })).toBe(list);
    expect(shownSpot([list, ...hand], { ...nobody, mode: 'focus', focused: null })).toBeNull();
    expect(shownSpot([cover(0, 0, 10, 10)], { ...nobody, mode: 'focus', focused: '' })).toBeNull();
    expect(shownSpot([...hand, button('in', 148)], { ...nobody, mode: 'focus', focused: 'btn:in' })?.ability).toBe('in');
  });

  it('follows the pointer while it is over the screen, and none after a commit hid them', () => {
    expect(shownSpot(hand, { ...nobody, mode: 'hover', pointer: { x: 10, y: 510 } })?.id).toBe('card:0');
    expect(shownSpot(hand, { ...nobody, mode: 'hover', pointer: null })).toBeNull();
    expect(shownSpot(hand, { ...nobody, pointer: { x: 10, y: 510 } })).toBeNull();
  });

  it('stays on the card last tapped, wherever a redraw puts it, and on none after a tap off every card', () => {
    const tap: Picking = { ...nobody, mode: 'tap', tapped: 'card:1', pointer: { x: 10, y: 510 } };
    expect(shownSpot(hand, tap)?.id).toBe('card:1');
    expect(shownSpot([spot('card:1', 300, 520, 'railgun')], tap)?.id).toBe('card:1');
    expect(shownSpot(hand, { ...tap, tapped: null })).toBeNull();
    expect(shownSpot(hand, { ...tap, tapped: 'card:7' })).toBeNull();
    expect(shownSpot([cover(0, 0, 10, 10)], { ...tap, tapped: '' })).toBeNull();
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

  it('drops a drafted disengage for your card, as picking the card does, and keeps it for theirs', () => {
    // A shot landing now: a disengage escapes it, your Deflector meets it.
    const e = encounter(1, { hand: ['deflector'], energy: 6 }, {});
    e.shots = [{ from: 1, card: 'railgun', damage: 7, launched: 0, lands: 1 }];
    const landing = viewFor(e, 0);
    const leaving = commit({ disengage: true });
    const play = cardPlay(landing, spot('card:0', 0, 500, 'deflector'), leaving, true);
    expect(play).toEqual({ base: forecast(landing, commit()), with: forecast(landing, commit(), { mine: ['deflector'] }) });
    expect(play.with.shield).toBe(CARDS.deflector.shield);
    const theirs = spot('them:0', 0, 300, 'torpedo');
    expect(cardPlay(landing, theirs, leaving, false)).toEqual({ base: forecast(landing, leaving), with: forecast(landing, leaving, { theirs: ['torpedo'] }) });
  });

  it('plays their card alone against your draft', () => {
    const theirs = spot('them:0', 0, 300, 'torpedo');
    expect(cardPlay(v, theirs, commit(), false)).toEqual({ base: forecast(v, commit()), with: forecast(v, commit(), { theirs: ['torpedo'] }) });
  });
});

describe("an ability's projection", () => {
  pinBands();
  pinMoveDodge();
  const kinetic = (lands = 1): Shot => ({ from: 1, card: 'railgun', damage: 7, launched: 0, lands });
  const e = encounter(1, { hand: ['laser', 'deflector'], energy: 6 }, {});
  e.shots = [kinetic()];
  const v = viewFor(e, 0);

  it('puts the ability in your draft as its button would, and takes it out for the forecast without it', () => {
    const draft = commit({ cards: [0], thrust: -1 });
    expect(withAbility(draft, 'in')).toEqual(commit({ cards: [0], thrust: 1 }));
    expect(withoutAbility(draft, 'in')).toEqual(commit({ cards: [0] }));
    expect(withAbility(draft, 'brace')).toEqual(commit({ cards: [0], thrust: -1, brace: true }));
    expect(withAbility(draft, 'disengage')).toEqual(commit({ disengage: true }));
    // A drafted disengage: Thrust or Brace would take it back out.
    expect(withAbility(commit({ disengage: true }), 'brace')).toEqual(commit({ brace: true }));
    expect(withoutAbility(commit({ disengage: true }), 'disengage')).toEqual(commit());
  });

  it('compares the forecast with it against the one without it', () => {
    const draft = commit({ cards: [1] });
    for (const a of ['out', 'in', 'brace', 'disengage'] as const) {
      expect(abilityPlay(v, a, draft)).toEqual({ base: forecast(v, withoutAbility(draft, a)), with: forecast(v, withAbility(draft, a)) });
    }
  });

  it('moves the band with Thrust, and dodges the kinetic shot landing now', () => {
    const play = abilityPlay(v, 'out', commit());
    expect([play.base.range, play.with.range]).toEqual([1, 0]);
    expect([play.base.incoming[0]?.stop, play.with.incoming[0]?.stop]).toEqual([null, 'move']);
  });

  it('raises the shield with Brace, on the shot landing now', () => {
    const play = abilityPlay(v, 'brace', commit());
    expect(play.with.shield).toBe(TUNING.brace.shield);
    expect(play.with.incoming[0]?.blocked).toBe(TUNING.brace.shield);
  });

  it('is refused where the rules refuse it: no energy, Tackle, a toll it can not pay', () => {
    const at = (over: Parameters<typeof encounter>[1]) => viewFor(encounter(2, { hand: ['laser'], ...over }, {}), 0);
    expect(abilityPlay(at({ energy: 0 }), 'brace', commit()).with.refused).toBe('energy');
    expect(abilityPlay(at({ tackle: { ...NO_TACKLE, scramble: true } }), 'out', commit()).with.refused).toBe('scrambledMove');
    expect(abilityPlay(at({ hp: TUNING.disengage.toll[2] }), 'disengage', commit()).with.refused).toBe('noHull');
    expect(abilityPlay(at({}), 'disengage', commit()).with.refused).toBeNull();
  });

  it('leaves the forecast alone for a Redraw, which happens at once', () => {
    const draft = commit({ cards: [0] });
    expect(abilityPlay(v, 'redraw', draft)).toEqual({ base: forecast(v, draft), with: forecast(v, draft) });
  });

  it('costs what the ability alone costs: Thrust more under a Web', () => {
    expect(abilityCost(v, 'in')).toBe(TUNING.thrust.cost);
    expect(abilityCost(v, 'brace')).toBe(TUNING.brace.cost);
    expect(abilityCost(v, 'redraw')).toBe(TUNING.redraw.cost);
    expect(abilityCost(v, 'disengage')).toBe(0);
    const webbed = viewFor(encounter(1, { tackle: { ...NO_TACKLE, web: 2 } }, {}), 0);
    expect(abilityCost(webbed, 'out')).toBe(TUNING.thrust.cost + 2);
  });
});

describe('a dodge your draft loses', () => {
  pinBands();
  pinMoveDodge();
  // At Medium, a kinetic shot landing on you now: your Afterburner alone takes you to Close and dodges it.
  const e = encounter(1, { hand: ['afterburner', 'reverse'], energy: 6 }, {});
  e.shots = [{ from: 1, card: 'railgun', damage: 7, launched: 0, lands: 1 }];
  const v = viewFor(e, 0);
  const afterburner = commit({ cards: [0] });

  it('is the shot your drafted move dodges and that lands once a move cancels it', () => {
    const play = cardPlay(v, spot('card:1', 120, 500, 'reverse'), afterburner, true);
    expect(lostDodges(play.base, play.with)).toEqual([0]);
  });

  it('is none for a move that dodges it itself', () => {
    const play = cardPlay(v, spot('card:1', 120, 500, 'reverse'), commit(), true);
    expect(lostDodges(play.base, play.with)).toEqual([]);
  });

  it('is the shot their Station Keep makes land, holding the range your Thrust would change', () => {
    const theirs = spot('them:0', 0, 300, 'stationKeep');
    const play = cardPlay(v, theirs, commit({ thrust: -1 }), false);
    expect(lostDodges(play.base, play.with)).toEqual([0]);
  });

  it('is none for a disengage, which escapes the shot', () => {
    expect(lostDodges(forecast(v, afterburner), abilityPlay(v, 'disengage', afterburner).with)).toEqual([]);
  });

  it("is, for Thrust, the dodge of your drafted Thrust the other way, which its button replaces", () => {
    // At Close, Thrust out dodges the shot landing now; Thrust in goes nowhere.
    const close = encounter(2, { energy: 6 }, {});
    close.shots = [{ from: 1, card: 'railgun', damage: 7, launched: 0, lands: 1 }];
    const at = viewFor(close, 0);
    const out = commit({ thrust: -1 });
    const play = abilityPlay(at, 'in', out);
    expect(lostDodges(forecast(at, out), play.with)).toEqual([0]);
    // The forecast without the ability has no Thrust at all, so it has no dodge to lose.
    expect(lostDodges(play.base, play.with)).toEqual([]);
  });
});

describe('what a scan shows next round', () => {
  // At Long, with their hull, deck list, hand and energy behind static.
  const e = encounter(0, { hand: ['scan'], energy: 6 }, { hand: ['laser', 'laser'] });
  const v = viewFor(e, 0);
  const hidden = hiddenPanels(v.enemy);
  const scan = spot('card:0', 0, 500, 'scan');
  const levels = (draft: Partial<Commit>) => revealedBy(hidden, cardPlay(v, scan, commit(draft), true)).map((h) => h.level);
  const R = TUNING.reveal;

  it('is each panel at the level it takes you to', () => {
    expect(levels({})).toEqual(hidden.map((h) => h.level).filter((l) => l <= R.byRange[0] + CARDS.scan.scan!));
  });

  it("is only what the rest of your draft doesn't show: Thrust in already reaches Medium", () => {
    const medium = R.byRange[1];
    expect(levels({ thrust: 1 })).toEqual(hidden.map((h) => h.level).filter((l) => l > medium && l <= medium + CARDS.scan.scan!));
    expect(levels({ thrust: 1 })).toEqual([R.hand]);
  });
});
