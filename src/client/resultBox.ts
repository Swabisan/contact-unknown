/**
 * The result box over the viewport as a fight ends: how it ended and what it did to the run, in the
 * winner's color, with CONTINUE to the screens that follow while there is a run to go on with.
 */
import type * as Phaser from 'phaser';
import { TEXT } from '../data/text';
import type { Run, RunOutcome } from '../rules/run';
import type { PlayerView } from '../rules/types';
import { resultTone } from './fightPanels';
import type { FocusList } from './focus';
import type { Rect } from './geometry';
import { hex, P } from './palette';
import { resultText } from './screenText';
import { addButton, addRect, addText } from './ui';

/** The box: its left edge, top and width, and where its words start and wrap. */
const BOX = { x: 170, y: 104, w: 620, text: 194, wrap: 572 };

/** The fight's end as the box tells it: the run (none in ?watch) and what the fight did to it, and whether your connection dropped (`lost`). */
export interface ResultState {
  run: Run | null;
  outcome: RunOutcome | null;
  watch: boolean;
  lost: boolean;
}

/** What the box needs of the fight screen: the focus CONTINUE joins, and what it does. */
export interface ResultHost {
  focus: FocusList;
  proceed(): void;
}

/** The box, into `into`, for your view `v` with its result. Returns where it is. */
export function drawResultBox(scene: Phaser.Scene, into: Phaser.GameObjects.Container, v: PlayerView, s: ResultState, host: ResultHost): Rect {
  const { title, lines } = resultText(v, s);
  const tone = resultTone(v.result!, v.side, s.lost);
  const top = BOX.y;
  addText(scene, into, BOX.text, top + 20, title, 26, tone);
  let y = top + 68;
  for (const [i, line] of lines.entries()) {
    // In ?watch the last line says the next fight is coming, dim.
    const t = addText(scene, into, BOX.text, y, line, 15, s.watch && i === lines.length - 1 ? P.dim : P.text, BOX.wrap);
    y += t.height + 8;
  }
  if (s.run) {
    y += 6;
    addButton(scene, into, host.focus, 'btn:primary', BOX.text, y, 220, 44, TEXT.fight.continue, 'main', () => host.proceed(), 15);
    y += 44 + 8;
  }
  const box = { x: BOX.x, y: top, w: BOX.w, h: y + 12 - top };
  into.sendToBack(addRect(scene, into, box.x, box.y, box.w, box.h, hex(P.overlay), hex(tone), 2, 0.96));
  return box;
}
