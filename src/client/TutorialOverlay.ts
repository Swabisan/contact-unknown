/**
 * A tutorial step over the fight screen: everything dims but the part the step points at, with its
 * sentence beside it. Clicks on the lit part pass through to the screen, where the guide allows or refuses them.
 * On a touch screen it says to tap where it would name a key, and the way out is a button.
 */
import * as Phaser from 'phaser';
import { TEXT } from '../data/text';
import { CARDS, UI_TIMING } from '../data/tuning';
import { fill } from '../rules/words';
import { hex, mix, P } from './palette';
import type { Rect } from './geometry';
import { breathe, dimAround, frameSpots, lit, placeBox, SPOTLIGHT } from './spotlight';
import { buttonLabel, byDevice, TOUCH } from './touch';
import { stepCard, stepTarget, type Guide, type Say, type Target } from './tutorialGuide';
import { addRect, addText } from './ui';

/** What the overlay needs from the fight screen. */
export interface GuideStage {
  /** Where a part of the screen is now, or null if it isn't showing. */
  area(t: Target): Rect | null;
  /** Values for the sentences' slots (TEXT.tutorial.steps), from the view and tuning.ts. */
  slots: { band: string; to: string; hand: number; energy: number; max: number; toll: number; hp: number | string };
}

/** How far over the fight screen the overlay draws. */
const DEPTH = 6;
/** On a touch screen, the way out's button: its padding round its word. */
const LEAVE_PAD = { x: 10, y: 5 };

const T = TEXT.tutorial;

/** Whether a step's sentence has other words on a touch screen. */
const hasTouchWords = (say: Say): say is keyof typeof T.stepsTouch => say in T.stepsTouch;

type Container = Phaser.GameObjects.Container;

