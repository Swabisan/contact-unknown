import * as Phaser from 'phaser';
import { TEXT } from '../data/text';
import { DestroyedScene } from './DestroyedScene';
import { EncounterScene } from './EncounterScene';
import { titleScreen } from './flow';
import { CreditsScene } from './CreditsScene';
import { HelpScene } from './HelpScene';
import { HyperspaceScene } from './HyperspaceScene';
import { JumpScene } from './JumpScene';
import { LootScene } from './LootScene';
import { initPalette, P } from './palette';
import { ShipScene } from './ShipScene';
import { TitleScene } from './TitleScene';
import type { Next } from './ui';

initPalette();

/**
 * The first scene: it opens the title, or with ?watch the AI-vs-AI fights straight away. Under
 * `npm run dev`, ?screen=<name> opens a screen with sample data (sampleScreens.ts).
 */
class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  create() {
    const q = new URLSearchParams(location.search);
    if (q.has('watch')) return void this.scene.start('encounter');
    const sample = import.meta.env.DEV ? q.get('screen') : null;
    if (!sample) return this.open(titleScreen());
    void import('./sampleScreens').then(({ sampleScreen }) => this.open(sampleScreen(sample) ?? titleScreen()));
  }

  private open(next: Next) {
    this.scene.start(next.key, next.data);
  }
}

const boot = () => {
  document.title = TEXT.game;
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: 1280,
    height: 720,
    backgroundColor: P.page,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    // BootScene opens the title. The how-to-play overlay is last, so it draws over the rest.
    scene: [BootScene, TitleScene, ShipScene, HyperspaceScene, EncounterScene, LootScene, JumpScene, DestroyedScene, HelpScene, CreditsScene],
  });
  // Under `npm run dev`, the screenshot script (scripts/shots.mjs) reads the screen's state through this.
  if (import.meta.env.DEV) Object.assign(window, { __game: game });
  return game;
};

// The dev tuning panel exists only under `npm run dev`; the release build leaves it out.
// It starts the game itself, so unsaved tuning changes apply before the first encounter.
if (import.meta.env.DEV) void import('../dev/DevPanel').then((m) => m.mountDevPanel(boot));
else boot();
