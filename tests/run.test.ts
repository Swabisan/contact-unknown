/**
 * A run: hull carries over, results change the streak and haul, contacts escalate by tier, extracting
 * banks the haul, and the run plays on the same after a JSON round trip.
 */
import { describe, expect, it } from 'vitest';
import { HULLS, RUN, TUNING, type CardId, type HullClassId, type PersonaId } from '../src/data/tuning';
import { fightOn, playRun, simulateRuns } from '../src/ai/sim';
import { applyCommits, buildList, resolveTurn, rollBuild, startTurn } from '../src/rules/encounter';
import { mulberry32 } from '../src/rules/rng';
import {
  NOTHING_BANKED,
  applyResult,
  banked,
  extract,
  haulAt,
  lootOffer,
  newRun,
  nextEncounter,
  rollContact,
  shipChoices,
  takeLoot,
  tierAt,
  type Run,
  type RunOutcome,
} from '../src/rules/run';
import type { Encounter } from '../src/rules/types';
import { commit, pinBands } from './fixtures';

/**
 * One exchange in a run's encounter: both ships draw, then side 0 plays `mine` and side 1 plays
 * `theirs`, with the hands set to just those cards.
 */
function exchange(e: Encounter, mine: { cards?: CardId[]; disengage?: boolean }, theirs: { cards?: CardId[]; disengage?: boolean } = {}) {
  startTurn(e, mulberry32(9));
  e.ships[0].hand = [...(mine.cards ?? [])];
  e.ships[1].hand = [...(theirs.cards ?? [])];
  const play = (p: typeof mine) => commit({ cards: (p.cards ?? []).map((_, i) => i), disengage: !!p.disengage });
  applyCommits(e, [play(mine), play(theirs)]);
  resolveTurn(e);
}

/** A run at its first encounter. */
function fighting(seed = 1, banked = NOTHING_BANKED) {
  return nextEncounter(newRun(banked, seed));
}

describe('a new run', () => {
  it('rolls a build at the run hull scale, with nothing yet won', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const run = newRun(NOTHING_BANKED, seed);
      const max = Math.round(HULLS[run.build.hullClass].hull * RUN.hullScale);
      expect(run).toMatchObject({ status: 'jump', hp: max, maxHp: max, streak: 0, haul: 0, encounter: 0, loot: null, best: 0, stash: null });
    }
  });

  it('adds the stash card to its build, and keeps the best score', () => {
    const plain = newRun(NOTHING_BANKED, 3);
    const run = newRun({ best: 420, stash: 'railgun' }, 3);
    expect(run.build.cards).toEqual([...plain.build.cards, 'railgun']);
    expect(run).toMatchObject({ best: 420, stash: 'railgun' });
  });
});

describe('a run in the ship you choose', () => {
  const classes = Object.keys(HULLS) as HullClassId[];

  it('starts in the hull class chosen, at its run hull', () => {
    for (const hc of classes) {
      const run = newRun(NOTHING_BANKED, 5, hc);
      const max = Math.round(HULLS[hc].hull * RUN.hullScale);
      expect(run.build.hullClass).toBe(hc);
      expect(run).toMatchObject({ status: 'jump', hp: max, maxHp: max, streak: 0, haul: 0, encounter: 0 });
    }
  });

  it('offers each class the deck its run gets, the same every time from the same seed', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const offer = shipChoices(NOTHING_BANKED, seed);
      expect(offer.map((c) => c.build.hullClass)).toEqual(classes);
      expect(shipChoices(NOTHING_BANKED, seed)).toEqual(offer);
      for (const choice of offer) {
        const run = newRun(NOTHING_BANKED, seed, choice.build.hullClass);
        expect(run.build).toEqual(choice.build);
        expect(run.maxHp).toBe(choice.maxHp);
        expect(choice.build.cards).toHaveLength(TUNING.deckSize);
      }
    }
  });

  it('rolls the deck from the class: core first, then its pool', () => {
    for (const { build } of shipChoices(NOTHING_BANKED, 9)) {
      const def = HULLS[build.hullClass];
      expect(build.cards.slice(0, def.core.length)).toEqual(def.core);
      for (const id of build.cards.slice(def.core.length)) expect(Object.keys(def.pool)).toContain(id);
    }
  });

  it('still adds the stash card, in the offer and in the run', () => {
    const plain = shipChoices(NOTHING_BANKED, 3);
    const offer = shipChoices({ best: 420, stash: 'railgun' }, 3);
    offer.forEach((choice, i) => {
      expect(choice.build.cards).toEqual([...plain[i].build.cards, 'railgun']);
      const run = newRun({ best: 420, stash: 'railgun' }, 3, choice.build.hullClass);
      expect(run.build).toEqual(choice.build);
      expect(run).toMatchObject({ best: 420, stash: 'railgun' });
    });
  });

  it('with no class given, rolls one at random', () => {
    const seen = new Set<HullClassId>();
    for (let seed = 1; seed <= 40; seed++) {
      const run = newRun(NOTHING_BANKED, seed);
      // The random class comes first off the stream, then the deck.
      const rng = mulberry32(seed);
      expect(run.build).toEqual(rollBuild(rng));
      expect(run.rng).toEqual(rng.state);
      seen.add(run.build.hullClass);
    }
    expect(seen.size).toBe(classes.length);
  });
});

