/**
 * The words on the run's screens: their sentences are src/data/text.ts's, and their numbers come
 * from tuning.ts, as card text's do: change a number and the how-to-play panel says the new one.
 * The expected sentences are filled from the text file, so rewording one breaks no test.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { TEXT } from '../src/data/text';
import { CARDS, CARD_ORDER, HULLS, PERSONAS, RANGE_NAMES, TUNING } from '../src/data/tuning';
import { getAt, setAt } from '../src/dev/tunables';
import { aCard, capital, fill, joinAnd } from '../src/rules/words';
import { causeText, distanceText, extractedText, helpSections, kindRows, outcomeText, share } from '../src/client/screenText';
import { landsIn } from '../src/rules/describe';

const H = TEXT.help;
const helpText = () =>
  helpSections()
    .flatMap((s) => [s.title, ...s.lines.map((l) => l.text)])
    .join('\n');

/** Change config numbers for one test; afterEach puts them back. */
const changed: [string, number][] = [];
function tune(path: string, value: number) {
  changed.push([path, getAt(path)]);
  setAt(path, value);
}
afterEach(() => {
  for (const [path, value] of changed.reverse()) setAt(path, value);
  changed.length = 0;
});

/** The help's line on Tackle, as it reads with the pin rule on or off. */
const tackleLine = (pinned: boolean) =>
  fill(H.tackle, {
    cards: CARD_ORDER.filter((id) => CARDS[id].type === 'tackle').map((id) => CARDS[id].name).join(TEXT.list.comma),
    bands: joinAnd(TUNING.tackle.ranges.map((r) => RANGE_NAMES[r])),
    pin: pinned ? fill(H.tacklePin, { pin: fill(TEXT.tackle.pin, { whose: TEXT.tackle.its }) }) : '',
  });

describe('how to play', () => {
  it('covers the turn, energy, range and weapons, disengaging and the run', () => {
    const titles = helpSections().map((s) => s.title);
    expect(titles).toEqual([H.turnTitle, H.rangeTitle, H.disengageTitle, H.runTitle]);
    const text = helpText();
    for (const line of [H.spendAll, H.resolve, H.shields, H.noRepair, H.loot, H.extract]) expect(text).toContain(line);
    // The point the first outside playtest missed is drawn bright.
    expect(helpSections()[0].lines.find((l) => l.text === H.spendAll)?.strong).toBe(true);
  });

  it('says the numbers tuning.ts holds', () => {
    const t = TUNING;
    const text = helpText();
    expect(text).toContain(fill(H.refill, { hand: t.handSize, energy: t.energyPerTurn, max: t.energyMax }));
    expect(text).toContain(fill(H.commit, { hand: t.handSize, brace: t.brace.shield, redraw: t.redraw.cost }));
    const tolls = [0, 1, 2].map((r) => fill(H.tollAt, { toll: t.disengage.toll[r], band: RANGE_NAMES[r] }));
    expect(text).toContain(fill(H.toll, { tolls: joinAnd(tolls), barred: '' }));
  });

  it('follows a change to the numbers', () => {
    tune('TUNING.energyMax', 9);
    tune('TUNING.disengage.toll.2', 5);
    tune('TUNING.redraw.cost', 4);
    const text = helpText();
    expect(text).toContain(fill(H.refill, { hand: TUNING.handSize, energy: TUNING.energyPerTurn, max: 9 }));
    expect(text).toContain(fill(H.tollAt, { toll: 5, band: RANGE_NAMES[2] }));
    expect(text).toContain(fill(H.commit, { hand: TUNING.handSize, brace: TUNING.brace.shield, redraw: 4 }));
  });

  it('says where you cannot disengage when the rule bars a band', () => {
    const barred = fill(H.barred, { bands: RANGE_NAMES[2] });
    expect(helpText()).not.toContain(barred);
    tune('TUNING.disengage.closest', 1);
    const tolls = [0, 1].map((r) => fill(H.tollAt, { toll: TUNING.disengage.toll[r], band: RANGE_NAMES[r] }));
    expect(helpText()).toContain(fill(H.toll, { tolls: joinAnd(tolls), barred }));
  });

  it('says Tackle stops moves from dodging, while that rule is on', () => {
    tune('TUNING.moveDodge', 1);
    expect(helpText()).toContain(tackleLine(true));
    tune('TUNING.moveDodge', 0);
    expect(helpText()).toContain(tackleLine(false));
  });

  it("tables each weapon kind's bands and flight from TUNING.weapons", () => {
    const rows = kindRows();
    expect(rows.map((r) => r.kind)).toEqual(['missile', 'kinetic', 'energy']);
    for (const row of rows) {
      const w = TUNING.weapons[row.kind];
      expect(row.shares).toEqual(w.bands.map(share));
      expect(row.flight).toEqual(w.flight);
    }
    expect(rows[0].stoppedBy).toBe(CARDS.pointDefense.name);
    expect(rows[1].stoppedBy).toBe(CARDS.evasive.name);
    expect(rows[2].stoppedBy).toBe(H.shieldsOnly);
    tune('TUNING.weapons.missile.bands.2', 0);
    expect(kindRows()[0].shares[2]).toBe(H.shares.none);
  });

  it('says when a kind whose flight differs by band lands from each, and tables the rest in one phrase', () => {
    for (const [r, n] of [2, 1, 0].entries()) tune(`TUNING.weapons.kinetic.flight.${r}`, n);
    for (const r of [0, 1, 2]) tune(`TUNING.weapons.missile.flight.${r}`, 2);
    const [missile, kinetic] = kindRows();
    expect([missile.byBand, missile.lands]).toEqual([false, fill(TEXT.lands.later, { turns: 2 })]);
    expect([kinetic.byBand, kinetic.lands]).toEqual([true, H.byDistance]);
    const from = [2, 1, 0].map((n, r) => fill(TEXT.lands.from, { when: landsIn(n), band: RANGE_NAMES[r] }));
    expect(helpText()).toContain(fill(H.distance, { kind: capital(TEXT.kinds.kinetic), from: joinAnd(from) }));
    for (const r of [0, 1, 2]) tune(`TUNING.weapons.kinetic.flight.${r}`, 1);
    expect(kindRows()[1].lands).toBe(TEXT.lands.next);
    expect(distanceText()).toBe('');
  });
});

