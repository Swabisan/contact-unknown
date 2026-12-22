/**
 * The screens between fights, walked as the game walks them: title, ship, loot after a kill, the jump,
 * extracting, and the destroyed screen leading back to the ship screen. Each fight opens through the
 * hyperspace jump, which with no server (as here) is short and always arrives.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { TEXT } from '../src/data/text';
import { HULLS, RUN, UI_TIMING, type CardId, type HullClassId } from '../src/data/tuning';
import { loadBanked, loadCallsign, loadTutorial, saveBanked, saveLastClass } from '../src/client/bankedStore';
import { afterFight, titleScreen, tutorialScreen, type FightEnd } from '../src/client/flow';
import { ghosts } from '../src/client/ghosts';
import type { DestroyedData } from '../src/client/DestroyedScene';
import type { EncounterData } from '../src/client/EncounterScene';
import type { HyperspaceData } from '../src/client/HyperspaceScene';
import type { JumpData } from '../src/client/JumpScene';
import type { LootData } from '../src/client/LootScene';
import type { ShipData } from '../src/client/ShipScene';
import type { TitleData } from '../src/client/TitleScene';
import { amount, lootText, outcomeText } from '../src/client/screenText';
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

/** The jump to a fight with no server (as here): the short hyperspace jump, which always arrives. The fight it lands in. */
async function arrive(next: Next): Promise<EncounterData> {
  const jump = opens<HyperspaceData>(next, 'hyperspace');
  expect(jump.etaMs).toBe(UI_TIMING.jump.offlineEtaMs);
  const { interdicted, next: after } = await jump.wait();
  expect(interdicted).toBe(false);
  const fight = opens<EncounterData>(after(), 'encounter');
  expect(fight).not.toHaveProperty('remote');
  expect(fight).not.toHaveProperty('live');
  return fight;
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
    expect(jump.outcome).toBe(outcomeText(outcome) + lootText(card));
    expect(jump).toMatchObject({ hull: run.hp, maxHull: run.maxHp, streak: 1, haul: outcome.paid, best: null, next: 2, stashOn: RUN.stash });
    // Leaving the loot keeps the deck as it was.
    const left = opens<JumpData>(loot.onPass!(), 'jump');
    expect(left.deck).toEqual(run.build.cards);
    expect(left.outcome).toBe(outcomeText(outcome) + lootText(null));
  });

  it('points at the cards on offer the first time loot opens, and never again', () => {
    const { e, run, outcome } = killed();
    expect(opens<LootData>(afterFight(run, outcome, end(e)), 'loot').pointAtCards).toBe(true);
    expect(opens<LootData>(afterFight(run, outcome, end(e)), 'loot').pointAtCards).toBe(false);
  });

  it('fighting on jumps to the next encounter of the same run', async () => {
    const { e, run, outcome } = killed();
    const loot = opens<LootData>(afterFight(run, outcome, end(e)), 'loot');
    const jump = opens<JumpData>(loot.onPick(loot.cards[0]), 'jump');
    const fight = await arrive(jump.onFightOn());
    expect(fight.run).toMatchObject({ status: 'jump', encounter: 1, streak: 1, haul: outcome.paid });
    expect(nextEncounter(fight.run!).run.encounter).toBe(2);
  });

  it('extracting banks the haul and stashes the card picked, and the title shows both', async () => {
    const { e, run, outcome } = killed();
    const jump = opens<JumpData>(afterFight({ ...run, loot: null }, outcome, end(e)), 'jump');
    const stash = jump.deck[0];
    const title = opens<TitleData>(jump.onExtract(stash), 'title');
    expect(title).toMatchObject({ best: outcome.paid, stash: RUN.stash ? stash : null });
    expect(title.note).toContain(TEXT.title.newBest);
    // A reload's title reads them back, and the next run starts with the stash card in its deck.
    const again = opens<TitleData>(titleScreen(), 'title');
    expect(again).toMatchObject({ best: outcome.paid, stash: RUN.stash ? stash : null });
    const next = await arrive(opens<ShipData>(again.onStart(), 'ship').onLaunch('frigate'));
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

  it('destruction opens the destroyed screen: what did it and the haul lost, then the ship screen for the next run', async () => {
    const { run, encounter: e } = nextEncounter(newRun({ best: 500, stash: 'railgun' }, 8));
    e.range = 2;
    e.ships[0].hp = 1;
    exchange(e, {}, { cards: ['lance'] });
    const r = applyResult({ ...run, streak: 2, haul: 330 }, e);
    const dead = opens<DestroyedData>(afterFight(r.run, r.outcome, end(e, 'lance')), 'destroyed');
    expect(dead).toMatchObject({ haul: 330, streak: 2, encounter: 1, best: 500 });
    expect(dead.cause).toMatchObject({ card: 'lance', hullClass: e.ships[1].hullClass, pilot: null, mutual: false });
    const ship = opens<ShipData>(dead.onNext(), 'ship');
    expect(ship.stash).toBe(RUN.stash ? 'railgun' : null);
    const choice = ship.choices.find((c) => c.build.hullClass === 'monitor')!;
    const fight = await arrive(ship.onLaunch('monitor'));
    expect(fight.run).toMatchObject({ status: 'jump', encounter: 0, haul: 0, streak: 0, best: 500, maxHp: choice.maxHp, hp: choice.maxHp });
    expect(fight.run!.build).toEqual(choice.build);
    if (RUN.stash) expect(fight.run!.build.cards.at(-1)).toBe('railgun');
  });
});

