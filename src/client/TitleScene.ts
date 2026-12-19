/**
 * The title: the game opens here (SPEC, Screen: title and queue, the queue waiting for
 * multiplayer). The name, your best score and your stash card, the how-to-play panel beside them
 * (a cheat sheet of the core principles, cheatSheet.ts), and START RUN on Space or Enter. With a
 * ghost server, your callsign too, and C rolls another (slice 14). The guided first fight on T
 * (slice 18); on a first launch START RUN offers it first, and Space again goes on to the run. The
 * CREDITS button opens the credits over it (CreditsScene). Its
 * first key or click also unlocks the audio (the kit's listeners), which starts the music.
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
  /** A first launch: START RUN offers the tutorial before the run. */
  offerTutorial: boolean;
  /** START RUN. */
  onStart: () => Next;
  /** The guided first fight. */
  onTutorial: () => Next;
}

/** The offer of the tutorial on a first launch: a box `w` wide over the title, its buttons `buttonH` high. */
const OFFER = { w: 560, buttonW: 250, buttonH: 50, pad: 28 };

const LEFT = { x: 40, w: 420 };
/** The TUTORIAL and CREDITS buttons' widths, beside START RUN. */
const TUTORIAL_W = 120;
const CREDITS_W = 86;
const T = TEXT.title;

export class TitleScene extends Screen<TitleData> {
  /** The panel is on the title already. */
  protected readonly helpKey = false;

  constructor() {
    super('title');
  }

  /** Your callsign as shown: the one the screen opened with, or the last one rolled. */
  private callsign: string | null = null;
  /** START RUN on a first launch has asked: the tutorial first, or the run? */
  private offering = false;

  protected reset() {
    this.focus.id = 'btn:start';
    this.callsign = this.props.callsign?.name ?? null;
    this.offering = false;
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
    // START RUN with the tutorial beside it, the stash above them, your best score above that, and
    // the ship in the room left.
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

    if (!this.offering) {
      const startW = LEFT.w - TUTORIAL_W - CREDITS_W - 20;
      this.button('btn:start', x, startY, startW, 50, T.start, 'main', () => this.start(), 18);
      this.button('btn:tutorial', x + startW + 10, startY, TUTORIAL_W, 50, T.tutorial, 'idle', () => this.tutorial(), 15);
      this.button('btn:credits', x + startW + TUTORIAL_W + 20, startY, CREDITS_W, 50, TEXT.credits.button, 'idle', () => this.openOverlay('credits'), 15);
    }
    this.footer(this.offering ? T.offer.footer : [T.footer, T.footerTutorial].join('   '));

    drawCheatSheet(this, this.layer, SCREEN.w - 20 - CHEAT_SHEET.w, (SCREEN.h - CHEAT_SHEET.h) / 2);
    if (this.offering) this.drawOffer();
  }

  /** The offer, over the dimmed title: the tutorial first (T), or the run (Space). */
  private drawOffer() {
    const O = OFFER;
    const dim = this.rect(0, 0, SCREEN.w, SCREEN.h, hex(P.page), undefined, 1, 0.8);
    dim.setInteractive();
    const x = (SCREEN.w - O.w) / 2;
    const inner = O.w - 2 * O.pad;
    const title = this.label(0, 0, T.offer.title, 22, P.bright, inner);
    const text = this.label(0, 0, T.offer.text, 15, P.text, inner);
    const h = O.pad + title.height + 14 + text.height + 24 + O.buttonH + O.pad;
    const y = (SCREEN.h - h) / 2;
    this.rect(x, y, O.w, h, hex(P.overlay), hex(P.you), 2);
    this.layer.bringToTop(title);
    this.layer.bringToTop(text);
    title.setPosition(x + O.pad, y + O.pad);
    text.setPosition(x + O.pad, title.y + title.height + 14);
    const by = text.y + text.height + 24;
    this.button('btn:offerTutorial', x + O.pad, by, O.buttonW, O.buttonH, T.offer.tutorial, 'main', () => this.tutorial(), 15);
    this.button('btn:offerStart', x + O.w - O.pad - O.buttonW, by, O.buttonW, O.buttonH, T.offer.start, 'idle', () => this.start(), 15);
  }

  protected onKey(key: string) {
    if (key === ' ') this.start();
    if (key === 't') this.tutorial();
    if (key === 'c' && !this.offering) this.reroll();
    if (key === 'escape' && this.offering) {
      this.offering = false;
      this.focus.id = 'btn:start';
      this.render();
    }
  }

  private reroll() {
    if (!this.props.callsign) return;
    this.callsign = this.props.callsign.onReroll();
    this.render();
  }

  /** START RUN: on a first launch, the offer first; from the offer, the run. */
  private start() {
    if (this.props.offerTutorial && !this.offering) {
      this.offering = true;
      this.focus.id = 'btn:offerTutorial';
      return this.render();
    }
    this.go(this.props.onStart());
  }

  private tutorial() {
    this.go(this.props.onTutorial());
  }
}
