/**
 * Card details (slice 04): the cards each log line names, each card's place in the action
 * language, and the words the detail panel shows. All of it is read from tuning.ts.
 */
import { describe, expect, it } from 'vitest';
import { CARDS, CARD_ORDER, TUNING, type CardId, type RangeIndex } from '../src/data/tuning';
import { simulate } from '../src/ai/sim';
import { cardEffects, counterCard, flightOf, launchDamage, lockOf } from '../src/rules/cards';
import { cardText, cardsNamed, describeEvent, effectLabel, landsText, logLines, reachText, stopText } from '../src/rules/describe';
import type { GameEvent } from '../src/rules/types';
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
    const lines = logLines(e.events);
    expect(lines.find((l) => l.text.startsWith('reveals Siege Lance'))?.cards).toEqual([
      { card: 'lance', side: 0 },
      { card: 'jammer', side: 0 },
    ]);
    expect(lines.find((l) => l.text.startsWith('Siege Lance hits'))?.cards).toEqual([{ card: 'lance', side: 0 }]);
    expect(lines.find((l) => l.text.startsWith('shields up'))?.cards).toEqual([]);
  });

  it('name the card that shot a missile down, as the defender’s', () => {
    const pd = counterCard('missile')!;
    const ev: GameEvent = { type: 'shotDown', side: 0, target: 1, card: 'torpedo', turn: 3 };
    expect(describeEvent(ev)?.text).toBe(`${CARDS.torpedo.name}: shot down by ${CARDS[pd].name}`);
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
        const label = (id: CardId) => cardEffects(CARDS[id]).map(effectLabel).join(' | ');
        expect(label('web')).toBe('Thrust costs +3 next turn');
        expect(label('aegis')).toBe('blocks 7 this turn');
        expect(label('afterburner')).toBe('range 1 band closer this turn');
        expect(label('reverse')).toBe(`range ${-CARDS.reverse.move!} bands farther this turn`);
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

  it('is on every Tackle card while moves dodge kinetic shots, and on no other card', () => {
    withNumbers([[TUNING, { moveDodge: 1 }]], () => {
      for (const id of CARD_ORDER) expect(cardText(CARDS[id]).endsWith(" Its moves won't dodge kinetic shots."), id).toBe(tackles.includes(id));
    });
  });

  it('goes with the rule, leaving no slot behind', () => {
    withNumbers([[TUNING, { moveDodge: 0 }]], () => {
      for (const id of tackles) expect(cardText(CARDS[id]), id).toMatch(/^[^{}]*\w\.$/);
      for (const id of tackles) expect(cardText(CARDS[id]), id).not.toContain('dodge');
    });
  });
});

describe('detail words', () => {
  it('say when a weapon lands, from its kind’s flight time from each band', () => {
    withNumbers([[TUNING.weapons.missile, { flight: [3, 3, 3] }]], () => {
      expect(flightOf(CARDS.torpedo, 0)).toBe(3);
      expect(landsText(CARDS.torpedo)).toBe('Lands 3 turns after it fires.');
    });
    withNumbers([[TUNING.weapons.kinetic, { flight: [1, 1, 1] }]], () => expect(landsText(CARDS.railgun)).toBe('Lands next turn.'));
    withNumbers([[TUNING.weapons.energy, { flight: [0, 0, 0] }]], () => expect(landsText(CARDS.lance)).toBe('Lands the turn it fires.'));
    withNumbers([[TUNING.weapons.kinetic, { flight: [2, 1, 0], bands: [0.5, 1, 0.5] }]], () =>
      expect(landsText(CARDS.railgun)).toBe('Lands 2 turns later from Long, next turn from Medium, at once from Close.'),
    );
  });

  it('name what stops a shot, or only shields', () => {
    expect(stopText(CARDS.torpedo)).toBe(`${CARDS[counterCard('missile')!].name} stops it as it lands.`);
    expect(stopText(CARDS.railgun)).toBe(`${CARDS[counterCard('kinetic')!].name} stops it as it lands.`);
    expect(stopText(CARDS.lance)).toBe('Only shields stop it.');
  });

  it('say where Tackle fires, from TUNING.tackle.ranges', () => {
    withNumbers([[TUNING.tackle, { ranges: [0, 1, 2] }]], () => expect(reachText(CARDS.web)).toBe('Fires at Long, Medium and Close.'));
    withNumbers([[TUNING.tackle, { ranges: [2] }]], () => expect(reachText(CARDS.web)).toBe('Fires at Close.'));
  });
});
