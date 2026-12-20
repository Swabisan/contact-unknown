/**
 * The social card: the title and the title screen's pitch beside the fight in screenshot 01, in
 * the palette's colors and the game's font. Sets window.__promoReady once it can be shot.
 */
import { FONT } from '../../src/client/icons';
import { P } from '../../src/client/palette';
import { TEXT } from '../../src/data/text';

declare global {
  interface Window {
    __promoReady?: boolean;
  }
}

const root = document.documentElement.style;
for (const [name, value] of Object.entries({ space: P.space, text: P.text, dim: P.dim, you: P.you, font: FONT })) root.setProperty(`--${name}`, value);
document.getElementById('title')!.textContent = TEXT.title.name.replace(' ', '\n');
document.getElementById('pitch')!.textContent = TEXT.title.pitch;

await Promise.all([document.fonts.ready, ...[...document.images].map((img) => img.decode())]);
window.__promoReady = true;
