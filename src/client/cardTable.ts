/**
 * The fight's cards that live from render to render: your hand and the face-off. Your hand's
 * cards are dealt from your deck and kept by their ids, lifting while their details show and
 * rising when picked. A commit flies to the face-off; at the reveal theirs drops face-down out
 * of their ship into the row above yours and turns face-up, each card that fired showing the
 * shot it launched. Then the face-off clears.
 */
import type * as Phaser from 'phaser';
import { TEXT } from '../data/text';
import { CARDS, UI_TIMING, type CardId } from '../data/tuning';
import { counters } from '../rules/cards';
import type { Forecast } from '../rules/forecast';
import { other, type Commit, type GameEvent, type PlayerView, type Side } from '../rules/types';
import { drawCardFace } from './cardFace';
import type { Draft } from './draft';
import { CX, FACEOFF, PANEL, PILE, VIEW } from './fightLayout';
import { drawFocusRing } from './focus';
import type { Point, Rect } from './geometry';
import { HAND, cardHeight, handSlot, hoverArea } from './handLayout';
import { tackleIcon } from './icons';
import { drawCardBack, drawShotMark } from './marks';
import { hex, P, paletteName } from './palette';
import { plateTexts } from './screenText';
import { sfx } from './sfx';
import { beatHalo } from './shotsInFlight';
import { addGraphics, addRect, addText } from './ui';
import { wait } from './wait';

const F = TEXT.fight;

type RevealedEvent = Extract<GameEvent, { type: 'revealed' }>;
/** What a card in the face-off did, shown under it: the shot it launched, its Tackle landing, or nothing in range. */
type Outcome = Extract<GameEvent, { type: 'launched' | 'tackled' | 'outOfRange' }>;

/**
 * A card on screen that lives from render to render: in your hand (kept by its id), or in the
 * face-off. `root` is placed and flown by tweens; `body`, inside it, lifts and squashes to turn
 * over, showing `face` or `back`. A plate for a base action is one too, smaller.
 */
interface CardObj {
  root: Phaser.GameObjects.Container;
  shadow: Phaser.GameObjects.Graphics; // under the body, showing as it lifts
  body: Phaser.GameObjects.Container;
  face: Phaser.GameObjects.Container;
  back: Phaser.GameObjects.Container;
  w: number;
  h: number;
  /** What the face was drawn with: redrawn only when this changes. */
  look: string;
  /** Where it rests, or flies to; null until it has a place. */
  at: Point | null;
  lift: number; // 0 → 1: how far it has lifted while its details show
  raise: number; // 0 → 1: how far it has risen as picked
  picked: boolean;
  /** The id of the spot that shows its details (attachSpot); '' for none: a plate, or a card still face-down. */
  spot: string;
  /** In the face-off, what it did, shown under it. */
  tag: Phaser.GameObjects.Container | null;
}

interface RowCard {
  obj: CardObj;
  card: CardId;
  handId: number | null; // its id in your hand; null for theirs
  faceUp: boolean; // theirs start face-down, and show no details until they turn
}

/** One side's commit in the face-off: its cards and its plates. */
interface Row {
  key: string; // the commit it shows: a different one rebuilds it
  cards: RowCard[];
  plates: CardObj[];
  /** Whose it is, up the row's left edge: position and color say it too, but not in the greybox. */
  label: Phaser.GameObjects.Text | null;
}

/** What your hand's cards show this render. */
export interface HandState {
  /** The commit you're drafting, at your prompt: your cards can be picked, and dim when you can't play them. Null otherwise. */
  drafting: Draft | null;
  /** The energy your draft spends. */
  spend: number;
  /** What has the keyboard focus ring, when it shows. */
  focusedId: string | null;
  /** Where your weapons fire from, with your draft's Target Lock: your cards' numbers read it. */
  forecast: Forecast;
}

