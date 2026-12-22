/**
 * Sample data that opens any screen on its own under `npm run dev` (?screen=title, first, ship, loot, jump,
 * extract, destroyed, hyperspace or tutorial&step=N). Choices lead through the other samples, so the
 * loop can be clicked through. ?seed=<n> rolls other decks, and &point opens the loot pointing at its
 * cards, as its first visit does. The release build never loads this file.
 */
import { PVP, UI_TIMING, type CardId } from '../data/tuning';
import { rollBuild, rollNpc } from '../rules/encounter';
import { rollCallsign } from '../rules/ghost';
import { mulberry32 } from '../rules/rng';
import { haulAt, lootOffer, shipChoices, type RunOutcome } from '../rules/run';
import type { DestroyedData } from './DestroyedScene';
import type { EncounterData } from './EncounterScene';
import { ghosts } from './ghosts';
import type { HyperspaceData } from './HyperspaceScene';
import type { JumpData } from './JumpScene';
import type { ShipData } from './ShipScene';
import type { LootData } from './LootScene';
import { extractedText, lootText, outcomeText } from './screenText';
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
  const encounter = 3; // the fight the run just won: the jump goes on to the next
  const fight = (): Next => ({ key: 'encounter' });

  // A callsign as the title shows it when the build has a ghost server; C rolls another, E types one, kept until the page closes.
  let sign = rollCallsign(mulberry32(seed)); // its own stream, so it leaves the decks' rolls alone
  const callsign = ghosts.on ? { name: sign, onReroll: () => (sign = rollCallsign(Math.random, sign)), onRename: (typed: string) => (sign = typed) } : undefined;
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
      hullClass: 'frigate',
      streak: 3,
      encounter: encounter + 1,
      haul,
      best,
      onNext: ship,
    };
    return { key: 'destroyed', data };
  };

  // What the last fight did to the run, in the jump screen's own words: 3 hull lost, and a kill paid as the game pays it.
  const fought = (kind: RunOutcome['kind']) => outcomeText({ kind, hullLost: 3, paid: kind === 'kill' ? haulAt(encounter) : 0, lost: 0 });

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
      next: encounter + 1,
      deck,
      stash,
      stashOn: true,
      onFightOn: destroyed,
      onExtract: (card) => title({ best: Math.max(best, haul), stash: card, note: extractedText(encounter, haul, haul > best) }),
    };
    return { key: 'jump', data };
  };

  const loot = (): Next => {
    const data: LootData = {
      pointAtCards: new URLSearchParams(location.search).has('point'),
      enemy: { hullClass: 'corvette', pilot: enemy.pilot },
      cards: lootOffer(enemy.build.cards, rng),
      deck: you.cards,
      onPick: (card) => jump([...you.cards, card], fought('kill') + lootText(card)),
      onPass: () => jump(you.cards, fought('kill') + lootText(null)),
    };
    return { key: 'loot', data };
  };

  // The jump to a fight, as a live server's queue runs it: the sample queue answers after `queueMs`, and the drop-out begins at once.
  // With &offline, the short jump with no server, which has nothing to wait for.
  const hyperspace = (): Next => {
    const queueMs = 4000;
    const query = new URLSearchParams(location.search);
    const interdicted = query.has('interdict');
    const offline = query.has('offline');
    const data: HyperspaceData = {
      hullClass: you.hullClass,
      deck: you.cards,
      etaMs: offline ? UI_TIMING.jump.offlineEtaMs : PVP.waitMs,
      wait: offline
        ? async () => ({ interdicted: false, next: fight })
        : () => new Promise((settle) => setTimeout(() => settle({ interdicted, next: fight }), queueMs)),
    };
    return { key: 'hyperspace', data };
  };

  const ranOff = fought('enemyRan');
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
