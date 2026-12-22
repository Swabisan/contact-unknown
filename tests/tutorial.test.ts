/**
 * The tutorial's whole script, walked through the driver with a simulated player that first tries
 * something else at each step: every commit is legal, every step shows once, and the fight ends as written.
 */
import { describe, expect, it } from 'vitest';
import { TEXT } from '../src/data/text';
import { TUTORIAL, type CardId } from '../src/data/tuning';
import { TUTORIAL_STEPS, playTurns, scriptedEnemy, toCommit, tutorialAt, tutorialEncounter, yourPlay } from '../src/client/tutorialFight';
import { Guide, type Action, type Say } from '../src/client/tutorialGuide';
import { runEncounter, type CommitAnswer, type Controller } from '../src/rules/driver';
import { EMPTY_COMMIT, applyCommits, disengageBlock, resolveTurn, startTurn, validateCommit } from '../src/rules/encounter';
import { rngFrom } from '../src/rules/rng';
import type { Commit, Encounter, GameEvent, PlayerView } from '../src/rules/types';
import { viewFor } from '../src/rules/view';

const LAST_TURN = Math.max(...TUTORIAL_STEPS.map((s) => s.turn));

/** Something to try that no step asks for, to see it refused. */
const STRAY: Action = { do: 'brace' };

/** The whole script through the driver: what the simulated player saw, and the fight. */
async function walk() {
  const e = tutorialEncounter();
  const shown: Say[] = [];
  const refused: Say[] = [];
  const commits: { turn: number; view: PlayerView; commit: Commit }[] = [];
  const events: GameEvent[] = [];
  let pending: { view: PlayerView; resolve: (c: CommitAnswer) => void; draft: Commit } | null = null;
  let acted = -1;
  let finished = false;

  const guide = new Guide(TUTORIAL_STEPS, 0, { changed: () => queueMicrotask(act), finished: () => (finished = true) });

  /** The simulated player: once a step shows, try something else, then do what it asks. */
  function act() {
    const s = guide.step;
    if (!s || guide.index === acted) return;
    acted = guide.index;
    shown.push(s.say);
    const nudges = guide.nudges;
    if (!guide.allow(STRAY) && guide.nudges === nudges + 1) refused.push(s.say);
    const p = pending;
    switch (s.go.do) {
      case 'next':
      case 'start':
        expect(guide.next()).toBe(true);
        return;
      case 'hover':
        guide.hover(null);
        expect(guide.index).toBe(acted);
        guide.hover(s.go.card);
        return;
      case 'pick': {
        const card: CardId = s.go.card;
        const i = p!.view.me.hand.findIndex((c, j) => c === card && !p!.draft.cards.includes(j));
        expect(i, `${s.say}: ${card} in hand on turn ${s.turn}`).toBeGreaterThanOrEqual(0);
        expect(guide.allow({ do: 'pick', card, on: true })).toBe(true);
        p!.draft = { ...p!.draft, cards: [...p!.draft.cards, i] };
        return;
      }
      case 'thrust':
        expect(guide.allow({ do: 'thrust', dir: s.go.dir })).toBe(true);
        p!.draft = { ...p!.draft, thrust: s.go.dir };
        return;
      case 'inspect':
        expect(guide.allow({ do: 'inspect', open: true })).toBe(true);
        return;
      case 'uninspect':
        expect(guide.allow({ do: 'inspect', open: false })).toBe(true);
        return;
      case 'commit': {
        expect(guide.allow({ do: 'commit' })).toBe(true);
        pending = null;
        commits.push({ turn: p!.view.turn, view: p!.view, commit: p!.draft });
        p!.resolve(p!.draft);
        return;
      }
    }
  }

  const you: Controller = {
    commit: (view) =>
      new Promise((resolve) => {
        pending = { view, resolve, draft: { ...EMPTY_COMMIT } };
        guide.prompt(view.turn);
      }),
  };
  const result = await runEncounter(e, [you, scriptedEnemy()], rngFrom(e.rng), {
    maxTurns: LAST_TURN + 1,
    onEvent: async (step, view, evs) => {
      const now = evs(0);
      events.push(...now);
      const turn = view(0).turn;
      if (step === 'resolved') {
        await guide.at('faceOff', turn, now);
        await guide.at('resolved', turn, now);
      }
      if (step === 'over') await guide.at('over', turn, now);
    },
  });
  return { e, result, shown, refused, commits, events, finished, guide };
}

