/**
 * Where your draft would launch its shots from (slice 16): the forecast's band and Target Lock, which
 * the hand cards, the detail panel and the projections read, held to what the rules do with the same commit.
 */
import { describe, expect, it } from 'vitest';
import { CARDS, type CardId, type RangeIndex } from '../src/data/tuning';
import { flightOf, launchDamage } from '../src/rules/cards';
import { NO_TACKLE, validateCommit } from '../src/rules/encounter';
import { forecast } from '../src/rules/forecast';
import type { Commit, Side, TackleEffect } from '../src/rules/types';
import { viewFor } from '../src/rules/view';
import { commit, encounter, exchange } from './fixtures';

const RANGES: RangeIndex[] = [0, 1, 2];
const GUNS: CardId[] = ['torpedo', 'railgun', 'lance'];
/** Every card that bears on where shots launch from or how hard, doubles included. */
const DRAFTED: CardId[] = ['afterburner', 'reverse', 'stationKeep', 'jammer', 'lock', 'lock'];
const tackle = (t: Partial<TackleEffect> = {}): TackleEffect => ({ ...NO_TACKLE, ...t });
const ON_YOU = [tackle(), tackle({ web: 2 }), tackle({ tractor: 1 }), tackle({ tractor: 2 }), tackle({ scramble: true }), tackle({ web: 2, tractor: 1, scramble: true })];
const ON_THEM = [tackle(), tackle({ tractor: 1 }), tackle({ web: 2, tractor: 1, scramble: true })];

/** Every draft from those cards with every Thrust, your guns fired in each; and a disengage. */
const DRAFTS: Commit[] = [
  commit({ disengage: true }),
  ...([-1, 0, 1] as const).flatMap((thrust) =>
    Array.from({ length: 2 ** DRAFTED.length }, (_, bits) =>
      commit({ thrust, cards: [...GUNS.keys(), ...DRAFTED.flatMap((_, i) => (bits & (1 << i) ? [GUNS.length + i] : []))] }),
    ),
  ),
];

describe('where a draft launches from', () => {
  it('is where the rules fire it from, with its damage and flight, for every draft and Tackle, the enemy holding still', () => {
    const wrong: string[] = [];
    let checked = 0;
    for (const range of RANGES) {
      for (const onYou of ON_YOU) {
        for (const onThem of ON_THEM) {
          for (const draft of DRAFTS) {
            const me = { hand: [...GUNS, ...DRAFTED], energy: 40, hp: 500, tackle: { ...onYou } };
            const e = encounter(range, me, { hand: [...GUNS], energy: 40, hp: 500, tackle: { ...onThem } });
            const v = viewFor(e, 0);
            if (validateCommit(v.me, draft, v.disengage.blocked)) continue; // the screen refuses it too
            const at = forecast(v, draft);
            // The enemy fires everything but doesn't move: its shots launch from the same band.
            exchange(e, draft, { cards: [...GUNS.keys()] });
            checked++;
            const shots = (s: Side) => e.events.flatMap((ev) => (ev.type === 'launched' && ev.side === s ? [`${ev.card} ${ev.damage} T${ev.lands}`] : []));
            const said = (lock: number) =>
              draft.disengage
                ? []
                : GUNS.filter((id) => launchDamage(CARDS[id], at.range, 0) > 0).map(
                    (id) => `${id} ${launchDamage(CARDS[id], at.range, lock)} T${e.turn + flightOf(CARDS[id], at.range)}`,
                  );
            const ok = e.range === at.range && `${shots(0)}` === `${said(at.lock)}` && `${shots(1)}` === `${said(0)}`;
            if (!ok) wrong.push(JSON.stringify({ range, onYou, onThem, draft, at, landed: e.range, mine: shots(0), theirs: shots(1) }));
          }
        }
      }
    }
    expect(wrong.length, `${wrong.length} drafts launch elsewhere than the forecast says; the first: ${wrong[0]}`).toBe(0);
    expect(checked).toBeGreaterThan(5000);
  });

  const hand: CardId[] = ['railgun', 'stationKeep', 'jammer', 'lock'];
  const from = (range: RangeIndex, draft: Partial<Commit>, onYou: Partial<TackleEffect> = {}) => {
    const { range: to, lock, why } = forecast(viewFor(encounter(range, { hand: [...hand], tackle: tackle(onYou) }), 0), commit(draft));
    return { range: to, lock, why };
  };

  it('says why the band moved: your own move, or a Tractor pull alone', () => {
    expect(from(0, {})).toEqual({ range: 0, lock: 0, why: null });
    expect(from(0, { thrust: 1 })).toEqual({ range: 1, lock: 0, why: 'move' });
    expect(from(2, { thrust: 1 }).why).toBe(null); // nowhere closer to go
    expect(from(0, { thrust: 1, cards: [1] })).toEqual({ range: 0, lock: 0, why: null }); // Station Keep holds
    expect(from(0, {}, { tractor: 1 })).toEqual({ range: 1, lock: 0, why: 'pull' }); // pulled, not moving
    expect(from(1, { thrust: -1 }, { tractor: 1 })).toEqual({ range: 1, lock: 0, why: null }); // the pull cancels it
  });

  it('counts a Jammer breaking the Tractor on you, and Station Keep holding against it', () => {
    expect(from(0, { cards: [2] }, { tractor: 1 }).range).toBe(0);
    expect(from(0, { cards: [1] }, { tractor: 1 }).range).toBe(0);
  });

  it('is as it was once the move or the lock is unpicked', () => {
    expect(from(0, { cards: [0, 3], thrust: 1 })).toEqual({ range: 1, lock: CARDS.lock.lock, why: 'move' });
    expect(from(0, { cards: [0] })).toEqual({ range: 0, lock: 0, why: null });
  });
});
