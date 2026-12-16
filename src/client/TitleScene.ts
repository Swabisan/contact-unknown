/**
 * The title: the game opens here (SPEC, Screen: title and queue, the queue waiting for
 * multiplayer). The name, your best score and your stash card, the how-to-play panel beside them
 * for players who have never seen the game, and START RUN on Space or Enter. Its first key or
 * click also unlocks the audio (the kit's listeners), which starts the music.
 */
import { type CardId } from '../data/tuning';
import { cardFace } from './cardFace';
import { HELP_PANEL, helpPanel } from './helpPanel';
import { hex, P } from './palette';
import { amount } from './screenText';
import { Screen, SCREEN, type Next } from './ui';

export interface TitleData {
  /** Your highest banked haul, or null before your first extraction. */
  best: number | null;
  /** The card your next run starts with, or null. */
  stash: CardId | null;
  /** What just happened, such as an extraction, under the name. */
  note?: string;
  /** START RUN. */
  onStart: () => Next;
}

const LEFT = { x: 40, w: 420 };
const PITCH =
  'Two warships make contact in uncharted space. The more you commit, the more you learn about your enemy. Winners loot, and losers start a new run.';

export class TitleScene extends Screen<TitleData> {
  /** The panel is on the title already. */
  protected readonly helpKey = false;

  constructor() {
    super('title');
  }

  protected reset() {
    this.focusId = 'btn:start';
  }

  protected draw() {
    const d = this.props;
    const x = LEFT.x;
    this.label(x, 34, 'CONTACT: UNKNOWN', 38, P.bright);
    const pitch = this.label(x, 90, PITCH, 15, P.dim, LEFT.w);
    let y = pitch.y + pitch.height + 10;
    if (d.note) {
      const note = this.label(x, y, d.note, 15, P.you, LEFT.w);
      y = note.y + note.height;
    }

    // A contact, unidentified, in the enemy's color.
    this.ship(null, P.enemy, x + LEFT.w / 2, Math.max(y + 80, 280), 1.7);

    // Your record: the best banked haul, and the card your next run starts with.
    const top = 372;
    this.label(x, top, 'BEST SCORE', 13, P.dim);
    if (d.best === null) {
      this.label(x, top + 20, '—', 30, P.dim);
      this.label(x, top + 62, 'Extract from a run to bank your haul as a score.', 12, P.dim, 180);
    } else {
      this.label(x, top + 20, amount(d.best), 30, P.you);
      this.label(x, top + 62, 'Your highest banked haul.', 12, P.dim, 180);
    }
    const sx = x + 210;
    this.label(sx, top, 'STASH', 13, P.dim);
    if (d.stash) {
      cardFace(this, this.layer, d.stash, sx, top + 20, 210, 200);
    } else {
      this.rect(sx, top + 20, 210, 200, hex(P.space), hex(P.edge));
      this.label(sx + 12, top + 34, 'Empty. Extracting from a run stashes one card here for your next run.', 12, P.dim, 186);
    }

    this.button('btn:start', x, 614, LEFT.w, 54, 'START RUN  Space', 'main', () => this.start(), 18);
    this.footer('Space or Enter starts');

    helpPanel(this, this.layer, SCREEN.w - 20 - HELP_PANEL.w, (SCREEN.h - HELP_PANEL.h) / 2);
  }

  protected onKey(key: string) {
    if (key === ' ') this.start();
  }

  private start() {
    this.go(this.props.onStart());
  }
}
