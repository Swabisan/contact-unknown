/**
 * The guided first fight (SPEC, Screen, Tutorial): one scripted encounter that walks a new player
 * through the game a turn at a time. It is the same fight every time: both builds and the order
 * their decks are dealt are fixed data (TUTORIAL in tuning.ts), and the enemy plays a script
 * through an ordinary Controller, so the rules never know. Your commits are the steps': each turn's
 * prompt steps ask for the cards and the Thrust it plays, then the commit.
 *
 * The steps below are the script, in the order the fight reaches them; their sentences are
 * TEXT.tutorial.steps. No Phaser: tests/tutorial.test.ts walks the whole script with simulated input.
 */
import { TUTORIAL, type CardId, type TutorialPlay } from '../data/tuning';
import type { Controller } from '../rules/driver';
import { EMPTY_COMMIT, applyCommits, newEncounter, resolveTurn, startTurn } from '../rules/encounter';
import { mulberry32, rngFrom } from '../rules/rng';
import type { Commit, Encounter, GameEvent } from '../rules/types';
import type { Step } from './tutorialGuide';

/** Events the steps after a turn's results react to: something your side did or met. */
const yours = (type: GameEvent['type']) => (ev: GameEvent) => ev.type === type && 'side' in ev && ev.side === 0;
const dodgedByMove = (ev: GameEvent) => ev.type === 'dodged' && ev.target === 0 && ev.by === 'move';
const pinnedHit = (ev: GameEvent) => ev.type === 'hit' && ev.side === 0 && ev.pinned;

const next = { do: 'next' } as const;
const commit = { do: 'commit' } as const;
const pick = (card: CardId) => ({ do: 'pick', card }) as const;
const thrustIn = { do: 'thrust', dir: 1 } as const;

/**
 * The script. Turn 1 at Long: your hand and energy, the bands, a card's details and projection,
 * spending all your energy, the commit and the face-off, shots in flight. Turn 2: the shots coming
 * and the cards that stop them, the deck inspector, keeping energy back. Turn 3: Point Defense
 * stops a missile, a move dodges a kinetic slug, the dashed forecast, and Web plus Railgun at
 * Medium. Turn 4: their deck list, closing in with an energy weapon, and the Railgun landing on a
 * held ship. Turn 5 at Close: the threat number, the disengage toll, the kill. Then the run.
 */
export const TUTORIAL_STEPS: readonly Step[] = [
  // Turn 1, at Long.
  { say: 'contact', turn: 1, at: 'prompt', target: 'view', go: next },
  { say: 'bands', turn: 1, at: 'prompt', target: 'bands', go: next },
  { say: 'hand', turn: 1, at: 'prompt', target: 'hand', go: next },
  { say: 'energy', turn: 1, at: 'prompt', target: 'energy', go: next },
  { say: 'hover', turn: 1, at: 'prompt', go: { do: 'hover', card: 'swarm' } },
  { say: 'details', turn: 1, at: 'prompt', target: 'details', pin: 'swarm', go: next },
  { say: 'projection', turn: 1, at: 'prompt', target: 'view', pin: 'swarm', go: next },
  { say: 'pick', turn: 1, at: 'prompt', go: pick('swarm') },
  { say: 'spendAll', turn: 1, at: 'prompt', go: pick('torpedo') },
  { say: 'commit', turn: 1, at: 'prompt', target: 'commit', go: commit },
  { say: 'faceOff', turn: 1, at: 'faceOff', target: 'view', go: next },
  { say: 'inFlight', turn: 1, at: 'resolved', on: yours('launched'), target: 'shots', go: next },
  // Turn 2: their missile and slug land next turn.
  { say: 'incoming', turn: 2, at: 'prompt', target: 'incoming', go: next },
  { say: 'inspect', turn: 2, at: 'prompt', target: 'deck', go: { do: 'inspect' } },
  { say: 'inspector', turn: 2, at: 'prompt', target: 'inspector', go: { do: 'uninspect' } },
  { say: 'keepEnergy', turn: 2, at: 'prompt', go: pick('swarm') },
  { say: 'commitAgain', turn: 2, at: 'prompt', target: 'commit', go: commit },
  // Turn 3: both land; you stop one, dodge the other, and set up the Web and the Railgun.
  { say: 'bothLand', turn: 3, at: 'prompt', target: 'incoming', go: next },
  { say: 'pointDefense', turn: 3, at: 'prompt', go: pick('pointDefense') },
  { say: 'dodge', turn: 3, at: 'prompt', target: 'thrustIn', go: thrustIn },
  { say: 'dashed', turn: 3, at: 'prompt', target: { card: 'railgun' }, go: next },
  { say: 'web', turn: 3, at: 'prompt', go: pick('web') },
  { say: 'railgun', turn: 3, at: 'prompt', go: pick('railgun') },
  { say: 'commitAll', turn: 3, at: 'prompt', target: 'commit', go: commit },
  { say: 'stopped', turn: 3, at: 'resolved', on: dodgedByMove, target: 'view', go: next },
  { say: 'webbed', turn: 3, at: 'resolved', on: yours('tackled'), target: 'onThem', go: next },
  // Turn 4, at Medium.
  { say: 'deckList', turn: 4, at: 'prompt', target: 'deckList', also: ['theirHull'], go: next },
  { say: 'closeIn', turn: 4, at: 'prompt', target: 'thrustIn', go: thrustIn },
  { say: 'lance', turn: 4, at: 'prompt', go: pick('lance') },
  { say: 'commitAgain', turn: 4, at: 'prompt', target: 'commit', go: commit },
  { say: 'pinned', turn: 4, at: 'resolved', on: pinnedHit, target: 'view', go: next },
  { say: 'identified', turn: 4, at: 'resolved', on: yours('identified'), target: 'theirHand', go: next },
  // Turn 5, at Close.
  { say: 'threat', turn: 5, at: 'prompt', target: 'threat', go: next },
  { say: 'disengage', turn: 5, at: 'prompt', target: 'disengage', go: next },
  { say: 'finish', turn: 5, at: 'prompt', go: pick('laser') },
  { say: 'finishToo', turn: 5, at: 'prompt', go: pick('autocannon') },
  { say: 'shield', turn: 5, at: 'prompt', go: pick('deflector') },
  { say: 'commitAgain', turn: 5, at: 'prompt', target: 'commit', go: commit },
  // The fight is over: the run.
  { say: 'won', turn: 5, at: 'over', target: 'result', go: next },
  { say: 'hull', turn: 5, at: 'over', target: 'hull', go: next },
  { say: 'loot', turn: 5, at: 'over', target: 'none', go: next },
  { say: 'start', turn: 5, at: 'over', target: 'none', go: { do: 'start' } },
];