describe('the guided first fight', () => {
  it('shows every step once, in order, and the last one starts a run', async () => {
    const w = await walk();
    expect(w.shown).toEqual(TUTORIAL_STEPS.map((s) => s.say));
    expect(w.finished).toBe(true);
    expect(w.guide.step).toBeNull();
  });

  it('refuses with a nudge anything a step does not ask for', async () => {
    const w = await walk();
    expect(w.refused).toEqual(w.shown);
  });

  it('commits only what the rules accept, and ends with the kill on the last turn', async () => {
    const w = await walk();
    expect(w.commits.map((c) => c.turn)).toEqual(Array.from({ length: LAST_TURN }, (_, i) => i + 1));
    for (const c of w.commits) expect(validateCommit(c.view.me, c.commit, c.view.disengage.blocked), `turn ${c.turn}`).toBeNull();
    expect(w.events.filter((ev) => ev.type === 'commitRejected')).toEqual([]);
    expect(w.result).toMatchObject({ winner: 0, how: 'hull' });
    expect(w.e.turn).toBe(LAST_TURN);
    expect(w.e.ships[0].hp).toBeGreaterThan(0);
  });

  it('plays what the steps teach: a missile shot down, slugs dodged by moving, the Railgun pinned by the Web', async () => {
    const { events } = await walk();
    const on = (turn: number, test: (ev: GameEvent) => boolean) => events.some((ev) => ev.turn === turn && test(ev));
    expect(on(3, (ev) => ev.type === 'shotDown' && ev.target === 0)).toBe(true);
    expect(on(3, (ev) => ev.type === 'dodged' && ev.target === 0 && ev.by === 'move')).toBe(true);
    expect(on(3, (ev) => ev.type === 'tackled' && ev.side === 0 && ev.card === 'web')).toBe(true);
    expect(on(4, (ev) => ev.type === 'hit' && ev.side === 0 && ev.card === 'railgun' && ev.pinned)).toBe(true);
    expect(on(4, (ev) => ev.type === 'dodged' && ev.target === 0 && ev.by === 'move')).toBe(true);
    expect(on(4, (ev) => ev.type === 'identified' && ev.side === 0)).toBe(true);
    expect(on(5, (ev) => ev.type === 'destroyed' && ev.side === 1)).toBe(true);
  });

  it('shows the threat number on the turn its step points at it', async () => {
    const { commits } = await walk();
    const turn = TUTORIAL_STEPS.find((s) => s.say === 'threat')!.turn;
    expect(commits.find((c) => c.turn === turn)!.view.enemy.threat).not.toBeNull();
  });

  it("shows their hull on every turn a step's sentence names it", async () => {
    const { commits } = await walk();
    const naming = TUTORIAL_STEPS.filter((s) => TEXT.tutorial.steps[s.say].includes('{hp}'));
    expect(naming.length).toBeGreaterThan(0);
    for (const s of naming) expect(commits.find((c) => c.turn === s.turn)!.view.enemy.hp, s.say).not.toBeNull();
  });

  it('deals every card the script plays, and never shuffles a deck', () => {
    const e = tutorialEncounter();
    const rng = rngFrom(e.rng);
    const before = e.rng.counter;
    for (let turn = 1; turn <= LAST_TURN; turn++) {
      startTurn(e, rng);
      const mine = toCommit(yourPlay(turn), e.ships[0].hand);
      const theirs = toCommit(TUTORIAL.enemy.plays[turn - 1], e.ships[1].hand);
      expect(mine.missing, `your cards on turn ${turn}`).toEqual([]);
      expect(theirs.missing, `their cards on turn ${turn}`).toEqual([]);
      for (const s of [0, 1] as const) {
        const c = s === 0 ? mine.commit : theirs.commit;
        expect(validateCommit(e.ships[s], c, disengageBlock(e, s)), `side ${s} on turn ${turn}`).toBeNull();
      }
      applyCommits(e, [mine.commit, theirs.commit]);
      resolveTurn(e);
    }
    expect(e.rng.counter).toBe(before);
    expect(e.result?.winner).toBe(0);
  });

  it('opens at any step with the fight as the script left it, as plain data', async () => {
    const w = await walk();
    for (let n = 0; n < TUTORIAL_STEPS.length; n++) {
      const { encounter, from, skipTo } = tutorialAt(n);
      const turn = TUTORIAL_STEPS[n].turn;
      expect(skipTo).toBe(n);
      expect(TUTORIAL_STEPS[from].turn).toBe(turn);
      expect(from).toBeLessThanOrEqual(n);
      expect(encounter.turn).toBe(turn - 1);
      expect(JSON.parse(JSON.stringify(encounter)) as Encounter).toEqual(encounter);
      // The same table the walk had at the end of the round before.
      const replay = tutorialEncounter();
      playTurns(replay, turn - 1);
      expect(viewFor(encounter, 0)).toEqual(viewFor(replay, 0));
    }
    expect(w.e.turn).toBe(LAST_TURN);
  });

  it('has a sentence for every step', () => {
    for (const s of TUTORIAL_STEPS) expect(TEXT.tutorial.steps[s.say], s.say).toBeTruthy();
  });

  it('takes a tap on the card a step asks to point at as pointing at it, and picks nothing', () => {
    const at = TUTORIAL_STEPS.findIndex((s) => s.go.do === 'hover');
    const step = TUTORIAL_STEPS[at];
    if (step.go.do !== 'hover') throw new Error('no step asks to point at a card');
    const card = step.go.card;
    const guide = new Guide(TUTORIAL_STEPS, at);
    guide.prompt(step.turn);
    const other = TUTORIAL.you.deck.find((c) => c !== card)!;
    expect(guide.allow({ do: 'pick', card: other, on: true })).toBe(false);
    expect([guide.index, guide.nudges]).toEqual([at, 1]);
    expect(guide.allow({ do: 'pick', card, on: true })).toBe(false);
    expect([guide.index, guide.nudges]).toEqual([at + 1, 0]);
  });
});
