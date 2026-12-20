/**
 * The round timer of a live fight. Its clock is plain data, and pure functions decide what it does: when
 * the round runs out, how much is left, when it warns. `RoundTimer` only draws it: COMMIT's background and
 * a bar across the gutter between their hand and your panel drain, and the screen's edge glows; near the
 * end it turns red, beats once a second and counts down in the viewport's middle.
 */
import type * as Phaser from 'phaser';
import { PVP, UI_TIMING } from '../data/tuning';
import { CX, ROUND_TIMER, VIEW } from './fightLayout';
import type { Rect } from './geometry';
import { FONT } from './icons';
import { wave } from './motion';
import { hex, mix, P } from './palette';

// ── The clock ────────────────────────────────────────────────────────

/**
 * A fight's round timer. `ends`: when the round runs out, in scene time; null while no timer runs.
 * `own`: the fight keeps the timer itself (against the run's own contact) and commits your draft when it
 * runs out; otherwise the server keeps it and says when. `round`: the round the fight's own timer was
 * started for. `timedOut`: it ran out on your prompt this round.
 */
export interface RoundClock {
  readonly own: boolean;
  readonly ends: number | null;
  readonly round: number;
  readonly timedOut: boolean;
}

/** A fight's clock as it opens: no timer runs yet. */
export const newRoundClock = (own: boolean): RoundClock => ({ own, ends: null, round: -1, timedOut: false });

/**
 * Your prompt opens for `round` at `now`. The fight's own timer starts with the round's first prompt, as
 * the server's does, so a redraw's prompt leaves it running.
 */
export function promptOpened(c: RoundClock, round: number, now: number): RoundClock {
  const starts = c.own && round !== c.round;
  return { ...c, ends: starts ? now + PVP.turnMs : c.ends, round: starts ? round : c.round, timedOut: false };
}

/** The server's timer: `ms` of the round left at `now`. */
export const serverTimer = (c: RoundClock, now: number, ms: number): RoundClock => ({ ...c, ends: now + ms });

/** Both ships have committed: the round's timer is done. */
export const bothCommitted = (c: RoundClock): RoundClock => ({ ...c, ends: null });

/** It ran out on your prompt, which commits your draft: the status line says so. */
export const ranOut = (c: RoundClock): RoundClock => ({ ...c, ends: null, timedOut: true });

/** Whether the fight's own timer has run out at `now`, so your open prompt commits. */
export const roundIsUp = (c: RoundClock, now: number): boolean => c.own && c.ends !== null && now >= c.ends;

/**
 * The timer at `now`: the time left and its share of the round, whether it warns, the whole seconds its
 * countdown shows, and how fresh the second is (`beat`: 1 as it begins, falling to 0 as it ends).
 */
export interface RoundTime {
  left: number;
  share: number;
  warn: boolean;
  seconds: number;
  beat: number;
}

export function roundTime(ends: number, now: number): RoundTime {
  const left = Math.max(0, ends - now);
  return {
    left,
    share: Math.min(1, left / PVP.turnMs),
    warn: left <= UI_TIMING.roundWarnMs,
    seconds: Math.ceil(left / 1000),
    beat: (left % 1000) / 1000,
  };
}

// ── On screen ────────────────────────────────────────────────────────

/** The timer sits over everything on the viewport, the inspector (4) included, and under the card details (4.5). */
const DEPTH = 4.2;
/** The screen edge's glow, in rings fading inward. */
const GLOW_RINGS = 6;

export class RoundTimer {
  private bar: Phaser.GameObjects.Graphics | null = null; // the gutter bar and the screen edge's glow, made by the first frame a timer runs
  private count: Phaser.GameObjects.Text | null = null; // the seconds left in the viewport's middle, made with them
  private commit: { fill: Phaser.GameObjects.Graphics; at: Rect } | null = null; // COMMIT's background, set by each render with a prompt

  constructor(private readonly scene: Phaser.Scene) {}

