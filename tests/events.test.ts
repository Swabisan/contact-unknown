/** Every gameplay moment is recorded as an event, and the log is written from them. */
import { describe, expect, it } from 'vitest';
import { TEXT } from '../src/data/text';
import { CARDS, PERSONAS, RANGE_NAMES, TUNING } from '../src/data/tuning';
import { npcCaptain } from '../src/ai/captain';
import { logLines } from '../src/rules/describe';
import { runEncounter } from '../src/rules/driver';
import { applyCommits, newEncounter, rollNpc } from '../src/rules/encounter';
import { mulberry32 } from '../src/rules/rng';
import { fill, joinCommas } from '../src/rules/words';
import type { Encounter, EventType, GameEvent } from '../src/rules/types';
import { viewFor } from '../src/rules/view';
import { NPC, commit, encounter, exchange, nextTurn, pinBands, pinMoveDodge } from './fixtures';

pinBands();
pinMoveDodge();

const ofType = <T extends EventType>(e: Encounter, type: T) =>
  e.events.filter((ev): ev is Extract<GameEvent, { type: T }> => ev.type === type);

describe('events', () => {
  it('a hit records damage, what shields blocked, and who was hit', () => {
    const e = encounter(2, { hand: ['lance', 'laser'] }, { hand: ['deflector'] });
    exchange(e, { cards: [0, 1] }, { cards: [0] });
    const shield = CARDS.deflector.shield!;
    expect(ofType(e, 'shieldsUp')).toMatchObject([{ side: 1, shield }]);
    expect(ofType(e, 'hit')).toMatchObject([
      { side: 0, target: 1, card: 'lance', damage: CARDS.lance.damage, blocked: shield },
      { side: 0, target: 1, card: 'laser', damage: CARDS.laser.damage, blocked: 0 },
    ]);
  });

  it('a slow shot is launched on one turn and lands on a later one', () => {
    const e = encounter(1, { hand: ['railgun'] }, {});
    exchange(e, { cards: [0] }, {});
    const damage = CARDS.railgun.damage;
    expect(ofType(e, 'launched')).toEqual([{ type: 'launched', turn: 1, side: 0, target: 1, card: 'railgun', damage, lands: 2 }]);
    expect(ofType(e, 'hit')).toHaveLength(0);
    nextTurn(e);
    exchange(e, {}, {});
    expect(ofType(e, 'hit')).toMatchObject([{ turn: 2, side: 0, target: 1, card: 'railgun', damage }]);
  });

  it('misses: out of range, shot down, dodged', () => {
    const e = encounter(0, { hand: ['laser'] }, {});
    exchange(e, { cards: [0] }, {});
    expect(ofType(e, 'outOfRange')).toMatchObject([{ side: 0, card: 'laser', range: 0 }]);
    const f = encounter(0, { hand: ['torpedo'] }, { hand: ['pointDefense'] });
    exchange(f, { cards: [0] }, {});
    nextTurn(f);
    exchange(f, {}, {});
    nextTurn(f);
    exchange(f, {}, { cards: [0] });
    expect(ofType(f, 'shotDown')).toMatchObject([{ turn: 3, side: 0, target: 1, card: 'torpedo' }]);
    const g = encounter(1, { hand: ['railgun'] }, { hand: ['evasive'] });
    exchange(g, { cards: [0] }, {});
    nextTurn(g);
    exchange(g, {}, { cards: [0] });
    expect(ofType(g, 'dodged')).toMatchObject([{ turn: 2, side: 0, target: 1, card: 'railgun', by: 'card' }]);
  });

  it('a move’s dodge is a dodged event by the move, and its log line reads differently from Evasive Roll’s', () => {
    const e = encounter(1, { hand: ['railgun', 'autocannon'], energy: 9 }, { hand: ['evasive'] });
    exchange(e, { cards: [0, 1] }, {});
    nextTurn(e);
    exchange(e, {}, { cards: [0], thrust: -1 });
    expect(ofType(e, 'dodged')).toEqual([
      { type: 'dodged', turn: 2, side: 0, target: 1, card: 'railgun', by: 'card' },
      { type: 'dodged', turn: 2, side: 0, target: 1, card: 'autocannon', by: 'move' },
    ]);
    expect(logLines(ofType(e, 'dodged'))).toEqual([
      { turn: 2, actor: 0, text: fill(TEXT.log.dodged, { card: CARDS.railgun.name }), cards: [{ card: 'railgun', side: 0 }] },
      { turn: 2, actor: 0, text: fill(TEXT.log.dodgedByMove, { card: CARDS.autocannon.name }), cards: [{ card: 'autocannon', side: 0 }] },
    ]);
  });

  it('a kinetic hit on a ship that moved under Tackle says so: the event’s pinned, and the log line', () => {
    const e = encounter(1, { hand: ['web', 'railgun', 'autocannon'], energy: 9 }, {});
    exchange(e, { cards: [0, 1, 2] }, {});
    nextTurn(e);
    exchange(e, {}, { thrust: -1, brace: true });
    const { railgun, autocannon } = CARDS;
    const blocked = TUNING.brace.shield;
    expect(ofType(e, 'dodged')).toEqual([]);
    expect(ofType(e, 'hit')).toEqual([
      { type: 'hit', turn: 2, side: 0, target: 1, card: 'railgun', damage: railgun.damage, blocked, pinned: true },
      { type: 'hit', turn: 2, side: 0, target: 1, card: 'autocannon', damage: autocannon.damage, blocked: 0, pinned: false },
    ]);
    const L = TEXT.log;
    expect(logLines(ofType(e, 'hit')).map((l) => l.text)).toEqual([
      fill(L.hit, { card: railgun.name, damage: railgun.damage!, blocked: fill(L.blocked, { blocked }), pinned: L.pinned }),
      fill(L.hit, { card: autocannon.name, damage: autocannon.damage!, blocked: '', pinned: '' }),
    ]);
  });

  it('tackle: it lands, it pulls, and a Jammer breaks it', () => {
    const e = encounter(1, { hand: ['tractor', 'web'] }, { hand: ['jammer'] });
    exchange(e, { cards: [0] }, {});
    expect(ofType(e, 'tackled')).toMatchObject([{ side: 0, target: 1, card: 'tractor' }]);
    nextTurn(e);
    exchange(e, { cards: [0] }, {});
    expect(ofType(e, 'pulled')).toMatchObject([{ turn: 2, side: 1, bands: 1 }]);
    nextTurn(e);
    exchange(e, {}, { cards: [0] });
    expect(ofType(e, 'tackleBroken')).toMatchObject([{ turn: 3, side: 1 }]);
  });

  it('maneuvers and sensors: range change, Station Keep, jamming', () => {
    const e = encounter(0, {}, {});
    exchange(e, { thrust: 1 }, {});
    expect(ofType(e, 'rangeChanged')).toMatchObject([{ from: 0, to: 1 }]);
    const f = encounter(1, { hand: ['stationKeep', 'lock'] }, { hand: ['afterburner', 'jammer'] });
    exchange(f, { cards: [0, 1] }, { cards: [0, 1] });
    expect(ofType(f, 'rangeHeld')).toHaveLength(1);
    expect(ofType(f, 'sensorsJammed')).toMatchObject([{ side: 0 }]);
  });

  it('closing to Close raises the reveal level and identifies the pilot, once', () => {
    const e = encounter(1);
    exchange(e, { thrust: 1 }, {});
    expect(ofType(e, 'revealLevelChanged')).toMatchObject([
      { side: 0, from: 2, to: 3 },
      { side: 1, from: 2, to: 3 },
    ]);
    expect(ofType(e, 'identified')).toMatchObject([{ side: 0 }, { side: 1 }]);
    nextTurn(e);
    exchange(e, {}, {});
    expect(ofType(e, 'identified')).toHaveLength(2);
  });

  it('death by hull ends the encounter', () => {
    const e = encounter(2, { hand: ['lance'] }, { hp: CARDS.lance.damage });
    exchange(e, { cards: [0] }, {});
    expect(ofType(e, 'destroyed')).toMatchObject([{ side: 1 }]);
    expect(e.events.at(-1)).toMatchObject({ type: 'encounterOver', result: { how: 'hull', winner: 0 } });
  });

  it('disengaging: both commits are revealed, then the toll is paid and the encounter ends', () => {
    const e = encounter(1, {}, { hand: ['railgun'] });
    exchange(e, { disengage: true }, { cards: [0] });
    expect(ofType(e, 'revealed')).toMatchObject([
      { side: 0, played: { disengage: true } },
      { side: 1, played: { cards: ['railgun'] } },
    ]);
    expect(ofType(e, 'disengaged')).toMatchObject([{ side: 0, toll: TUNING.disengage.toll[1], escaped: 0 }]);
    expect(ofType(e, 'hit')).toHaveLength(0);
    expect(e.events.at(-1)).toMatchObject({ type: 'encounterOver', result: { how: 'disengage', winner: 1 } });
  });

  it('a rejected commit and each lock-in are recorded, and the lock-in tells nothing', () => {
    const e = encounter(0, { hand: ['lance'], energy: CARDS.lance.cost - 1 }, { hand: ['laser'] });
    applyCommits(e, [commit({ cards: [0] }), commit({ cards: [0] })]);
    expect(ofType(e, 'commitRejected')).toMatchObject([{ side: 0, reason: 'energy' }]);
    expect(logLines(ofType(e, 'commitRejected'))[0].text).toBe(fill(TEXT.log.commitRejected, { reason: TEXT.rejects.energy }));
    expect(ofType(e, 'committed')).toEqual([
      { type: 'committed', side: 0, turn: 1 },
      { type: 'committed', side: 1, turn: 1 },
    ]);
  });

  it('the log is written from the events', () => {
    // The numbers are pinned here, and the sentences filled from the text file, so this checks
    // which sentence each event gets and what fills it, whatever tuning.ts and text.ts say.
    const pinned: [object, Record<string, number>][] = [
      [CARDS.lance, { damage: 5 }],
      [CARDS.laser, { damage: 2 }],
      [CARDS.deflector, { shield: 3 }],
      [CARDS.web, { web: 1 }],
      [TUNING.brace, { shield: 2 }],
    ];
    const saved = pinned.map(([o, v]) => [o, Object.fromEntries(Object.keys(v).map((k) => [k, (o as Record<string, number>)[k]]))] as const);
    for (const [o, v] of pinned) Object.assign(o, v);
    try {
      const e = encounter(2, { hand: ['lance', 'laser', 'web'], energy: 9 }, { hand: ['deflector'] });
      exchange(e, { cards: [0, 1, 2] }, { cards: [0], brace: true });
      nextTurn(e);
      exchange(e, {}, { thrust: -1 });
      expect(viewFor(e, 0).log).toEqual(logLines(e.events));
      const L = TEXT.log;
      const P = TEXT.played;
      const name = (id: keyof typeof CARDS) => CARDS[id].name;
      const npc = fill(TEXT.pilot.npc, { name: PERSONAS[NPC.persona].name });
      expect(viewFor(e, 0).log.map((l) => l.text)).toEqual([
        fill(L.revealed, { played: joinCommas([name('lance'), name('laser'), name('web')]) }),
        fill(L.revealed, { played: joinCommas([name('deflector'), P.brace]) }),
        fill(L.shieldsUp, { shield: 5 }),
        fill(L.tackled, { card: name('web'), effect: fill(L.webbed, { web: 1 }) }),
        fill(L.hit, { card: name('lance'), damage: 5, blocked: fill(L.blocked, { blocked: 5 }), pinned: '' }),
        fill(L.hit, { card: name('laser'), damage: 2, blocked: '', pinned: '' }),
        fill(L.identified, { pilot: npc, habits: fill(L.habits, { blurb: PERSONAS[NPC.persona].blurb }) }),
        fill(L.identified, { pilot: TEXT.pilot.human, habits: '' }),
        fill(L.revealed, { played: P.nothing }),
        fill(L.revealed, { played: P.thrustOut }),
        fill(L.rangeChanged, { from: RANGE_NAMES[2], to: RANGE_NAMES[1] }),
      ]);
    } finally {
      for (const [o, v] of saved) Object.assign(o, v);
    }
  });

  it('the driver hands every event to the screen exactly once, in order', async () => {
    const rng = mulberry32(7);
    const e = newEncounter([rollNpc(rng, { persona: 'marrow' }), rollNpc(rng, { persona: 'quorne' })], rng);
    const seen: GameEvent[] = [];
    const steps: string[] = [];
    await runEncounter(e, [npcCaptain('marrow', rng), npcCaptain('quorne', rng)], rng, {
      maxTurns: 60,
      onEvent: (step, _view, events) => {
        steps.push(step);
        seen.push(...events(0));
      },
    });
    expect(steps.at(-1)).toBe('over');
    expect(seen).toEqual(e.events);
    expect(seen.filter((ev) => ev.type === 'turnStarted')).toHaveLength(e.turn);
  });
});
