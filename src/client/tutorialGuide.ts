/**
 * The guided first fight's steps, as a machine with no Phaser (SPEC, Screen, Tutorial): which step
 * shows now, what it waits for, and whether an action the player tries may go ahead. The fight
 * screen asks it before every action and tells it where the fight has got to; TutorialOverlay.ts
 * draws the step it shows. tests/tutorial.test.ts drives it with simulated input.
 *
 * A step belongs to one moment of one turn: your commit prompt, the face-off, the turn's results
 * on screen, or the end of the fight. It shows when the fight reaches that moment, and, if it names
 * an event (`on`), only when that turn's events (the driver's, GameEvent) hold one: steps react to
 * what happened, never to differences between views. It waits for its trigger: Space or a click to
 * go on, or the one action it asks for. Anything else is refused with a nudge.
 */
import type { CardId } from '../data/tuning';
import type { GameEvent } from '../rules/types';

/** When in a turn a step shows. */
export type Moment = 'prompt' | 'faceOff' | 'resolved' | 'over';
const ORDER: Record<Moment, number> = { prompt: 0, faceOff: 1, resolved: 2, over: 3 };

/** What a step waits for. */
export type Trigger =
  | { do: 'next' } // Space or a click
  | { do: 'hover'; card: CardId } // point at, or focus, this card in your hand
  | { do: 'pick'; card: CardId } // put this card from your hand in your commit
  | { do: 'thrust'; dir: -1 | 1 }
  | { do: 'inspect' } // open the deck inspector
  | { do: 'uninspect' } // close it
  | { do: 'commit' }
  | { do: 'start' }; // the last step: Space starts a run

/** Something the player tries on the fight screen, which the guide lets through or refuses. */
export type Action =
  | { do: 'pick'; card: CardId; on: boolean } // on: into the commit; off: back out of it
  | { do: 'thrust'; dir: -1 | 1 }
  | { do: 'brace' }
  | { do: 'redraw' }
  | { do: 'disengage' }
  | { do: 'commit' }
  | { do: 'inspect'; open: boolean };

/** The part of the screen a step points at; the fight screen knows where each is. A card: that card in your hand. */
export type Target =
  | 'none' // nothing: the whole screen dims
  | 'view' // the viewport
  | 'bands' // the range bands' labels
  | 'hand'
  | 'energy'
  | 'details' // the hovered card's detail panel
  | 'commit'
  | 'thrustIn'
  | 'disengage'
  | 'deck' // your deck button
  | 'inspector'
  | 'shots' // every shot in flight
  | 'incoming' // the shots in flight toward you
  | 'deckList' // their deck list
  | 'theirHull' // their hull bar, or the static over it
  | 'theirHand'
  | 'onThem' // the Tackle on them
  | 'threat'
  | 'hull' // your hull
  | 'result' // the box at the end of the fight
  | { card: CardId };

/** The keys of the steps' sentences: TEXT.tutorial.steps (src/data/text.ts). */
export type Say =
  | 'contact' | 'bands' | 'hand' | 'energy' | 'hover' | 'details' | 'projection' | 'pick' | 'spendAll' | 'commit' | 'faceOff' | 'inFlight'
  | 'incoming' | 'inspect' | 'inspector' | 'keepEnergy' | 'commitAgain' | 'bothLand' | 'pointDefense' | 'dodge' | 'dashed' | 'web'
  | 'railgun' | 'commitAll' | 'stopped' | 'webbed' | 'deckList' | 'closeIn' | 'lance' | 'pinned' | 'identified' | 'threat'
  | 'disengage' | 'finish' | 'finishToo' | 'shield' | 'won' | 'hull' | 'loot' | 'start';

export interface Step {
  say: Say;
  turn: number;
  at: Moment;
  /** Shows only if the turn's events hold one this matches. */
  on?: (ev: GameEvent) => boolean;
  /** Where it points. A step that asks for a card points at the card unless it says otherwise. */
  target?: Target;
  /** More parts it lights and frames beside `target`, for a sentence about more than one thing. */
  also?: Target[];
  /** A card in your hand whose details stay up while the step shows, wherever the pointer is. */
  pin?: CardId;
  go: Trigger;
}

/** The card a step names, if any: the one it asks for, or the one it pins. */
export const stepCard = (s: Step): CardId | null => ('card' in s.go ? s.go.card : (s.pin ?? null));

/** Where a step points. */
export const stepTarget = (s: Step): Target => s.target ?? ('card' in s.go ? { card: s.go.card } : 'none');

