/**
 * The title, where the game opens: your best score, stash and callsign, the how-to-play panel, and
 * START RUN. Its first key or click unlocks the audio, which starts the music. Your callsign is a
 * field: a click or tap on it, or E, and what you type goes in until Enter keeps it or Esc puts the old
 * one back (on a touch screen, CANCEL in place of NEW CALLSIGN). An invisible page input over the field
 * takes the typing (textEntry.ts), so a phone opens its keyboard.
 */
import { TEXT } from '../data/text';
import { GHOSTS, UI_TIMING, type CardId } from '../data/tuning';
import type { CallsignError } from '../rules/callsign';
import { fill } from '../rules/words';
import { finishTyping, startTyping, typeValue, type Typing } from './callsignField';
import { cardPanelHeight, drawCardPanel } from './cardPanel';
import { CHEAT_SHEET, drawCheatSheet } from './cheatSheet';
import type { Rect } from './geometry';
import { hex, P } from './palette';
import { amount } from './screenText';
import { TextEntry } from './textEntry';
import { byDevice, TOUCH } from './touch';
import { Screen, SCREEN, type Next } from './ui';

export interface TitleData {
  /** Your highest banked haul, or null before your first extraction. */
  best: number | null;
  /** The card your next run starts with, or null. */
  stash: CardId | null;
  /** What just happened, such as an extraction, under the name. */
  note?: string;
  /** Your callsign, a way to roll another and to keep one you typed (returning it as saved); left out without a ghost server. */
  callsign?: { name: string; onReroll: () => string; onRename: (typed: string) => string };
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
/** Your callsign's field: `h` high with `pad` inside, its words at `size` (smaller, down to `minSize`, if they don't fit), and NEW CALLSIGN `buttonW` wide to its right. */
const FIELD = { h: 40, pad: 10, size: 22, minSize: 14, buttonW: 170, buttonH: 34, gap: 16 };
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
  /** Your callsign as you type it, or null when you aren't. */
  private typing: Typing | null = null;
  /** When you last typed: the caret shows from then, and blinks. */
  private typedAt = 0;
  /** The caret in your callsign's field while you type, which update() blinks. */
  private caret: Phaser.GameObjects.Rectangle | null = null;
  /** The page input that takes your typing, while your callsign shows. */
  private entry: TextEntry | null = null;
  /** Your callsign's field as last drawn, where the input lies. */
  private fieldArea: Rect | null = null;
  /** The input's focus and selection as last drawn: the field is drawn again when they change. */
  private drawnSelection = '';

  protected reset() {
    this.focus.id = 'btn:start';
    this.callsign = this.props.callsign?.name ?? null;
    this.offering = false;
    this.typing = null;
    this.fieldArea = null;
  }

  create() {
    if (this.props.callsign) {
      const entry = new TextEntry(this.game.canvas, SCREEN, T.callsign, {
        focus: () => this.startTyping(),
        change: (value) => this.typed(value),
        enter: () => {
          if (this.keepTyped()) entry.blur();
        },
        escape: () => this.cancelTyping(),
        blur: () => void this.keepTyped(),
      });
      this.entry = entry;
      this.events.once('shutdown', () => {
        entry.destroy();
        if (this.entry === entry) this.entry = null;
      });
    }
    super.create();
  }

  update() {
    super.update();
    this.caret?.setVisible(Math.floor((this.time.now - this.typedAt) / UI_TIMING.screens.caretBlinkMs) % 2 === 0);
    const entry = this.entry;
    if (!entry) return;
    // The input lies over the field, as the canvas is shown now, and goes while the offer or an overlay covers it.
    entry.place(this.offering || this.covered() ? null : this.fieldArea);
    if (this.typing && this.selectionKey() !== this.drawnSelection) this.render();
  }

  /** The input's focus and selection, as one string to compare. */
  private selectionKey(): string {
    const e = this.entry;
    if (!e?.focused) return '';
    const { start, end } = e.selection;
    return `${start}:${end}`;
  }

