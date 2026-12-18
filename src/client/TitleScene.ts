/**
 * The title: the game opens here (SPEC, Screen: title and queue, the queue waiting for
 * multiplayer). The name, your best score and your stash card, the how-to-play panel beside them
 * (a cheat sheet of the core principles, cheatSheet.ts), and START RUN on Space or Enter. With a
 * ghost server, your callsign too, and C rolls another (slice 14). Its first key or click also
 * unlocks the audio (the kit's listeners), which starts the music.
 */
import { TEXT } from '../data/text';
import { type CardId } from '../data/tuning';
import { cardPanelHeight, drawCardPanel } from './cardPanel';
import { CHEAT_SHEET, drawCheatSheet } from './cheatSheet';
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
  /** Your callsign, and rolling another (it returns the new one); left out when the game has no ghost server. */
  callsign?: { name: string; onReroll: () => string };
  /** START RUN. */
  onStart: () => Next;
}

const LEFT = { x: 40, w: 420 };
const T = TEXT.title;

export class TitleScene extends Screen<TitleData> {
  /** The panel is on the title already. */
  protected readonly helpKey = false;

  constructor() {
    super('title');
  }

  /** Your callsign as shown: the one the screen opened with, or the last one rolled. */
  private callsign: string | null = null;

  protected reset() {
    this.focusId = 'btn:start';
    this.callsign = this.props.callsign?.name ?? null;
  }

  protected draw() {
    const d = this.props;
    const x = LEFT.x;
    this.label(x, 34, T.name, 38, P.bright);
    const pitch = this.label(x, 90, T.pitch, 15, P.dim, LEFT.w);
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
    this.label(x, stashY - 20, T.stash, 13, P.dim);
    if (d.stash) {
      drawCardPanel(this, this.layer, { card: d.stash, x, y: stashY, w: LEFT.w, header: T.stashHeader, tone: P.you, range: null });
    } else {
      this.rect(x, stashY, LEFT.w, stashH, hex(P.space), hex(P.edge));
      this.label(x + 14, stashY + 16, T.stashEmpty, 13, P.dim, LEFT.w - 28);
    }

    const bestY = stashY - 20 - 74;
    this.label(x, bestY, T.best, 13, P.dim);
    this.label(x, bestY + 18, d.best === null ? TEXT.none : amount(d.best), 30, d.best === null ? P.dim : P.you);
    const caption = d.best === null ? T.bestNone : T.bestNote;
    this.label(x + 190, bestY + 26, caption, 12, P.dim, LEFT.w - 190);

    // Your callsign above your best score, when there are ghosts: the name others meet your build under.
    let shipBottom = bestY;
    if (this.callsign !== null) {
      const btn = { w: 170, h: 34 };
      const name = this.label(x, 0, this.callsign, 22, P.you, LEFT.w - btn.w - 16);
      const note = this.label(x, 0, T.callsignNote, 12, P.dim, LEFT.w);
      const nameH = Math.max(name.height, btn.h);
      const callY = bestY - 20 - (18 + nameH + 6 + note.height);
      this.label(x, callY, T.callsign, 13, P.dim);
      name.setY(callY + 18 + (nameH - name.height) / 2);
      note.setY(callY + 18 + nameH + 6);
      this.button('btn:callsign', x + LEFT.w - btn.w, callY + 18 + (nameH - btn.h) / 2, btn.w, btn.h, T.reroll, 'idle', () => this.reroll(), 13);
      shipBottom = callY;
    }

    // A contact, unidentified, in the enemy's color, as large as the room between allows.
    const room = shipBottom - 16 - y;
    if (room >= 60) this.ship(null, P.enemy, x + LEFT.w / 2, y + room / 2, Math.min(1.7, room / 100));

    this.button('btn:start', x, startY, LEFT.w, 50, T.start, 'main', () => this.start(), 18);
    this.footer(T.footer);

    drawCheatSheet(this, this.layer, SCREEN.w - 20 - CHEAT_SHEET.w, (SCREEN.h - CHEAT_SHEET.h) / 2);
  }

  protected onKey(key: string) {
    if (key === ' ') this.start();
    if (key === 'c') this.reroll();
  }

  private reroll() {
    if (!this.props.callsign) return;
    this.callsign = this.props.callsign.onReroll();
    this.render();
  }

  private start() {
    this.go(this.props.onStart());
  }
}
