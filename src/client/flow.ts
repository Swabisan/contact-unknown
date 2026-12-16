/**
 * Where the game goes between scenes. The screens never decide it: each one's data carries
 * callbacks that return the next screen (`Next`), and those are written here.
 *
 * Until the run loop is built (slice 10: src/rules/run.ts), there is no best score or stash to
 * show and nothing to carry between fights: the title starts a fight, and each fight's result box
 * starts the next, as before. Slice 10's run takes over here: the title reads the best score and
 * stash it saves.
 */
import * as Phaser from 'phaser';
import type { TitleData } from './TitleScene';
import type { Next } from './ui';

/** The title, opening the game. */
export function titleScreen(): Next {
  const data: TitleData = { best: null, stash: null, onStart: () => ({ key: 'encounter' }) };
  return { key: 'title', data };
}

/** The first scene: it opens the title, or with ?watch the AI-vs-AI fights straight away. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  create() {
    const q = new URLSearchParams(location.search);
    if (q.has('watch')) return void this.scene.start('encounter');
    this.open(titleScreen());
  }

  private open(next: Next) {
    this.scene.start(next.key, next.data);
  }
}