/** Whether an action is the one a trigger asks for. */
function fits(t: Trigger, a: Action): boolean {
  switch (t.do) {
    case 'pick':
      return a.do === 'pick' && a.on && a.card === t.card;
    case 'thrust':
      return a.do === 'thrust' && a.dir === t.dir;
    case 'inspect':
      return a.do === 'inspect' && a.open;
    case 'uninspect':
      return a.do === 'inspect' && !a.open;
    case 'commit':
      return a.do === 'commit';
    default:
      return false;
  }
}

export interface GuideHooks {
  /** The step showing, or its nudge, changed: redraw. */
  changed?(): void;
  /** The last step is done: start a run. */
  finished?(): void;
}

export class Guide {
  /** The step the guide has got to, shown or waiting for its moment. */
  index: number;
  /** Nudges since this step showed: each one shakes its sentence. */
  nudges = 0;
  finished = false;
  private moment: { at: Moment; turn: number; events: readonly GameEvent[] } | null = null;
  private showing = false;
  private release: (() => void) | null = null;

  /** `from`: the step to start at (a fight resumed mid-script starts at its turn's first). */
  constructor(
    readonly steps: readonly Step[],
    from = 0,
    private readonly hooks: GuideHooks = {},
  ) {
    this.index = from;
  }

  /** The step showing now, or null between moments, while the fight plays on screen. */
  get step(): Step | null {
    return this.showing ? (this.steps[this.index] ?? null) : null;
  }

  /** Your commit prompt for `turn` is up: its steps show, one after another, until one commits. */
  prompt(turn: number) {
    this.reach('prompt', turn, []);
  }

  /** The fight reached `moment` of `turn`, with that turn's events. Resolves once its steps are done; at once if it has none. */
  at(moment: Exclude<Moment, 'prompt'>, turn: number, events: readonly GameEvent[]): Promise<void> {
    this.reach(moment, turn, events);
    if (!this.showing) return Promise.resolve();
    return new Promise((resolve) => (this.release = resolve));
  }

  /**
   * Whether an action may go ahead. The one the step asks for may, and the step is done; anything
   * else is refused with a nudge. Between moments, while the fight plays on screen, nothing may,
   * except closing the deck inspector, which is never in the way.
   */
  allow(a: Action): boolean {
    const s = this.step;
    if (s && fits(s.go, a)) {
      this.advance();
      return true;
    }
    if (a.do === 'inspect' && !a.open) return true;
    if (s) this.nudge();
    return false;
  }

  /** Space or a click: goes on from a step that asks for nothing else. Returns whether it did. */
  next(): boolean {
    const s = this.step;
    if (!s || (s.go.do !== 'next' && s.go.do !== 'start')) return false;
    this.advance();
    return true;
  }

  /** The card in your hand whose details show now (pointer or keyboard focus), or null. */
  hover(card: CardId | null) {
    const s = this.step;
    if (s?.go.do === 'hover' && card === s.go.card) this.advance();
  }

  /** The player tried something this step doesn't ask for. */
  nudge() {
    this.nudges++;
    this.hooks.changed?.();
  }

  /** The card whose details the step keeps up, or null. */
  get pinned(): CardId | null {
    return this.step?.pin ?? null;
  }

  private reach(at: Moment, turn: number, events: readonly GameEvent[]) {
    this.moment = { at, turn, events };
    // A step whose moment has passed (its event never came) is passed over.
    while (this.index < this.steps.length && this.before(this.steps[this.index], at, turn)) this.index++;
    this.show();
  }

  private before(s: Step, at: Moment, turn: number) {
    return s.turn < turn || (s.turn === turn && ORDER[s.at] < ORDER[at]);
  }

  /** Show the step the guide has got to if it belongs to this moment; otherwise let the fight go on. */
  private show() {
    const s = this.steps[this.index];
    const m = this.moment;
    this.showing = !!s && !!m && s.turn === m.turn && s.at === m.at && (!s.on || m.events.some(s.on));
    this.nudges = 0;
    if (!this.showing) {
      const release = this.release;
      this.release = null;
      release?.();
    }
    this.hooks.changed?.();
  }

  private advance() {
    const done = this.steps[this.index];
    this.index++;
    if (done?.go.do === 'start' || this.index >= this.steps.length) {
      this.finished = true;
      this.showing = false;
      const release = this.release;
      this.release = null;
      release?.();
      this.hooks.changed?.();
      this.hooks.finished?.();
      return;
    }
    this.show();
  }
}
