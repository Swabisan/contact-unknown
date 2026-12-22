/**
 * Where the game goes between scenes: title → ship → fight → loot → jump → fight ..., until you extract
 * or are destroyed. Each screen's data carries callbacks that return the next screen, written here from
 * the run, which passes between scenes as plain data. No Phaser, so tests walk it.
 */
import { GHOSTS, PVP, RUN, UI_TIMING, type CardId, type HullClassId } from '../data/tuning';
import { entryFor } from '../rules/pvp';
import { banked, extract, newRun, shipChoices, takeLoot, type Banked, type Run, type RunOutcome } from '../rules/run';
import type { Pilot } from '../rules/types';
import { firstLaunch, loadBanked, loadCallsign, loadLastClass, loadLootPointed, newCallsign, saveBanked, saveCallsign, saveLastClass, saveLootPointed, saveTutorial } from './bankedStore';
import type { DestroyedData } from './DestroyedScene';
import type { EncounterData, TutorialData } from './EncounterScene';
import { ghosts } from './ghosts';
import type { HyperspaceData } from './HyperspaceScene';
import type { JumpData } from './JumpScene';
import type { LootData } from './LootScene';
import { pvp, type QueueAnswer } from './pvp';
import { extractedText, lootText, outcomeText } from './screenText';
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
 * The hyperspace jump to the run's next fight. While a live server is up, the run waits in its queue for the
 * jump's length; with none, or one down at its last check, the jump is short and always arrives.
 */
function fight(run: Run): Next {
  const live = pvp.on && pvp.up !== false;
  const data: HyperspaceData = {
    hullClass: run.build.hullClass,
    deck: run.build.cards,
    etaMs: live ? PVP.waitMs : UI_TIMING.jump.offlineEtaMs,
    wait: async () => {
      const answer: QueueAnswer = live ? await pvp.queue(entryFor(run, loadCallsign())) : { kind: 'offline' };
      return { interdicted: answer.kind === 'match', next: () => landing(run, answer) };
    },
  };
  return { key: 'hyperspace', data };
}

/** Where the jump lands: against another player, the run's own contact as a live fight, or with no server, a plain fight. */
function landing(run: Run, answer: QueueAnswer): Next {
  const data: EncounterData = answer.kind === 'match' ? { run, remote: answer.fight } : answer.kind === 'none' ? { run, live: true } : { run };
  return { key: 'encounter', data };
}

/** Ahead of the next fight: fetches ghost builds for it and checks whether the live server is up. */
function aheadOf(encounter: number) {
  void ghosts.prefetch(Math.max(GHOSTS.from, encounter + 1));
  pvp.check();
}

/** A run is over: send its build, the deck with its loot, under your callsign, if it reached GHOSTS.uploadFrom. Nothing waits on it. */
function sendBuild(run: Run) {
  if (!ghosts.on || run.encounter < GHOSTS.uploadFrom) return;
  void ghosts.upload({ callsign: loadCallsign(), hullClass: run.build.hullClass, cards: [...run.build.cards], reached: run.encounter });
}

/** The title. A first launch offers the tutorial before the first run. */
export function titleScreen(note?: string): Next {
  const saved = loadBanked();
  aheadOf(0);
  const data: TitleData = {
    best: best(saved.best),
    stash: RUN.stash ? saved.stash : null,
    note,
    callsign: ghosts.on ? { name: loadCallsign(), onReroll: newCallsign, onRename: saveCallsign } : undefined,
    offerTutorial: firstLaunch(),
    onStart: () => {
      saveTutorial('offered');
      return shipScreen(loadBanked());
    },
    onTutorial: tutorialScreen,
  };
  return { key: 'title', data };
}

/** The tutorial, which touches no run. Leaving goes back to the title; finishing is saved and goes on to the ship screen. */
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

/** The ship screen: each class with the deck its run would get, the last one flown picked first. */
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
  const pointAtCards = !loadLootPointed();
  if (pointAtCards) saveLootPointed();
  const data: LootData = {
    pointAtCards,
    enemy: end.enemy,
    cards: run.loot ?? [],
    deck: run.build.cards,
    onPick: (card) => jumpScreen(takeLoot(run, card), said + lootText(card)),
    onPass: () => jumpScreen(takeLoot(run, null), said + lootText(null)),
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
    hullClass: run.build.hullClass,
    streak: run.streak,
    encounter: run.encounter,
    haul: outcome.lost,
    best: best(run.best),
    onNext: () => shipScreen(banked(run)),
  };
  return { key: 'destroyed', data };
}