describe('fighting on', () => {
  it('starts each encounter at the run’s hull, and the hull lost stays lost', () => {
    const first = fighting(2);
    const e = first.encounter;
    expect(e.ships[0]).toMatchObject({ hp: first.run.hp, maxHp: first.run.maxHp, startHp: first.run.hp });
    expect(e.pilots[0]).toEqual({ kind: 'human' });
    exchange(e, { disengage: true }); // at Long: pays the toll there
    const run = applyResult(first.run, e).run;
    expect(run.hp).toBe(first.run.hp - TUNING.disengage.toll[0]);
    const next = nextEncounter(run);
    expect(next.encounter.ships[0]).toMatchObject({ hp: run.hp, maxHp: run.maxHp, startHp: run.hp });
    expect(next.run.encounter).toBe(2);
  });

  it('only fights on from the jump', () => {
    const { run } = fighting();
    expect(() => nextEncounter(run)).toThrow(/fighting/);
  });

  it('leaves the run it was given as it was', () => {
    const run = newRun(NOTHING_BANKED, 5);
    const copy = JSON.parse(JSON.stringify(run));
    nextEncounter(run);
    expect(run).toEqual(copy);
  });
});

describe('escalation', () => {
  it('draws each contact’s hull class and persona from its encounter’s tier', () => {
    const rng = mulberry32(11);
    for (const n of [1, 2, 3, 4, 5, 9]) {
      const tier = tierAt(n);
      const hulls = new Set<HullClassId>();
      const personas = new Set<PersonaId>();
      for (let i = 0; i < 300; i++) {
        const c = rollContact(n, rng);
        hulls.add(c.build.hullClass);
        personas.add(c.pilot.persona);
      }
      expect([...hulls].sort(), `encounter ${n}`).toEqual([...tier.hulls].sort());
      expect([...personas].sort(), `encounter ${n}`).toEqual([...tier.personas].sort());
    }
    expect(tierAt(1).hulls).not.toContain('ironclad');
    expect(tierAt(1).personas).not.toContain('rook');
    expect(tierAt(5).personas).toContain('rook');
  });

  it('a contact is on the run’s hull scale, arriving partly damaged', () => {
    const rng = mulberry32(12);
    const { arriveMin, arriveMax, hullScale } = RUN.contact;
    for (let i = 0; i < 300; i++) {
      const c = rollContact(1 + (i % 7), rng);
      const max = Math.round(HULLS[c.build.hullClass].hull * hullScale);
      expect(c.hull.maxHp).toBe(max);
      expect(c.hull.hp).toBeGreaterThanOrEqual(Math.max(1, Math.round(max * arriveMin)));
      expect(c.hull.hp).toBeLessThanOrEqual(Math.round(max * arriveMax));
    }
  });

  it('the haul a kill pays rises with every encounter, won or run', () => {
    expect(haulAt(1)).toBe(RUN.haul.first);
    for (let n = 2; n <= 8; n++) expect(haulAt(n)).toBe(Math.round(RUN.haul.first * RUN.haul.growth ** (n - 1)));
    for (let n = 2; n <= 8; n++) expect(haulAt(n)).toBeGreaterThan(haulAt(n - 1));
  });
});

