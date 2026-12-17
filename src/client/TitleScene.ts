/**
 * The title: the game opens here (SPEC, Screen: title and queue, the queue waiting for
 * multiplayer). The name, your best score and your stash card, the how-to-play panel beside them
 * for players who have never seen the game, and START RUN on Space or Enter. Its first key or
 * click also unlocks the audio (the kit's listeners), which starts the music.
 */
import { type CardId } from '../data/tuning';
import { cardPanelHeight, drawCardPanel } from './cardPanel';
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

    // Laid out from the bottom, since the stash card's panel is as tall as its card needs:
    // START RUN, the stash above it, your best score above that, and the ship in the room left.
    const startY = 624;
    const stashH = d.stash ? cardPanelHeight(this, d.stash, LEFT.w) : 84;
    const stashY = startY - 14 - stashH;
    this.label(x, stashY - 20, 'STASH', 13, P.dim);
    if (d.stash) {
      drawCardPanel(this, this.layer, { card: d.stash, x, y: stashY, w: LEFT.w, header: 'STARTS YOUR NEXT RUN', tone: P.you, range: null });
    } else {
      this.rect(x, stashY, LEFT.w, stashH, hex(P.space), hex(P.edge));
      this.label(x + 14, stashY + 16, 'Empty. Extracting from a run stashes one card here, to start your next run with.', 13, P.dim, LEFT.w - 28);
    }

    const bestY = stashY - 20 - 74;
    this.label(x, bestY, 'BEST SCORE', 13, P.dim);
    this.label(x, bestY + 18, d.best === null ? '—' : amount(d.best), 30, d.best === null ? P.dim : P.you);
    const caption = d.best === null ? 'Extract from a run to bank your haul as a score.' : 'Your highest banked haul.';
    this.label(x + 190, bestY + 26, caption, 12, P.dim, LEFT.w - 190);

    // A contact, unidentified, in the enemy's color, as large as the room between allows.
    const room = bestY - 16 - y;
    if (room >= 60) this.ship(null, P.enemy, x + LEFT.w / 2, y + room / 2, Math.min(1.7, room / 100));

    this.button('btn:start', x, startY, LEFT.w, 50, 'START RUN  Space', 'main', () => this.start(), 18);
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