/** What your side plays on `turn`: the cards and the Thrust its prompt steps ask for. */
export function yourPlay(turn: number, steps: readonly Step[] = TUTORIAL_STEPS): TutorialPlay {
  const mine = steps.filter((s) => s.turn === turn && s.at === 'prompt');
  return {
    cards: mine.flatMap((s) => (s.go.do === 'pick' ? [s.go.card] : [])),
    thrust: mine.reduce<-1 | 0 | 1>((t, s) => (s.go.do === 'thrust' ? s.go.dir : t), 0),
  };
}

/** A play as a commit from `hand`: each card at the first place in the hand not taken yet. `missing`: cards the hand doesn't hold. */
export function toCommit(play: TutorialPlay, hand: readonly CardId[]): { commit: Commit; missing: CardId[] } {
  const taken = new Set<number>();
  const missing: CardId[] = [];
  for (const card of play.cards) {
    const i = hand.findIndex((c, j) => c === card && !taken.has(j));
    if (i < 0) missing.push(card);
    else taken.add(i);
  }
  return { commit: { ...EMPTY_COMMIT, cards: [...taken], thrust: play.thrust }, missing };
}

/** The enemy: it plays TUTORIAL.enemy.plays, one a turn, and nothing once they run out. */
export function scriptedEnemy(plays: readonly TutorialPlay[] = TUTORIAL.enemy.plays): Controller {
  return {
    commit: async (v) => toCommit(plays[v.turn - 1] ?? { cards: [], thrust: 0 }, v.me.hand).commit,
  };
}

/**
 * The fight at its start: both ships at the hull TUTORIAL gives, their decks in its order. The
 * draw pile's top is its end, so the deck is laid down reversed. Nothing in the script draws from
 * the random stream: neither deck runs out, so neither is shuffled.
 */
export function tutorialEncounter(): Encounter {
  const { you, enemy } = TUTORIAL;
  const e = newEncounter(
    [
      { build: { hullClass: you.hullClass, cards: [...you.deck] }, pilot: { kind: 'human' }, hull: { hp: you.hull, maxHp: you.hull } },
      { build: { hullClass: enemy.hullClass, cards: [...enemy.deck] }, pilot: { kind: 'npc', persona: enemy.persona }, hull: { hp: enemy.hull, maxHp: enemy.hull } },
    ],
    mulberry32(0),
  );
  e.ships[0].deck = [...you.deck].reverse();
  e.ships[1].deck = [...enemy.deck].reverse();
  return e;
}

/** Play `turns` whole turns of the script by the rules alone, both sides as the script says. */
export function playTurns(e: Encounter, turns: number) {
  const rng = rngFrom(e.rng);
  for (let t = 0; t < turns && !e.result; t++) {
    startTurn(e, rng);
    const theirs = TUTORIAL.enemy.plays[e.turn - 1] ?? { cards: [], thrust: 0 };
    applyCommits(e, [toCommit(yourPlay(e.turn), e.ships[0].hand).commit, toCommit(theirs, e.ships[1].hand).commit]);
    resolveTurn(e);
  }
}

/**
 * The fight to open at step `step` (dev only, ?screen=tutorial&step=N): the encounter after the
 * turns before that step's, played by the rules alone, and the step its turn starts at. The screen
 * plays the steps between that one and `step` by itself.
 */
export function tutorialAt(step: number): { encounter: Encounter; from: number; skipTo: number } {
  const skipTo = Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, Math.floor(step) || 0));
  const turn = TUTORIAL_STEPS[skipTo].turn;
  const encounter = tutorialEncounter();
  playTurns(encounter, turn - 1);
  return { encounter, from: TUTORIAL_STEPS.findIndex((s) => s.turn === turn), skipTo };
}
