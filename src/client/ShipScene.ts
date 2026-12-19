/**
 * Choosing your ship, before a run's first fight: after the title's START RUN, and after the
 * destroyed screen. The five hull classes in a row, each with its silhouette and run hull; under
 * them the picked one's `about` line and the exact deck its run gets (shipChoices in
 * src/rules/run.ts), the stash card marked, and the details of the card pointed at or focused,
 * docked at the right (cardPanel.ts). The deck within a class is rolled, so runs still differ.
 *
 * 1–5, the arrows or a click pick a ship; down goes into its deck. Space, Enter or a second click
 * launches the run; Escape goes back to the title. The class you flew last is picked first.
 */
import type * as Phaser from 'phaser';
import { TEXT } from '../data/text';
import { CARDS, HULLS, type CardId, type HullClassId } from '../data/tuning';
import type { ShipChoice } from '../rules/run';
import { countCards } from '../rules/view';
import { fill } from '../rules/words';
import { cardGlyph, kindColor } from './cardList';
import { drawCardPanel } from './cardPanel';
import { hex, mix, P } from './palette';
import { addGraphics, addRect, addText, Screen, type Next } from './ui';

export interface ShipData {
  /** One for each hull class, in HULLS order: the build its run starts with, stash card included, and its run hull. */
  choices: ShipChoice[];
  /** The stash card, in every deck on offer; null if the stash is empty. */
  stash: CardId | null;
  /** The class picked first: the one you flew last, or null for the first. */
  focus: HullClassId | null;
  /** Launch a run in this class. */
  onLaunch: (hullClass: HullClassId) => Next;
  /** Back to the title. */
  onBack: () => Next;
}

/** The row of ships: its top, height and the gap between tiles, and a silhouette's size and middle in its tile. */
const TILES = { x: 40, y: 104, w: 1200, h: 188, gap: 16, shipY: 76, shipScale: 0.74 };
/** Under the row: the picked ship's words and deck on the left, and the card details' panel on the right. */
const DETAIL = { x: 40, y: 310, w: 760, colW: 372, rowH: 28, perCol: 6 };
const PANEL = { x: 840, y: 310, w: 400 };
/** The lowest a deck line or the panel may reach, above the buttons. */
const BOTTOM = 616;

type Box = { x: number; y: number; w: number; h: number };

/** A color as '#rrggbb', for the ship art. */
const css = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

export class ShipScene extends Screen<ShipData> {
  /** The index of the ship picked, among the choices. */
  private picked = 0;
  /** The card the pointer is over in the picked ship's deck, or null. */
  private hovered: CardId | null = null;
  /** The picked deck's lines, where they are, for the details' outline. */
  private lines: { id: CardId; box: Box }[] = [];
  /** The details' layer: redrawn alone when the pointer moves between cards, so the lines under it stay. */
  private detail: Phaser.GameObjects.Container | null = null;

  constructor() {
    super('ship');
  }

  protected reset() {
    const i = this.props.choices.findIndex((c) => c.build.hullClass === this.props.focus);
    this.picked = Math.max(0, i);
    this.hovered = null;
    this.focus.id = `ship:${this.picked}`;
  }

  private choice(): ShipChoice {
    return this.props.choices[this.picked];
  }

  protected draw() {
    const S = TEXT.ship;
    this.label(40, 26, S.title, 30, P.bright);
    this.label(40, 68, S.intro, 15, P.text, 1200);
    this.drawRow();
    this.drawPicked();

    const name = HULLS[this.choice().build.hullClass].name.toUpperCase();
    this.button('btn:back', 40, 630, 200, 50, S.back, 'idle', () => this.back());
    this.button('btn:launch', 840, 630, 400, 50, fill(S.launch, { hull: name }), 'main', () => this.launch(), 18);
    this.footer(S.footer);

    this.detail = this.add.container(0, 0);
    this.layer.add(this.detail);
    this.drawDetail();
  }

  /** The five ships side by side: key, silhouette, name and run hull, the picked one in your color. */
  private drawRow() {
    const { choices } = this.props;
    const n = choices.length;
    const w = (TILES.w - TILES.gap * (n - 1)) / n;
    choices.forEach((c, i) => {
      const x = TILES.x + i * (w + TILES.gap);
      const y = TILES.y;
      const on = i === this.picked;
      const tile = this.rect(x, y, w, TILES.h, on ? mix(P.card, P.you, 0.18) : hex(P.card), on ? hex(P.you) : hex(P.cardEdge), on ? 2 : 1);
      this.label(x + 10, y + 8, String(i + 1), 12, on ? P.you : P.dim);
      this.ship(c.build.hullClass, on ? P.you : css(mix(P.you, P.dim, 0.55)), x + w / 2, y + TILES.shipY, TILES.shipScale);
      const name = this.label(0, y + 130, HULLS[c.build.hullClass].name.toUpperCase(), 17, on ? P.bright : P.text);
      name.setX(x + (w - name.width) / 2);
      const hull = this.label(0, y + 156, fill(TEXT.ship.hull, { hull: c.maxHp }), 13, on ? P.you : P.dim);
      hull.setX(x + (w - hull.width) / 2);
      this.clickable(tile, `ship:${i}`, () => (on ? this.launch() : this.pick(i)));
    });
  }

