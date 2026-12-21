/**
 * A text field's input: an invisible page input laid over the field drawn on the canvas. A tap on it
 * opens a phone's keyboard, and on a computer the keys, paste and the arrows work as in any page.
 * The screen draws the field from what this reports. No Phaser.
 */
import type { Rect } from './geometry';

export interface EntryEvents {
  /** It took the focus: a tap, a click or focus(). */
  focus(): void;
  /** What it holds changed: returns what it should hold, put back in its place if it differs. */
  change(value: string): string;
  /** Enter, or a phone keyboard's Done. */
  enter(): void;
  /** Esc. */
  escape(): void;
  /** It lost the focus: a tap or click elsewhere, or the phone's keyboard closed. */
  blur(): void;
}

export class TextEntry {
  private readonly input = document.createElement('input');
  /** Where it was last laid, in page pixels, so it moves only when the canvas does. */
  private placed = '';
  /** A click just gave it the focus: the click's release mustn't undo the select-all. */
  private clicked = false;
  /** Takes its listeners away with it, so nothing reaches a screen that has closed. */
  private readonly listening = new AbortController();

  /** `canvas` shows the game at `size`, in game units; `label` names the field for a screen reader. */
  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly size: { w: number; h: number },
    label: string,
    on: EntryEvents,
  ) {
    const el = this.input;
    el.type = 'text';
    el.autocomplete = 'off';
    el.spellcheck = false;
    el.enterKeyHint = 'done';
    el.setAttribute('autocapitalize', 'words');
    el.setAttribute('autocorrect', 'off');
    el.setAttribute('aria-label', label);
    // Invisible but there to tap. At 16px or more, iOS doesn't zoom in on it when it takes the focus.
    Object.assign(el.style, { position: 'fixed', display: 'none', opacity: '0', margin: '0', padding: '0', border: '0', fontSize: '16px', zIndex: '10' });
    const opts = { signal: this.listening.signal };
    el.addEventListener('pointerdown', () => (this.clicked = document.activeElement !== el), opts);
    el.addEventListener(
      'mouseup',
      (ev) => {
        if (this.clicked) ev.preventDefault();
        this.clicked = false;
      },
      opts,
    );
    el.addEventListener('focus', () => on.focus(), opts);
    el.addEventListener('blur', () => on.blur(), opts);
    el.addEventListener('input', () => {
      const kept = on.change(el.value);
      if (kept !== el.value) {
        el.value = kept;
        el.setSelectionRange(kept.length, kept.length);
      }
    }, opts);
    el.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') on.enter();
      else if (ev.key === 'Escape') on.escape();
      // Tab would leave the field for the page; the field keeps it.
      else if (ev.key !== 'Tab') return;
      ev.preventDefault();
    }, opts);
    (canvas.parentElement ?? document.body).appendChild(el);
  }

  /** Lay it over `area`, in game units, as the canvas is shown now; null takes it away. */
  place(area: Rect | null) {
    const s = this.input.style;
    if (!area) {
      if (s.display !== 'none') {
        this.input.blur();
        s.display = 'none';
        this.placed = '';
      }
      return;
    }
    const r = this.canvas.getBoundingClientRect();
    const sx = r.width / this.size.w;
    const sy = r.height / this.size.h;
    const [left, top, width, height] = [r.left + area.x * sx, r.top + area.y * sy, area.w * sx, area.h * sy].map(Math.round);
    const at = [left, top, width, height].join();
    if (at === this.placed) return;
    this.placed = at;
    Object.assign(s, { display: 'block', left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
  }

  /** Put `value` in it, all selected: a letter typed replaces it. */
  fill(value: string) {
    this.input.value = value;
    this.input.setSelectionRange(0, value.length);
  }

  focus() {
    this.input.focus();
  }

  blur() {
    this.input.blur();
  }

  get focused(): boolean {
    return document.activeElement === this.input;
  }

  /** The selection, by character: start and end are the same where there's only the caret. */
  get selection(): { start: number; end: number } {
    return { start: this.input.selectionStart ?? 0, end: this.input.selectionEnd ?? 0 };
  }

  destroy() {
    this.listening.abort();
    this.input.remove();
  }
}