describe('results', () => {
  pinBands(); // the kills and hull losses below fire at Close, where the bands pinned there put energy weapons

  it('a kill: streak +1, the haul grows by the encounter’s pay, and a loot pick of their cards is owed', () => {
    const { run, encounter: e } = fighting(4);
    e.range = 2;
    e.ships[1].hp = 1;
    exchange(e, { cards: ['laser'] });
    const theirs = [...new Set(buildList(e.ships[1]))];
    const { run: after, outcome } = applyResult(run, e);
    expect(outcome).toEqual({ kind: 'kill', hullLost: 0, paid: haulAt(1), lost: 0 });
    expect(after).toMatchObject({ status: 'jump', streak: 1, haul: haulAt(1), hp: run.hp });
    // The pick: RUN.lootChoices of their different cards, in card order.
    expect(after.loot).toHaveLength(Math.min(RUN.lootChoices, theirs.length));
    expect(theirs.filter((id) => after.loot!.includes(id))).toEqual(after.loot);
  });

  it('the enemy disengages: streak +1, no haul, no loot', () => {
    const { run, encounter: e } = fighting(5);
    exchange(e, {}, { disengage: true });
    const { run: after, outcome } = applyResult(run, e);
    expect(outcome.kind).toBe('enemyRan');
    expect(after).toMatchObject({ status: 'jump', streak: 1, haul: 0, loot: null, hp: run.hp });
  });

  it('you disengage: only your hull changes, by the toll', () => {
    const { run, encounter: e } = fighting(6);
    exchange(e, { disengage: true });
    const { run: after, outcome } = applyResult({ ...run, streak: 2, haul: 230 }, e);
    expect(outcome).toEqual({ kind: 'youRan', hullLost: TUNING.disengage.toll[0], paid: 0, lost: 0 });
    expect(after).toMatchObject({ status: 'jump', streak: 2, haul: 230, hp: run.hp - TUNING.disengage.toll[0], loot: null });
  });

  it('both disengage: only your hull changes', () => {
    const { run, encounter: e } = fighting(7);
    exchange(e, { disengage: true }, { disengage: true });
    const { run: after, outcome } = applyResult({ ...run, streak: 2, haul: 230 }, e);
    expect(outcome.kind).toBe('bothRan');
    expect(after).toMatchObject({ status: 'jump', streak: 2, haul: 230, hp: run.hp - TUNING.disengage.toll[0] });
  });

  it('your hull hits 0: the run is over and its haul is lost, in mutual destruction too', () => {
    for (const mutual of [false, true]) {
      const { run, encounter: e } = fighting(8);
      e.range = 2;
      e.ships[0].hp = 1;
      if (mutual) e.ships[1].hp = 1;
      exchange(e, { cards: mutual ? ['laser'] : [] }, { cards: ['laser'] });
      const { run: after, outcome } = applyResult({ ...run, streak: 3, haul: 330 }, e);
      expect(outcome).toMatchObject({ kind: 'destroyed', lost: 330, paid: 0 });
      expect(after).toMatchObject({ status: 'destroyed', hp: 0, haul: 0, loot: null });
      expect(() => nextEncounter(after)).toThrow();
      expect(() => extract(after)).toThrow();
    }
  });

  it('needs an encounter under way, and one that has ended', () => {
    const { run, encounter: e } = fighting(9);
    expect(() => applyResult(run, e)).toThrow(/not ended/);
    exchange(e, { disengage: true });
    const { run: after } = applyResult(run, e);
    expect(() => applyResult(after, e)).toThrow(/no encounter/);
  });
});

describe('loot', () => {
  it('offers RUN.lootChoices different cards of the deck at random, in card order, or all of a smaller deck', () => {
    const deck: CardId[] = ['laser', 'laser', 'lance', 'afterburner', 'tractor', 'evasive', 'lock', 'deflector', 'scrambler'];
    const different = [...new Set(deck)];
    const offers = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) {
      const offer = lootOffer(deck, mulberry32(seed));
      expect(offer).toHaveLength(RUN.lootChoices);
      expect(different.filter((id) => offer.includes(id))).toEqual(offer);
      expect(lootOffer(deck, mulberry32(seed))).toEqual(offer); // the same stream, the same offer
      offers.add(offer.join());
    }
    expect(offers.size).toBeGreaterThan(1);
    expect(lootOffer(['railgun', 'railgun', 'web'], mulberry32(1))).toEqual(['railgun', 'web']);
  });

  pinBands();
  const won = () => {
    const { run, encounter: e } = fighting(4);
    e.range = 2;
    e.ships[1].hp = 1;
    exchange(e, { cards: ['laser'] });
    return applyResult(run, e).run;
  };

  it('takes one card of the pick into the deck, or passes', () => {
    const run = won();
    const card = run.loot![0];
    const took = takeLoot(run, card);
    expect(took.build.cards).toEqual([...run.build.cards, card]);
    expect(took.loot).toBeNull();
    expect(takeLoot(run, null).build.cards).toEqual(run.build.cards);
    expect(() => takeLoot(took, card)).toThrow(/no loot/);
  });

  it('refuses a card the enemy did not have', () => {
    const run = won();
    const missing = (['torpedo', 'laser', 'scrambler', 'aegis', 'web'] as CardId[]).find((c) => !run.loot!.includes(c))!;
    expect(() => takeLoot(run, missing)).toThrow(/not in the loot/);
  });

  it('a pick not taken lapses at the next jump', () => {
    const run = won();
    expect(nextEncounter(run).run.loot).toBeNull();
    expect(extract(run).loot).toBeNull();
  });
});

