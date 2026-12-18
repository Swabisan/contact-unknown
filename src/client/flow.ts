/**
 * Where the game goes between scenes: title → ship → fight → loot (after a kill) → jump → fight
 * ..., until you extract (back to the title) or are destroyed (the destroyed screen, then the ship
 * screen for the next run). The ship screen's Escape goes back to the title. The screens never
 * decide it: each one's data carries callbacks that return the next screen (`Next`), and those
 * are written here, from the run (src/rules/run.ts).
 *
 * The run passes from scene to scene as plain data. The best score and stash, which outlast it,
 * are saved by bankedStore.ts when you extract, and the class you launch in when you launch it.
 * No Phaser here, so tests walk the flow.
 */
import { TEXT } from '../data/text';
import { CARDS, RUN, type CardId, type HullClassId } from '../data/tuning';
import { banked, extract, newRun, shipChoices, takeLoot, type Banked, type Run, type RunOutcome } from '../rules/run';
import type { Pilot } from '../rules/types';
import { fill } from '../rules/words';
import { loadBanked, loadLastClass, saveBanked, saveLastClass } from './bankedStore';
import type { DestroyedData } from './DestroyedScene';
import type { EncounterData } from './EncounterScene';
import type { JumpData } from './JumpScene';
import type { LootData } from './LootScene';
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

/** The run's next fight. */
const fight = (run: Run): Next => ({ key: 'encounter', data: { run } satisfies EncounterData });

/** The title, opening the game: the saved best score and stash, and a new run to start. */
export function titleScreen(note?: string): Next {
  const saved = loadBanked();
  const data: TitleData = {
    best: best(saved.best),
    stash: RUN.stash ? saved.stash : null,
    note,
    onStart: () => shipScreen(loadBanked()),
  };
  return { key: 'title', data };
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
  if (outcome.kind === 'destroyed') return destroyedScreen(run, outcome, end);
  const said = outcomeText(outcome);
  return run.loot ? lootScreen(run, said, end) : jumpScreen(run, said);
}

function lootScreen(run: Run, said: string, end: FightEnd): Next {
  const data: LootData = {
    enemy: end.enemy,
    cards: run.loot ?? [],
    deck: run.build.cards,
    onPick: (card) => jumpScreen(takeLoot(run, card), said + fill(TEXT.jump.lootTaken, { card: CARDS[card].name })),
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
      return titleScreen(extractedText(run.encounter, run.haul, run.haul > run.best));
    },
  };
  return { key: 'jump', data };
}

/** The run is over: what destroyed you, then the ship screen for the next run. */
function destroyedScreen(run: Run, outcome: RunOutcome, end: FightEnd): Next {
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
