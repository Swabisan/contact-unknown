/**
 * Where the game goes between scenes: title → ship → fight → loot (after a kill) → jump → fight
 * ..., until you extract (back to the title) or are destroyed (the destroyed screen, then the ship
 * screen for the next run). The ship screen's Escape goes back to the title. The title also opens
 * the guided first fight, which ends at the ship screen, or back at the title if you leave it. The
 * screens never decide it: each one's data carries callbacks that return the next screen
 * (`Next`), and those are written here, from the run (src/rules/run.ts).
 *
 * The run passes from scene to scene as plain data. The best score and stash, which outlast it,
 * are saved by bankedStore.ts when you extract, and the class you launch in when you launch it.
 * With a ghost server (ghosts.ts), the title and the end of each fight fetch stored builds for the
 * run to meet, and a run that ends sends its own. The same server runs live PvP (pvp.ts): while it
 * is up, every jump to a fight is the hyperspace jump (HyperspaceScene.ts) with the queue behind it,
 * and lands in the fight the server runs, against another player, or in the run's own contact. No
 * Phaser here, so tests walk the flow.
 */
import { TEXT } from '../data/text';
import { GHOSTS, PVP, RUN, type CardId, type HullClassId } from '../data/tuning';
import { entryFor } from '../rules/pvp';
import { banked, extract, newRun, shipChoices, takeLoot, type Banked, type Run, type RunOutcome } from '../rules/run';
import type { Pilot } from '../rules/types';
import { aCard, capital, fill } from '../rules/words';
import { firstLaunch, loadBanked, loadCallsign, loadLastClass, newCallsign, saveBanked, saveLastClass, saveTutorial } from './bankedStore';
import type { DestroyedData } from './DestroyedScene';
import type { EncounterData, TutorialData } from './EncounterScene';
import { ghosts } from './ghosts';
import type { HyperspaceData } from './HyperspaceScene';
import type { JumpData } from './JumpScene';
import type { LootData } from './LootScene';
import { pvp, type QueueAnswer } from './pvp';
import { extractedText, outcomeText } from './screenText';
import type { ShipData } from './ShipScene';
import type { TitleData } from './TitleScene';
import type { Next } from './ui';

/** How a fight ended, as your screen saw it: what the screens after it show. */
export interface FightEnd {
  /** The enemy's hull class, and its pilot if your sensors identified it. */
  enemy: { hullClass: HullClassId | null; pilot: Pilot | null };
  /** The card whose hit last took your hull, if one did. */
  lastHit: CardId | null;
  /** Both hulls hit 0 in the same exchange. */
  mutual: boolean;
}

const seed = () => (Math.random() * 2 ** 32) >>> 0;
/** A best score to show: none before the first extraction. */
const best = (n: number) => (n > 0 ? n : null);

/**
 * The jump to the run's next fight. With no live server (none in the build, or down at its last
 * check), straight to the fight. Else the hyperspace jump, while the run's entry waits in the
 * queue: a match interdicts the jump and lands in the fight the server runs; nobody met, the jump
 * arrives at its ETA (the queue's wait) in the run's own contact; and the server lost on the way,
 * at its ETA too, in the run's own contact as today.
 */
function fight(run: Run): Next {
  if (!pvp.on || pvp.up === false) return { key: 'encounter', data: { run } satisfies EncounterData };
  const data: HyperspaceData = {
    hullClass: run.build.hullClass,
    deck: run.build.cards,
    etaMs: PVP.waitMs,
    wait: async () => {
      const answer = await pvp.queue(entryFor(run, loadCallsign()));
      return { interdicted: answer.kind === 'match', next: () => landing(run, answer) };
    },
  };
  return { key: 'hyperspace', data };
}

/**
 * Where the jump lands, by how the queue ended: another player; the run's own contact fought as a live
 * fight is (the round timer, and its commits on a person's time); or, with the server lost, today's fight.
 */
function landing(run: Run, answer: QueueAnswer): Next {
  const data: EncounterData = answer.kind === 'match' ? { run, remote: answer.fight } : answer.kind === 'none' ? { run, live: true } : { run };
  return { key: 'encounter', data };
}

/**
 * Ahead of the next fight: fetch stored builds for the encounter after `encounter` (no ghost comes
 * before GHOSTS.from), and see whether the live server is up.
 */
function aheadOf(encounter: number) {
  void ghosts.prefetch(Math.max(GHOSTS.from, encounter + 1));
  pvp.check();
}