export class TutorialOverlay {
  private readonly root: Container;
  private frame: Phaser.GameObjects.Graphics | null = null;
  /** The step drawn last, or null when none showed. */
  private drawn: number | null = null;
  private nudges = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly guide: Guide,
    private readonly leave: () => void,
  ) {
    this.root = scene.add.container(0, 0).setDepth(DEPTH).setVisible(false);
  }

  /** Draw the step showing now, or nothing between steps. */
  draw(stage: GuideStage) {
    const g = this.guide;
    const s = g.step;
    this.root.removeAll(true);
    this.frame = null;
    if (!s) {
      this.root.setVisible(false);
      this.drawn = null;
      return;
    }
    const fresh = this.drawn === null;
    const nudged = this.drawn === g.index && g.nudges > this.nudges;
    this.drawn = g.index;
    this.nudges = g.nudges;
    this.root.setVisible(true);
    if (fresh) {
      this.scene.tweens.killTweensOf(this.root);
      this.root.setAlpha(0);
      this.scene.tweens.add({ targets: this.root, alpha: 1, duration: UI_TIMING.tutorial.fadeMs });
    }

    // The parts it lights: its target, then any it lights beside it. The sentence's box goes by the first.
    const spots = [stepTarget(s), ...(s.also ?? [])]
      .flatMap((t) => (t === 'none' ? [] : [stage.area(t)]))
      .flatMap((r) => (r ? [lit(r)] : []));
    const spot = spots[0] ?? null;
    const goesOn = s.go.do === 'next' || s.go.do === 'start';
    this.dim(spots, goesOn);
    if (spots.length) this.frame = frameSpots(this.scene, this.root, spots);

    // The sentence's box: which step, the way out, the sentence, and what goes on.
    const card = stepCard(s);
    const name = card ? CARDS[card].name : '';
    const box = this.scene.add.container(0, 0);
    const shake = this.scene.add.container(0, 0);
    box.add(shake);
    this.root.add(box);
    const w = SPOTLIGHT.w;
    const x0 = SPOTLIGHT.inner;
    const text = (x: number, y: number, str: string, size: number, color: string, wrap?: number) => addText(this.scene, shake, x, y, str, size, color, wrap);
    text(x0, 10, fill(T.counter, { n: g.index + 1, total: g.steps.length }), 12, P.dim);
    const out = text(0, 10, byDevice(T.leave, T.leaveTouch), 12, TOUCH ? P.bright : P.dim, w - 2 * x0 - 60);
    out.setX(w - x0 - out.width);
    const exit = TOUCH ? this.leaveButton(shake, out) : out;
    exit.setInteractive({ useHandCursor: true });
    exit.on('pointerdown', () => queueMicrotask(() => this.leave()));
    const sentence = TOUCH && hasTouchWords(s.say) ? T.stepsTouch[s.say] : T.steps[s.say];
    const said = text(x0, Math.max(30, out.y + out.height + 6), fill(sentence, { card: name, ...stage.slots }), 15, P.bright, w - 2 * x0);
    let y = said.y + said.height + 10;
    if (s.go.do === 'start') {
      const label = text(0, 0, buttonLabel(T.startRun), 15, P.bright, w - 4 * x0).setAlign('center').setOrigin(0.5, 0.5);
      const h = Math.max(40, label.height + 14);
      const b = addRect(this.scene, shake, x0, y, w - 2 * x0, h, mix(P.button, P.you, 0.25), hex(P.you), 2);
      shake.bringToTop(label);
      label.setPosition(w / 2, y + h / 2);
      b.setInteractive({ useHandCursor: true });
      b.on('pointerdown', () => queueMicrotask(() => this.click()));
      y += h + 10;
    }
    const hint = fill(byDevice(T.hints, T.hintsTouch)[s.go.do], { card: name });
    const line = this.guide.nudges > 0 ? fill(T.nudge, { hint }) : hint;
    const said2 = text(x0, y, line, 13, this.guide.nudges > 0 ? P.bright : P.you, w - 2 * x0);
    if (this.guide.nudges > 0) {
      const strip = addRect(this.scene, shake, x0 - 6, y - 3, w - 2 * x0 + 12, said2.height + 6, mix(P.overlay, P.you, 0.3));
      shake.moveDown(strip);
      shake.bringToTop(said2);
    }
    y += said2.height + 12;
    // The box behind it all, now its height is known. A click on it goes on, or nudges.
    const back = addRect(this.scene, shake, 0, 0, w, y, hex(P.overlay), hex(P.bright), 2, 0.97);
    shake.sendToBack(back);
    back.setInteractive();
    back.on('pointerdown', () => queueMicrotask(() => this.click()));
    const at = placeBox(spot, w, y);
    box.setPosition(at.x, at.y);
    if (nudged) {
      this.scene.tweens.add({ targets: shake, x: { from: -7, to: 7 }, duration: UI_TIMING.tutorial.nudgeMs / 4, yoyo: true, repeat: 1, onComplete: () => shake.setX(0) });
    }
  }

  /** The way out as a button round its word `out`, in `into`, for a finger to find: returns its box. */
  private leaveButton(into: Container, out: Phaser.GameObjects.Text): Phaser.GameObjects.Rectangle {
    const pad = LEAVE_PAD;
    const box = addRect(this.scene, into, out.x - pad.x, out.y - pad.y, out.width + 2 * pad.x, out.height + 2 * pad.y, hex(P.button), hex(P.buttonEdge));
    into.bringToTop(out);
    return box;
  }

  /** Every frame: the frame round the spot breathes. */
  update(now: number) {
    if (this.frame) breathe(this.frame, now);
  }

  /** Gone with the fight screen. */
  destroy() {
    this.scene.tweens.killTweensOf(this.root);
    this.root.destroy(true);
  }

  /** A click on the dim or the box: go on if the step asks for nothing else, or nudge. */
  private click() {
    if (!this.guide.next()) this.guide.nudge();
  }

  /** Dims everything but the spots. When the step only asks to go on, the spots take clicks too, so nothing acts under them. */
  private dim(spots: Rect[], goesOn: boolean) {
    dimAround(this.scene, this.root, spots, () => this.click());
    if (!goesOn) return;
    for (const spot of spots) {
      const r = addRect(this.scene, this.root, spot.x, spot.y, spot.w, spot.h, 0, undefined, 1, 0.001);
      r.setInteractive();
      r.on('pointerdown', () => queueMicrotask(() => this.click()));
    }
  }
}
