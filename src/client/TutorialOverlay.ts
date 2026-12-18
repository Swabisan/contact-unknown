/**
 * The guided first fight's step, drawn over the fight screen: everything dims but the part of the
 * screen the step points at, which a frame breathes round, and the step's sentence sits beside it
 * with what goes on (a hint), or a nudge when the player tries something else. Space or a click
 * on the dim goes on from a step that asks for nothing else; a click on the dim during a step that
 * asks for an action nudges. The spot itself passes clicks through to the screen under it, whose
 * actions the guide (tutorialGuide.ts) lets through or refuses.
 *
 * The fight screen says where each part of the screen is (GuideStage) and redraws this with every
 * render, so it follows what the screen shows.
 */
import * as Phaser from 'phaser';
import { TEXT } from '../data/text';
import { CARDS, UI_TIMING } from '../data/tuning';
import { fill } from '../rules/words';
import { hex, mix, P } from './palette';
import type { Rect } from './projection';
import { stepCard, stepTarget, type Guide, type Target } from './tutorialGuide';
import { addRect, addText, SCREEN } from './ui';

/** What the overlay needs from the fight screen. */
export interface GuideStage {
  /** Where a part of the screen is now, or null if it isn't showing. */
  area(t: Target): Rect | null;
  /** Values for the sentences' slots (TEXT.tutorial.steps), from the view and tuning.ts. */
  slots: { band: string; to: string; hand: number; energy: number; max: number; toll: number; hp: number };
}

/**
 * The look: drawn over everything on the fight screen at `depth`; the dim at `dim`; the spot `pad`
 * wider than the part it shows; the sentence's box `w` wide, `gap` from the spot and at least
 * `margin` from the screen's edges.
 */
const LOOK = { depth: 6, dim: 0.76, pad: 6, w: 400, gap: 14, margin: 8, inner: 14 };

