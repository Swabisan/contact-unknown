/**
 * Variant B of the playtest (PVP.ominous): a fight against another player plays a sting and types the enemy's
 * challenge or insult beside the contact, like dialogue, a beat after the fight first shows. Every other
 * fight gets neither, ghosts included, since only another player interdicts the jump. No Phaser, so tests run it.
 */
import { TEXT } from '../data/text';
import { PVP, UI_TIMING } from '../data/tuning';
import type { Sfx } from './sfx';

/** Whether variant B is on: PVP.ominous, unless the page's query (`search`) has ?ominous (on) or ?ominous=0 (off). */
export function ominousOn(search: string): boolean {
  const asked = new URLSearchParams(search).get('ominous');
  return asked === null ? PVP.ominous : asked !== '0';
}

/**
 * What a line shows `ms` after it starts, through a window `chars` wide: typed in a character every
 * charMs, scrolling on a character at a time once it fills the window; its last window held holdMs;
 * then scrolling out at the same pace, until nothing is left ('').
 */
export function typedLine(text: string, chars: number, ms: number): string {
  const { charMs, holdMs } = UI_TIMING.ominous;
  const n = text.length;
  const step = Math.floor(ms / charMs);
  if (step < n) return text.slice(Math.max(0, step + 1 - chars), step + 1);
  // The last character came at step n - 1: the last window holds, then loses a character from its front each step.
  const last = Math.max(0, n - chars);
  const out = Math.floor((ms - (n - 1) * charMs - holdMs) / charMs) + 1;
  return out <= 0 ? text.slice(last) : text.slice(last + out);
}

/** A line of text on screen, as far as the cue needs one. */
export interface Line {
  readonly text: string;
  setText(words: string): unknown;
}

/** Variant B in one fight: when its sting plays, and its line typing in, scrolling and going. */
export class Ominous {
  /** When the sting and the line are due, in the screen's ms; null while none are coming. */
  private due: number | null = null;
  /** When the line started; null until it has. */
  private from: number | null = null;
  /** Which of TEXT.fight.ominous this fight's line is, drawn when the fight turns out to be against a player. */
  private pick = 0;
  /** The line on screen, as the latest render drew it, and how many characters fit it. */
  private line: Line | null = null;
  private room = 1;

  /** `rand` draws each fight's line: Math.random in the game, since the fight's own random stream is the rules'. */
  constructor(
    private readonly sfx: Pick<Sfx, 'play'>,
    private readonly on: boolean,
    private readonly rand: () => number = Math.random,
  ) {}

  /** The sting has played and the line has started: each render draws the line for the cue to write in. */
  get started(): boolean {
    return this.from !== null;
  }

  /** A fight opens: nothing is coming until it turns out to be against another player. */
  reset() {
    this.due = null;
    this.from = null;
    this.line = null;
  }

  /** The fight against another player first shows at `now`: with the variant on, the sting and a line drawn from the list come a beat later, once. */
  player(now: number) {
    if (!this.on || this.due !== null || this.from !== null) return;
    this.due = now + UI_TIMING.ominous.startMs;
    this.pick = Math.floor(this.rand() * TEXT.fight.ominous.length);
  }

  /** Every frame: plays the sting and starts the line once they are due, and writes the line's words. True on the frame it starts, for the screen to redraw. */
  update(now: number): boolean {
    const starting = this.due !== null && now >= this.due;
    if (starting) {
      this.from = this.due;
      this.due = null;
      this.sfx.play('ominous');
    }
    this.write(now);
    return starting;
  }

  /** A render drew the line afresh at `now`, `room` characters wide: the cue writes its words into this one from now on. */
  place(line: Line, room: number, now: number) {
    this.line = line;
    this.room = room;
    this.write(now);
  }

  private write(now: number) {
    if (!this.line || this.from === null) return;
    const words = typedLine(TEXT.fight.ominous[this.pick] ?? '', this.room, now - this.from);
    if (words !== this.line.text) this.line.setText(words);
  }
}