  protected draw() {
    this.caret = null;
    this.drawnSelection = this.selectionKey();
    const d = this.props;
    const x = LEFT.x;
    this.label(x, 34, T.name, 38, P.bright);
    const pitch = this.label(x, 90, T.pitch, 15, P.dim, LEFT.w);
    let y = pitch.y + pitch.height + 10;
    if (d.note) {
      const note = this.label(x, y, d.note, 15, P.you, LEFT.w);
      y = note.y + note.height;
    }

    // Laid out from the bottom up, since the stash card's panel is as tall as its card needs.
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
    const shipBottom = this.callsign !== null ? this.drawCallsign(this.callsign, x, bestY - 20) : bestY;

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

    drawCheatSheet(this, this.layer, SCREEN.w - 20 - CHEAT_SHEET.w, (SCREEN.h - CHEAT_SHEET.h) / 2, byDevice(TEXT.help.screenKeys, ''));
    if (this.offering) this.drawOffer();
  }

  /**
   * Your callsign in its field, its label above and a note below, laid out up from `bottom`; returns
   * its top. While you type, the field is lit, with a caret, and the note says how to keep it or why it
   * can't be kept; on a touch screen, with no Esc to press, NEW CALLSIGN turns into CANCEL.
   */
  private drawCallsign(callsign: string, x: number, bottom: number): number {
    const t = this.typing;
    // The note's room is as tall as the usual note, so the title holds still while you type.
    const usual = this.label(x, 0, T.callsignNote, 12, P.dim, LEFT.w);
    const typingNote = byDevice(T.callsignTyping, T.callsignTypingTouch);
    const note = t ? this.label(x, 0, t.refused ? refusal(t.refused) : typingNote, 12, t.refused ? P.danger : P.dim, LEFT.w) : usual;
    if (t) usual.setVisible(false);
    const top = bottom - (18 + FIELD.h + 6 + Math.max(usual.height, note.height));
    const fieldY = top + 18;
    const fieldW = LEFT.w - FIELD.buttonW - FIELD.gap;
    this.label(x, top, T.callsign, 13, P.dim);
    const hint = this.label(0, top + 1, byDevice(T.callsignEdit, T.callsignEditTouch), 12, P.dim);
    hint.setX(x + LEFT.w - hint.width);
    this.fieldArea = { x, y: fieldY, w: fieldW, h: FIELD.h };
    const box = this.rect(x, fieldY, fieldW, FIELD.h, hex(P.space), hex(t ? P.you : P.edge), t ? 2 : 1);
    this.clickable(box, 'field:callsign', () => this.edit());

    const name = this.label(x + FIELD.pad, 0, t ? t.text : callsign, FIELD.size, P.you);
    const room = fieldW - 2 * FIELD.pad - 4;
    for (let size = FIELD.size; name.width > room && size > FIELD.minSize; ) name.setFontSize(--size);
    name.setY(fieldY + (FIELD.h - name.height) / 2);
    if (t && this.entry?.focused) this.drawSelection(t.text, name);
    note.setY(fieldY + FIELD.h + 6);
    const cancels = TOUCH && t !== null;
    const act = () => (cancels ? this.cancelTyping() : this.reroll());
    this.button('btn:callsign', x + LEFT.w - FIELD.buttonW, fieldY + (FIELD.h - FIELD.buttonH) / 2, FIELD.buttonW, FIELD.buttonH, cancels ? T.cancel : T.reroll, 'idle', act, 13);
    return top;
  }

  /**
   * Where the input's selection is, over `name`: the letters selected lit, or the caret. The font is
   * monospaced, so each character takes the same share of the name's width.
   */
  private drawSelection(text: string, name: Phaser.GameObjects.Text) {
    const { start, end } = this.entry!.selection;
    const at = (i: number) => name.x + (text.length ? (name.width * Math.min(i, text.length)) / text.length : 0);
    if (end > start) {
      this.rect(at(start) - 1, name.y, at(end) - at(start) + 2, name.height, hex(P.you), undefined, 1, 0.3);
      this.layer.bringToTop(name);
    } else this.caret = this.rect(at(end) + 1, name.y + 2, 2, name.height - 4, hex(P.you));
  }

