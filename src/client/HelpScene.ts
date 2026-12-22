/**
 * The how-to-play panel as an overlay over any screen. H, Esc or a click closes it; while open it
 * takes every key and click.
 */
import { TEXT } from '../data/text';
import { CHEAT_SHEET, drawCheatSheet } from './cheatSheet';
import { hex, P } from './palette';
import { Screen, SCREEN } from './ui';

export interface HelpData {
  /** A fight is under the panel, where I opens the deck inspector. */
  overFight?: boolean;
}

export class HelpScene extends Screen<HelpData> {
  protected readonly overlay = true;
  protected readonly helpKey = false;

  constructor() {
    super('help');
  }

  protected draw() {
    const dim = this.rect(0, 0, SCREEN.w, SCREEN.h, hex(P.page), undefined, 1, 0.82);
    dim.setInteractive();
    dim.on('pointerdown', () => {
      if (this.ready()) queueMicrotask(() => this.close());
    });
    const keys = this.props.overFight ? TEXT.help.keys : TEXT.help.screenKeys;
    drawCheatSheet(this, this.layer, (SCREEN.w - CHEAT_SHEET.w) / 2, (SCREEN.h - CHEAT_SHEET.h) / 2, keys, TEXT.help.close);
  }

  protected onKey(key: string) {
    if (key === 'h' || key === 'escape') this.close();
  }

  private close() {
    this.scene.stop();
  }
}
