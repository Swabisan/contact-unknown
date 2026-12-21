/**
 * What the fight's panels show, decided from your view and your draft: which of their panels your sensors
 * hide, the threat your draft would leave, energy pips, your base actions' buttons and the warning over
 * them, and the result box's color. No Phaser; theirSide.ts, yourPanel.ts and resultBox.ts draw them.
 */
import { TEXT } from '../data/text';
import { TUNING } from '../data/tuning';
import type { Ability } from '../rules/cards';
import { other, type PlayerView, type Result, type Side } from '../rules/types';
import { fill } from '../rules/words';
import type { Draft } from './draft';
import { SENSOR_SCREENS, theirHandRow } from './fightLayout';
import type { Rect } from './geometry';
import { P } from './palette';
import { heldText } from './screenText';
import type { ButtonState, PipState } from './ui';

const F = TEXT.fight;

/** A panel of theirs behind sensor static, and the reveal level that shows it. */
export type Hidden = Rect & { level: number };

/** Their panels your sensors can't show yet, each with the reveal level that shows it: hull, deck list, hand, energy. */
export function hiddenPanels(e: PlayerView['enemy']): Hidden[] {
  const hidden: Hidden[] = [];
  if (e.hp === null || e.maxHp === null) hidden.push({ ...SENSOR_SCREENS.hull, level: TUNING.reveal.hull });
  if (!e.deckList) hidden.push({ ...SENSOR_SCREENS.deckList, level: TUNING.reveal.deckList });
  if (!e.hand && e.handCount) hidden.push({ ...theirHandRow(e.handCount), level: TUNING.reveal.hand });
  if (e.energy === null) hidden.push({ ...SENSOR_SCREENS.energy, level: TUNING.reveal.energy });
  return hidden;
}

/**
 * The threat now and as your draft would leave it, when the two differ and both are known; null when the
 * screen shows only the threat now (null itself until their hand shows).
 */
export function threatShift(now: number | null, then: number | null): { now: number; then: number } | null {
  return now === null || then === null || then === now ? null : { now, then };
}

/** Energy pips, one for each point of energy a ship can hold: full, dimmed where your draft spends it, or empty. */
export function pipStates(energy: number, spend = 0): PipState[] {
  return Array.from({ length: TUNING.energyMax }, (_, i) => (i < energy - spend ? 'full' : i < energy ? 'spend' : 'empty'));
}

/** What a button shows: its label, its state, and a second, smaller line under it. */
export interface ButtonLook {
  label: string;
  state: ButtonState;
  sub?: string;
}

/** Your panel's buttons for the abilities, and COMMIT. */
export type ActionButton = Ability | 'commit';

/** Your base actions' buttons at an open prompt, as your draft leaves them; `spend` is the energy it spends. */
export function actionButtons(v: PlayerView, d: Pick<Draft, 'thrust' | 'brace' | 'disengaging'>, spend: number): Record<ActionButton, ButtonLook> {
  const me = v.me;
  const web = me.tackle.web ? fill(F.webCost, { web: me.tackle.web }) : '';
  const rr = me.redraw;
  const redrawOpen = !rr.used && me.energy >= rr.cost && !d.disengaging;
  const toll = v.disengage.toll;
  const run = { range: F.noDisengage, scrambled: F.scrambled, hull: fill(F.cantPay, { toll }), none: fill(F.disengage, { toll }) }[v.disengage.blocked ?? 'none'];
  return {
    out: { label: fill(F.out, { web }), state: d.thrust === -1 ? 'on' : 'idle' },
    in: { label: fill(F.in, { web }), state: d.thrust === 1 ? 'on' : 'idle' },
    brace: { label: fill(F.brace, { shield: TUNING.brace.shield }), state: d.brace ? 'on' : 'idle' },
    redraw: { label: rr.used ? F.redrawSpent : fill(F.redraw, { pips: F.pip.repeat(rr.cost) }), state: redrawOpen ? 'idle' : 'off' },
    disengage: { label: run, state: d.disengaging ? 'on' : v.disengage.blocked ? 'off' : 'idle' },
    // Commit, with the energy the drafted commit leaves you: what you could still spend.
    commit: { label: d.disengaging ? F.commitDisengage : F.commit, state: 'main', sub: d.disengaging ? undefined : fill(F.energyLeft, { energy: me.energy - spend }) },
  };
}

/** A warning over your buttons: its words, shorter words for when it runs too long, its size and its color. */
export interface Warning {
  text: string;
  short?: string;
  size: number;
  tone: string;
}

/** The warning over your buttons: why your draft's last change was refused (`refused`, '' for none), else what Tackle holds you with; null for neither. */
export function yourWarning(refused: string, v: PlayerView): Warning | null {
  if (refused) return { text: refused, size: 13, tone: P.bright };
  const held = heldText(v.me.tackle, TEXT.tackle.your);
  if (!held) return null;
  const when = v.phase === 'commit' ? F.thisTurn : F.nextTurn;
  return { text: fill(F.tackleOnYou, { when, tackle: held }), short: fill(F.tackleOnYouShort, { when, tackle: held }), size: 12, tone: P.enemy };
}

/**
 * The result box's color: the winner's, yours or theirs, and danger red if theirs took your hull; with no
 * winner, or when your connection `dropped`, neither's.
 */
export function resultTone(r: Result, side: Side, dropped: boolean): string {
  if (dropped || r.winner === null) return P.bright;
  if (r.winner === side) return P.you;
  return r.how === 'hull' && r.winner === other(side) ? P.danger : P.enemy;
}