/** What the table needs of the fight screen. */
export interface TableHost {
  view(): PlayerView | null;
  /** The deck inspector covers the cards: they show no details. */
  inspecting(): boolean;
  /** Where their cards come from and go back to: their ship. */
  origin(): Point;
  /** A card's details hang on this area: it shows them on hover, and `focus` lets Tab and the arrows reach it. */
  spot(id: string, area: Rect, card: CardId, owner: Side, focus: boolean): void;
  /** Your card at hand index `i` is picked by a click on this area, or Enter on its focus stop. */
  pickArea(i: number, area: Rect): void;
}

export class CardTable {
  private readonly scrim: Phaser.GameObjects.Rectangle; // dims the viewport behind the face-off
  private readonly layer: Phaser.GameObjects.Container;
  private hand = new Map<number, CardObj>(); // your hand's cards, by their ids
  private mineRow: Row | null = null; // your commit in the face-off
  private theirRow: Row | null = null; // theirs, from the reveal
  private tagHalos: Phaser.GameObjects.Graphics[] = []; // the rings beating round face-off shots that land on you this turn
  private rowLanded = 0; // scene time your commit reaches the face-off
  private sent: Commit | null = null; // the commit you sent, until the rules' copy comes back in the view
  private redrew = new Set<Side>(); // ships that redrew this turn, from the redraw events

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly host: TableHost,
  ) {
    this.scrim = scene.add.rectangle(VIEW.x, VIEW.y, VIEW.w, VIEW.h, hex(P.space)).setOrigin(0, 0).setDepth(3.4).setAlpha(0);
    this.layer = scene.add.container(0, 0).setDepth(3.5);
  }

  /** Whether a face-off row is up, covering the viewport. */
  get faceOffUp(): boolean {
    return !!this.mineRow || !!this.theirRow;
  }

  /** The scrim takes the palette's color, in case it changed. */
  repaint() {
    this.scrim.setFillStyle(hex(P.space));
  }

  /** A new turn: no ship has redrawn yet. */
  newTurn() {
    this.redrew.clear();
  }

  /** A ship redrew this turn: the face-off shows a plate for it. */
  redrawn(side: Side) {
    this.redrew.add(side);
  }

  /** Your commit flies to the face-off now, not when the enemy has committed too. */
  send(commit: Commit) {
    this.sent = commit;
  }

  /** The view now holds your commit, as the rules took it: the face-off shows that one. */
  commitTaken() {
    this.sent = null;
  }

  /** How long until your commit reaches the face-off, in ms. */
  untilRowLands(): number {
    return Math.max(0, this.rowLanded - this.scene.time.now);
  }

  /** Every frame: the rings round face-off shots that land on you beat. */
  update(now: number) {
    for (const h of this.tagHalos) beatHalo(h, now);
  }

  /**
   * Hang a card object's details on it: its spot is where it rests plus the `rise` it may stand
   * over that, whatever it is doing now. Returns that area.
   */
  private attachSpot(o: CardObj, id: string, card: CardId, owner: Side, rise: number, focus: boolean): Rect {
    const area = hoverArea(o.at!, o.w, o.h, rise);
    o.spot = id;
    this.host.spot(id, area, card, owner, focus);
    return area;
  }

  /**
   * Your hand, from the view. Each card keeps its object by its id (PlayerView.me.handIds), so a
   * card you hold stays put: new ones fly in from your deck, turning face-up as they come, and
   * ones gone from the hand (a Redraw's old hand) fly to your discard pile. Cards in your commit
   * have left for the face-off (syncCommit). Each card's details hang on its object (attachSpot),
   * and the same area takes its clicks. Returns how many cards are in the hand.
   */
  syncHand(v: PlayerView, s: HandState): number {
    const me = v.me;
    const draft = s.drafting;
    const t = UI_TIMING.cards;
    this.syncCommit(v);
    this.spotRow(this.mineRow);
    this.spotRow(this.theirRow);
    const { range, lock, why } = s.forecast;
    const inRow = new Set(this.mineRow?.cards.map((c) => c.handId) ?? []);
    const held = me.handIds.filter((id) => !inRow.has(id));
    let gone = 0;
    for (const [id, o] of this.hand) {
      if (held.includes(id)) continue;
      this.hand.delete(id);
      this.toDiscard(o, (gone++ * t.dealGapMs) / 2);
    }
    let dealt = 0;
    held.forEach((handId, slot) => {
      const i = me.handIds.indexOf(handId);
      const id = me.hand[i];
      const at = handSlot(slot, PANEL.y);
      let o = this.hand.get(handId);
      if (!o) {
        o = this.makeCard(PILE.deck, HAND.w, HAND.h);
        this.hand.set(handId, o);
        // After a Redraw the old hand leaves first.
        this.dealIn(o, at, (gone ? t.discardMs * 0.6 : 0) + dealt++ * t.dealGapMs);
      } else if (!o.at || o.at.x !== at.x || o.at.y !== at.y) {
        // The cards you hold close up when others leave, or come back from a rejected commit.
        o.at = at;
        this.scene.tweens.killTweensOf(o.root);
        this.scene.tweens.add({ targets: o.root, x: at.x, y: at.y, scale: 1, alpha: 1, duration: t.slideMs, ease: 'Sine.easeInOut' });
      }
      const picked = !!draft && draft.picked.has(i);
      const dim = !!draft && !picked && (draft.disengaging || CARDS[id].cost > me.energy - s.spend);
      const focused = !!draft && s.focusedId === `card:${i}`;
      o.picked = picked;
      this.paintFace(o, `${paletteName()}|${id}|${i}|${picked}|${dim}|${focused}|${range}|${lock}|${why}`, (face) => {
        drawCardFace(this.scene, face, id, -HAND.w / 2, -HAND.h / 2, HAND.w, HAND.h, { picked, dim, key: String(i + 1), range, lock, why });
        if (focused) drawFocusRing(addGraphics(this.scene, face), { x: -HAND.w / 2, y: -HAND.h / 2, w: HAND.w, h: HAND.h });
      });
      // One area for the pointer, the lift and the click. `clickable` adds the focus stop.
      const area = this.attachSpot(o, `card:${i}`, id, v.side, picked ? HAND.raise : HAND.lift, false);
      if (draft) this.host.pickArea(i, area);
    });
    return held.length;
  }

  /**
   * Your commit in the face-off: from the moment you send it (`sent`), then as the rules took it
   * (the view's commit, through the turn's resolution). Its cards leave your hand and fly up,
   * with a plate for each base action. If the rules' commit differs from the one sent (they
   * rejected it), the row is rebuilt and cards no longer in it go back to your hand.
   */
  private syncCommit(v: PlayerView) {
    const me = v.me;
    const c = this.sent ?? (v.phase === 'resolve' ? me.commit : null);
    if (!c) return;
    const cards = c.disengage ? [] : c.cards;
    const key = `${v.turn}|${cards.join(',')}|${c.thrust}|${c.brace}|${c.disengage}|${me.redraw.used}`;
    if (this.mineRow?.key === key) return;
    if (this.mineRow) {
      for (const it of this.mineRow.cards) {
        if (it.handId !== null && me.handIds.includes(it.handId) && !cards.some((i) => me.handIds[i] === it.handId)) {
          it.obj.look = '';
          it.obj.at = null;
          this.hand.set(it.handId, it.obj);
        } else this.dropCard(it.obj);
      }
      for (const o of this.mineRow.plates) this.dropCard(o);
    }
    if (this.mineRow?.label) this.mineRow.label.destroy();
    const t = UI_TIMING.cards;
    const row: Row = { key, cards: [], plates: [], label: null };
    for (const i of cards) {
      const handId = me.handIds[i];
      let obj = this.hand.get(handId);
      if (obj) this.hand.delete(handId);
      else {
        obj = this.makeCard(PILE.deck, HAND.w, HAND.h); // a card you drew and played in one step (watch mode's Redraw)
        obj.root.setScale(0.25).setAlpha(0);
      }
      row.cards.push({ obj, card: me.hand[i], handId, faceUp: true });
    }
    const slots = this.rowSlots(row.cards.length, plateTexts(c, me.redraw.used).length, FACEOFF.yours);
    plateTexts(c, me.redraw.used).forEach((text, j) => {
      const at = slots.plates[j];
      const o = this.makeCard({ x: at.x, y: at.y + 40 }, FACEOFF.plateW, FACEOFF.plateH);
      this.paintFace(o, text, (face) => this.plate(face, text, FACEOFF.plateW, FACEOFF.plateH, P.you));
      o.at = at;
      o.root.setAlpha(0);
      this.scene.tweens.add({ targets: o.root, y: at.y, alpha: 1, duration: t.toCommitMs, delay: j * t.dealGapMs, ease: 'Cubic.easeOut' });
      row.plates.push(o);
    });
    row.cards.forEach((it, j) => {
      const o = it.obj;
      const at = slots.cards[j];
      o.at = at;
      o.lift = 0;
      o.raise = 0;
      o.picked = false;
      o.body.y = 0;
      o.shadow.setAlpha(0);
      this.scene.tweens.killTweensOf(o.body);
      o.body.scaleX = 1;
      o.face.setVisible(true);
      o.back.setVisible(false);
      this.paintFace(o, `${paletteName()}|${it.card}|you|${v.range}`, (face) =>
        drawCardFace(this.scene, face, it.card, -HAND.w / 2, -HAND.h / 2, HAND.w, HAND.h, { picked: false, dim: false, key: '', range: v.range, side: P.you }),
      );
      this.layer.bringToTop(o.root);
      this.scene.tweens.killTweensOf(o.root);
      this.scene.tweens.add({ targets: o.root, x: at.x, y: at.y, scale: 1, alpha: 1, duration: t.toCommitMs, delay: (j * t.dealGapMs) / 2, ease: 'Cubic.easeInOut' });
    });
    row.label = this.rowLabel(F.faceoff.you, P.you, slots.left, FACEOFF.yours);
    this.mineRow = row;
    this.rowLanded = this.scene.time.now + t.toCommitMs + (row.cards.length * t.dealGapMs) / 2;
    this.showScrim(true);
  }

  /**
   * The face-off's cards show their details too, each once it is face-up. Not under the inspector,
   * which covers them. Each render sets the spots again, and a card adds its own as it turns.
   */
  private spotRow(row: Row | null, only?: RowCard) {
    const v = this.host.view();
    if (!row || !v || this.host.inspecting()) return;
    const mine = row === this.mineRow;
    row.cards.forEach((it, j) => {
      if (it.faceUp && (!only || it === only)) this.attachSpot(it.obj, `${mine ? 'mine' : 'theirs'}:${j}`, it.card, mine ? v.side : other(v.side), 0, true);
    });
  }

  /**
   * Where a face-off row's plates and cards go, centered across the viewport with its top at
   * `top`: the plates in a column, then the cards, closer together when the row would not fit.
   */
  private rowSlots(cards: number, plates: number, top: number): { left: number; plates: Point[]; cards: Point[] } {
    const F = FACEOFF;
    const column = plates ? F.plateW + (cards ? F.gap : 0) : 0;
    const room = VIEW.w - 2 * F.margin - column;
    const step = cards > 1 ? Math.min(HAND.w + F.gap, (room - HAND.w) / (cards - 1)) : 0;
    const width = column + (cards ? HAND.w + step * (cards - 1) : 0);
    const left = CX - width / 2;
    const mid = top + HAND.h / 2;
    return {
      left,
      plates: Array.from({ length: plates }, (_, j) => ({ x: left + F.plateW / 2, y: mid + (j - (plates - 1) / 2) * (F.plateH + F.plateGap) })),
      cards: Array.from({ length: cards }, (_, j) => ({ x: left + column + HAND.w / 2 + j * step, y: mid })),
    };
  }

  /**
   * The reveal. Their commit drops face-down out of their ship into the row above yours, then
   * turns face-up card by card. Under each card that fired, on both sides, the shot it launched
   * (the same mark it wears in flight) or what else it did. Their weapons turn with a burst and a
   * low thud; one whose shot lands on you this turn shakes, and its mark beats. After a hold the
   * face-off clears: your cards to your discard pile, theirs back into their ship.
   */
  async faceOff(events: GameEvent[], alive: () => boolean, whileUp: (turn: number, events: GameEvent[]) => Promise<void> | undefined) {
    const v = this.host.view();
    if (!v) return;
    const t = UI_TIMING.cards;
    const me = v.side;
    const them = other(me);
    const shown = (s: Side) => events.find((ev): ev is RevealedEvent => ev.type === 'revealed' && ev.side === s)?.played;
    const theirs = shown(them);
    if (!theirs) return;
    // What each card did, in the order the rules played them: one outcome per weapon and Tackle card.
    const outcomes = (s: Side) => {
      const q = events.filter((ev): ev is Outcome => (ev.type === 'launched' || ev.type === 'tackled' || ev.type === 'outOfRange') && ev.side === s);
      return (card: CardId) => (CARDS[card].type === 'weapon' || CARDS[card].type === 'tackle' ? q.shift() : undefined);
    };

    const texts = plateTexts(theirs, this.redrew.has(them));
    const slots = this.rowSlots(theirs.cards.length, texts.length, FACEOFF.theirs);
    const from = this.host.origin();
    const row: Row = { key: '', cards: [], plates: [], label: this.rowLabel(F.faceoff.enemy, P.enemy, slots.left, FACEOFF.theirs) };
    texts.forEach((text, j) => {
      const o = this.makeCard(from, FACEOFF.plateW, FACEOFF.plateH);
      this.paintFace(o, text, (face) => this.plate(face, text, FACEOFF.plateW, FACEOFF.plateH, P.enemy));
      o.at = slots.plates[j];
      row.plates.push(o);
    });
    theirs.cards.forEach((card, j) => {
      const o = this.makeCard(from, HAND.w, HAND.h);
      this.paintFace(o, card, (face) =>
        drawCardFace(this.scene, face, card, -HAND.w / 2, -HAND.h / 2, HAND.w, HAND.h, { picked: false, dim: false, key: '', range: v.range, side: P.enemy }),
      );
      o.at = slots.cards[j];
      row.cards.push({ obj: o, card, handId: null, faceUp: false });
    });
    this.theirRow = row;
    this.showScrim(true);

    // Face-down out of their ship, one after another.
    const all: { obj: CardObj; it: RowCard | null }[] = [...row.plates.map((obj) => ({ obj, it: null })), ...row.cards.map((it) => ({ obj: it.obj, it }))];
    all.forEach(({ obj }, j) => {
      this.paintBack(obj, P.enemy);
      obj.face.setVisible(false);
      obj.back.setVisible(true);
      obj.root.setScale(0.2).setAlpha(0);
      this.scene.tweens.add({ targets: obj.root, x: obj.at!.x, y: obj.at!.y, scale: 1, alpha: 1, duration: t.dealMs, delay: j * t.dealGapMs, ease: 'Back.easeOut' });
    });
    // Your shots show under your cards as theirs come in: you knew what you played.
    const mine = outcomes(me);
    for (const it of this.mineRow?.cards ?? []) this.tagUnder(it.obj, mine(it.card), true, v, 0);
    await wait(t.dealMs + Math.max(0, all.length - 1) * t.dealGapMs);
    if (!alive()) return;

    const what = outcomes(them);
    all.forEach(({ obj, it }, j) =>
      this.flip(obj, true, t.flipMs, j * t.flipGapMs, true, () => {
        if (!it) return sfx.play('flip');
        it.faceUp = true;
        this.spotRow(row, it);
        const out = what(it.card);
        this.tagUnder(obj, out, false, v, t.flipMs / 2);
        if (out?.type !== 'launched') return sfx.play('flip');
        sfx.play('threat');
        this.burst(obj, P.enemy);
        if (out.lands > out.turn) return;
        // It lands on you this turn: the card shudders and the view jolts.
        this.burst(obj, P.bright, 0.5);
        this.scene.tweens.add({ targets: obj.body, x: { from: -5, to: 5 }, duration: 45, yoyo: true, repeat: 3, onComplete: () => obj.body.setX(0) });
        this.scene.cameras.main.shake(UI_TIMING.shakeMs, 0.003);
      }),
    );
    await wait(t.flipMs + Math.max(0, all.length - 1) * t.flipGapMs);
    if (!alive()) return;
    // The guided first fight's steps about the face-off, while it is up.
    const up = whileUp(v.turn, events);
    if (up) await up;
    await wait(t.holdMs);
    if (!alive()) return;
    this.clearFaceOff();
  }

  /**
   * Under a card in the face-off, what it did: the shot it launched, drawn as its mark in flight
   * (its counter's icon lit when the ship it flies at holds the counter), the Tackle that landed,
   * or "no effect" when the band is out of its reach. It pops in after `delay`.
   */
  private tagUnder(o: CardObj, out: Outcome | undefined, mine: boolean, v: PlayerView, delay: number) {
    if (!out || !o.at) return;
    const tag = this.scene.add.container(0, 0);
    this.layer.add(tag);
    if (out.type === 'launched') {
      const kind = CARDS[out.card].kind!;
      const holder = mine ? v.enemy.hand : v.me.hand;
      const lit = !!holder?.some((c) => counters(CARDS[c]) === kind);
      const halo = drawShotMark(this.scene, tag, { card: out.card, damage: out.damage, landsIn: out.lands - out.turn }, mine, lit);
      if (halo) this.tagHalos.push(halo);
    } else {
      const g = this.scene.add.graphics();
      tag.add(g);
      const color = out.type === 'outOfRange' ? P.dim : mine ? P.you : P.enemy;
      const text = out.type === 'outOfRange' ? F.faceoff.noEffect : mine ? F.faceoff.onThem : F.faceoff.onYou;
      if (out.type === 'tackled') tackleIcon(g, 6, 0, 13, hex(color));
      addText(this.scene, tag, out.type === 'tackled' ? 18 : 0, 0, text, 12, color).setOrigin(0, 0.5);
    }
    const b = tag.getBounds();
    tag.setPosition(o.at.x - b.width / 2 - b.x, o.at.y + o.h / 2 + FACEOFF.tag);
    tag.setAlpha(0).setScale(0.6);
    this.scene.tweens.add({ targets: tag, alpha: 1, scale: 1, duration: UI_TIMING.cards.flipMs, delay, ease: 'Back.easeOut' });
    o.tag = tag;
  }

  /** A ring flaring out from a card in the face-off, behind it. `size`: its weight, 1 in full. */
  private burst(o: CardObj, color: string, size = 1) {
    if (!o.at) return;
    const g = this.scene.add.graphics({ x: o.at.x, y: o.at.y });
    this.layer.addAt(g, 0);
    g.fillStyle(hex(color), 0.22 * size);
    g.fillRoundedRect(-o.w / 2, -o.h / 2, o.w, o.h, 6);
    g.lineStyle(3, hex(color), size);
    g.strokeRoundedRect(-o.w / 2, -o.h / 2, o.w, o.h, 6);
    this.scene.tweens.add({ targets: g, scale: 1 + 0.25 * size, alpha: 0, duration: UI_TIMING.cards.flipMs * 1.6, ease: 'Cubic.easeOut', onComplete: () => g.destroy() });
  }

  /** The face-off clears: your cards to your discard pile, theirs back into their ship, and the viewport brightens. */
  private clearFaceOff() {
    const t = UI_TIMING.cards;
    const to = this.host.origin();
    const away = (o: CardObj, mine: boolean, j: number) => {
      const tag = o.tag;
      o.tag = null;
      if (tag) this.scene.tweens.add({ targets: tag, alpha: 0, duration: t.awayMs * 0.6, onComplete: () => tag.destroy() });
      this.scene.tweens.killTweensOf(o.root);
      const dest = mine ? PILE.discard : to;
      this.scene.tweens.add({ targets: o.root, x: dest.x, y: dest.y, scale: 0.15, alpha: 0, duration: t.awayMs, delay: j * 30, ease: 'Cubic.easeIn', onComplete: () => this.dropCard(o) });
    };
    for (const [mine, row] of [[true, this.mineRow], [false, this.theirRow]] as const) {
      if (!row) continue;
      const label = row.label;
      if (label) this.scene.tweens.add({ targets: label, alpha: 0, duration: t.awayMs * 0.6, onComplete: () => label.destroy() });
      [...row.plates, ...row.cards.map((c) => c.obj)].forEach((o, j) => away(o, mine, j));
    }
    this.tagHalos = [];
    this.mineRow = null;
    this.theirRow = null;
    this.showScrim(false);
  }

  /** Take every card off the screen at once: a new encounter. */
  clear() {
    for (const o of this.hand.values()) this.dropCard(o);
    for (const row of [this.mineRow, this.theirRow]) for (const o of [...(row?.plates ?? []), ...(row?.cards.map((c) => c.obj) ?? [])]) this.dropCard(o);
    this.hand.clear();
    this.mineRow = null;
    this.theirRow = null;
    this.tagHalos = [];
    this.sent = null;
    this.redrew.clear();
    this.scene.tweens.killTweensOf(this.layer.list);
    this.layer.removeAll(true);
    this.scene.tweens.killTweensOf(this.scrim);
    this.scrim.setAlpha(0);
  }

  /** A face-off row's label, `text` up its left edge from `left`, fading in. */
  private rowLabel(text: string, color: string, left: number, top: number): Phaser.GameObjects.Text {
    const t = addText(this.scene, this.layer, left - 12, top + HAND.h / 2, text, 12, color);
    t.setOrigin(0.5, 0.5).setAngle(-90).setAlpha(0);
    this.scene.tweens.add({ targets: t, alpha: 1, duration: UI_TIMING.cards.toCommitMs });
    return t;
  }

  private showScrim(on: boolean) {
    this.scene.tweens.killTweensOf(this.scrim);
    this.scene.tweens.add({ targets: this.scrim, alpha: on ? FACEOFF.scrim : 0, duration: UI_TIMING.cards.toCommitMs * 0.7 });
  }

  /** A card that lives between renders, centered on `at`, face-up with nothing drawn yet. */
  private makeCard(at: Point, w: number, h: number): CardObj {
    const root = this.scene.add.container(at.x, at.y);
    this.layer.add(root);
    const shadow = this.scene.add.graphics();
    shadow.fillStyle(hex(P.page), 0.45);
    shadow.fillRect(-w / 2 + 3, -h / 2 + 5, w, h);
    shadow.setAlpha(0);
    const body = this.scene.add.container(0, 0);
    const face = this.scene.add.container(0, 0);
    const back = this.scene.add.container(0, 0).setVisible(false);
    body.add([face, back]);
    root.add([shadow, body]);
    return { root, shadow, body, face, back, w, h, look: '', at: null, lift: 0, raise: 0, picked: false, spot: '', tag: null };
  }

  /** Draw a card's face again, centered on (0, 0), if its look has changed. */
  private paintFace(o: CardObj, look: string, draw: (face: Phaser.GameObjects.Container) => void) {
    if (o.look === look) return;
    o.look = look;
    o.face.removeAll(true);
    draw(o.face);
  }

  private paintBack(o: CardObj, color: string) {
    o.back.removeAll(true);
    drawCardBack(this.scene, o.back, o.w, o.h, color);
  }

  /** A base action in the face-off: its name on a plate edged in the side's color. */
  private plate(into: Phaser.GameObjects.Container, text: string, w: number, h: number, color: string) {
    addRect(this.scene, into, -w / 2, -h / 2, w, h, hex(P.card), hex(color), 2);
    addText(this.scene, into, 0, 0, text, 13, color).setOrigin(0.5, 0.5);
  }

  /**
   * Turn a card over to show its face (or its back) over `ms`, after `delay`. `then` runs as the
   * new side shows; `pop` overshoots a little as it opens, for a reveal.
   */
  private flip(o: CardObj, faceUp: boolean, ms: number, delay = 0, pop = false, then?: () => void) {
    this.scene.tweens.add({
      targets: o.body,
      scaleX: 0,
      duration: ms / 2,
      delay,
      ease: 'Sine.easeIn',
      onComplete: () => {
        o.face.setVisible(faceUp);
        o.back.setVisible(!faceUp);
        then?.();
        this.scene.tweens.add({ targets: o.body, scaleX: 1, duration: ms / 2, ease: pop ? 'Back.easeOut' : 'Sine.easeOut' });
      },
    });
  }

  /** A new card flies from your deck to `at`, after `delay`, turning face-up on the way. */
  private dealIn(o: CardObj, at: Point, delay: number) {
    const t = UI_TIMING.cards;
    o.at = at;
    this.paintBack(o, P.you);
    o.face.setVisible(false);
    o.back.setVisible(true);
    o.root.setScale(0.25).setAlpha(0);
    this.scene.tweens.add({
      targets: o.root,
      x: at.x,
      y: at.y,
      scale: 1,
      alpha: 1,
      duration: t.dealMs,
      delay,
      ease: 'Cubic.easeOut',
      onComplete: () => sfx.play('deal'),
    });
    this.flip(o, true, t.dealMs * 0.6, delay + t.dealMs * 0.3);
  }

  /** A card leaves for your discard pile, after `delay`, and is gone. */
  private toDiscard(o: CardObj, delay: number) {
    this.scene.tweens.killTweensOf(o.root);
    const ms = UI_TIMING.cards.discardMs;
    this.scene.tweens.add({ targets: o.root, x: PILE.discard.x, y: PILE.discard.y, scale: 0.2, alpha: 0, duration: ms, delay, ease: 'Cubic.easeIn', onComplete: () => this.dropCard(o) });
  }

  /** Take a card off the screen. One left from the last fight went with the scene when it closed. */
  private dropCard(o: CardObj) {
    if (!o.root.scene) return;
    this.scene.tweens.killTweensOf(o.root);
    this.scene.tweens.killTweensOf(o.body);
    if (o.tag) {
      this.scene.tweens.killTweensOf(o.tag);
      o.tag.destroy();
    }
    o.root.destroy();
  }

  /**
   * Every frame: each card in your hand eases toward its height (cardHeight): risen when picked,
   * lifted while its details show, its shadow showing as it stands clear. The card that lifts is
   * the one the details are for (`spot`), so there is never a second one up; with no details
   * showing, as at the start of a turn, it is the one under the focus ring.
   */
  lift(delta: number, up: string | null) {
    const t = UI_TIMING.cards;
    const ease = (now: number, to: number, ms: number) => (now < to ? Math.min(to, now + delta / ms) : Math.max(to, now - delta / ms));
    for (const o of this.hand.values()) {
      o.lift = ease(o.lift, o.spot === up ? 1 : 0, t.liftMs);
      o.raise = ease(o.raise, o.picked ? 1 : 0, t.pickMs);
      const height = cardHeight(o.raise, o.lift);
      o.body.y = -height;
      o.shadow.setAlpha(height / HAND.raise);
    }
  }
}
