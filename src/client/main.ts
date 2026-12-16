import * as Phaser from 'phaser';
import { EncounterScene } from './EncounterScene';
import { initPalette, P } from './palette';

initPalette();

const boot = () => {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: 1280,
    height: 720,
    backgroundColor: P.page,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: [EncounterScene],
  });
  // Under `npm run dev`, the screenshot script (scripts/shots.mjs) reads the screen's state through this.
  if (import.meta.env.DEV) Object.assign(window, { __game: game });
  return game;
};

// The dev tuning panel exists only under `npm run dev`; the release build leaves it out.
// It starts the game itself, so unsaved tuning changes apply before the first encounter.
if (import.meta.env.DEV) void import('../dev/DevPanel').then((m) => m.mountDevPanel(boot));
else boot();
