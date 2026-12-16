/**
 * Picking one card from a deck, as the loot screen and the stash step of an extraction do: each
 * different card drawn in full (cardFace), picked by a click, a number key or the arrows, and
 * taken by picking it again, by Enter or by Space.
 */
import type { CardId } from '../data/tuning';
import { cardFace, countById } from './cardFace';
import { grid, Screen } from './ui';

const MAX_CARD = { w: 230, h: 214 };
const GAP = 14;

export abstract class PickScreen<D extends object> extends Screen<D> {
  /** The index of the card picked, among the different cards on show. */
  protected picked: number | null = null;
  private choices: CardId[] = [];
  private take: ((id: CardId) => void) | null = null;

  protected reset() {
    this.picked = null;
  }

  /**
   * Lay out each different card in `cards` in `area`, with `note(id, count)` along its bottom.
   * `tag` marks the picked card; `take` is called with it once it is taken. Returns where the
   * cards end.
   */
  protected picker(
    cards: readonly CardId[],
    area: { x: number; y: number; w: number; h: number },
    tag: string,
    note: (id: CardId, count: number) => string,
    take: (id: CardId) => void,
  ) {
    const choices = countById(cards);
    this.choices = choices.map((c) => c.id);
    this.take = take;
    const at = grid(choices.length, area, MAX_CARD, GAP);
    choices.forEach(({ id, count }, i) => {
      const { x, y } = at.at(i);
      const frame = cardFace(this, this.layer, id, x, y, at.w, at.h, {
        selected: this.picked === i,
        key: i < 9 ? String(i + 1) : undefined,
        tag,
        note: note(id, count),
      });
      this.clickable(frame, `card:${i}`, () => this.choose(i));
    });
    return at.bottom;
  }

  /** The card picked, or null. */
  protected chosen(): CardId | null {
    return this.picked === null ? null : (this.choices[this.picked] ?? null);
  }

  /** Take the picked card, if there is one. */
  protected takeChosen() {
    const id = this.chosen();
    if (id && this.take) this.take(id);
  }

  /** A click or Enter: pick the card, or take it if it is picked already. */
  private choose(i: number) {
    if (this.picked === i) return this.takeChosen();
    this.picked = i;
    this.render();
  }

  protected onFocus(id: string) {
    if (id.startsWith('card:')) this.picked = Number(id.slice(5));
  }

  /** Number keys pick a card, Space takes it. Returns whether the key was the picker's. */
  protected pickKey(key: string): boolean {
    if (/^[1-9]$/.test(key)) {
      const i = Number(key) - 1;
      if (i < this.choices.length) this.focus(`card:${i}`);
      return true;
    }
    if (key === ' ') {
      this.takeChosen();
      return true;
    }
    return false;
  }
}
