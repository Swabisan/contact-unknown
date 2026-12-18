/**
 * The screens between fights, walked as the game walks them (src/client/flow.ts): a kill opens
 * loot and the card joins your deck, any fight you survive opens the jump, extracting banks the
 * haul and stashes a card, and destruction opens the destroyed screen with the next run's build.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { TEXT } from '../src/data/text';
import { RUN, type CardId } from '../src/data/tuning';
import { afterFight, titleScreen, type FightEnd } from '../src/client/flow';
import { ghosts } from '../src/client/ghosts';
import type { DestroyedData } from '../src/client/DestroyedScene';
import type { EncounterData } from '../src/client/EncounterScene';
import type { JumpData } from '../src/client/JumpScene';
import type { LootData } from '../src/client/LootScene';
import type { TitleData } from '../src/client/TitleScene';
import { amount } from '../src/client/screenText';
import type { Next } from '../src/client/ui';
import { applyCommits, buildList, resolveTurn, startTurn } from '../src/rules/encounter';
import { mulberry32 } from '../src/rules/rng';
import { NOTHING_BANKED, applyResult, newRun, nextEncounter, type Banked } from '../src/rules/run';
import type { Encounter } from '../src/rules/types';
import { fill } from '../src/rules/words';
import { commit, pinBands } from './fixtures';

/** The browser's localStorage, in memory: bankedStore.ts saves the best score and stash there. */
beforeEach(() => {
  const store = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  };
});

/** One exchange: side 0 plays `mine`, side 1 plays `theirs`, each hand set to just those cards. */
function exchange(e: Encounter, mine: { cards?: CardId[]; disengage?: boolean }, theirs: { cards?: CardId[]; disengage?: boolean } = {}) {
  startTurn(e, mulberry32(9));
  e.ships[0].hand = [...(mine.cards ?? [])];
  e.ships[1].hand = [...(theirs.cards ?? [])];
  const play = (p: typeof mine) => commit({ cards: (p.cards ?? []).map((_, i) => i), disengage: !!p.disengage });
  applyCommits(e, [play(mine), play(theirs)]);
  resolveTurn(e);
}

const end = (e: Encounter, lastHit: CardId | null = null): FightEnd => ({
  enemy: { hullClass: e.ships[1].hullClass, pilot: null },
  lastHit,
  mutual: !!e.result?.destroyed.every(Boolean),
});

/** The data a step opens its scene with, checking the scene. */
function opens<T>(next: Next, key: Next['key']): T {
  expect(next.key).toBe(key);
  return next.data as T;
}

