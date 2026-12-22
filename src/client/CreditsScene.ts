/**
 * The credits, as an overlay over the title, each with a link that opens in a new tab. Esc or a click
 * elsewhere closes it; while open it takes every key and click.
 */
import { TEXT } from '../data/text';
import { hex, P } from './palette';
import { byDevice } from './touch';
import { Screen, SCREEN } from './ui';

const BOX = { w: 560, pad: 32, gap: 26 };
const C = TEXT.credits;

export class CreditsScene extends Screen {
  protected readonly overlay = true;
  protected readonly helpKey = false;

  constructor() {
    super('credits');
  }

  protected draw() {
    const dim = this.rect(0, 0, SCREEN.w, SCREEN.h, hex(P.page), undefined, 1, 0.82);
    dim.setInteractive();
    dim.on('pointerdown', () => {
      if (this.ready()) queueMicrotask(() => this.close());
    });

    // Laid out first, then boxed: the box is as tall as the credits need.
    const inner = BOX.w - 2 * BOX.pad;
    const box = this.rect(0, 0, BOX.w, 10, hex(P.overlay), hex(P.you), 2);
    const title = this.label(0, 0, C.title, 22, P.bright);
    const close = this.label(0, 0, byDevice(C.close, C.closeTouch), 12, P.dim);
    let y = title.height + BOX.gap;
    const placed: [Phaser.GameObjects.Text, number][] = []; // each line and its y in the box
    const links: { text: Phaser.GameObjects.Text; url: string; i: number }[] = [];
    C.entries.forEach((entry, i) => {
      const lead = this.label(0, 0, entry.lead, 14, P.text, inner);
      placed.push([lead, y]);
      y += lead.height + 4;
      const name = this.label(0, 0, entry.name, 24, P.you, inner);
      placed.push([name, y]);
      y += name.height;
      if (entry.note) {
        const note = this.label(0, 0, entry.note, 14, P.text, inner);
        placed.push([note, y + 4]);
        y += 4 + note.height;
      }
      if (entry.link) {
        const link = this.label(0, 0, entry.link.replace(/^https?:\/\//, ''), 14, P.intel, inner);
        placed.push([link, y + 4]);
        links.push({ text: link, url: entry.link, i });
        y += 4 + link.height;
      }
      y += BOX.gap;
    });
    const h = BOX.pad + y + close.height + BOX.pad;
    const x0 = (SCREEN.w - BOX.w) / 2;
    const y0 = (SCREEN.h - h) / 2;
    box.setPosition(x0, y0).setSize(BOX.w, h);
    box.setInteractive(); // a click on the box, off its links, closes it too
    box.on('pointerdown', () => {
      if (this.ready()) queueMicrotask(() => this.close());
    });
    title.setPosition(x0 + BOX.pad, y0 + BOX.pad);
    for (const [obj, dy] of placed) obj.setPosition(x0 + BOX.pad, y0 + BOX.pad + dy);
    close.setPosition(x0 + BOX.pad, y0 + h - BOX.pad - close.height);
    for (const obj of [title, close, ...placed.map(([o]) => o)]) this.layer.bringToTop(obj);

    // Each link: its line is the click target, opening it as the click or tap lets go, since a phone's browser
    // lets a page open a tab as a finger lifts, not as it lands; Enter on it opens it too.
    for (const { text, url, i } of links) {
      const hit = this.rect(text.x - 4, text.y - 2, text.width + 8, text.height + 4, hex(P.overlay), undefined, 1, 0.01);
      this.layer.bringToTop(text);
      const open = () => window.open(url, '_blank', 'noopener');
      this.clickable(hit, `link:${i}`, open, () => {});
      hit.on('pointerup', () => this.takesClicks() && open());
    }
    this.focus.id ??= links.length ? `link:${links[0].i}` : null;
  }

  protected onKey(key: string) {
    if (key === 'escape') this.close();
  }

  private close() {
    this.scene.stop();
  }
}