  /** The picked ship: its name, run hull and deck size, its `about` line, and its deck, a line for each different card. */
  private drawPicked() {
    const { build, maxHp } = this.choice();
    const hull = HULLS[build.hullClass];
    const D = DETAIL;
    this.label(D.x, D.y, hull.name.toUpperCase(), 26, P.bright);
    this.label(D.x, D.y + 36, fill(TEXT.ship.stats, { hull: maxHp, cards: build.cards.length }), 15, P.you);
    const about = this.label(D.x, D.y + 62, hull.about, 14, P.text, D.w);

    const top = about.y + about.height + 14;
    const counts = countCards(build.cards);
    const perCol = Math.max(D.perCol, Math.ceil(counts.length / 2));
    const rowH = Math.min(D.rowH, Math.floor((BOTTOM - top) / perCol));
    this.lines = [];
    const glyphs: [CardId, number, number][] = [];
    counts.forEach(({ card: id, count }, i) => {
      const x = D.x + Math.floor(i / perCol) * (D.colW + 16);
      const y = top + (i % perCol) * rowH;
      const box = { x, y, w: D.colW, h: rowH - 4 };
      const cy = y + box.h / 2;
      const r = this.rect(box.x, box.y, box.w, box.h, hex(P.card), hex(P.cardEdge));
      glyphs.push([id, x + 16, cy]);
      this.label(x + 30, cy, fill(TEXT.count, { count, card: CARDS[id].name }), 14, kindColor(id) ?? P.bright).setOrigin(0, 0.5);
      if (id === this.props.stash) {
        const note = this.label(0, cy, TEXT.ship.fromStash, 12, P.you).setOrigin(0, 0.5);
        note.setX(x + box.w - 10 - note.width);
      }
      this.lines.push({ id, box });
      // Enter on a line launches, as anywhere on the screen; a click keeps its details up.
      this.clickable(r, `card:${i}`, () => this.launch(), () => this.render());
      r.on('pointerover', () => this.hover(id));
      r.on('pointerout', () => {
        if (this.hovered === id) this.hover(null);
      });
    });
    // The glyphs after the lines' boxes, so the boxes don't cover them.
    const g = this.graphics();
    for (const [id, x, cy] of glyphs) cardGlyph(g, id, x, cy);
  }

  /** The card whose details show: the one pointed at, else the line the focus is on. */
  private shown(): CardId | null {
    if (this.hovered) return this.hovered;
    const m = /^card:(\d+)$/.exec(this.focus.id ?? '');
    return m ? (this.lines[Number(m[1])]?.id ?? null) : null;
  }

  /** The shown card's details in the panel, and its line outlined; or where they will show. */
  private drawDetail() {
    const into = this.detail;
    if (!into) return;
    const id = this.shown();
    const line = this.lines.find((l) => l.id === id);
    if (!id || !line) {
      addRect(this, into, PANEL.x, PANEL.y, PANEL.w, 84, hex(P.space), hex(P.edge));
      addText(this, into, PANEL.x + 14, PANEL.y + 16, TEXT.ship.pointAt, 13, P.dim, PANEL.w - 28);
      return;
    }
    const { build } = this.choice();
    const count = build.cards.filter((c) => c === id).length;
    const header = fill(TEXT.ship.panelHeader, { count, hull: HULLS[build.hullClass].name }).toUpperCase();
    drawCardPanel(this, into, { card: id, x: PANEL.x, y: PANEL.y, w: PANEL.w, header, tone: P.you, range: null });
    const g = addGraphics(this, into);
    g.lineStyle(2, hex(P.you));
    g.strokeRect(line.box.x, line.box.y, line.box.w, line.box.h);
  }

  private hover(id: CardId | null) {
    if (this.hovered === id) return;
    this.hovered = id;
    this.detail?.removeAll(true);
    this.drawDetail();
  }

  private pick(i: number) {
    this.picked = i;
    this.hovered = null;
    this.render();
  }

  protected onFocus(id: string) {
    const m = /^ship:(\d+)$/.exec(id);
    if (m) {
      this.picked = Number(m[1]);
      this.hovered = null;
    }
  }

  protected onKey(key: string) {
    if (/^[1-9]$/.test(key) && Number(key) <= this.props.choices.length) this.focusOn(`ship:${Number(key) - 1}`);
    else if (key === ' ') this.launch();
    else if (key === 'escape') this.back();
  }

  private launch() {
    this.go(this.props.onLaunch(this.choice().build.hullClass));
  }

  private back() {
    this.go(this.props.onBack());
  }
}
