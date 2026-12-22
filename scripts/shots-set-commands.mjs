/**
 * The screenshot set that `npm run shots:set` runs (scripts/shots-set.mjs): shots commands whose pictures
 * between them show most of what the game draws, each named for the folder its pictures go to. Every one
 * gives the same pictures run after run, so a change that moves no pixel leaves every hash as it was.
 */

/** Moments of a round resolving on screen, in game-clock milliseconds after the commit: the face-off, shots, hits. */
const D = '200,700,1300,2200,2900,3200,3500,4000';

/** Pointer spots on the fight screen, at the seeds below. */
const POINT = {
  band: '900,190', // the Medium band's label, at the grid line's right end
  card: '449,550', // the third card in your hand
  deckList: '100,96', // the first line of their deck list
  theirHand: '128,377', // the first card in their hand
  logName: '1070,592', // a card named in the log, at seed 7 after closing in
  inspector: '110,309', // a card in the inspector's deck table
  tutorialCard: '105,550', // the tutorial's Swarm Missile, first in your hand
};

const TUTORIAL_STEPS = [0, 5, 10, 15, 20, 25, 30, 35, 40, 41];

/** The set, as name and shots options. */
export const SET = [
  // Fights, at the prompts and as each round resolves.
  ['idle-7', `--seed 7 --turns 1,2,3,end --during ${D}`], // you commit nothing: their shots land
  ['cards-7', `--seed 7 --keys 1,2 --turns 1,2,3,end --during ${D}`], // your cards fire, the hand deals and discards
  ['cards-1', `--seed 1 --keys 1,2,3 --turns 1,2,3,4,5,6,7,end --during ${D}`],
  ['cards-3', `--seed 3 --keys 1,2,3 --turns 1,2,3,4,end --during ${D}`],
  ['cards-5', `--seed 5 --keys 1,2,3 --turns 1,2,3,4,5,end --during ${D}`],
  ['inspector-7', '--seed 7 --keys i --turns 1'],
  ['watch-3', '--watch --seed 3 --turns 1,3,end'],
  ['greybox-7', '--seed 7 --turns 1 --query palette=greybox'],
  // Keyboard focus, and each base action.
  ['tab-1', '--seed 1 --keys Tab,ArrowUp --turns 1,2,3'],
  ['arrow-3', '--seed 3 --keys ArrowRight --turns 1,2'],
  ['thrust-in-brace-7', `--seed 7 --keys e,b --turns 1,2 --during ${D}`],
  ['disengage-7', `--seed 7 --keys d --turns 1 --during ${D}`],
  ['redraw-7', `--seed 7 --keys r --turns 1,2 --during ${D}`],
  ['thrust-out-1', `--seed 1 --keys q,1 --turns 1,2 --during ${D}`],
  ['enter-7', '--seed 7 --keys Enter --turns 1,2'], // Enter acts on the focus, your first card at each prompt
  ['mute-7', '--seed 7 --keys m --turns 1,2'], // the log's key line reads the sound off, then on
  ['help-7', '--seed 7 --keys h --turns 1'], // the how-to-play panel over the fight
  // The pointer: band labels, a card's lift, and card details wherever a card shows.
  ['point-band-7', `--seed 7 --turns 1,2 --point ${POINT.band}`],
  ['point-card-7', `--seed 7 --turns 1,2 --point ${POINT.card}`],
  ['point-picked-7', `--seed 7 --keys 1,3 --turns 1,2 --point ${POINT.card} --during ${D}`],
  ['point-deck-list-7', `--seed 7 --keys e --turns 2,3 --point ${POINT.deckList}`],
  ['point-their-hand-7', `--seed 7 --keys e --turns 2 --point ${POINT.theirHand}`],
  ['point-log-7', `--seed 7 --keys e --turns 2 --point ${POINT.logName}`],
  ['point-inspector-7', `--seed 7 --keys i --turns 1 --point ${POINT.inspector}`],
  ['point-tutorial-4', `--screen tutorial --query step=4 --point ${POINT.tutorialCard}`], // pointing at the card the step asks for moves it on
  // A live fight's round timer, with no server.
  ['live-7', `--seed 7 --keys 1,2 --turns 1,2,3 --query live=1 --during ${D}`],
  ['live-countdown-7', '--seed 7 --keys 1 --turns 1 --query live=1 --settle 21000'],
  ['live-beat-7', '--seed 7 --keys 1,2 --turns 1 --query live=1 --settle 25500'],
  ['live-runs-out-7', '--seed 7 --turns 1,2 --query live=1 --settle 30500'],
  ['live-3', `--seed 3 --keys 1,2,3 --turns 1,2,3,end --query live=1 --during ${D}`],
  // The screens between fights, the tutorial and the hyperspace jump.
  ...['title', 'first', 'ship', 'loot', 'jump', 'extract', 'destroyed'].map((s) => [`screen-${s}`, `--screen ${s}`]),
  ...TUTORIAL_STEPS.map((n) => [`tutorial-${n}`, `--screen tutorial --query step=${n}`]),
  ...[3000, 10750].map((ms) => [`hyperspace-${ms}`, `--screen hyperspace --settle ${ms}`]),
  ...[4300, 5150, 5500].map((ms) => [`interdict-${ms}`, `--screen hyperspace --query interdict=1 --settle ${ms}`]),
  // The touch layout: buttons for key-only actions, touch words, labels without their keys.
  ['touch-7', '--seed 7 --keys 1,2 --turns 1,2 --query touch'],
  ['touch-inspector-7', '--seed 7 --keys i --turns 1 --query touch'],
  ['touch-title', '--screen title --query touch'],
  ['touch-typing', '--screen title --keys e --settle 1100 --query touch'],
  ['touch-tutorial-5', '--screen tutorial --query step=5 --query touch'],
].map(([name, args]) => ({ name, args: args.split(' ') }));
