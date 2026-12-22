/**
 * The commit you draft at your prompt (src/client/draft.ts): each change is taken only if the rules
 * allow it, and a refused one says why. Expected warnings are filled from the text file.
 */
import { describe, expect, it } from 'vitest';
import { TEXT } from '../src/data/text';
import { CARDS, TUNING } from '../src/data/tuning';
import { Draft, redrawRefused } from '../src/client/draft';
import { validateCommit } from '../src/rules/encounter';
import type { PlayerView, Ship } from '../src/rules/types';
import { viewFor } from '../src/rules/view';
import { fill } from '../src/rules/words';
import { encounter } from './fixtures';

const F = TEXT.fight;

/** Your view at Medium, holding `hand` with `energy`. */
function view(hand: Ship['hand'], energy = TUNING.energyMax, over: Partial<Ship> = {}): PlayerView {
  return viewFor(encounter(1, { hand, energy, ...over }), 0);
}

describe('drafting a commit', () => {
  it('picks a card into the commit and puts it back', () => {
    const v = view(['laser', 'lock']);
    const d = new Draft();
    d.toggleCard(v, 1);
    d.toggleCard(v, 0);
    expect(d.commit()).toEqual({ cards: [1, 0], thrust: 0, brace: false, disengage: false });
    d.toggleCard(v, 1);
    expect(d.commit().cards).toEqual([0]);
  });

  it('refuses a card it cannot pay for, keeps the draft, and says why', () => {
    expect(CARDS.laser.cost).toBeGreaterThan(0);
    const v = view(['laser'], 0);
    const d = new Draft();
    d.toggleCard(v, 0);
    const error = validateCommit(v.me, { cards: [0], thrust: 0, brace: false, disengage: false }, v.disengage.blocked)!;
    expect(d.picked.size).toBe(0);
    expect(d.warning).toBe(fill(F.cant, { reason: TEXT.rejects[error] }));
  });

  it('clears the warning once a change is taken', () => {
    const d = new Draft();
    d.toggleCard(view(['laser'], 0), 0);
    d.toggleCard(view(['laser']), 0);
    expect(d.warning).toBe('');
    expect(d.picked.has(0)).toBe(true);
  });

  it('thrusts either way, and takes a Thrust back by asking for it again', () => {
    const v = view([]);
    const d = new Draft();
    d.toggleThrust(v, 1);
    expect(d.thrust).toBe(1);
    d.toggleThrust(v, -1);
    expect(d.thrust).toBe(-1);
    d.toggleThrust(v, -1);
    expect(d.thrust).toBe(0);
    d.toggleBrace(v);
    expect(d.brace).toBe(true);
  });

  it('drops everything else for a disengage, and picking anything takes it back out', () => {
    const v = view(['laser']);
    const d = new Draft();
    d.toggleCard(v, 0);
    d.toggleBrace(v);
    d.toggleDisengage(v);
    expect(d.commit()).toEqual({ cards: [], thrust: 0, brace: false, disengage: true });
    d.toggleThrust(v, 1);
    expect(d.commit()).toEqual({ cards: [], thrust: 1, brace: false, disengage: false });
    d.toggleDisengage(v);
    d.toggleDisengage(v);
    expect(d.disengaging).toBe(false);
  });

  it('refuses a disengage the rules bar, saying why', () => {
    const v = view([], TUNING.energyMax, { tackle: { web: 0, tractor: 0, scramble: true } });
    expect(v.disengage.blocked).not.toBeNull();
    const d = new Draft();
    d.toggleDisengage(v);
    expect(d.disengaging).toBe(false);
    expect(d.warning).toBe(F.refused[v.disengage.blocked!]);
  });

  it('refuses a Redraw while a disengage is drafted, as the off REDRAW button does', () => {
    const d = new Draft();
    const v = view([], TUNING.redraw.cost);
    d.toggleDisengage(v);
    expect(d.disengaging).toBe(true);
    expect(d.refusesRedraw(v)).toBe(true);
    // The Redraw button's projection says why.
    expect(redrawRefused(v, d.commit())).toBe(F.redrawDisengaging);
    d.toggleDisengage(v);
    expect(d.refusesRedraw(v)).toBe(false);
    expect(redrawRefused(v, d.commit())).toBe('');
  });

  it('refuses a Redraw once used or too dear, saying which', () => {
    const d = new Draft();
    expect(d.refusesRedraw(view([], TUNING.redraw.cost))).toBe(false);
    expect(d.refusesRedraw(view([], TUNING.redraw.cost - 1))).toBe(true);
    expect(d.warning).toBe(fill(F.redrawCost, { cost: TUNING.redraw.cost }));
    const used = view([]);
    used.me.redraw.used = true;
    expect(d.refusesRedraw(used)).toBe(true);
    expect(d.warning).toBe(F.redrawUsed);
    // The same words for the Redraw button's projection, which refuses without a warning.
    expect(redrawRefused(used, d.commit())).toBe(F.redrawUsed);
    expect(redrawRefused(view([], TUNING.redraw.cost), d.commit())).toBe('');
  });

  it('starts over at a new prompt', () => {
    const v = view(['laser'], 0);
    const d = new Draft();
    d.toggleCard(v, 0);
    d.toggleThrust(view([]), 1);
    d.reset();
    expect(d.commit()).toEqual({ cards: [], thrust: 0, brace: false, disengage: false });
    expect(d.warning).toBe('');
  });
});
