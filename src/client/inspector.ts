/**
 * The deck inspector, drawn over the fight's viewport (I opens and closes it, and so does a click or
 * tap anywhere on it but a card): your whole deck, your hand, your draw pile and your discard, and a
 * key to the icons.
 */
import type * as Phaser from 'phaser';
import { TEXT } from '../data/text';
import { CARDS, type CardId, type WeaponKind } from '../data/tuning';
import { RANGES } from '../rules/bands';
import { bestRange, damageAt, firesAt, flightByBand, flightOf } from '../rules/cards';
import type { CardCount, PlayerView } from '../rules/types';
import { countCards } from '../rules/view';
import { fill } from '../rules/words';
import { cardGlyph, kindColor } from './cardList';
import { AREA, INSPECTOR, VIEW } from './fightLayout';
import { contains, type Rect } from './geometry';
import { bandIcon, counterIcon, kindIcon, meter, runIcon, tackleIcon, timeBadge } from './icons';
import { hex, P } from './palette';
import { byDevice } from './touch';
import { addGraphics, addRect, addText } from './ui';

type Container = Phaser.GameObjects.Container;

const F = TEXT.fight;

/** What the inspector needs of the fight: somewhere to put the cards it lists, and a way to close. */
export interface InspectorHost {
  /** The inspector covers this area: the cards under it show no details. */
  cover(area: Rect): void;
  /** One of your cards, listed here: it shows its details on hover, and focus reaches it. */
  spot(id: string, area: Rect, card: CardId): void;
  close(): void;
}

/**
 * Your deck as a table of damage by band, and your hand and piles grouped by card, so you can count
 * what is left to draw without seeing its order. A key says what each icon means.
 */
export function drawInspector(scene: Phaser.Scene, into: Container, v: PlayerView, host: InspectorHost) {
  const me = v.me;
  const area = AREA.inspector;
  const box = addRect(scene, into, area.x, area.y, area.w, area.h, hex(P.overlay), hex(P.you), 2, 0.97);
  host.cover({ x: box.x, y: box.y, w: box.width, h: box.height });
  // A click or tap on a card listed here reads it, as a finger can't point at one without touching it.
  const listed: Rect[] = [];
  const spot = (id: string, r: Rect, card: CardId) => {
    listed.push(r);
    host.spot(id, r, card);
  };
  box.setInteractive({ useHandCursor: true });
  box.on('pointerdown', (p: Phaser.Input.Pointer) => {
    if (!listed.some((r) => contains(r, p))) queueMicrotask(() => host.close());
  });
  const x0 = VIEW.x + 40;
  const right = VIEW.x + VIEW.w - 40;
  const I = F.inspector;
  const name = addText(scene, into, x0, VIEW.y + 34, I.title, 18, P.bright);
  addText(scene, into, name.x + name.width + 16, VIEW.y + 39, byDevice(I.note, I.noteTouch), 12, P.dim);
  const head = drawKey(scene, into, x0, VIEW.y + 62, right) + 12;
  const listTop = head + 24;

  const deck = countCards(me.build);
  const piles: [string, CardCount[]][] = [
    [fill(I.hand, { count: me.hand.length }), countCards(me.hand)],
    [fill(I.draw, { count: me.deckCount }), me.drawPile],
    [fill(I.discard, { count: me.discardCount }), me.discardPile],
  ];
  const most = Math.max(1, deck.length, ...piles.map(([, cards]) => cards.length));
  const rowH = Math.min(INSPECTOR.rowH, Math.floor((VIEW.y + VIEW.h - 14 - listTop) / most));
  const rowY = (j: number) => listTop + j * rowH + rowH / 2;
  const g = addGraphics(scene, into);

  // Your deck, as a table.
  const cell = (r: number) => x0 + INSPECTOR.cells + r * INSPECTOR.cellGap;
  addText(scene, into, x0, head, fill(I.deck, { count: me.build.length }), 13, P.bright);
  for (const r of RANGES) bandIcon(g, r, cell(r), head + 8, 12, hex(r === v.range ? P.bright : P.dim));
  g.lineStyle(1, hex(P.bright));
  g.strokeRoundedRect(cell(v.range) - INSPECTOR.cellGap / 2 + 2, head - 3, INSPECTOR.cellGap - 4, listTop + deck.length * rowH - head + 3, 4);
  deck.forEach(({ card, count }, j) => {
    const c = CARDS[card];
    const cy = rowY(j);
    spot(`deck:${j}`, { x: x0 - 4, y: cy - rowH / 2, w: INSPECTOR.deckW - 12, h: rowH }, card);
    addText(scene, into, x0, cy, fill(TEXT.count, { count, card: c.name }), 13, kindColor(card) ?? P.text).setOrigin(0, 0.5);
    cardGlyph(g, card, x0 + INSPECTOR.glyph, cy, P.you);
    if (c.type === 'weapon') {
      // A kind whose flight differs by band (kinetic) shows each band's beside its damage; any other, one badge.
      const byBand = flightByBand(c);
      for (const r of RANGES) {
        const best = r === bestRange(c);
        addText(scene, into, cell(r), cy, String(damageAt(c, r)), 13, best ? P.kind[c.kind!] : P.text).setOrigin(0.5, 0.5);
        if (byBand) timeBadge(scene, into, cell(r) + 13, cy, flightOf(c, r), P.kind[c.kind!], 6);
      }
      if (!byBand) timeBadge(scene, into, cell(2) + INSPECTOR.cellGap, cy, flightOf(c, bestRange(c)), P.kind[c.kind!]);
    } else if (c.type === 'tackle') {
      for (const r of RANGES) {
        if (firesAt(c, r)) tackleIcon(g, cell(r), cy, 12, hex(P.text));
        else {
          g.lineStyle(1.5, hex(P.off));
          g.lineBetween(cell(r) - 4, cy + 5, cell(r) + 4, cy - 5);
        }
      }
    } else {
      addText(scene, into, cell(0) - 8, cy, TEXT.types[c.type].toUpperCase(), 12, P.dim).setOrigin(0, 0.5);
    }
  });

  // The piles, one line a card.
  const colX = x0 + INSPECTOR.deckW;
  const colW = (right - colX) / piles.length;
  piles.forEach(([title, cards], i) => {
    const x = colX + i * colW;
    addText(scene, into, x, head, title, 13, P.bright);
    if (!cards.length) addText(scene, into, x, rowY(0), I.empty, 12, P.dim).setOrigin(0, 0.5);
    cards.forEach(({ card, count }, j) => {
      const cy = rowY(j);
      spot(`pile:${i}:${j}`, { x: x - 4, y: cy - rowH / 2, w: colW - 12, h: rowH }, card);
      cardGlyph(g, card, x + 5, cy, P.you);
      addText(scene, into, x + 14, cy, fill(TEXT.count, { count, card: CARDS[card].name }), 13, kindColor(card) ?? P.text).setOrigin(0, 0.5);
    });
  });
}

