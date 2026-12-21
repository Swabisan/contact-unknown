/** What the fight's panels show (src/client/fightPanels.ts): what your sensors hide, how the threat reads, energy pips, your buttons and the warning over them, and the result box's color. */
import { describe, expect, it } from 'vitest';
import { TEXT } from '../src/data/text';
import { TUNING } from '../src/data/tuning';
import { SENSOR_SCREENS, theirHandRow } from '../src/client/fightLayout';
import { actionButtons, hiddenPanels, pipStates, resultTone, threatShift, yourWarning } from '../src/client/fightPanels';
import { P } from '../src/client/palette';
import { heldText } from '../src/client/screenText';
import type { PlayerView, Result } from '../src/rules/types';
import { viewFor } from '../src/rules/view';
import { fill } from '../src/rules/words';
import { encounter } from './fixtures';

const F = TEXT.fight;

/** The enemy as your view shows it, with these fields as sensors would set them. */
const enemy = (over: Partial<PlayerView['enemy']>): PlayerView['enemy'] => ({ ...viewFor(encounter(0, {}, { hand: ['laser', 'torpedo'] }), 0).enemy, ...over });

describe('their panels your sensors hide', () => {
  it('are each hidden panel, in order, with the level that shows it', () => {
    const hidden = hiddenPanels(enemy({ hp: null, maxHp: null, deckList: null, hand: null, handCount: 2, energy: null }));
    expect(hidden).toEqual([
      { ...SENSOR_SCREENS.hull, level: TUNING.reveal.hull },
      { ...SENSOR_SCREENS.deckList, level: TUNING.reveal.deckList },
      { ...theirHandRow(2), level: TUNING.reveal.hand },
      { ...SENSOR_SCREENS.energy, level: TUNING.reveal.energy },
    ]);
  });

  it('are none once the sensors show everything, and leave out an empty hand', () => {
    expect(hiddenPanels(enemy({ hp: 10, maxHp: 12, deckList: [], hand: ['laser'], handCount: 1, energy: 3 }))).toEqual([]);
    expect(hiddenPanels(enemy({ hp: 10, maxHp: 12, deckList: [], hand: null, handCount: 0, energy: 3 }))).toEqual([]);
  });
});

describe('the threat', () => {
  it('reads as now and projected when your draft changes it', () => {
    expect(threatShift(6, 4)).toEqual({ now: 6, then: 4 });
  });

  it('reads as the number now when the draft leaves it as it is, or either is unknown', () => {
    expect(threatShift(6, 6)).toBeNull();
    expect(threatShift(null, 4)).toBeNull();
    expect(threatShift(6, null)).toBeNull();
  });
});

describe('energy pips', () => {
  it('are full up to the energy, dimmed where the draft spends it, and empty past it', () => {
    const pips = pipStates(4, 1);
    expect(pips).toHaveLength(TUNING.energyMax);
    expect(pips.slice(0, 4)).toEqual(['full', 'full', 'full', 'spend']);
    expect(pips.slice(4).every((p) => p === 'empty')).toBe(true);
  });

  it('spend nothing by default', () => {
    expect(pipStates(2).filter((p) => p === 'spend')).toEqual([]);
  });
});

describe("your base actions' buttons", () => {
  const v = viewFor(encounter(1, { hand: ['laser'], energy: 4 }), 0);
  const draft = { thrust: 0, brace: false, disengaging: false } as const;
  const withView = (over: Partial<PlayerView>): PlayerView => ({ ...v, ...over });

  it('light the moves and Brace your draft holds', () => {
    const b = actionButtons(v, { ...draft, thrust: 1, brace: true }, 0);
    expect([b.out.state, b.in.state, b.brace.state]).toEqual(['idle', 'on', 'on']);
  });

  it('show the energy your draft leaves under COMMIT, and the disengage in its place when you draft one', () => {
    expect(actionButtons(v, draft, 3).commit).toEqual({ label: F.commit, state: 'main', sub: fill(F.energyLeft, { energy: 1 }) });
    expect(actionButtons(v, { ...draft, disengaging: true }, 0).commit).toEqual({ label: F.commitDisengage, state: 'main', sub: undefined });
  });

  it('turn Redraw off once used, too dear, or while disengaging', () => {
    expect(actionButtons(v, draft, 0).redraw.state).toBe('idle');
    expect(actionButtons(withView({ me: { ...v.me, redraw: { ...v.me.redraw, used: true } } }), draft, 0).redraw).toEqual({ label: F.redrawSpent, state: 'off' });
    expect(actionButtons(withView({ me: { ...v.me, energy: v.me.redraw.cost - 1 } }), draft, 0).redraw.state).toBe('off');
    expect(actionButtons(v, { ...draft, disengaging: true }, 0).redraw.state).toBe('off');
  });

  it('say why a disengage is barred, and turn it off', () => {
    const toll = v.disengage.toll;
    expect(actionButtons(v, draft, 0).disengage).toEqual({ label: fill(F.disengage, { toll }), state: 'idle' });
    expect(actionButtons(withView({ disengage: { toll, blocked: 'hull' } }), draft, 0).disengage).toEqual({ label: fill(F.cantPay, { toll }), state: 'off' });
    expect(actionButtons(withView({ disengage: { toll, blocked: 'scrambled' } }), draft, 0).disengage.label).toBe(F.scrambled);
  });

  it('add the Web to Thrust while a Web holds you', () => {
    const webbed = withView({ me: { ...v.me, tackle: { ...v.me.tackle, web: 2 } } });
    expect(actionButtons(webbed, draft, 0).out.label).toBe(fill(F.out, { web: fill(F.webCost, { web: 2 }) }));
  });
});

describe('the warning over your buttons', () => {
  const v = viewFor(encounter(1, { hand: ['laser'] }), 0);

  it("is why your draft's last change was refused, first", () => {
    expect(yourWarning(F.redrawUsed, v)).toEqual({ text: F.redrawUsed, size: 13, tone: P.bright });
  });

  it('is what Tackle holds you with, with shorter words for when it runs long', () => {
    const held = { ...v, me: { ...v.me, tackle: { ...v.me.tackle, web: 2 } } };
    const tackle = heldText(held.me.tackle, TEXT.tackle.your);
    expect(yourWarning('', held)).toEqual({
      text: fill(F.tackleOnYou, { when: F.thisTurn, tackle }),
      short: fill(F.tackleOnYouShort, { when: F.thisTurn, tackle }),
      size: 12,
      tone: P.enemy,
    });
  });

  it('is none with nothing refused and no Tackle on you', () => {
    expect(yourWarning('', v)).toBeNull();
  });
});

describe("the result box's color", () => {
  const result = (over: Partial<Result>): Result => ({ winner: null, how: 'hull', destroyed: [false, false], toll: [0, 0], ...over });

  it("is the winner's, and danger red when theirs took your hull", () => {
    expect(resultTone(result({ winner: 0 }), 0, false)).toBe(P.you);
    expect(resultTone(result({ winner: 1, destroyed: [true, false] }), 0, false)).toBe(P.danger);
    expect(resultTone(result({ winner: 1, how: 'disengage' }), 0, false)).toBe(P.enemy);
  });

  it("is neither's with no winner, or when your connection dropped", () => {
    expect(resultTone(result({ how: 'bothDisengage' }), 0, false)).toBe(P.bright);
    expect(resultTone(result({ winner: 0, how: 'disengage' }), 0, true)).toBe(P.bright);
  });
});
