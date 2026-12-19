/**
 * Sample data for the screens between fights, so each opens on its own under `npm run dev`
 * before the run loop feeds them (slice 10): ?screen=title, first (a first launch, nothing saved:
 * START RUN offers the tutorial), ship, loot, jump, extract (the jump's stash step) or destroyed.
 * Their choices lead on through the other samples, so the whole loop can be clicked through by
 * mouse or keys: title → ship → a real fight, loot → jump → fight on → destroyed → ship, or jump →
 * extract → stash → title. ?screen=hyperspace plays the jump a live server's queue runs behind
 * (slice 24): its queue answers 4 s in that nobody came, and the jump arrives at its ETA; with
 * &interdict, a player is found then and tears the jump open. Then a fight. ?seed=<n> rolls
 * different decks. ?screen=tutorial&step=N opens the guided first fight at step N (from 0), the
 * steps before it played by themselves; leaving it goes to the title, finishing it to the ship
 * screen. Dev only: the release build never loads this file.
 */
import { CARDS, PVP, type CardId } from '../data/tuning';
import { rollBuild, rollNpc } from '../rules/encounter';
import { rollCallsign } from '../rules/ghost';
import { mulberry32 } from '../rules/rng';
import { lootOffer, shipChoices } from '../rules/run';
import type { DestroyedData } from './DestroyedScene';
import type { EncounterData } from './EncounterScene';
import { ghosts } from './ghosts';
import type { HyperspaceData } from './HyperspaceScene';
import type { JumpData } from './JumpScene';
import type { ShipData } from './ShipScene';
import type { LootData } from './LootScene';
import { amount, outcomeText } from './screenText';
import type { TitleData } from './TitleScene';
import type { Next } from './ui';

export function sampleScreen(name: string): Next | null {
  const seed = Number(new URLSearchParams(location.search).get('seed') ?? 11);
  const rng = mulberry32(seed);
  const you = rollBuild(rng, 'frigate');
  const enemy = rollNpc(rng, { hullClass: 'corvette', persona: 'marrow' });
  const stash: CardId = 'railgun';
  const best = 1230;
  const haul = 1469;
  const fight = (): Next => ({ key: 'encounter' });

  // A callsign as the title shows it when the build has a ghost server; C rolls another.
  let sign = rollCallsign(mulberry32(seed)); // its own stream, so the decks below roll as before
  const callsign = ghosts.on ? { name: sign, onReroll: () => (sign = rollCallsign(Math.random, sign)) } : undefined;
  const title = (data: Omit<TitleData, 'onStart' | 'onTutorial' | 'offerTutorial'>, offerTutorial = false): Next => ({
    key: 'title',
    data: { ...data, callsign, offerTutorial, onStart: ship, onTutorial: () => tutorial(0) } satisfies TitleData,
  });

  // The run's ship, with the stash in every deck; the Monitor as the class flown last.
  function ship(): Next {
    const data: ShipData = {
      choices: shipChoices({ best, stash }, seed),
      stash,
      focus: 'monitor',
      onLaunch: fight,
      onBack: () => title({ best, stash }),
    };
    return { key: 'ship', data };
  }

  // The guided first fight at a step: leaving it goes to the title, finishing it to the ship screen.
  function tutorial(step: number): Next {
    const data: EncounterData = { tutorial: { step, onLeave: () => title({ best, stash }), onDone: ship } };
    return { key: 'encounter', data };
  }

  const destroyed = (): Next => {
    const data: DestroyedData = {
      cause: { card: 'lance', hullClass: 'corvette', pilot: enemy.pilot, mutual: false },
      streak: 3,
      encounter: 4,
      haul,
      best,
      onNext: ship,
    };
    return { key: 'destroyed', data };
  };

  const jump = (deck: CardId[], outcome: string, stashing = false): Next => {
    const data: JumpData = {
      stashing,
      outcome,
      hullClass: 'frigate',
      hull: 27,
      maxHull: 42,
      streak: 3,
      haul,
      best,
      next: 4,
      deck,
      stash,
      stashOn: true,
      onFightOn: destroyed,
      onExtract: (card) =>
        title({ best: Math.max(best, haul), stash: card, note: `Extracted: ${amount(haul)} banked, a new best score.` }),
    };
    return { key: 'jump', data };
  };

  const loot = (): Next => {
    const data: LootData = {
      enemy: { hullClass: 'corvette', pilot: enemy.pilot },
      cards: lootOffer(enemy.build.cards, rng),
      deck: you.cards,
      onPick: (card) => jump([...you.cards, card], `Enemy destroyed: +${amount(339)} haul, and the ${CARDS[card].name} joins your deck.`),
      onPass: () => jump(you.cards, `Enemy destroyed: +${amount(339)} haul. You left its cards behind.`),
    };
    return { key: 'loot', data };
  };

  // The jump to a fight, as a live server's queue runs it: the sample queue answers after `queueMs`, and the drop-out begins at once.
  const hyperspace = (): Next => {
    const queueMs = 4000;
    const interdicted = new URLSearchParams(location.search).has('interdict');
    const data: HyperspaceData = {
      hullClass: you.hullClass,
      deck: you.cards,
      etaMs: PVP.waitMs,
      wait: () => new Promise((settle) => setTimeout(() => settle({ interdicted, next: fight }), queueMs)),
    };
    return { key: 'hyperspace', data };
  };

  // The jump's sample outcome: the enemy disengaged and the fight cost 3 hull, in the jump screen's own words.
  const ranOff = outcomeText({ kind: 'enemyRan', hullLost: 3, paid: 0, lost: 0 });
  switch (name) {
    case 'title':
      return title({ best, stash });
    case 'first':
      return title({ best: null, stash: null }, true);
    case 'ship':
      return ship();
    case 'tutorial':
      return tutorial(Number(new URLSearchParams(location.search).get('step') ?? 0));
    case 'loot':
      return loot();
    case 'jump':
      return jump(you.cards, ranOff);
    case 'extract':
      return jump([...you.cards, stash], ranOff, true);
    case 'destroyed':
      return destroyed();
    case 'hyperspace':
      return hyperspace();
    default:
      return null;
  }
}
