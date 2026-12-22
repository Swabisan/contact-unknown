/**
 * Loot, after a kill: pick one of a few cards from the enemy's deck to join yours, or leave them all.
 * The pilot is named only if your sensors identified it. The first time it opens, it lights the cards
 * as the tutorial lights a part of the screen, until a key or a click.
 */
import type * as Phaser from 'phaser';
import { TEXT } from '../data/text';
import { CARDS, HULLS, type CardId, type HullClassId } from '../data/tuning';
import { describePilot } from '../rules/describe';
import type { Pilot } from '../rules/types';
import { fill } from '../rules/words';
import { deckList } from './cardList';
import { P } from './palette';
import { PickScreen } from './picker';
import { breathe, pointAt } from './spotlight';
import { byDevice } from './touch';
import type { Next } from './ui';

export interface LootData {
  /** Light the cards on offer and say they are the choice: the first time loot opens. */
  pointAtCards: boolean;
  /** The ship you destroyed (null if its class was never seen), and its pilot if your sensors identified it. */
  enemy: { hullClass: HullClassId | null; pilot: Pilot | null };
  /** The cards on offer: different cards of its deck (Run.loot). */
  cards: CardId[];
  /** Your deck before the pick. */
  deck: CardId[];
  /** The card you take. */
  onPick: (card: CardId) => Next;
  /** Take nothing and keep your deck as it is; leave it out where every kill adds a card. */
  onPass?: () => Next;
}

export class LootScene extends PickScreen<LootData> {
  protected readonly music = 'bridge';
  /** Whether the cards are lit, until a key or a click. */
  private pointing = false;
  /** The frame round the lit cards, while they are. */
  private frame: Phaser.GameObjects.Graphics | null = null;

  constructor() {
    super('loot');
  }

  protected reset() {
    super.reset();
    this.pointing = this.props.pointAtCards;
  }

  create() {
    super.create();
    // A click anywhere ends the pointing; one on a card picks it too.
    this.input.on('pointerdown', () => this.clicked());
  }

  update() {
    super.update();
    if (this.frame) breathe(this.frame, this.time.now);
  }

  protected draw() {
    const d = this.props;
    const L = TEXT.loot;
    const ship = d.enemy.hullClass ? fill(L.ship, { hull: HULLS[d.enemy.hullClass].name }) : L.unknownShip;
    this.label(40, 26, L.title, 30, P.you);
    const pilot = d.enemy.pilot ? fill(L.pilot, { pilot: describePilot(d.enemy.pilot) }) : L.noPilot;
    this.label(40, 68, fill(L.intro, { ship, pilot }), 15, P.text, 1200);

    const mine = (id: CardId) => d.deck.filter((c) => c === id).length;
    const row = this.panelRow(
      d.cards,
      { x: 40, y: 116, w: 1200 },
      L.tag,
      (id) => (mine(id) ? fill(L.have, { count: mine(id) }) : L.isNew),
      (id) => this.go(d.onPick(id)),
    );

    const bottom = row.y + row.h;
    this.label(40, bottom + 28, fill(L.deck, { count: d.deck.length }), 12, P.dim);
    deckList(this, this.layer, d.deck, 40, bottom + 46, { w: 1200, colW: 220, rows: 2 });

    if (d.onPass) this.button('btn:pass', 40, 630, 240, 50, L.leave, 'idle', () => this.pass(), 16, L.leaveNote);
    const id = this.chosen();
    const take = id ? fill(L.take, { card: CARDS[id].name.toUpperCase() }) : L.pick;
    this.button('btn:take', 880, 630, 360, 50, take, id ? 'main' : 'off', () => this.takeChosen());
    this.footer(fill(L.footer, { leave: d.onPass ? L.footerLeave : '' }));
    const next = byDevice(TEXT.tutorial.hints.next, TEXT.tutorial.hintsTouch.next);
    this.frame = this.pointing ? pointAt(this, this.layer, row, L.pointAt, next, () => this.clicked()) : null;
  }

  /** While the cards are lit, a key only ends it, but a number, which picks its card too: Esc doesn't leave them. */
  protected onKey(key: string) {
    if (this.pointing) {
      this.stopPointing();
      if (!/^[1-9]$/.test(key)) return;
    }
    if (key === 'escape') this.pass();
    else this.pickKey(key);
  }

  /** The arrows and Tab pick a card as they move the focus to it, which ends the pointing. */
  protected onFocus(id: string) {
    this.pointing = false;
    super.onFocus(id);
  }

  private clicked() {
    if (this.takesClicks()) this.stopPointing();
  }

  private stopPointing() {
    if (!this.pointing) return;
    this.pointing = false;
    this.render();
  }

  private pass() {
    if (this.props.onPass) this.go(this.props.onPass());
  }
}