describe('extracting', () => {
  it('banks the haul as the best score if it beats it, sets the stash, and ends the run', () => {
    const run: Run = { ...newRun({ best: 300, stash: null }, 2), haul: 500, streak: 3 };
    const card = run.build.cards[0];
    const out = extract(run, card);
    expect(out).toMatchObject({ status: 'extracted', best: 500, stash: card });
    expect(banked(out)).toEqual({ best: 500, stash: card });
    expect(extract({ ...run, haul: 100 }).best).toBe(300);
    expect(() => nextEncounter(out)).toThrow();
  });

  it('keeps the old stash when it stashes nothing, and refuses a card not in the deck', () => {
    const run = newRun({ best: 0, stash: 'torpedo' }, 2);
    expect(extract(run).stash).toBe('torpedo');
    const missing = (['torpedo', 'laser', 'scrambler', 'aegis', 'web', 'swarm'] as CardId[]).find((c) => !run.build.cards.includes(c))!;
    expect(() => extract(run, missing)).toThrow(/not in the deck/);
  });

  it('only extracts at the jump', () => {
    expect(() => extract(fighting().run)).toThrow(/fighting/);
  });

  it('a new run carries the stash and the best score', () => {
    const out = extract({ ...newRun(NOTHING_BANKED, 2), haul: 250 }, 'laser');
    const next = newRun(banked(out), 77);
    expect(next.build.cards.at(-1)).toBe('laser');
    expect(next).toMatchObject({ best: 250, stash: 'laser', haul: 0, streak: 0 });
  });
});