/** 0 → 1 → 0 once every `ms`, smoothly. */
const wave = (now: number, ms: number) => 0.5 - 0.5 * Math.cos(((now / ms) % 1) * Math.PI * 2);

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
    this.root = scene.add.container(0, 0).setDepth(LOOK.depth).setVisible(false);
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

    const target = stepTarget(s);
    const found = target === 'none' ? null : stage.area(target);
    const spot = found && {
      x: found.x - LOOK.pad,
      y: found.y - LOOK.pad,
      w: found.w + 2 * LOOK.pad,
      h: found.h + 2 * LOOK.pad,
    };
    const goesOn = s.go.do === 'next' || s.go.do === 'start';
    this.dim(spot, goesOn);
    if (spot) {
      this.frame = this.scene.add.graphics();
      this.frame.lineStyle(2, hex(P.bright));
      this.frame.strokeRoundedRect(spot.x, spot.y, spot.w, spot.h, 6);
      this.root.add(this.frame);
    }

    // The sentence's box: which step, the way out, the sentence, and what goes on.
    const card = stepCard(s);
    const name = card ? CARDS[card].name : '';
    const box = this.scene.add.container(0, 0);
    const shake = this.scene.add.container(0, 0);
    box.add(shake);
    this.root.add(box);
    const w = LOOK.w;
    const x0 = LOOK.inner;
    const text = (x: number, y: number, str: string, size: number, color: string, wrap?: number) => addText(this.scene, shake, x, y, str, size, color, wrap);
    text(x0, 10, fill(TEXT.tutorial.counter, { n: g.index + 1, total: g.steps.length }), 12, P.dim);
    const out = text(0, 10, TEXT.tutorial.leave, 12, P.dim, w - 2 * x0 - 60);
    out.setX(w - x0 - out.width).setInteractive({ useHandCursor: true });
    out.on('pointerdown', () => queueMicrotask(() => this.leave()));
    const said = text(x0, Math.max(30, out.y + out.height + 6), fill(TEXT.tutorial.steps[s.say], { card: name, ...stage.slots }), 15, P.bright, w - 2 * x0);
    let y = said.y + said.height + 10;
    if (s.go.do === 'start') {
      const label = text(0, 0, TEXT.tutorial.startRun, 15, P.bright, w - 4 * x0).setAlign('center').setOrigin(0.5, 0.5);
      const h = Math.max(40, label.height + 14);
      const b = addRect(this.scene, shake, x0, y, w - 2 * x0, h, mix(P.button, P.you, 0.25), hex(P.you), 2);
      shake.bringToTop(label);
      label.setPosition(w / 2, y + h / 2);
      b.setInteractive({ useHandCursor: true });
      b.on('pointerdown', () => queueMicrotask(() => this.click()));
      y += h + 10;
    }
    const hint = fill(TEXT.tutorial.hints[s.go.do], { card: name });
    const line = this.guide.nudges > 0 ? fill(TEXT.tutorial.nudge, { hint }) : hint;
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
    const at = this.place(spot, w, y);
    box.setPosition(at.x, at.y);
    if (nudged) {
      this.scene.tweens.add({ targets: shake, x: { from: -7, to: 7 }, duration: UI_TIMING.tutorial.nudgeMs / 4, yoyo: true, repeat: 1, onComplete: () => shake.setX(0) });
    }
  }

  /** Every frame: the frame round the spot breathes. */
  update(now: number) {
    this.frame?.setAlpha(0.45 + 0.55 * wave(now, UI_TIMING.tutorial.spotPulseMs));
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

  /**
   * Dim everything but `spot` (all of it with none). The dim takes clicks; so does the spot when
   * the step asks only to go on, so a click there goes on too rather than acting under it.
   */
  private dim(spot: Rect | null, goesOn: boolean) {
    const { w: W, h: H } = SCREEN;
    const parts: Rect[] = spot
      ? [
          { x: 0, y: 0, w: W, h: Math.max(0, spot.y) },
          { x: 0, y: spot.y + spot.h, w: W, h: Math.max(0, H - spot.y - spot.h) },
          { x: 0, y: spot.y, w: Math.max(0, spot.x), h: spot.h },
          { x: spot.x + spot.w, y: spot.y, w: Math.max(0, W - spot.x - spot.w), h: spot.h },
        ]
      : [{ x: 0, y: 0, w: W, h: H }];
    for (const p of parts) {
      if (p.w <= 0 || p.h <= 0) continue;
      const r = addRect(this.scene, this.root, p.x, p.y, p.w, p.h, hex(P.page), undefined, 1, LOOK.dim);
      r.setInteractive();
      r.on('pointerdown', () => queueMicrotask(() => this.click()));
    }
    if (spot && goesOn) {
      const r = addRect(this.scene, this.root, spot.x, spot.y, spot.w, spot.h, 0, undefined, 1, 0.001);
      r.setInteractive();
      r.on('pointerdown', () => queueMicrotask(() => this.click()));
    }
  }

  /** Where the sentence's box goes: below the spot, else above, right or left of it, inside the screen; centered with no spot. */
  private place(spot: Rect | null, w: number, h: number): { x: number; y: number } {
    const { w: W, h: H } = SCREEN;
    const m = LOOK.margin;
    const clampX = (x: number) => Math.max(m, Math.min(W - m - w, x));
    const clampY = (y: number) => Math.max(m, Math.min(H - m - h, y));
    if (!spot) return { x: (W - w) / 2, y: (H - h) / 2 };
    const cx = spot.x + spot.w / 2;
    const gap = LOOK.gap;
    const tries = [
      { x: clampX(cx - w / 2), y: spot.y + spot.h + gap },
      { x: clampX(cx - w / 2), y: spot.y - gap - h },
      { x: spot.x + spot.w + gap, y: clampY(spot.y) },
      { x: spot.x - gap - w, y: clampY(spot.y) },
    ];
    const fits = (p: { x: number; y: number }) => p.x >= m && p.y >= m && p.x + w <= W - m && p.y + h <= H - m;
    return tries.find(fits) ?? { x: clampX(cx - w / 2), y: clampY(spot.y + spot.h - h - gap) };
  }
}
