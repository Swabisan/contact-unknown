/**
 * Card details (slice 04): the cards each log line names, each card's place in the action
 * language, and the words the detail panel shows. The numbers are read from tuning.ts and the
 * sentences from src/data/text.ts, so rewording one breaks no test.
 */
import { describe, expect, it } from 'vitest';
import { TEXT } from '../src/data/text';
import { CARDS, CARD_ORDER, RANGE_NAMES, TUNING, type CardId, type RangeIndex } from '../src/data/tuning';
import { simulate } from '../src/ai/sim';
import { cardEffects, counterCard, flightOf, launchDamage, lockOf } from '../src/rules/cards';
import { cardText, cardsNamed, describeEvent, effectLabel, landsFromEach, landsText, logLines, reachText, stillText, stopText } from '../src/rules/describe';
import { distanceText, kindRows } from '../src/client/screenText';
import type { GameEvent } from '../src/rules/types';
import { capital, fill, joinAnd } from '../src/rules/words';
import { encounter, exchange } from './fixtures';

/** Run `fn` with some config numbers changed, then put them back. */
function withNumbers(changes: [object, Record<string, unknown>][], fn: () => void) {
  const saved = changes.map(([o, v]) => [o, Object.fromEntries(Object.keys(v).map((k) => [k, (o as Record<string, unknown>)[k]]))] as const);
  for (const [o, v] of changes) Object.assign(o, v);
  try {
    fn();
  } finally {
    for (const [o, v] of saved) Object.assign(o, v);
  }
}

describe('the cards a log line names', () => {
  it('appear in its text, in order, in every line of 40 AI fights', async () => {
    const events: GameEvent[] = [];
    await simulate({ encounters: 40, onEncounter: (e) => events.push(...e.events) });
    let named = 0;
    for (const ev of events) {
      const line = describeEvent(ev);
      const cards = cardsNamed(ev);
      if (!line) continue;
      let at = 0;
      for (const { card } of cards) {
        const i = line.text.indexOf(CARDS[card].name, at);
        expect(i, `${CARDS[card].name} in "${line.text}"`).toBeGreaterThanOrEqual(0);
        at = i + CARDS[card].name.length;
        named++;
      }
    }
    expect(named).toBeGreaterThan(100);
  });

  it('say which ship played each card', () => {
    const e = encounter(2, { hand: ['lance', 'jammer'], energy: 6 }, { hand: ['deflector'] });
    exchange(e, { cards: [0, 1] }, { cards: [0] });
    // Each line beside the event it was written from.
    const lines = logLines(e.events);
    const logged = e.events.filter((ev) => describeEvent(ev));
    const line = (match: (ev: GameEvent) => boolean) => lines[logged.findIndex(match)];
    expect(line((ev) => ev.type === 'revealed' && ev.side === 0).cards).toEqual([
      { card: 'lance', side: 0 },
      { card: 'jammer', side: 0 },
    ]);
    expect(line((ev) => ev.type === 'hit' && ev.card === 'lance').cards).toEqual([{ card: 'lance', side: 0 }]);
    expect(line((ev) => ev.type === 'shieldsUp').cards).toEqual([]);
  });

  it('name the card that shot a missile down, as the defender’s', () => {
    const pd = counterCard('missile')!;
    const ev: GameEvent = { type: 'shotDown', side: 0, target: 1, card: 'torpedo', turn: 3 };
    expect(describeEvent(ev)?.text).toBe(fill(TEXT.log.shotDown, { card: CARDS.torpedo.name, by: CARDS[pd].name }));
    expect(cardsNamed(ev)).toEqual([
      { card: 'torpedo', side: 0 },
      { card: pd, side: 1 },
    ]);
  });
});

describe('the action language', () => {
  it('gives every card at least one effect', () => {
    for (const id of CARD_ORDER) expect(cardEffects(CARDS[id]), id).not.toHaveLength(0);
  });

  it('shares verbs: Web, Scrambler and Station Keep all stop movement; Afterburner, Hard Reverse and Tractor all move the range', () => {
    const verbs = (id: CardId) => cardEffects(CARDS[id]).map((e) => e.verb);
    for (const id of ['web', 'scrambler', 'stationKeep'] as CardId[]) expect(verbs(id)).toContain('hold');
    for (const id of ['afterburner', 'reverse', 'tractor'] as CardId[]) expect(verbs(id)).toContain('move');
    for (const id of CARD_ORDER.filter((id) => CARDS[id].type === 'weapon')) expect(verbs(id)).toEqual(['hit']);
  });

  it('labels take their numbers from the cards', () => {
    withNumbers(
      [
        [CARDS.web, { web: 3 }],
        [CARDS.aegis, { shield: 7 }],
        [CARDS.afterburner, { move: 1 }],
      ],
      () => {
        const E = TEXT.effects;
        const label = (id: CardId) => cardEffects(CARDS[id]).map(effectLabel).join(' | ');
        expect(label('web')).toBe(fill(E.holdWeb, { web: 3, when: E.nextTurn }));
        expect(label('aegis')).toBe(fill(E.block, { amount: 7 }));
        expect(label('afterburner')).toBe(fill(E.move, { bands: 1, way: E.closer, when: E.thisTurn }));
        expect(label('reverse')).toBe(fill(E.move, { bands: -CARDS.reverse.move!, way: E.farther, when: E.thisTurn }));
      },
    );
  });
});

