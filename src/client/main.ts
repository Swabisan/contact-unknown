import * as Phaser from 'phaser';
import { DestroyedScene } from './DestroyedScene';
import { EncounterScene } from './EncounterScene';
import { BootScene } from './flow';
import { HelpScene } from './HelpScene';
import { JumpScene } from './JumpScene';
import { LootScene } from './LootScene';
import { initPalette, P } from './palette';
import { TitleScene } from './TitleScene';

initPalette();

const boot = () => {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: 1280,
    height: 720,
    backgroundColor: P.page,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    // BootScene opens the title (flow.ts). The how-to-play overlay is last, so it draws over the rest.
    scene: [BootScene, TitleScene, EncounterScene, LootScene, JumpScene, DestroyedScene, HelpScene],
  });
  // Under `npm run dev`, the screenshot script (scripts/shots.mjs) reads the screen's state through this.
  if (import.meta.env.DEV) Object.assign(window, { __game: game });
  return game;
};

// The dev tuning panel exists only under `npm run dev`; the release build leaves it out.
// It starts the game itself, so unsaved tuning changes apply before the first encounter.
if (import.meta.env.DEV) void import('../dev/DevPanel').then((m) => m.mountDevPanel(boot));
else boot();
