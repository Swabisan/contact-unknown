/**
 * The commit you draft at your prompt. Each change is checked against the rules and taken only if
 * they allow it; a refused one leaves a warning. No Phaser, so tests can play with it.
 */
import { TEXT } from '../data/text';
import { validateCommit } from '../rules/encounter';
import type { Commit, PlayerView } from '../rules/types';
import { fill } from '../rules/words';

const F = TEXT.fight;

/** Why a Redraw now would be refused, in the warning's words: a disengage drafted, used this turn already, or too dear; '' if it wouldn't. */
export function redrawRefused(v: PlayerView, draft: Commit): string {
  if (draft.disengage) return F.redrawDisengaging;
  const rr = v.me.redraw;
  if (rr.used) return F.redrawUsed;
  return v.me.energy < rr.cost ? fill(F.redrawCost, { cost: rr.cost }) : '';
}

export class Draft {
  /** Hand indices: the cards to commit. */
  picked = new Set<number>();
  thrust: -1 | 0 | 1 = 0;
  brace = false;
  disengaging = false;
  /** Why the last change was refused, for under your hand; '' when none was. */
  warning = '';

  /** Nothing drafted and nothing refused: a new prompt. */
  reset() {
    this.picked.clear();
    this.thrust = 0;
    this.brace = false;
    this.disengaging = false;
    this.warning = '';
  }

  /** The commit as drafted. */
  commit(): Commit {
    return { cards: [...this.picked], thrust: this.thrust, brace: this.brace, disengage: this.disengaging };
  }

  /** Puts hand card `i` in the commit or takes it out; picking drops a planned disengage. */
  toggleCard(v: PlayerView, i: number) {
    const cards = this.picked.has(i) ? [...this.picked].filter((x) => x !== i) : [...this.picked, i];
    this.tryCommit(v, { ...this.commit(), cards, disengage: false });
  }

  /** Thrust out (-1) or in (1), or take it back if it was already that way. */
  toggleThrust(v: PlayerView, dir: -1 | 1) {
    this.tryCommit(v, { ...this.commit(), thrust: this.thrust === dir ? 0 : dir, disengage: false });
  }

  toggleBrace(v: PlayerView) {
    this.tryCommit(v, { ...this.commit(), brace: !this.brace, disengage: false });
  }

  /** Put a disengage in the commit, which drops everything else, or take it back out. Refused where the rules bar it. */
  toggleDisengage(v: PlayerView) {
    if (!this.disengaging && v.disengage.blocked) {
      this.warning = F.refused[v.disengage.blocked];
    } else if (this.disengaging) {
      this.disengaging = false;
      this.warning = '';
    } else {
      this.picked.clear();
      this.thrust = 0;
      this.brace = false;
      this.disengaging = true;
      this.warning = '';
    }
  }

  /** Whether a Redraw now is refused: used this turn already, or too dear. If it is, the warning says why. */
  refusesRedraw(v: PlayerView): boolean {
    if (this.disengaging) return true; // a disengage drops the rest of the commit: REDRAW is off, and R does nothing
    const why = redrawRefused(v, this.commit());
    if (why) this.warning = why;
    return !!why;
  }

  /** Take `next` as the draft if the rules allow it; otherwise keep the draft and say why not. */
  private tryCommit(v: PlayerView, next: Commit) {
    const error = validateCommit(v.me, next, v.disengage.blocked);
    if (error) {
      this.warning = fill(F.cant, { reason: TEXT.rejects[error] });
      return;
    }
    this.picked = new Set(next.cards);
    this.thrust = next.thrust;
    this.brace = next.brace;
    this.disengaging = next.disengage;
    this.warning = '';
  }
}
