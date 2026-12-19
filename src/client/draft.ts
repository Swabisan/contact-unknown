/**
 * The commit you draft at your prompt, face-down until you commit it: the cards you pick from your
 * hand, Thrust, Brace and a disengage. Each change is held to the rules (validateCommit) and only
 * taken if they allow it; a refused one leaves a warning for under your hand. No Phaser, so
 * tests/draft.test.ts plays with it.
 */
import { TEXT } from '../data/text';
import { validateCommit } from '../rules/encounter';
import type { Commit, PlayerView } from '../rules/types';
import { fill } from '../rules/words';

const F = TEXT.fight;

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

  /** Put hand card `i` in the commit, or take it back out. Picking takes a planned disengage back out of the commit. */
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
    const rr = v.me.redraw;
    if (!rr.used && v.me.energy >= rr.cost) return false;
    this.warning = rr.used ? F.redrawUsed : fill(F.redrawCost, { cost: rr.cost });
    return true;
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
