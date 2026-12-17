/**
 * Destroyed, when your hull hits 0 (SPEC, How you lose): what destroyed you, the haul you lost,
 * how far the run got and your best score, then the build your next run rolled (SPEC, Screen:
 * "see your new build"), your stash card in it. NEXT RUN goes straight to its first fight. The
 * pilot is named only if your sensors identified it (SPEC, Multiplayer: hidden pilot).
 */
import { TEXT } from '../data/text';
import { HULLS, type CardId, type HullClassId } from '../data/tuning';
import { fill } from '../rules/words';
import { deckList } from './cardList';
import { hex, P } from './palette';
import { amount, causeText, type Cause } from './screenText';
import { Screen, type Next } from './ui';

export interface DestroyedData {
  cause: Cause;
  /** Wins this run, and the encounter it ended in. */
  streak: number;
  encounter: number;
  /** The haul you lost. */
  haul: number;
  /** Your highest banked haul, or null if you have never extracted. */
  best: number | null;
  /** Your next run's build: its hull class, its hull and its deck, your stash card included. */
  build: { hullClass: HullClassId; hull: number; cards: CardId[] };
  /** The stash card in that deck, if any. */
  stash: CardId | null;
  onNext: () => Next;
}

export class DestroyedScene extends Screen<DestroyedData> {
  constructor() {
    super('destroyed');
  }

  protected reset() {
    this.focusId = 'btn:next';
  }

  protected draw() {
    const d = this.props;
    const D = TEXT.destroyed;
    this.label(40, 22, D.title, 44, P.danger);
    const [hit, pilot] = causeText(d.cause);
    this.label(40, 84, hit, 16, P.text, 1200);
    this.label(40, 110, pilot, 15, P.dim, 1200);

    // What the run came to.
    const stat = (x: number, title: string, value: string, color: string) => {
      this.label(x, 150, title, 13, P.dim);
      this.label(x, 170, value, 26, color);
    };
    stat(40, D.haulLost, amount(d.haul), P.text);
    stat(300, D.streak, String(d.streak), P.text);
    stat(520, D.encounter, String(d.encounter), P.text);
    stat(760, D.best, d.best === null ? TEXT.none : amount(d.best), d.best === null ? P.dim : P.you);
    const g = this.graphics();
    g.lineStyle(1, hex(P.edge));
    g.lineBetween(40, 226, 1240, 226);

    // The next run's build.
    const b = d.build;
    const hull = HULLS[b.hullClass];
    this.label(40, 244, D.newBuild, 13, P.you);
    this.ship(b.hullClass, P.you, 190, 400, 1.15);
    const x = 380;
    this.label(x, 240, hull.name.toUpperCase(), 26, P.bright);
    this.label(x, 276, fill(D.build, { hull: b.hull, cards: b.cards.length }), 15, P.you);
    this.label(x, 300, hull.about, 15, P.text, 860);
    deckList(this, this.layer, b.cards, x, 372, { w: 860, colW: 290, rows: 6, rowH: 22, mark: d.stash, markNote: D.fromStash });

    this.button('btn:next', 880, 630, 360, 50, D.next, 'main', () => this.next(), 18);
    this.footer(D.footer);
  }

  protected onKey(key: string) {
    if (key === ' ') this.next();
  }

  private next() {
    this.go(this.props.onNext());
  }
}
