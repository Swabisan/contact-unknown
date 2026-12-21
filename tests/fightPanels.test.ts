/** What the fight's panels show (src/client/fightPanels.ts): what your sensors hide, how the threat reads, energy pips. */
import { describe, expect, it } from 'vitest';
import { TUNING } from '../src/data/tuning';
import { SENSOR_SCREENS, theirHandRow } from '../src/client/fightLayout';
import { hiddenPanels, pipStates, threatShift } from '../src/client/fightPanels';
import type { PlayerView } from '../src/rules/types';
import { viewFor } from '../src/rules/view';
import { encounter } from './fixtures';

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