/** The key to the icons, flowing in rows from (x0, top) to `right`. Returns where it ends. */
function drawKey(scene: Phaser.Scene, into: Container, x0: number, top: number, right: number): number {
  const g = addGraphics(scene, into);
  const ink = hex(P.text);
  const word = (x: number, cy: number, s: string) => addText(scene, into, x, cy, s, 12, P.text).setOrigin(0, 0.5);
  const counter = (kind: WeaponKind) => (x: number, cy: number) => {
    counterIcon(g, kind, x + 6, cy, 12, hex(P.you));
    kindIcon(g, kind, x + 17, cy, 9, hex(P.kind[kind]), 1, true);
  };
  const K = F.inspector.key;
  const items: { w: number; draw: (x: number, cy: number) => void; text: string }[] = [
    { w: 42, draw: (x, cy) => RANGES.forEach((r) => bandIcon(g, r, x + 6 + r * 15, cy, 12, ink)), text: K.band },
    {
      w: 22,
      draw: (x, cy) => {
        bandIcon(g, 1, x + 6, cy, 12, ink);
        word(x + 15, cy, K.n);
      },
      text: K.damage,
    },
    {
      w: 14,
      draw: (x, cy) => {
        g.lineStyle(1, hex(P.bright));
        g.strokeRoundedRect(x, cy - 7, 14, 14, 3);
      },
      text: K.here,
    },
    { w: 16, draw: (x, cy) => timeBadge(scene, into, x + 8, cy, 1, P.text, 8, K.n), text: K.turns },
    { w: 16, draw: (x, cy) => timeBadge(scene, into, x + 8, cy, 0, P.text), text: K.now },
    { w: 12, draw: (x, cy) => tackleIcon(g, x + 6, cy, 12, ink), text: K.tackle },
    { w: 22, draw: counter('missile'), text: K.missile },
    { w: 22, draw: counter('kinetic'), text: K.kinetic },
    {
      w: 27,
      draw: (x, cy) => {
        runIcon(g, x + 6, cy, 12, ink);
        word(x + 14, cy, K.toll);
      },
      text: K.disengage,
    },
    {
      w: 35,
      draw: (x, cy) => {
        kindIcon(g, 'missile', x + 5, cy, 11, ink);
        meter(g, x + 13, cy - 3, 22, 6, 0.5, ink);
      },
      text: K.strength,
    },
  ];
  let x = x0;
  let cy = top + INSPECTOR.keyRow / 2;
  for (const it of items) {
    const t = addText(scene, into, 0, 0, it.text, 12, P.dim).setOrigin(0, 0.5);
    const w = it.w + 5 + t.width;
    if (x > x0 && x + w > right) {
      x = x0;
      cy += INSPECTOR.keyRow;
    }
    it.draw(x, cy);
    t.setPosition(x + it.w + 5, cy);
    x += w + INSPECTOR.keyGap;
  }
  return cy + INSPECTOR.keyRow / 2;
}
