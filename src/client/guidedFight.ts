/**
 * The guided first fight on the fight screen (tutorialFight.ts): the guide that walks its steps
 * and holds every action to the one a step asks for (tutorialGuide.ts), the overlay that shows
 * each step (TutorialOverlay.ts), and under `npm run dev` the steps before the one asked for
 * (?screen=tutorial&step=N), played as the player would.
 */
import type * as Phaser from 'phaser';
import { RANGE_NAMES, TUNING, type CardId } from '../data/tuning';
import type { Forecast } from '../rules/forecast';
import type { GameEvent, PlayerView } from '../rules/types';
import { BAND_Y, CX, GRID_BOTTOM, HORIZON, LOG, PANEL, RAIL_SPREAD, SHOT, VIEW } from './fightLayout';
import type { Focusable } from './focus';
import { bounds, type Rect } from './geometry';
import { HAND } from './handLayout';
import type { ShotMark } from './shotsInFlight';
import { TUTORIAL_STEPS } from './tutorialFight';
import { Guide, type Action, type Moment, type Target } from './tutorialGuide';
import { TutorialOverlay } from './TutorialOverlay';

/** What the guided fight asks of the fight screen. */
export interface GuidedFightHost {
  render(): void;
  /** Esc: out of the tutorial, back where it was opened from. */
  quit(): void;
  /** The last step is done: on to what follows the tutorial. */
  finish(): void;
  /** Do what a step asks, as the player would. */
  pick(card: CardId): void;
  thrust(dir: -1 | 1): void;
  toggleInspector(): void;
  commit(): void;
}

/** The fight screen as it is drawn, for finding the part a step points at. */
export interface GuideScreen {
  view: PlayerView;
  /** What this turn does with your draft, if the enemy holds still. */
  forecast: Forecast;
  /** What Tab and the arrows reach: the buttons are found among them by id. */
  stops: readonly Focusable[];
  /** The cards on screen that show their details; your hand's have the ids `card:<index>`. */
  spots: readonly (Rect & { id: string; card: CardId | null })[];
  /** The hand indexes of the cards in your draft. */
  picked: ReadonlySet<number>;
  shots: readonly ShotMark[];
  inspecting: boolean;
  result: Rect | null;
  /** How tall the detail panel stands for this card, docked in the log. */
  panelHeight(card: CardId): number;
}

export class GuidedFight {
  private readonly guide: Guide;
  private readonly overlay: TutorialOverlay;
  /** The step asked for is showing: scripts/shots.mjs waits for it. */
  ready = false;
  /** Still the fight on screen: once not, its steps do nothing more. */
  private live = true;

  /** From step `from`; under `npm run dev`, the steps before `skipTo` play themselves. */
  constructor(
    scene: Phaser.Scene,
    from: number,
    private readonly skipTo: number,
    private readonly host: GuidedFightHost,
  ) {
    this.guide = new Guide(TUTORIAL_STEPS, from, {
      changed: () => this.changed(),
      finished: () => host.finish(),
    });
    this.overlay = new TutorialOverlay(scene, this.guide, () => host.quit());
  }

  /** The fight on screen is no longer this one. */
  stop() {
    this.live = false;
  }

  /** The fight on screen is no longer this one, and its overlay goes. */
  destroy() {
    this.stop();
    this.overlay.destroy();
  }

  /** A card whose details a step keeps up, wherever the pointer is; null for none. */
  get pinned(): CardId | null {
    return this.guide.pinned;
  }

  /** Whether the step showing lets this action through. The guide nudges if not. */
  allow(a: Action): boolean {
    return this.guide.allow(a);
  }

  /** Your prompt in `turn`: the steps that wait for it show. */
  prompt(turn: number) {
    this.guide.prompt(turn);
  }

  /** A moment of `turn` has played on screen: its steps show, and this settles when they are done. */
  at(moment: Exclude<Moment, 'prompt'>, turn: number, events: readonly GameEvent[]): Promise<void> {
    return this.guide.at(moment, turn, events);
  }

  /** The card of yours whose details show now, or null. */
  hover(card: CardId | null) {
    this.guide.hover(card);
  }

  /** A key the guided fight takes: Esc leaves it (unless it closes the inspector), and Space or Enter goes on from a step that asks for nothing else. */
  key(k: string, inspecting: boolean): boolean {
    if (k === 'Escape' && !inspecting) {
      this.host.quit();
      return true;
    }
    return (k === ' ' || k === 'Enter') && this.guide.next();
  }