  /** The offer, over the dimmed title: the tutorial first (T), or the run (Space). A click or tap off it goes back, as Esc does. */
  private drawOffer() {
    const O = OFFER;
    const dim = this.rect(0, 0, SCREEN.w, SCREEN.h, hex(P.page), undefined, 1, 0.8);
    dim.setInteractive();
    dim.on('pointerdown', () => {
      if (this.takesClicks()) queueMicrotask(() => this.closeOffer());
    });
    const x = (SCREEN.w - O.w) / 2;
    const inner = O.w - 2 * O.pad;
    const title = this.label(0, 0, T.offer.title, 22, P.bright, inner);
    const text = this.label(0, 0, T.offer.text, 15, P.text, inner);
    const h = O.pad + title.height + 14 + text.height + 24 + O.buttonH + O.pad;
    const y = (SCREEN.h - h) / 2;
    this.rect(x, y, O.w, h, hex(P.overlay), hex(P.you), 2).setInteractive(); // a click on the box, off its buttons, stays
    this.layer.bringToTop(title);
    this.layer.bringToTop(text);
    title.setPosition(x + O.pad, y + O.pad);
    text.setPosition(x + O.pad, title.y + title.height + 14);
    const by = text.y + text.height + 24;
    this.button('btn:offerTutorial', x + O.pad, by, O.buttonW, O.buttonH, T.offer.tutorial, 'main', () => this.tutorial(), 15);
    this.button('btn:offerStart', x + O.w - O.pad - O.buttonW, by, O.buttonW, O.buttonH, T.offer.start, 'idle', () => this.start(), 15);
  }

  protected onKey(key: string, ev: KeyboardEvent) {
    if (key === ' ') this.start();
    if (key === 't') this.tutorial();
    if (key === 'c' && !this.offering) this.reroll();
    if (key === 'e' && !this.offering) {
      // Or the E would be typed into the field it opens.
      ev.preventDefault();
      this.edit();
    }
    if (key === 'escape' && this.offering) this.closeOffer();
  }

  /** Back from the offer to the title. */
  private closeOffer() {
    this.offering = false;
    this.focus.id = 'btn:start';
    this.render();
  }

  /** Esc, or CANCEL on a touch screen, while you type: your callsign as it was. */
  private cancelTyping() {
    this.typing = null;
    this.entry?.blur();
    this.render();
  }

  private reroll() {
    if (!this.props.callsign) return;
    this.typing = null;
    this.entry?.blur();
    this.callsign = this.props.callsign.onReroll();
    this.render();
  }

  /** E, or Enter on the field: give the input the focus and start typing, without waiting on its focus event, which a window in the background doesn't get. */
  private edit() {
    if (this.offering || !this.entry) return;
    this.entry.focus();
    this.startTyping();
  }

  /** The input took the focus: type over your callsign, all of it selected, or go on with what you were typing. */
  private startTyping() {
    if (!this.typing) {
      this.typing = startTyping(this.callsign ?? '');
      this.entry?.fill(this.typing.text);
    }
    this.typedAt = this.time.now;
    this.focus.id = 'field:callsign';
    this.render();
  }

  /** The input's new value: what the field keeps of it. */
  private typed(value: string): string {
    this.typing = typeValue(value);
    this.typedAt = this.time.now;
    this.render();
    return this.typing.text;
  }

  /** Keep the callsign you typed, if it can be kept. False, with why shown, if it can't; true when you weren't typing. */
  private keepTyped(): boolean {
    if (!this.typing || !this.props.callsign) return true;
    const out = finishTyping(this.typing);
    if ('typing' in out) this.typing = out.typing;
    else {
      this.callsign = this.props.callsign.onRename(out.callsign);
      this.typing = null;
    }
    this.render();
    return this.typing === null;
  }

  /** START RUN: on a first launch, the offer first; from the offer, the run. A callsign being typed is kept first, or the run waits. */
  private start() {
    if (!this.keepTyped()) return;
    if (this.props.offerTutorial && !this.offering) {
      this.offering = true;
      this.focus.id = 'btn:offerTutorial';
      return this.render();
    }
    this.go(this.props.onStart());
  }

  private tutorial() {
    if (!this.keepTyped()) return;
    this.go(this.props.onTutorial());
  }
}

/** Why the callsign you typed can't be kept, in words. */
function refusal(error: CallsignError): string {
  const R = T.callsignRefused;
  return error === 'long' ? fill(R.long, { max: GHOSTS.callsignMax }) : R[error];
}