describe('what destroyed you', () => {
  const D = TEXT.destroyed;
  const hit = (card: 'lance' | 'autocannon', hull: 'corvette' | 'frigate') =>
    capital(fill(D.hitBy, { card: aCard(card), ship: fill(D.ship, { hull: HULLS[hull].name }) }));

  it('names the pilot only if your sensors identified it', () => {
    const [first, pilot] = causeText({ card: 'lance', hullClass: 'corvette', pilot: { kind: 'npc', persona: 'marrow' }, mutual: false });
    expect(first).toBe(fill(D.lastHull, { hit: hit('lance', 'corvette') }));
    expect(pilot).toContain(PERSONAS.marrow.name);
    expect(causeText({ card: 'autocannon', hullClass: 'frigate', pilot: null, mutual: true })).toEqual([
      fill(D.mutual, { hit: hit('autocannon', 'frigate') }),
      D.noPilot,
    ]);
  });

  it('says "a" or "an" by the name', () => {
    expect(aCard('lance')).toBe(fill(TEXT.article.a, { name: CARDS.lance.name }));
    expect(aCard('autocannon')).toBe(fill(TEXT.article.an, { name: CARDS.autocannon.name }));
  });
});

describe('the run between fights', () => {
  const J = TEXT.jump;

  it('says what a fight did to the run', () => {
    expect(outcomeText({ kind: 'kill', hullLost: 7, paid: 1300, lost: 0 })).toBe(fill(J.outcomes.kill, { paid: '1,300' }) + fill(J.cost, { hull: 7 }));
    expect(outcomeText({ kind: 'enemyRan', hullLost: 0, paid: 0, lost: 0 })).toBe(J.outcomes.enemyRan + J.unhurt);
    expect(outcomeText({ kind: 'youRan', hullLost: 2, paid: 0, lost: 0 })).toBe(J.outcomes.youRan + fill(J.cost, { hull: 2 }));
  });

  it('says what an extraction banked', () => {
    const T = TEXT.title;
    expect(extractedText(1, 100, true)).toBe(fill(T.extracted, { encounters: 1, haul: '100', newBest: T.newBest }));
    expect(extractedText(4, 469, false)).toBe(fill(T.extracted, { encounters: 4, haul: '469', newBest: '' }));
  });
});