  /** Every frame: the overlay's motion. */
  update(now: number) {
    this.overlay.update(now);
  }

  /** The step showing now, over the screen. */
  draw(screen: GuideScreen) {
    const v = screen.view;
    this.overlay.draw({
      area: (t) => this.area(t, screen),
      slots: {
        band: RANGE_NAMES[v.range],
        to: RANGE_NAMES[screen.forecast.range],
        hand: TUNING.handSize,
        energy: TUNING.energyPerTurn,
        max: TUNING.energyMax,
        toll: v.disengage.toll,
        hp: v.enemy.hp,
      },
    });
  }

  private changed() {
    const guide = this.guide;
    if (!this.live) return;
    if (guide.step && guide.index >= this.skipTo) this.ready = true;
    if (guide.step && guide.index < this.skipTo) {
      const index = guide.index;
      queueMicrotask(() => this.autoplay(index));
    }
    this.host.render();
  }

  /** Under `npm run dev`, opening at a later step: do what a step before it asks, as the player would. */
  private autoplay(index: number) {
    const guide = this.guide;
    const s = guide.step;
    if (!this.live || !s || guide.index !== index) return;
    switch (s.go.do) {
      case 'next':
      case 'start':
        guide.next();
        return;
      case 'hover':
        guide.hover(s.go.card);
        return;
      case 'pick':
        return this.host.pick(s.go.card);
      case 'thrust':
        return this.host.thrust(s.go.dir);
      case 'inspect':
      case 'uninspect':
        return this.host.toggleInspector();
      case 'commit':
        return this.host.commit();
    }
  }

  /** Where a part of the screen a step points at is now, or null if it isn't showing. */
  private area(t: Target, screen: GuideScreen): Rect | null {
    const v = screen.view;
    const button = (id: string) => screen.stops.find((f) => f.id === id) ?? null;
    const marks = (mine: boolean | null) =>
      bounds(screen.shots.filter((m) => mine === null || m.mine === mine).map((m) => ({ x: m.x - 4, y: m.y - 15 * m.scale, w: SHOT.w * m.scale + 8, h: 30 * m.scale })));
    if (typeof t === 'object') {
      const cards = screen.spots.filter((s) => s.id.startsWith('card:') && s.card === t.card);
      return cards.find((s) => !screen.picked.has(Number(s.id.slice('card:'.length)))) ?? cards[0] ?? null;
    }
    switch (t) {
      case 'none':
        return null;
      case 'view':
        return VIEW;
      case 'bands':
        return { x: VIEW.x + VIEW.w - 292, y: BAND_Y[0] - 42, w: 288, h: BAND_Y[2] - BAND_Y[0] + 48 };
      case 'hand':
        return { x: HAND.x, y: PANEL.y + HAND.top - HAND.raise, w: TUNING.handSize * (HAND.w + HAND.gap) - HAND.gap, h: HAND.h + HAND.raise };
      case 'energy':
        return { x: 516, y: PANEL.y + 5, w: 162, h: 26 };
      case 'details': {
        const card = this.guide.pinned;
        return card ? { x: LOG.x + 4, y: LOG.y + 32, w: LOG.w - 8, h: screen.panelHeight(card) + 4 } : null;
      }
      case 'commit':
        return button('btn:primary');
      case 'thrustIn':
        return button('btn:in');
      case 'disengage':
        return button('btn:disengage');
      case 'deck':
        return button('btn:deck');
      case 'inspector':
        return screen.inspecting ? { x: VIEW.x + 20, y: VIEW.y + 20, w: VIEW.w - 40, h: VIEW.h - 30 } : null;
      case 'shots':
        return marks(null) ?? { x: VIEW.x + 60, y: HORIZON, w: VIEW.w - 360, h: GRID_BOTTOM - HORIZON };
      case 'incoming':
        return marks(false) ?? { x: CX, y: HORIZON, w: RAIL_SPREAD - 60, h: GRID_BOTTOM - HORIZON };
      case 'deckList':
        return { x: 20, y: 62, w: 196, h: 280 };
      case 'theirHand':
        return { x: 20, y: 348, w: 44 + Math.max(1, v.enemy.handCount) * 122, h: 56 };
      case 'onThem':
        return { x: 556, y: 36, w: 386, h: 34 }; // two lines of 12, as it wraps
      case 'threat':
        return { x: 818, y: 10, w: 126, h: 32 };
      case 'hull':
        return { x: 20, y: PANEL.y + 4, w: 478, h: 28 };
      case 'result':
        return screen.result;
    }
  }
}