/** A run is over: send its build, the deck with its loot, under your callsign. Nothing waits on it. */
function sendBuild(run: Run) {
  if (!ghosts.on) return;
  void ghosts.upload({ callsign: loadCallsign(), hullClass: run.build.hullClass, cards: [...run.build.cards], reached: run.encounter });
}

/**
 * The title, opening the game: the saved best score and stash, your callsign if there are ghosts,
 * a new run to start, and the guided first fight. A first launch offers the tutorial before the
 * run; once you have started a run, it no longer does.
 */
export function titleScreen(note?: string): Next {
  const saved = loadBanked();
  aheadOf(0);
  const data: TitleData = {
    best: best(saved.best),
    stash: RUN.stash ? saved.stash : null,
    note,
    callsign: ghosts.on ? { name: loadCallsign(), onReroll: newCallsign } : undefined,
    offerTutorial: firstLaunch(),
    onStart: () => {
      saveTutorial('offered');
      return shipScreen(loadBanked());
    },
    onTutorial: tutorialScreen,
  };
  return { key: 'title', data };
}

/**
 * The guided first fight (src/client/tutorialFight.ts): it touches no run, streak, haul or best
 * score. Leaving it goes back to the title; finishing it is saved, and goes on to the ship screen.
 */
export function tutorialScreen(): Next {
  saveTutorial('offered');
  const tutorial: TutorialData = {
    onLeave: () => titleScreen(),
    onDone: () => {
      saveTutorial('done');
      return shipScreen(loadBanked());
    },
  };
  return { key: 'encounter', data: { tutorial } satisfies EncounterData };
}

/**
 * Choosing the ship a new run starts in: each class with the deck its run gets from one seed,
 * the class you flew last picked first. Launching remembers the class and starts the run.
 */
export function shipScreen(saved: Banked): Next {
  const s = seed();
  const data: ShipData = {
    choices: shipChoices(saved, s),
    stash: RUN.stash ? saved.stash : null,
    focus: loadLastClass(),
    onLaunch: (hullClass) => {
      saveLastClass(hullClass);
      return fight(newRun(saved, s, hullClass));
    },
    onBack: () => titleScreen(),
  };
  return { key: 'ship', data };
}

/** After a fight's result box: destroyed, or loot if a pick is owed, then the jump. */
export function afterFight(run: Run, outcome: RunOutcome, end: FightEnd): Next {
  aheadOf(outcome.kind === 'destroyed' ? 0 : run.encounter);
  if (outcome.kind === 'destroyed') return destroyedScreen(run, outcome, end);
  const said = outcomeText(outcome);
  return run.loot ? lootScreen(run, said, end) : jumpScreen(run, said);
}

function lootScreen(run: Run, said: string, end: FightEnd): Next {
  const data: LootData = {
    enemy: end.enemy,
    cards: run.loot ?? [],
    deck: run.build.cards,
    onPick: (card) => jumpScreen(takeLoot(run, card), said + fill(TEXT.jump.lootTaken, { card: capital(aCard(card)) })),
    onPass: () => jumpScreen(takeLoot(run, null), said + TEXT.jump.lootLeft),
  };
  return { key: 'loot', data };
}

function jumpScreen(run: Run, said: string): Next {
  const data: JumpData = {
    outcome: said,
    hullClass: run.build.hullClass,
    hull: run.hp,
    maxHull: run.maxHp,
    streak: run.streak,
    haul: run.haul,
    best: best(run.best),
    next: run.encounter + 1,
    deck: run.build.cards,
    stash: run.stash,
    stashOn: RUN.stash,
    onFightOn: () => fight(run),
    onExtract: (card) => {
      const done = extract(run, card ?? undefined);
      saveBanked(banked(done));
      sendBuild(done);
      return titleScreen(extractedText(run.encounter, run.haul, run.haul > run.best));
    },
  };
  return { key: 'jump', data };
}

/** The run is over: what destroyed you, then the ship screen for the next run. */
function destroyedScreen(run: Run, outcome: RunOutcome, end: FightEnd): Next {
  sendBuild(run);
  const data: DestroyedData = {
    cause: { card: end.lastHit, hullClass: end.enemy.hullClass, pilot: end.enemy.pilot, mutual: end.mutual },
    streak: run.streak,
    encounter: run.encounter,
    haul: outcome.lost,
    best: best(run.best),
    onNext: () => shipScreen(banked(run)),
  };
  return { key: 'destroyed', data };
}
