/**
 * Loot, after a kill (SPEC, Encounter: the winner picks 1 card from the loser's deck): the cards
 * of the enemy's deck the run offers (RUN.lootChoices, drawn at random), each in full as slice 04's
 * card panel, all one height, with how many of it you have. The one you take joins your deck;
 * where the run allows, you may leave them all and keep your deck lean.
 * The pilot is named only if your sensors identified it (SPEC, Multiplayer: hidden pilot).
 */
import { CARDS, HULLS, type CardId, type HullClassId } from '../data/tuning';
import { describePilot } from '../rules/describe';
import type { Pilot } from '../rules/types';
import { deckList } from './cardList';
import { P } from './palette';
import { PickScreen } from './picker';
import type { Next } from './ui';

export interface LootData {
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
  constructor() {
    super('loot');
  }

  protected draw() {
    const d = this.props;
    const ship = d.enemy.hullClass ? `the ${HULLS[d.enemy.hullClass].name}` : 'the unknown contact';
    this.label(40, 26, 'LOOT', 30, P.you);
    const pilot = d.enemy.pilot ? `its pilot was ${describePilot(d.enemy.pilot)}` : 'its pilot was never identified';
    this.label(40, 68, `From the wreck of ${ship}: ${pilot}. Take one card from its deck; it joins yours.`, 15, P.text, 1200);

    const mine = (id: CardId) => d.deck.filter((c) => c === id).length;
    const bottom = this.panelRow(
      d.cards,
      { x: 40, y: 116, w: 1200 },
      'take',
      (id) => (mine(id) ? `you have ${mine(id)}` : 'new to your deck'),
      (id) => this.go(d.onPick(id)),
    );

    this.label(40, bottom + 28, `YOUR DECK · ${d.deck.length}`, 12, P.dim);
    deckList(this, this.layer, d.deck, 40, bottom + 46, { w: 1200, colW: 220, rows: 2 });

    if (d.onPass) this.button('btn:pass', 40, 630, 240, 50, 'LEAVE IT  Esc', 'idle', () => this.pass(), 16, 'keep your deck as it is');
    const id = this.chosen();
    const take = id ? `TAKE ${CARDS[id].name.toUpperCase()}  Space` : 'PICK A CARD';
    this.button('btn:take', 880, 630, 360, 50, take, id ? 'main' : 'off', () => this.takeChosen());
    this.footer(`1–9 or arrows pick · Space or a second click takes${d.onPass ? ' · Esc leaves it' : ''}`);
  }

  protected onKey(key: string) {
    if (key === 'escape') this.pass();
    else this.pickKey(key);
  }

  private pass() {
    if (this.props.onPass) this.go(this.props.onPass());
  }
}