describe('the damage a projection shows', () => {
  const weapons = CARD_ORDER.filter((id) => CARDS[id].type === 'weapon');

  it('is what the rules launch the shot with, at every band, with no Target Lock, one or two', () => {
    for (const id of weapons) {
      for (const range of [0, 1, 2] as RangeIndex[]) {
        for (const locks of [[], ['lock'], ['lock', 'lock']] as CardId[][]) {
          const hand = [id, ...locks];
          const e = encounter(range, { hand: [...hand], energy: 20 });
          exchange(e, { cards: hand.map((_, i) => i) }, {});
          const launched = e.events.flatMap((ev) => (ev.type === 'launched' ? [ev.damage] : []));
          expect(launched, `${id} at ${range} with ${locks.length} locks`).toEqual([launchDamage(CARDS[id], range, lockOf(hand))]);
        }
      }
    }
  });

  it('stays 0 where a weapon cannot fire, Target Lock or not', () => {
    withNumbers([[TUNING.weapons.missile, { bands: [1, 0.5, 0] }]], () => expect(launchDamage(CARDS.torpedo, 2, 1)).toBe(0));
  });
});

describe('the Tackle pin in card text', () => {
  const tackles = CARD_ORDER.filter((id) => CARDS[id].type === 'tackle');
  const pin = () => fill(TEXT.tackle.cardPin, { pin: capital(fill(TEXT.tackle.pin, { whose: TEXT.tackle.its })) });
  // A scrambled ship can't move, so the pin never bites under a Scrambler: its card leaves it out (the owner, 2026-12-17).
  const pins = tackles.filter((id) => !CARDS[id].scramble);

  it('is on every Tackle card but the Scrambler while moves dodge kinetic shots, and on no other card', () => {
    withNumbers([[TUNING, { moveDodge: 1 }]], () => {
      for (const id of CARD_ORDER) expect(cardText(CARDS[id]).endsWith(pin()), id).toBe(pins.includes(id));
    });
  });

  it('goes with the rule, leaving no slot behind', () => {
    withNumbers([[TUNING, { moveDodge: 0 }]], () => {
      for (const id of tackles) expect(cardText(CARDS[id]), id).not.toMatch(/[{}]/);
      for (const id of tackles) expect(cardText(CARDS[id]), id).not.toContain(pin());
      for (const id of tackles) expect(cardText(CARDS[id]), id).toBe(cardText({ ...CARDS[id], text: CARDS[id].text.replace('{pin}', '') }));
    });
  });
});

describe('detail words', () => {
  const D = TEXT.details;

  it('say when a weapon lands, from its kind’s flight time from each band', () => {
    const L = TEXT.lands;
    withNumbers([[TUNING.weapons.missile, { flight: [3, 3, 3] }]], () => {
      expect(flightOf(CARDS.torpedo, 0)).toBe(3);
      expect(landsText(CARDS.torpedo)).toBe(fill(D.lands, { when: fill(L.later, { turns: 3 }) }));
    });
    withNumbers([[TUNING.weapons.kinetic, { flight: [1, 1, 1] }]], () => expect(landsText(CARDS.railgun)).toBe(fill(D.lands, { when: L.next })));
    withNumbers([[TUNING.weapons.energy, { flight: [0, 0, 0] }]], () => expect(landsText(CARDS.lance)).toBe(fill(D.lands, { when: L.now })));
    withNumbers([[TUNING.weapons.kinetic, { flight: [2, 1, 0], bands: [0.5, 1, 0.5] }]], () => {
      const when = [fill(L.later, { turns: 2 }), L.next, L.now];
      const from = when.map((w, r) => fill(L.from, { when: w, band: RANGE_NAMES[r] }));
      expect(landsText(CARDS.railgun)).toBe(fill(D.lands, { when: joinAnd(from) }));
    });
  });

  it('say when a shot lands in the same words as the how-to-play panel', () => {
    withNumbers([[TUNING.weapons.kinetic, { flight: [2, 1, 0], bands: [0.5, 1, 0.5] }]], () => {
      const from = landsFromEach([0, 1, 2].map((r) => [r as RangeIndex, TUNING.weapons.kinetic.flight[r]]));
      expect(landsText(CARDS.railgun)).toBe(fill(D.lands, { when: from }));
      expect(distanceText()).toBe(fill(TEXT.help.distance, { kind: capital(TEXT.kinds.kinetic), from }));
    });
    expect(landsText(CARDS.torpedo)).toBe(fill(D.lands, { when: kindRows()[0].lands }));
  });

  it('name what stops a shot, or only shields', () => {
    expect(stopText(CARDS.torpedo)).toBe(fill(D.stop, { card: CARDS[counterCard('missile')!].name }));
    expect(stopText(CARDS.railgun)).toBe(fill(D.stop, { card: CARDS[counterCard('kinetic')!].name }));
    expect(stopText(CARDS.lance)).toBe(D.shieldsOnly);
  });

  it('say what a projected band rests on: your move, or a Tractor pull; the enemy holding still, either way', () => {
    expect(stillText(1)).toBe(fill(D.still, { band: RANGE_NAMES[1] }));
    expect(stillText(2, 'pull')).toBe(fill(D.pulled, { band: RANGE_NAMES[2] }));
    expect(D.pulled).not.toBe(D.still);
  });

  it('say where Tackle fires, from TUNING.tackle.ranges', () => {
    withNumbers([[TUNING.tackle, { ranges: [0, 1, 2] }]], () => expect(reachText(CARDS.web)).toBe(fill(D.reach, { bands: joinAnd([...RANGE_NAMES]) })));
    withNumbers([[TUNING.tackle, { ranges: [2] }]], () => expect(reachText(CARDS.web)).toBe(fill(D.reach, { bands: RANGE_NAMES[2] })));
  });
});
