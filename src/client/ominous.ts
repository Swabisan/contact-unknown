/**
 * Variant B of the playtest (PVP.ominous): a fight against another player plays a sting and shows a line
 * beside the contact, a beat after the fight first shows. Every other fight gets neither, ghosts included,
 * since only another player interdicts the jump. No Phaser, so tests run it.
 */
import { PVP, UI_TIMING } from '../data/tuning';
import type { Sfx } from './sfx';

/** Whether variant B is on: PVP.ominous, unless the page's query (`search`) has ?ominous (on) or ?ominous=0 (off). */
export function ominousOn(search: string): boolean {
  const asked = new URLSearchParams(search).get('ominous');
  return asked === null ? PVP.ominous : asked !== '0';
}

/** Variant B in one fight: when its sting plays and its line shows. */
export class Ominous {
  /** When the sting and the line are due, in the screen's ms; null while none are coming. */
  private due: number | null = null;
  /** The line beside the contact shows. */
  shown = false;

  constructor(
    private readonly sfx: Pick<Sfx, 'play'>,
    private readonly on: boolean,
  ) {}

  /** A fight opens: nothing is coming until it turns out to be against another player. */
  reset() {
    this.due = null;
    this.shown = false;
  }

  /** The fight against another player first shows at `now`: with the variant on, the sting and line come a beat later, once. */
  player(now: number) {
    if (this.on && this.due === null && !this.shown) this.due = now + UI_TIMING.ominousMs;
  }

  /** Every frame: plays the sting and shows the line once they are due. True on the frame the line appears, for the screen to redraw. */
  update(now: number): boolean {
    if (this.due === null || now < this.due) return false;
    this.due = null;
    this.shown = true;
    this.sfx.play('ominous');
    return true;
  }
}
