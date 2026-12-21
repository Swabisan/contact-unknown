/**
 * Picking one card, for the loot and stash screens: a few cards as panels side by side, or a whole
 * deck as a list beside the picked card's panel. Picking a card again, Enter or Space takes it.
 */
import type * as Phaser from 'phaser';
import { TEXT } from '../data/text';
import { CARDS, UI_TIMING, type CardId } from '../data/tuning';
import { countCards } from '../rules/view';
import { fill } from '../rules/words';
import { cardGlyph, kindColor } from './cardList';
import { cardPanelHeight, drawCardPanel } from './cardPanel';
import type { Rect } from './geometry';
import { cardHeight, HAND, hoverArea } from './handLayout';
import { approach } from './motion';
import { hex, mix, P } from './palette';
import { addGraphics, Screen } from './ui';

/** The widest a panel in a row gets, the gap between panels, and how bright a lifted panel's edge grows (an alpha of P.bright). */
const ROW = { maxW: 300, gap: 20, edge: 0.6 };
/** The deck list: its width, the tallest a line gets, the gap before the panel, and the panel's width. */
const LIST = { w: 440, maxRowH: 36, gap: 28, panelW: 360 };

/** A panel in a row: what moves as it lifts, and its edge, which brightens as it does. */
interface RowPanel {
  box: Phaser.GameObjects.Container;
  edge: Phaser.GameObjects.Graphics;
}

export abstract class PickScreen<D extends object> extends Screen<D> {
  /** The index of the card picked, among the cards on show. */
  protected picked: number | null = null;
  private choices: CardId[] = [];
  private take: ((id: CardId) => void) | null = null;
  /** The panels of the row drawn this render. */
  private row: RowPanel[] = [];
  /** How far each panel in the row has lifted, 0 → 1, kept across redraws so a lift carries on. */
  private lifts: number[] = [];
  /** The panel in the row under the pointer, or null. */
  private hovered: number | null = null;

  protected reset() {
    this.picked = null;
    this.lifts = [];
  }

  /** A redraw makes the row's pointer areas afresh, so none is under the pointer until it moves. */
  render() {
    this.row = [];
    this.hovered = null;
    super.render();
  }

  update() {
    super.update();
    this.liftRow(this.game.loop.delta);
  }

  /** Each card as a panel side by side across `area`, all as tall as the tallest; `take` gets the card taken. Returns where the row is. */
  protected panelRow(cards: readonly CardId[], area: { x: number; y: number; w: number }, tag: string, note: (id: CardId) => string, take: (id: CardId) => void): Rect {
    this.choices = [...cards];
    this.take = take;
    const n = cards.length;
    const w = Math.min(ROW.maxW, (area.w - ROW.gap * (n - 1)) / Math.max(1, n));
    const left = area.x + (area.w - (n * w + ROW.gap * (n - 1))) / 2;
    const h = Math.max(0, ...cards.map((id) => cardPanelHeight(this, id, w)));
    this.row = cards.map((id, i) => this.rowPanel(id, i, { x: left + i * (w + ROW.gap), y: area.y, w, h }, tag, note(id)));
    this.liftRow(0);
    return { x: left, y: area.y, w: n * w + ROW.gap * (n - 1), h };
  }

  /** Panel `i` of a row, in `at`, ready to lift: its own container, an edge that brightens as it lifts, and its pointer area. */
  private rowPanel(id: CardId, i: number, at: Rect, tag: string, note: string): RowPanel {
    const box = this.add.container(0, 0);
    this.layer.add(box);
    const height = this.panel(id, i, at.x, at.y, at.w, at.h, tag, note, box);
    const edge = addGraphics(this, box).lineStyle(1.5, hex(P.bright)).strokeRect(at.x, at.y, at.w, height);
    // The pointer area covers the panel at rest and lifted, and stays put, so a lifting panel never slides out from under the pointer.
    const area = hoverArea({ x: at.x + at.w / 2, y: at.y + at.h / 2 }, at.w, at.h, HAND.lift);
    const spot = this.rect(area.x, area.y, area.w, area.h, 0, undefined, 1, 0.001);
    this.clickable(spot, `card:${i}`, () => this.choose(i));
    spot.on('pointerover', () => (this.hovered = i));
    spot.on('pointerout', () => {
      if (this.hovered === i) this.hovered = null;
    });
    return { box, edge };
  }

  /** Eases each panel in the row toward its height, as a card in your hand lifts: the one pointed at, or with none, the focused one. */
  private liftRow(delta: number) {
    const up = this.hovered ?? this.focusedCard();
    this.lifts = this.row.map((_, i) => approach(this.lifts[i] ?? 0, i === up ? 1 : 0, delta / UI_TIMING.cards.liftMs));
    this.row.forEach((panel, i) => {
      panel.box.y = -cardHeight(0, this.lifts[i]);
      panel.edge.setAlpha(ROW.edge * this.lifts[i]);
    });
  }

  /** The index of the card the keyboard focus is on, or null. */
  private focusedCard(): number | null {
    const m = /^card:(\d+)$/.exec(this.focus.id ?? '');
    return m ? Number(m[1]) : null;
  }

  /** A deck as a list of its different cards in `area`, with the picked card's panel beside it; `take` gets the card taken. */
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

  /** One card's panel, into `into`: the picked one in your color, outlined, with `tag` in its header. Returns its height. */
  private panel(id: CardId, i: number, x: number, y: number, w: number, minH: number, tag: string, note: string, into = this.layer): number {
    const picked = this.picked === i;
    const key = i < 9 ? fill(TEXT.picker.key, { key: i + 1 }) : '';
    const header = `${key}${picked ? fill(TEXT.picker.tagged, { tag, note }) : note}`.toUpperCase();
    const h = drawCardPanel(this, into, { card: id, x, y, w, header, tone: picked ? P.you : P.dim, range: null, minH });
    if (picked) addGraphics(this, into).lineStyle(2, hex(P.you)).strokeRect(x - 3, y - 3, w + 6, h + 6);
    return h;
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