describe('a run in one object', () => {
  it('a run saved as JSON between encounters plays on exactly like the original', async () => {
    const pickFirst = (loot: CardId[]) => loot[0];
    const playOn = async (run: Run, fights: number) => {
      const seen: unknown[] = [];
      for (let i = 0; i < fights && run.status === 'jump'; i++) {
        const step = await fightOn(run, 'quorne', { pickLoot: pickFirst });
        run = step.run;
        seen.push(step.outcome, step.encounter.events.length);
      }
      return { run, seen };
    };
    let checked = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const { run } = await playOn(newRun(NOTHING_BANKED, seed), 2);
      if (run.status !== 'jump') continue; // over before the save point
      const saved = JSON.parse(JSON.stringify(run)) as Run;
      const original = await playOn(run, 20);
      const reloaded = await playOn(saved, 20);
      expect(reloaded, `seed ${seed}`).toEqual(original);
      checked++;
    }
    expect(checked).toBeGreaterThan(4);
  });

  it('a run in a chosen class, saved as JSON between encounters, plays on exactly like the original', async () => {
    const pickFirst = (loot: CardId[]) => loot[0];
    const playOn = async (run: Run, fights: number) => {
      const seen: unknown[] = [];
      for (let i = 0; i < fights && run.status === 'jump'; i++) {
        const step = await fightOn(run, 'marrow', { pickLoot: pickFirst });
        run = step.run;
        seen.push(step.outcome, step.encounter.events.length);
      }
      return { run, seen };
    };
    let checked = 0;
    for (const hc of Object.keys(HULLS) as HullClassId[]) {
      for (let seed = 1; seed <= 4; seed++) {
        const start = newRun({ best: 0, stash: 'lock' }, seed, hc);
        // Saved before its first fight too: the ship screen hands the fight a run that has not begun.
        const fresh = JSON.parse(JSON.stringify(start)) as Run;
        expect(await playOn(fresh, 2), `${hc} seed ${seed}, fresh`).toEqual(await playOn(start, 2));
        const { run } = await playOn(start, 1);
        if (run.status !== 'jump') continue;
        const saved = JSON.parse(JSON.stringify(run)) as Run;
        expect(await playOn(saved, 20), `${hc} seed ${seed}`).toEqual(await playOn(run, 20));
        expect(run.build.hullClass).toBe(hc);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(5);
  });
});

describe('one run played to its end, AI flying your ship', () => {
  const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);
  const pickFirst = (loot: CardId[]) => loot[0];

  it('fights on until its hull is gone when nothing extracts or stops it', async () => {
    for (const seed of SEEDS.slice(0, 4)) {
      const { run, ended } = await playRun(newRun(NOTHING_BANKED, seed), 'quorne');
      expect(ended, `seed ${seed}`).toBe('destroyed');
      expect(run.status).toBe('destroyed');
    }
  });

  it('extracts at the first jump its rule asks to, banking the haul and stashing the card named', async () => {
    let extracted = 0;
    for (const seed of SEEDS) {
      const { run, ended } = await playRun(newRun(NOTHING_BANKED, seed), 'quorne', {
        pickLoot: pickFirst,
        extract: (r) => (r.streak >= 2 ? { stash: r.build.cards[0] } : null),
      });
      if (ended === 'destroyed') {
        expect(run.streak, `seed ${seed}`).toBeLessThan(2);
        continue;
      }
      expect(ended, `seed ${seed}`).toBe('extracted');
      expect(run).toMatchObject({ status: 'extracted', streak: 2, best: run.haul, stash: run.build.cards[0] });
      extracted++;
    }
    expect(extracted).toBeGreaterThan(3);
  });

  it('always fights its first encounter, and keeps the stash it had when the rule names no card', async () => {
    const { run, ended } = await playRun(newRun({ best: 0, stash: 'torpedo' }, 3), 'quorne', { extract: () => ({}) });
    expect(ended).toBe('extracted');
    expect(run).toMatchObject({ status: 'extracted', encounter: 1, stash: 'torpedo' });
  });

  it('stops alive at a jump when stop says so, before asking the extractor', async () => {
    const stopped = await playRun(newRun(NOTHING_BANKED, 3), 'quorne', { stop: (r) => r.encounter >= 2 });
    expect(stopped.ended).toBe('stopped');
    expect(stopped.run).toMatchObject({ status: 'jump', encounter: 2 });
    const both = await playRun(newRun(NOTHING_BANKED, 3), 'quorne', { extract: () => ({}), stop: () => true });
    expect(both.ended).toBe('stopped');
    expect(both.run).toMatchObject({ status: 'jump', encounter: 1 });
  });

  it('hands each finished fight to onEncounter: the run before it, the encounter, the outcome, and the run after its loot pick', async () => {
    for (const seed of SEEDS.slice(0, 4)) {
      const seen: { before: Run; e: Encounter; outcome: RunOutcome; after: Run }[] = [];
      const { run } = await playRun(newRun(NOTHING_BANKED, seed), 'rook', {
        pickLoot: pickFirst,
        onEncounter: (before, e, outcome, after) => seen.push({ before, e, outcome, after }),
      });
      expect(seen.map((s) => s.before.encounter)).toEqual(seen.map((_, i) => i));
      expect(seen.at(-1)!.after).toEqual(run);
      for (const { before, e, outcome, after } of seen) {
        expect(e.result).not.toBeNull();
        expect(after.hp).toBe(before.hp - outcome.hullLost);
        expect(after.build.cards.length).toBe(before.build.cards.length + (outcome.kind === 'kill' ? 1 : 0));
      }
    }
  });

  it('hands the driver’s steps to onEvent, one turnStart a round', async () => {
    const steps: string[] = [];
    const { encounter } = await fightOn(newRun(NOTHING_BANKED, 4), 'marrow', { onEvent: (step) => void steps.push(step) });
    expect(steps.filter((s) => s === 'turnStart')).toHaveLength(encounter.turn);
    expect(steps.at(-1)).toBe('over');
  });
});

describe('runs, AI flying your ship', () => {
  it('every run ends, and none run away', async () => {
    const records = await simulateRuns({ runs: 30 });
    expect(records.every((r) => r.ended === 'destroyed')).toBe(true);
    const survived = records.map((r) => r.survived).sort((a, b) => a - b);
    console.log(`runs: ${records.length}, encounters survived median ${survived[Math.floor(survived.length / 2)]}, max ${survived.at(-1)}`);
  });
});
