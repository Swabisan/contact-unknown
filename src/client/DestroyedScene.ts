/**
 * Destroyed, when your hull hits 0: what destroyed you, the haul you lost and how far the run got, over
 * the wreck of the ship you flew. The pilot is named only if your sensors identified it.
 */
import { TEXT } from '../data/text';
import type { HullClassId } from '../data/tuning';
import { P } from './palette';
import { amount, causeText, type Cause } from './screenText';
import { Screen, type Next } from './ui';
import { Wreck } from './wreck';

export interface DestroyedData {
  cause: Cause;
  /** The hull class you flew, drawn as its wreck. */
  hullClass: HullClassId;
  /** Wins this run, and the encounter it ended in. */
  streak: number;
  encounter: number;
  /** The haul you lost. */
  haul: number;
  /** Your highest banked haul, or null if you have never extracted. */
  best: number | null;
  onNext: () => Next;
}

/** The wreck: its middle, in the room under the stats, and its size. */
const WRECK_AT = { x: 640, y: 410, scale: 1.8 };

export class DestroyedScene extends Screen<DestroyedData> {
  protected readonly music = 'bridge';
  private wreck: Wreck | null = null;

  constructor() {
    super('destroyed');
  }

  protected reset() {
    this.focus.id = 'btn:next';
  }

  update() {
    super.update();
    // From the moment the screen opened, so a redraw doesn't start the wreck parting again.
    this.wreck?.animate(this.game.loop.time - this.openedAt);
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

    this.wreck = new Wreck(this, this.layer, d.hullClass, P.you, WRECK_AT, WRECK_AT.scale);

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
