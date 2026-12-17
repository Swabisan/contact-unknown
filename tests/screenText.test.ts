/**
 * The words on the run's screens come from tuning.ts (src/client/screenText.ts), as card text
 * does: change a number and the how-to-play panel says the new one.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { CARDS, TUNING } from '../src/data/tuning';
import { getAt, setAt } from '../src/dev/tunables';
import { causeText, extractedText, helpSections, kindRows, outcomeText, share } from '../src/client/screenText';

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

describe('how to play', () => {
  it('covers the turn, energy, range and weapons, disengaging and the run', () => {
    const titles = helpSections().map((s) => s.title);
    expect(titles).toEqual(['THE TURN', 'RANGE AND WEAPONS', 'DISENGAGING', 'THE RUN']);
    const text = helpText();
    expect(text).toContain('Commit face-down');
    expect(text).toContain('spend all your energy in one turn');
    expect(text).toContain('never repairs');
    expect(text).toContain('extracting banks your haul');
    // The point the first outside playtest missed is drawn bright.
    expect(helpSections()[0].lines.find((l) => l.text.includes('all your energy'))?.strong).toBe(true);
  });

  it('says the numbers tuning.ts holds', () => {
    const text = helpText();
    expect(text).toContain(`refills to ${TUNING.handSize} cards`);
    expect(text).toContain(`gain ${TUNING.energyPerTurn} energy`);
    expect(text).toContain(`up to ${TUNING.energyMax}`);
    expect(text).toContain(`${TUNING.disengage.toll[0]} at Long, ${TUNING.disengage.toll[1]} at Medium and ${TUNING.disengage.toll[2]} at Close`);
  });

  it('follows a change to the numbers', () => {
    tune('TUNING.energyMax', 9);
    tune('TUNING.disengage.toll.2', 5);
    tune('TUNING.redraw.cost', 4);
    const text = helpText();
    expect(text).toContain('up to 9');
    expect(text).toContain('5 at Close');
    expect(text).toContain('Redraw a new hand for 4 energy');
  });

  it('says where you cannot disengage when the rule bars a band', () => {
    expect(helpText()).not.toContain("can't disengage");
    tune('TUNING.disengage.closest', 1);
    expect(helpText()).toContain("1 at Long and 2 at Medium. You can't disengage at Close.");
  });

  it("says Tackle stops moves from dodging, while that rule is on", () => {
    tune('TUNING.moveDodge', 1);
    expect(helpText()).toContain("hinders the enemy's movement next turn, and its moves won't dodge kinetic shots. A Jammer breaks it.");
    tune('TUNING.moveDodge', 0);
    expect(helpText()).toContain("hinders the enemy's movement next turn. A Jammer breaks it.");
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
    tune('TUNING.weapons.missile.bands.2', 0);
    expect(kindRows()[0].shares[2]).toBe('—');
  });

  it('says when a kind whose flight differs by band lands from each, and tables the rest in one phrase', () => {
    for (const [r, n] of [2, 1, 0].entries()) tune(`TUNING.weapons.kinetic.flight.${r}`, n);
    for (const r of [0, 1, 2]) tune(`TUNING.weapons.missile.flight.${r}`, 2);
    const [missile, kinetic] = kindRows();
    expect([missile.byBand, missile.lands]).toEqual([false, 'in 2 turns']);
    expect([kinetic.byBand, kinetic.lands]).toEqual([true, 'by distance']);
    expect(helpText()).toContain('Kinetic shots land in 2 turns from Long, next turn from Medium and at once from Close.');
    for (const r of [0, 1, 2]) tune(`TUNING.weapons.kinetic.flight.${r}`, 1);
    expect(kindRows()[1].lands).toBe('next turn');
    expect(helpText()).not.toContain('shots land');
  });
});

describe('what destroyed you', () => {
  it('names the pilot only if your sensors identified it', () => {
    const [hit, pilot] = causeText({ card: 'lance', hullClass: 'corvette', pilot: { kind: 'npc', persona: 'marrow' }, mutual: false });
    expect(hit).toBe('A Siege Lance from the Corvette took your last hull.');
    expect(pilot).toContain('Kesh Marrow');
    expect(causeText({ card: 'autocannon', hullClass: 'frigate', pilot: null, mutual: true })).toEqual([
      'An Autocannon from the Frigate took your last hull as yours took its: you destroyed each other.',
      'You never identified its pilot.',
    ]);
  });
});

describe('the run between fights', () => {
  it('says what a fight did to the run', () => {
    expect(outcomeText({ kind: 'kill', hullLost: 7, paid: 1300, lost: 0 })).toBe('Enemy destroyed: your haul grows by 1,300. The fight cost you 7 hull.');
    expect(outcomeText({ kind: 'enemyRan', hullLost: 0, paid: 0, lost: 0 })).toContain('only a kill pays haul. You took no damage.');
    expect(outcomeText({ kind: 'youRan', hullLost: 2, paid: 0, lost: 0 })).toBe('You disengaged. The fight cost you 2 hull.');
  });

  it('says what an extraction banked', () => {
    expect(extractedText(1, 100, true)).toBe('Extracted after 1 encounter: 100 banked. A new best score!');
    expect(extractedText(4, 469, false)).toBe('Extracted after 4 encounters: 469 banked.');
  });
});
