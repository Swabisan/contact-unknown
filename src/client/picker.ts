/**
 * Picking one card, as the loot screen and the stash step of an extraction do. A card shows in
 * full as slice 04's card panel (cardPanel.ts), the panel the fight shows when you point at a
 * card: the loot's few side by side, all one height; a whole deck as a list, with the picked
 * card's panel beside it. A click, a number key or the arrows pick a card; picking it again,
 * Enter or Space takes it.
 */
import { TEXT } from '../data/text';
import { CARDS, type CardId } from '../data/tuning';
import { countCards } from '../rules/view';
import { fill } from '../rules/words';
import { cardGlyph, kindColor } from './cardList';
import { cardPanelHeight, drawCardPanel } from './cardPanel';
import { hex, mix, P } from './palette';
import { Screen } from './ui';

/** The widest a panel in a row gets, and the gap between panels. */
const ROW = { maxW: 300, gap: 20 };
/** The deck list: its width, the tallest a line gets, the gap before the panel, and the panel's width. */
const LIST = { w: 440, maxRowH: 36, gap: 28, panelW: 360 };

export abstract class PickScreen<D extends object> extends Screen<D> {
  /** The index of the card picked, among the cards on show. */
  protected picked: number | null = null;
  private choices: CardId[] = [];
  private take: ((id: CardId) => void) | null = null;

  protected reset() {
    this.picked = null;
  }

  /**
   * Each card of `cards` as a panel, side by side across `area` from its top, all as tall as the
   * tallest. Its header carries its key, `note(id)`, and `tag` once picked; `take` is called with
   * the card taken. Returns where the panels end.
   */
  protected panelRow(cards: readonly CardId[], area: { x: number; y: number; w: number }, tag: string, note: (id: CardId) => string, take: (id: CardId) => void): number {
    this.choices = [...cards];
    this.take = take;
    const n = cards.length;
    const w = Math.min(ROW.maxW, (area.w - ROW.gap * (n - 1)) / Math.max(1, n));
    const left = area.x + (area.w - (n * w + ROW.gap * (n - 1))) / 2;
    const h = Math.max(0, ...cards.map((id) => cardPanelHeight(this, id, w)));
    cards.forEach((id, i) => {
      const x = left + i * (w + ROW.gap);
      this.panel(id, i, x, area.y, w, h, tag, note(id));
      this.clickable(this.rect(x, area.y, w, h, 0, undefined, 1, 0.001), `card:${i}`, () => this.choose(i));
    });
    return area.y + h;
  }

  /**
   * A deck as a list of its different cards in `area`, one line each with its key, glyph, count and
   * `note(id)`, and the picked card's panel beside the list. `take` is called with the card taken.
   */
  protected panelList(cards: readonly CardId[], area: { x: number; y: number; w: number; h: number }, tag: string, note: (id: CardId) => string, take: (id: CardId) => void) {
    const counts = countCards(cards);
    this.choices = counts.map((c) => c.card);
    this.take = take;
    const rowH = Math.min(LIST.maxRowH, Math.floor(area.h / Math.max(1, counts.length)));
    const glyphs: [CardId, number][] = [];
    counts.forEach(({ card: id, count }, i) => {
      const y = area.y + i * rowH;
      const picked = this.picked === i;
      const row = this.rect(area.x, y, LIST.w, rowH - 4, picked ? mix(P.card, P.you, 0.18) : hex(P.card), picked ? hex(P.you) : hex(P.cardEdge), picked ? 2 : 1);
      const cy = y + (rowH - 4) / 2;
      if (i < 9) this.label(area.x + 10, cy, String(i + 1), 12, P.dim).setOrigin(0, 0.5);
      glyphs.push([id, cy]);
      this.label(area.x + 46, cy, fill(TEXT.count, { count, card: CARDS[id].name }), 14, kindColor(id) ?? P.bright).setOrigin(0, 0.5);
      const words = picked ? fill(TEXT.picker.tagged, { tag, note: note(id) }) : note(id);
      if (words) {
        const t = this.label(0, cy, words, 12, picked ? P.you : P.dim).setOrigin(0, 0.5);
        t.setX(area.x + LIST.w - 10 - t.width);
      }
      this.clickable(row, `card:${i}`, () => this.choose(i));
    });
    // The glyphs after the lines' boxes, so the boxes don't cover them.
    const g = this.graphics();
    for (const [id, cy] of glyphs) cardGlyph(g, id, area.x + 34, cy);

    const px = area.x + LIST.w + LIST.gap;
    const id = this.chosen();
    if (id) this.panel(id, this.picked!, px, area.y, LIST.panelW, 0, tag, note(id));
    else this.label(px, area.y + 6, TEXT.picker.pickOne, 14, P.dim, LIST.panelW);
  }

  /** One card's panel: the picked one in your color, outlined, with `tag` in its header. */
  private panel(id: CardId, i: number, x: number, y: number, w: number, minH: number, tag: string, note: string) {
    const picked = this.picked === i;
    const key = i < 9 ? fill(TEXT.picker.key, { key: i + 1 }) : '';
    const header = `${key}${picked ? fill(TEXT.picker.tagged, { tag, note }) : note}`.toUpperCase();
    const h = drawCardPanel(this, this.layer, { card: id, x, y, w, header, tone: picked ? P.you : P.dim, range: null, minH });
    if (picked) {
      const g = this.graphics();
      g.lineStyle(2, hex(P.you));
      g.strokeRect(x - 3, y - 3, w + 6, h + 6);
    }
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
      if (i < this.choices.length) this.focusOn(`card:${i}`);
      return true;
    }
    if (key === ' ') {
      this.takeChosen();
      return true;
    }
    return false;
  }
}