describe('the ship screen', () => {
  const classes = Object.keys(HULLS) as HullClassId[];

  it('opens from the title’s START, offering every class with the deck and hull its run gets', async () => {
    const ship = opens<ShipData>(opens<TitleData>(titleScreen(), 'title').onStart(), 'ship');
    expect(ship.choices.map((c) => c.build.hullClass)).toEqual(classes);
    for (const choice of ship.choices) {
      expect(choice.maxHp).toBe(Math.round(HULLS[choice.build.hullClass].hull * RUN.hullScale));
      const launched = ship.onLaunch(choice.build.hullClass);
      // The jump flies your ship, with its deck to read on the way.
      expect(launched.data).toMatchObject({ hullClass: choice.build.hullClass, deck: choice.build.cards });
      const fight = await arrive(launched);
      expect(fight.run!.build).toEqual(choice.build);
      expect(fight.run).toMatchObject({ status: 'jump', encounter: 0, hp: choice.maxHp, maxHp: choice.maxHp });
    }
  });

  it('rolls its offer from one seed: launching the same class again starts the same run', async () => {
    const ship = opens<ShipData>(opens<TitleData>(titleScreen(), 'title').onStart(), 'ship');
    const a = (await arrive(ship.onLaunch('ironclad'))).run!;
    expect((await arrive(ship.onLaunch('ironclad'))).run).toEqual(a);
    expect(a.build).toEqual(ship.choices.find((c) => c.build.hullClass === 'ironclad')!.build);
  });

  it('puts your stash card in every deck on offer', async () => {
    localStorage.setItem('contact-unknown:banked', JSON.stringify({ best: 300, stash: 'lock' }));
    const ship = opens<ShipData>(opens<TitleData>(titleScreen(), 'title').onStart(), 'ship');
    expect(ship.stash).toBe(RUN.stash ? 'lock' : null);
    if (RUN.stash) for (const c of ship.choices) expect(c.build.cards.at(-1)).toBe('lock');
    expect((await arrive(ship.onLaunch('corvette'))).run).toMatchObject({ best: 300, stash: 'lock' });
  });

  it('picks the class you flew last first, and keeps it through an extraction', async () => {
    expect(opens<ShipData>(opens<TitleData>(titleScreen(), 'title').onStart(), 'ship').focus).toBeNull();
    const ship = opens<ShipData>(opens<TitleData>(titleScreen(), 'title').onStart(), 'ship');
    const run = (await arrive(ship.onLaunch('interdictor'))).run!;
    expect(opens<ShipData>(opens<TitleData>(titleScreen(), 'title').onStart(), 'ship').focus).toBe('interdictor');
    // Banking a haul rewrites the best score and stash, and leaves the class alone.
    const { run: fighting, encounter: e } = nextEncounter(run);
    exchange(e, {}, { disengage: true });
    const r = applyResult(fighting, e);
    const jump = opens<JumpData>(afterFight(r.run, r.outcome, end(e)), 'jump');
    opens<TitleData>(jump.onExtract(null), 'title');
    expect(opens<ShipData>(opens<TitleData>(titleScreen(), 'title').onStart(), 'ship').focus).toBe('interdictor');
  });

  it('Escape goes back to the title', () => {
    const ship = opens<ShipData>(opens<TitleData>(titleScreen(), 'title').onStart(), 'ship');
    opens<TitleData>(ship.onBack(), 'title');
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

  it('offers the tutorial before the first run of a first launch, and not once a run has started', () => {
    loadCallsign(); // a callsign alone is no record: the title saves one the first time it opens
    const first = opens<TitleData>(titleScreen(), 'title');
    expect(first.offerTutorial).toBe(true);
    opens<ShipData>(first.onStart(), 'ship');
    expect(opens<TitleData>(titleScreen(), 'title').offerTutorial).toBe(false);
  });

  it("doesn't offer the tutorial to a player who has launched a run before", () => {
    saveLastClass('corvette');
    expect(opens<TitleData>(titleScreen(), 'title').offerTutorial).toBe(false);
  });

  it('opens the guided first fight, which touches no run, and Esc leaves it for the title', () => {
    const banked = { best: 700, stash: 'web' as const };
    saveBanked(banked);
    const fight = opens<EncounterData>(opens<TitleData>(titleScreen(), 'title').onTutorial(), 'encounter');
    expect(fight.run).toBeUndefined();
    const title = opens<TitleData>(fight.tutorial!.onLeave(), 'title');
    expect(title).toMatchObject({ best: 700, offerTutorial: false });
    expect(loadBanked()).toEqual(banked);
    expect(loadTutorial()).toBe('offered');
  });

  it('saves the tutorial done, with the best score, and goes on to the ship screen when it ends', async () => {
    saveBanked({ best: 900, stash: null });
    const { tutorial } = opens<EncounterData>(tutorialScreen(), 'encounter');
    const ship = opens<ShipData>(tutorial!.onDone(), 'ship');
    const fight = await arrive(ship.onLaunch('frigate'));
    expect(fight.run).toMatchObject({ status: 'jump', encounter: 0, best: 900 });
    expect(loadTutorial()).toBe('done');
    expect(loadBanked()).toEqual({ best: 900, stash: null });
    // Done stays done, whatever starts next; banking a score keeps it.
    opens<TitleData>(titleScreen(), 'title').onStart();
    saveBanked({ best: 1200, stash: 'laser' });
    expect(loadTutorial()).toBe('done');
    expect(opens<TitleData>(titleScreen(), 'title').offerTutorial).toBe(false);
  });
});