  /** Forget COMMIT's button: the render that drew it is being replaced. */
  clear() {
    this.commit = null;
  }

  /** COMMIT's button, whose background drains: a fill in `layer` between the button's box and its words. */
  drain(layer: Phaser.GameObjects.Container, button: Phaser.GameObjects.Rectangle) {
    const at = { x: button.x, y: button.y, w: button.width, h: button.height };
    const fill = this.scene.add.graphics();
    layer.add(fill);
    layer.moveTo(fill, layer.getIndex(button) + 1);
    this.commit = { fill, at };
  }

  /** Each frame until both ships commit: the timer for a round ending at `ends`; nothing while `ends` is null. */
  draw(ends: number | null, now: number) {
    if (ends === null) {
      this.bar?.clear();
      this.count?.setVisible(false);
      return;
    }
    const t = roundTime(ends, now);
    const bar = (this.bar ??= this.scene.add.graphics().setDepth(DEPTH));
    bar.clear();
    if (this.commit) drawCommit(this.commit.fill, this.commit.at, t);
    drawGutter(bar, t);
    drawEdge(bar, t, now);
    this.drawCount(t);
  }

  /** The seconds left, in the viewport's middle, once the round is nearly up. */
  private drawCount({ warn, seconds, beat }: RoundTime) {
    const count = (this.count ??= this.scene.add
      .text(CX, VIEW.y + VIEW.h / 2, '', { fontFamily: FONT, fontSize: `${ROUND_TIMER.count}px` })
      .setOrigin(0.5)
      .setDepth(DEPTH));
    count.setVisible(warn);
    if (!warn) return;
    // Over the ship and everything on the viewport, outlined in space's color so it stands clear of them.
    count.setText(String(seconds)).setColor(P.danger).setStroke(P.space, 8);
    count.setAlpha(0.8 + 0.2 * beat ** 2).setScale(1 + 0.2 * beat ** 3);
  }
}

/** The timer's color: the text's while it runs, danger red once it warns. */
const tone = (warn: boolean) => hex(warn ? P.danger : P.text);

/** COMMIT's background, the time left lit from its left, under its words. */
function drawCommit(g: Phaser.GameObjects.Graphics, { x, y, w, h }: Rect, { share, warn, beat }: RoundTime) {
  g.clear();
  g.fillStyle(warn ? hex(P.danger) : mix(P.button, P.you, 0.65), warn ? 0.45 + 0.25 * beat : 1);
  g.fillRect(x + 1, y + 1, (w - 2) * share, h - 2);
}

/** The bar across the gutter between their hand and your panel. */
function drawGutter(g: Phaser.GameObjects.Graphics, { share, warn, beat }: RoundTime) {
  const { gutter } = ROUND_TIMER;
  g.fillStyle(hex(P.edge));
  g.fillRect(VIEW.x, gutter.y, VIEW.w, gutter.h);
  g.fillStyle(tone(warn), warn ? 0.6 + 0.4 * beat : 0.7);
  g.fillRect(VIEW.x, gutter.y, VIEW.w * share, gutter.h);
}

/** The screen's edge: a slow glow while the timer runs, a beat a second once it turns red. */
function drawEdge(g: Phaser.GameObjects.Graphics, { warn, beat }: RoundTime, now: number) {
  const { edge, glow } = ROUND_TIMER;
  const strength = warn ? 0.25 + 0.5 * beat ** 2 : 0.05 + 0.1 * wave(now, UI_TIMING.roundPulseMs);
  const color = tone(warn);
  const lw = glow / GLOW_RINGS;
  for (let i = 0; i < GLOW_RINGS; i++) {
    const d = i * lw + lw / 2;
    g.lineStyle(lw, color, strength * (1 - i / GLOW_RINGS) ** 2);
    g.strokeRect(edge.x + d, edge.y + d, edge.w - 2 * d, edge.h - 2 * d);
  }
}
