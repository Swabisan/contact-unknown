/**
 * The words on the run's screens: their sentences are src/data/text.ts's, and their numbers come
 * from tuning.ts, as card text's do: change a number and the how-to-play panel, a cheat sheet,
 * shows the new one. The expected sentences are filled from the text file, so rewording one breaks
 * no test.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { TEXT } from '../src/data/text';
import { CARDS, CARD_ORDER, HULLS, PERSONAS, TUNING, type RangeIndex } from '../src/data/tuning';
import { getAt, setAt } from '../src/dev/tunables';
import { bestRange, damageAt, flightOf } from '../src/rules/cards';
import { aCard, capital, fill, joinCommas } from '../src/rules/words';
import { causeText, cheatSheet, extractedText, kindRows, outcomeText, RESOLVE_STEPS, share } from '../src/client/screenText';

const H = TEXT.help;
const F = TEXT.fight;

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

/** The disengage toll at each band, as the sheet's band table shows it. */
const tolls = () => cheatSheet().disengage.tolls.map((t) => t.toll);

describe('how to play: the cheat sheet', () => {
  it('sets out the turn: draw, commit, reveal, then the steps it resolves in, in order', () => {
    const t = cheatSheet().turn;
    expect([t.commit, t.reveal, t.resolve]).toEqual([H.commit, H.reveal, H.resolve]);
    expect(t.spendAll).toBe(fill(H.spendAll, { max: TUNING.energyMax }));
    expect(t.steps.map((s) => s.step)).toEqual(['disengage', 'maneuvers', 'sensors', 'shields', 'weapons', 'hull']);
    expect(t.steps.map((s) => s.label)).toEqual(RESOLVE_STEPS.map((s) => H.steps[s]));
  });

  it("draws a hand, a turn's energy and the most you hold from tuning.ts, and fills the draw step's words with them", () => {
    const t = cheatSheet().turn;
    expect([t.hand, t.energy, t.max]).toEqual([TUNING.handSize, TUNING.energyPerTurn, TUNING.energyMax]);
    expect(t.draw).toBe(fill(H.draw, { hand: TUNING.handSize, energy: TUNING.energyPerTurn, max: TUNING.energyMax }));
  });

  it("shows what else a commit holds as the fight's buttons, with their numbers", () => {
    const pips = F.pip.repeat(TUNING.redraw.cost);
    expect(cheatSheet().turn.buttons).toEqual([
      fill(F.out, { web: '' }),
      fill(F.in, { web: '' }),
      fill(F.brace, { shield: TUNING.brace.shield }),
      fill(F.redraw, { pips }),
      fill(F.disengage, { toll: F.inspector.key.n }),
      F.commit,
    ]);
  });

  it('follows a change to the numbers', () => {
    tune('TUNING.energyMax', 9);
    tune('TUNING.handSize', 6);
    tune('TUNING.brace.shield', 3);
    tune('TUNING.redraw.cost', 4);
    tune('TUNING.disengage.toll.2', 5);
    const s = cheatSheet();
    expect([s.turn.hand, s.turn.max]).toEqual([6, 9]);
    expect(s.turn.draw).toBe(fill(H.draw, { hand: 6, energy: TUNING.energyPerTurn, max: 9 }));
    expect(s.turn.buttons).toContain(fill(F.brace, { shield: 3 }));
    expect(s.turn.buttons).toContain(fill(F.redraw, { pips: F.pip.repeat(4) }));
    expect(tolls()[2]).toBe(fill(F.toll, { toll: 5 }));
  });

  it('shows the disengage toll at each band, as a band label does, and none where the rule bars it', () => {
    expect(tolls()).toEqual(TUNING.disengage.toll.map((toll) => fill(F.toll, { toll })));
    expect(cheatSheet().disengage.escape).toBe(H.escape);
    tune('TUNING.disengage.closest', 1);
    expect(tolls()).toEqual([fill(F.toll, { toll: TUNING.disengage.toll[0] }), fill(F.toll, { toll: TUNING.disengage.toll[1] }), null]);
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
    tune('TUNING.weapons.energy.bands.1', 1);
    expect(kindRows()[2].full).toEqual([1, 2]);
  });

  it('shows a kind whose flight differs by band from each band, and the rest in one phrase', () => {
    for (const [r, n] of [2, 1, 0].entries()) tune(`TUNING.weapons.kinetic.flight.${r}`, n);
    for (const r of [0, 1, 2]) tune(`TUNING.weapons.missile.flight.${r}`, 2);
    const [missile, kinetic] = kindRows();
    expect([missile.byBand, missile.lands]).toEqual([false, fill(TEXT.lands.later, { turns: 2 })]);
    expect([kinetic.byBand, kinetic.flight]).toEqual([true, [2, 1, 0]]);
    for (const r of [0, 1, 2]) tune(`TUNING.weapons.kinetic.flight.${r}`, 1);
    expect([kindRows()[1].byBand, kindRows()[1].lands]).toEqual([false, TEXT.lands.next]);
  });

  it('says a move dodges kinetic shots and Tackle pins it, while that rule is on', () => {
    tune('TUNING.moveDodge', 1);
    expect(kindRows()[1].orMove).toBe(H.orMove);
    expect(cheatSheet().tackle.pin).toBe(capital(fill(TEXT.tackle.pin, { whose: TEXT.tackle.their })));
    tune('TUNING.moveDodge', 0);
    expect(kindRows()[1].orMove).toBeNull();
    expect(cheatSheet().tackle.pin).toBeNull();
    expect(kindRows().filter((r) => r.orMove)).toEqual([]);
  });

  it('names the Tackle cards, where they fire, and the card that breaks it', () => {
    const t = cheatSheet().tackle;
    expect(t.cards).toBe(joinCommas(CARD_ORDER.filter((id) => CARDS[id].type === 'tackle').map((id) => CARDS[id].name)));
    expect(t.bands).toEqual(TUNING.tackle.ranges);
    expect([t.hold, t.breaker, t.breaks]).toEqual([H.hold, CARDS.jammer.name, TEXT.effects.free]);
    tune('TUNING.tackle.ranges.0', 0);
    expect(cheatSheet().tackle.bands[0]).toBe(0);
  });

  it("says what your sensors show at each band, in the fight's words, and what a scan adds", () => {
    const [hullClass, deckList, hand, energy] = F.reveals;
    expect(cheatSheet().sensors).toEqual([
      { band: 0, seen: hullClass },
      { band: 1, seen: deckList },
      { band: 2, seen: hand },
    ]);
    expect(cheatSheet().scan).toEqual({ card: CARDS.scan.name, seen: energy });
    // A band that shows nothing more than the one before it gets no entry; one that shows two levels names both.
    tune('TUNING.reveal.byRange.1', 1);
    expect(cheatSheet().sensors).toEqual([
      { band: 0, seen: hullClass },
      { band: 2, seen: joinCommas([deckList, hand]) },
    ]);
  });

  it('names what raises a shield', () => {
    const shields = CARD_ORDER.filter((id) => CARDS[id].type === 'shield' && (CARDS[id].shield ?? 0) > 0).map((id) => CARDS[id].name);
    expect(cheatSheet().shields).toEqual({ cards: joinCommas([TEXT.played.brace, ...shields]), note: H.shieldsNote });
  });

  it("draws a real shot at you: the first missile card's, at the band where it hits hardest", () => {
    const missile = CARD_ORDER.find((id) => CARDS[id].kind === 'missile')!;
    const best = bestRange(CARDS[missile]) as RangeIndex;
    expect(cheatSheet().screen.shot).toEqual({ card: missile, damage: damageAt(CARDS[missile], best), landsIn: flightOf(CARDS[missile], best) });
    tune('TUNING.weapons.missile.flight.0', 3);
    expect(cheatSheet().screen.shot.landsIn).toBe(flightOf(CARDS[missile], best));
  });

  it("names each screen between fights by the screen's own words", () => {
    expect(cheatSheet().run.steps).toEqual([
      { name: TEXT.loot.title, text: H.loot },
      { name: TEXT.jump.fightOn, text: H.fightOn },
      { name: TEXT.jump.extract, text: H.extract },
      { name: TEXT.destroyed.title, text: H.destroyed },
    ]);
    expect(cheatSheet().run.noRepair).toBe(H.noRepair);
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
