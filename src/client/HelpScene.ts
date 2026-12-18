/**
 * The how-to-play panel, a cheat sheet (cheatSheet.ts), as an overlay: H opens it over a fight or a
 * screen between fights, and H, Esc or a click anywhere closes it. While it is open it takes every key and click, and the
 * scene under it waits.
 */
import { TEXT } from '../data/text';
import { CHEAT_SHEET, drawCheatSheet } from './cheatSheet';
import { hex, P } from './palette';
import { Screen, SCREEN } from './ui';

export class HelpScene extends Screen {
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
    drawCheatSheet(this, this.layer, (SCREEN.w - CHEAT_SHEET.w) / 2, (SCREEN.h - CHEAT_SHEET.h) / 2, TEXT.help.close);
  }

  protected onKey(key: string) {
    if (key === 'h' || key === 'escape') this.close();
  }

  private close() {
    this.scene.stop();
  }
}