describe('between fights', () => {
  pinBands(); // the kills below fire energy weapons at Close

  /** The first fight of a new run, ended by a kill. */
  function killed(banked: Banked = NOTHING_BANKED) {
    const { run, encounter: e } = nextEncounter(newRun(banked, 4));
    e.range = 2;
    e.ships[1].hp = 1;
    exchange(e, { cards: ['laser'] });
    return { e, ...applyResult(run, e) };
  }

  it('a kill opens loot: the cards of their deck the run offers, and the one you take joins yours', () => {
    const { e, run, outcome } = killed();
    const loot = opens<LootData>(afterFight(run, outcome, end(e)), 'loot');
    expect(loot.cards).toEqual(run.loot);
    expect(loot.cards.every((id) => buildList(e.ships[1]).includes(id))).toBe(true);
    expect(loot.deck).toEqual(run.build.cards);
    const card = loot.cards[0];
    const jump = opens<JumpData>(loot.onPick(card), 'jump');
    expect(jump.deck).toEqual([...run.build.cards, card]);
    expect(jump.outcome).toContain(fill(TEXT.jump.outcomes.kill, { paid: amount(outcome.paid) }));
    expect(jump).toMatchObject({ hull: run.hp, maxHull: run.maxHp, streak: 1, haul: outcome.paid, best: null, next: 2, stashOn: RUN.stash });
    // Leaving the loot keeps the deck as it was.
    expect(opens<JumpData>(loot.onPass!(), 'jump').deck).toEqual(run.build.cards);
  });

  it('fighting on plays the next encounter of the same run', () => {
    const { e, run, outcome } = killed();
    const loot = opens<LootData>(afterFight(run, outcome, end(e)), 'loot');
    const jump = opens<JumpData>(loot.onPick(loot.cards[0]), 'jump');
    const fight = opens<EncounterData>(jump.onFightOn(), 'encounter');
    expect(fight.run).toMatchObject({ status: 'jump', encounter: 1, streak: 1, haul: outcome.paid });
    expect(nextEncounter(fight.run!).run.encounter).toBe(2);
  });

  it('extracting banks the haul and stashes the card picked, and the title shows both', () => {
    const { e, run, outcome } = killed();
    const jump = opens<JumpData>(afterFight({ ...run, loot: null }, outcome, end(e)), 'jump');
    const stash = jump.deck[0];
    const title = opens<TitleData>(jump.onExtract(stash), 'title');
    expect(title).toMatchObject({ best: outcome.paid, stash: RUN.stash ? stash : null });
    expect(title.note).toContain(TEXT.title.newBest);
    // A reload's title reads them back, and the next run starts with the stash card in its deck.
    const again = opens<TitleData>(titleScreen(), 'title');
    expect(again).toMatchObject({ best: outcome.paid, stash: RUN.stash ? stash : null });
    const next = opens<EncounterData>(again.onStart(), 'encounter');
    if (RUN.stash) expect(next.run!.build.cards.at(-1)).toBe(stash);
    expect(next.run).toMatchObject({ best: outcome.paid, encounter: 0, haul: 0 });
  });

  it('a fight you survive without a kill goes straight to the jump', () => {
    const { run, encounter: e } = nextEncounter(newRun(NOTHING_BANKED, 5));
    exchange(e, {}, { disengage: true });
    const r = applyResult(run, e);
    const jump = opens<JumpData>(afterFight(r.run, r.outcome, end(e)), 'jump');
    expect(jump.outcome).toContain(TEXT.jump.outcomes.enemyRan);
    expect(jump.streak).toBe(1);
  });

  it('destruction opens the destroyed screen: what did it, the haul lost, and the next run to fight', () => {
    const { run, encounter: e } = nextEncounter(newRun({ best: 500, stash: 'railgun' }, 8));
    e.range = 2;
    e.ships[0].hp = 1;
    exchange(e, {}, { cards: ['lance'] });
    const r = applyResult({ ...run, streak: 2, haul: 330 }, e);
    const dead = opens<DestroyedData>(afterFight(r.run, r.outcome, end(e, 'lance')), 'destroyed');
    expect(dead).toMatchObject({ haul: 330, streak: 2, encounter: 1, best: 500 });
    expect(dead.cause).toMatchObject({ card: 'lance', hullClass: e.ships[1].hullClass, pilot: null, mutual: false });
    const fight = opens<EncounterData>(dead.onNext(), 'encounter');
    expect(fight.run).toMatchObject({ status: 'jump', encounter: 0, haul: 0, streak: 0, best: 500 });
    expect(fight.run!.build).toEqual({ hullClass: dead.build.hullClass, cards: dead.build.cards });
    expect(dead.build.hull).toBe(fight.run!.maxHp);
    if (RUN.stash) expect(dead.stash).toBe('railgun');
  });
});

describe('the title', () => {
  it('shows no best score before the first extraction', () => {
    expect(opens<TitleData>(titleScreen(), 'title')).toMatchObject({ best: null, stash: null });
  });

  it('with no ghost server (no VITE_GHOSTS_URL), shows no callsign, and the game never calls out', () => {
    expect(ghosts.on).toBe(false);
    expect(opens<TitleData>(titleScreen(), 'title').callsign).toBeUndefined();
  });
});
