/**
 * Live PvP on the server (slice 22): the matching rule (src/server/match.ts), the check of what a
 * player brings (src/rules/pvp.ts), fights the server runs between fake clients
 * (src/server/pvpFight.ts: a whole fight, the hidden cards, the round timer, a redraw, the AI
 * taking over), and the lobby that ties them together (src/server/lobby.ts). No network.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { npcCaptain } from '../src/ai/captain';
import { HULLS, PVP, TUNING, type HullClassId, type PersonaId } from '../src/data/tuning';
import { EMPTY_COMMIT } from '../src/rules/encounter';
import type { CommitAnswer } from '../src/rules/driver';
import { callsigns } from '../src/rules/ghost';
import { asAnswer, asToServer, checkEntry, type PvpEntry, type ToClient } from '../src/rules/pvp';
import { mulberry32 } from '../src/rules/rng';
import { applyEnd, newRun, runHull, type Run } from '../src/rules/run';
import type { PlayerView, Side } from '../src/rules/types';
import { Lobby, type Conn, type ConnEvents } from '../src/server/lobby';
import { expire, join, leave, mayMeet, partnerFor, type Waiting } from '../src/server/match';
import { PvpFight } from '../src/server/pvpFight';

/** A real run's player about to start encounter `encounter`, at full run hull. */
function entry(seed: number, encounter = 1, hullClass?: HullClassId): PvpEntry {
  const run = newRun({ best: 0, stash: null }, seed, hullClass);
  return { callsign: callsigns()[seed % callsigns().length], hullClass: run.build.hullClass, cards: run.build.cards, encounter, hp: run.hp };
}

const waiting = (id: number, encounter: number, since = 0): Waiting => ({ id, encounter, since });

describe('the matching rule', () => {
  it(`pairs players whose encounters are within ${PVP.matchWithin}, and nobody farther apart`, () => {
    expect(mayMeet(2, 2 + PVP.matchWithin)).toBe(true);
    expect(mayMeet(2 + PVP.matchWithin, 2)).toBe(true);
    expect(mayMeet(2, 3 + PVP.matchWithin)).toBe(false);
    const near = join([waiting(1, 2)], waiting(2, 2 + PVP.matchWithin, 50), 50);
    expect(near.match?.map((w) => w.id)).toEqual([1, 2]);
    expect(near.queue).toEqual([]);
    const far = join([waiting(1, 2)], waiting(2, 3 + PVP.matchWithin, 50), 50);
    expect(far.match).toBeNull();
    expect(far.queue.map((w) => w.id)).toEqual([1, 2]);
  });

  it('meets the one who has waited longest, of those a player may meet', () => {
    const queue = [waiting(1, 9, 0), waiting(2, 5, 100), waiting(3, 4, 200), waiting(4, 1, 300)];
    // A player about to start encounter 5 may meet 2 and 3, not 1 or 4 (4 apart): 2 joined first.
    expect(partnerFor(queue, waiting(5, 5, 400), 400)?.id).toBe(2);
    const out = join(queue, waiting(5, 5, 400), 400);
    expect(out.match?.map((w) => w.id)).toEqual([2, 5]);
    expect(out.queue.map((w) => w.id)).toEqual([1, 3, 4]);
  });

  it(`lets a wait run out after ${PVP.waitMs} ms: that player is matched with nobody, and leaves the queue`, () => {
    const queue = [waiting(1, 3, 0), waiting(2, 30, 500)];
    expect(partnerFor(queue, waiting(3, 3, PVP.waitMs - 1), PVP.waitMs - 1)?.id).toBe(1);
    expect(partnerFor(queue, waiting(3, 3, PVP.waitMs), PVP.waitMs)).toBeNull();
    const out = expire(queue, PVP.waitMs);
    expect(out.expired.map((w) => w.id)).toEqual([1]);
    expect(out.queue.map((w) => w.id)).toEqual([2]);
    expect(leave(queue, 2).map((w) => w.id)).toEqual([1]);
  });
});

describe('what a player brings', () => {
  it('takes a real run’s build and hull, keeping only its fields', () => {
    const e = entry(4, 3);
    expect(checkEntry({ ...e, ip: '10.0.0.1' })).toEqual({ entry: e });
  });

  it('refuses a build checkGhost refuses, or a hull the run can’t have', () => {
    const e = entry(5, 2);
    const max = runHull(e.hullClass);
    const cases: [object, string][] = [
      [{ ...e, callsign: 'Free Text' }, 'callsign'],
      [{ ...e, cards: e.cards.filter((c) => c !== HULLS[e.hullClass].core[0]) }, 'core'],
      [{ ...e, encounter: 0 }, 'reached'],
      [{ ...e, hp: max + 1 }, 'hull'],
      [{ ...e, hp: 0 }, 'hull'],
      [{ ...e, hp: 2.5 }, 'hull'],
    ];
    for (const [raw, error] of cases) expect(checkEntry(raw), error).toEqual({ error });
    expect(checkEntry({ ...e, hp: max })).toEqual({ entry: { ...e, hp: max } });
  });

  it('reads a commit or a redraw from a message, and nothing that isn’t one', () => {
    expect(asAnswer({ redraw: true })).toEqual({ redraw: true });
    expect(asAnswer({ cards: [0, 2], thrust: -1, brace: true, disengage: false, extra: 1 })).toEqual({ cards: [0, 2], thrust: -1, brace: true, disengage: false });
    for (const bad of [null, [], { cards: [0.5], thrust: 0, brace: false, disengage: false }, { cards: [], thrust: 2, brace: false, disengage: false }, { cards: [], thrust: 0, brace: 'yes', disengage: false }]) {
      expect(asAnswer(bad)).toBeNull();
    }
    expect(asToServer('{"t":"ready","seq":3}')).toEqual({ t: 'ready', seq: 3 });
    expect(asToServer('{"t":"ready","seq":-1}')).toBeNull();
    expect(asToServer('not json')).toBeNull();
    expect(asToServer(JSON.stringify({ t: 'join', entry: { ...entry(1), hp: 999 } }))).toEqual({ t: 'join', error: 'hull' });
  });
});

/** How a fake client answers a prompt: an answer, or null to leave it unanswered. */
type Brain = (view: PlayerView, seq: number) => CommitAnswer | null;

/** A fake client: it keeps every message as the wire would carry it, plays each step at once, and answers prompts by `brain`. */
class FakeClient {
  readonly wire: string[] = [];
  fight!: PvpFight;
  constructor(
    readonly side: Side,
    public brain: Brain,
  ) {}
  get messages(): ToClient[] {
    return this.wire.map((t) => JSON.parse(t) as ToClient);
  }
  receive = (msg: ToClient) => {
    this.wire.push(JSON.stringify(msg));
    // Answers travel back a moment later, as over a network.
    void Promise.resolve().then(() => {
      if (msg.t === 'step') this.fight.receive(this.side, { t: 'ready', seq: msg.seq });
      if (msg.t === 'prompt') {
        const answer = this.brain(msg.view, msg.seq);
        if (answer) this.fight.receive(this.side, { t: 'answer', seq: msg.seq, answer });
      }
    });
  };
}

/** Two fake clients in a fight between `a` and `b`. */
function fightOf(a: PvpEntry, b: PvpEntry, brains: [Brain, Brain], seed = 1) {
  const clients = [new FakeClient(0, brains[0]), new FakeClient(1, brains[1])] as const;
  const fight = new PvpFight([a, b], [clients[0].receive, clients[1].receive], { seed, think: () => 0 });
  for (const c of clients) c.fight = fight;
  return { fight, clients };
}

/** An AI captain answering as a client would: on the wire, a moment after the prompt. */
function wireCaptain(c: FakeClient, persona: PersonaId, seed: number) {
  const captain = npcCaptain(persona, mulberry32(seed));
  c.brain = (view, seq) => {
    void captain.commit(view).then((answer) => c.fight.receive(c.side, { t: 'answer', seq, answer }));
    return null;
  };
}

const steps = (c: FakeClient) => c.messages.filter((m): m is Extract<ToClient, { t: 'step' }> => m.t === 'step');
const prompts = (c: FakeClient) => c.messages.filter((m): m is Extract<ToClient, { t: 'prompt' }> => m.t === 'prompt');

/** Every key anywhere in a parsed message. */
function keysOf(v: unknown, out = new Set<string>()): Set<string> {
  if (v && typeof v === 'object') for (const [k, child] of Object.entries(v)) (out.add(k), keysOf(child, out));
  return out;
}

describe('a fight the server runs', () => {
  it('plays to the end between two clients, each run takes its result, and a kill’s winner gets the loser’s deck', async () => {
    let kills = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const a = entry(seed, 2);
      const b = entry(seed + 50, 3);
      const { fight, clients } = fightOf(a, b, [() => null, () => null], seed);
      wireCaptain(clients[0], 'rook', seed);
      wireCaptain(clients[1], 'marrow', seed + 1);
      const result = await fight.run();
      for (const c of clients) {
        const last = steps(c).at(-1)!;
        expect(last.step).toBe('over');
        expect(last.view.result).toEqual(result);
        // The client's run takes the end as it takes an NPC fight's.
        const mine = c.side === 0 ? a : b;
        const run: Run = { ...newRun({ best: 0, stash: null }, seed, mine.hullClass), status: 'fighting', encounter: mine.encounter, hp: mine.hp };
        const kill = result.winner === c.side && result.how === 'hull' && !result.destroyed[c.side];
        const sorted = (cards: readonly string[] | undefined) => (cards ? [...cards].sort() : null);
        expect(sorted(last.enemyDeck), `seed ${seed} side ${c.side}`).toEqual(kill ? sorted((c.side === 0 ? b : a).cards) : null);
        const out = applyEnd(run, { result, hp: last.view.me.hp, enemyDeck: last.enemyDeck ?? null }, c.side);
        expect(out.run.hp).toBe(last.view.me.hp);
        if (kill) {
          kills++;
          expect(out.outcome.kind).toBe('kill');
          expect(out.run.loot!.every((card) => (c.side === 0 ? b : a).cards.includes(card))).toBe(true);
        }
      }
      // Only the last step carries a deck.
      for (const c of clients) expect(steps(c).slice(0, -1).every((m) => m.enemyDeck === undefined)).toBe(true);
    }
    expect(kills).toBeGreaterThan(0);
  });

  it('sends each side only its own view and events: never the other’s hidden cards or hull or, before Close names them, their callsign', async () => {
    const R = TUNING.reveal;
    for (let seed = 1; seed <= 4; seed++) {
      const a = entry(seed, 1);
      const b = entry(seed + 7, 2);
      const { fight, clients } = fightOf(a, b, [() => null, () => null], seed);
      wireCaptain(clients[0], 'quorne', seed);
      wireCaptain(clients[1], 'rook', seed + 3);
      await fight.run();
      for (const c of clients) {
        const foe = c.side === 0 ? b : a;
        let hullSeen = false;
        let named = false;
        for (const [i, text] of c.wire.entries()) {
          const msg = JSON.parse(text) as ToClient;
          // Their run's hull, and its max, appear in no message until sensors first show their hull: the
          // text without your own ship's numbers (the start of "me", up to its first nested object) holds neither.
          if ((msg.t === 'step' || msg.t === 'prompt') && msg.view.revealLevel >= R.hull) hullSeen = true;
          const theirs = new RegExp(`"(hp|maxHp|startHp)":(${foe.hp}|${runHull(foe.hullClass)})[,}]`);
          if (!hullSeen) expect(theirs.test(text.replace(/"me":\{[^}]*\}/, '')), `their hull in message ${i}`).toBe(false);
          // The encounter's private parts never leave the server.
          for (const key of ['ships', 'deck', 'pilots', 'rng', 'commits']) expect(keysOf(msg).has(key), `${key} in message ${i}`).toBe(false);
          if (msg.t === 'step' || msg.t === 'prompt') {
            const v = msg.view;
            expect(v.side).toBe(c.side);
            if (v.revealLevel < R.hand && v.phase === 'commit') expect(v.enemy.hand).toBeNull();
            if (v.revealLevel < R.deckList && v.phase === 'commit') expect(v.enemy.deckList).toBeNull();
            if (v.revealLevel < R.hull) expect([v.enemy.hp, v.enemy.maxHp, v.enemy.startHp], `hull in message ${i}`).toEqual([null, null, null]);
            if (msg.t === 'step' && msg.events.some((ev) => ev.type === 'identified' && ev.side === c.side)) named = true;
          }
          if (!named) expect(text.includes(foe.callsign), `callsign in message ${i} before identification`).toBe(false);
        }
      }
    }
  });

  it('never sends a card the enemy holds while sensors show only their hull class', async () => {
    // Both ships hold still at Long, where sensors show the hull class alone, until side 0 disengages.
    const a = entry(11, 1, 'corvette');
    const b = entry(12, 1, 'monitor');
    const theirsOnly = b.cards.filter((card) => !a.cards.includes(card));
    expect(theirsOnly.length).toBeGreaterThan(0);
    const still: Brain = (view) => (view.side === 0 && view.turn === 3 ? { ...EMPTY_COMMIT, disengage: true } : { ...EMPTY_COMMIT });
    const { fight, clients } = fightOf(a, b, [still, still]);
    const result = await fight.run();
    expect(result.how).toBe('disengage');
    for (const text of clients[0].wire) {
      expect((JSON.parse(text) as { view?: PlayerView }).view?.range ?? 0).toBe(0);
      for (const card of theirsOnly) expect(text.includes(`"${card}"`), card).toBe(false);
      expect(text.includes(b.callsign)).toBe(false);
    }
    // Nobody won by hull, so neither side is sent a deck.
    expect([...clients[0].messages, ...clients[1].messages].some((m) => m.t === 'step' && m.enemyDeck)).toBe(false);
  });

  it('answers a redraw with a second prompt and the new hand, on the same round timer', async () => {
    const a = entry(21, 1);
    const b = entry(22, 1);
    let asked = 0;
    const redrawFirst: Brain = (view) => (view.turn === 1 && asked++ === 0 ? { redraw: true } : view.turn >= 3 ? { ...EMPTY_COMMIT, disengage: true } : { ...EMPTY_COMMIT });
    const { fight, clients } = fightOf(a, b, [redrawFirst, () => ({ ...EMPTY_COMMIT })]);
    // Energy for the redraw: the first round's.
    expect(TUNING.redraw.cost).toBeLessThanOrEqual(TUNING.energyPerTurn);
    await fight.run();
    const [first, second] = prompts(clients[0]);
    expect(second.view.turn).toBe(1);
    expect(second.seq).toBeGreaterThan(first.seq);
    expect(second.view.me.redraw.used).toBe(true);
    expect(second.view.me.handIds.some((id) => first.view.me.handIds.includes(id))).toBe(false);
    expect(second.ms).toBeLessThanOrEqual(first.ms);
    const committed = steps(clients[0]).find((m) => m.step === 'committed')!;
    expect(committed.events.some((ev) => ev.type === 'redraw' && ev.side === 0)).toBe(true);
  });

  describe('on the clock', () => {
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());

    it(`commits nothing for a player who doesn’t answer within ${PVP.turnMs} ms, and plays on`, async () => {
      const a = entry(31, 1);
      const b = entry(32, 1);
      const thrustIn: Brain = () => ({ ...EMPTY_COMMIT, thrust: 1 });
      const { fight, clients } = fightOf(a, b, [thrustIn, () => null]);
      void fight.run();
      await vi.advanceTimersByTimeAsync(0);
      const asked = prompts(clients[1])[0];
      expect(asked.ms).toBe(PVP.turnMs);
      await vi.advanceTimersByTimeAsync(PVP.turnMs - 1);
      expect(clients[1].messages.some((m) => m.t === 'timeUp')).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(clients[1].messages).toContainEqual({ t: 'timeUp', seq: asked.seq });
      const committed = steps(clients[1]).find((m) => m.step === 'committed')!;
      expect(committed.view.me.commit).toEqual(EMPTY_COMMIT);
      // The fight goes on: round 2 asks again, with a full round timer.
      await vi.advanceTimersByTimeAsync(0);
      const again = prompts(clients[1]).at(-1)!;
      expect(again.view.turn).toBe(2);
      expect(again.ms).toBe(PVP.turnMs);
      // A late answer to the first prompt counts for nothing.
      const sent = clients[1].wire.length;
      fight.receive(1, { t: 'answer', seq: asked.seq, answer: { ...EMPTY_COMMIT, thrust: 1 } });
      await vi.advanceTimersByTimeAsync(0);
      expect(clients[1].wire.length).toBe(sent);
    });

    it('lets the AI fly a ship whose player drops, to the end, telling nobody', async () => {
      const a = entry(41, 2);
      const b = entry(42, 2);
      const { fight, clients } = fightOf(a, b, [() => null, () => null]);
      wireCaptain(clients[0], 'rook', 41);
      let done = false;
      void fight.run().then(() => (done = true));
      await vi.advanceTimersByTimeAsync(0);
      expect(prompts(clients[1])).toHaveLength(1);
      const before = clients[1].wire.length;
      fight.drop(1); // with its first prompt open
      for (let i = 0; i < 200 && !done; i++) await vi.advanceTimersByTimeAsync(PVP.stepMs);
      expect(done).toBe(true);
      expect(clients[1].wire.length).toBe(before);
      const last = steps(clients[0]).at(-1)!;
      expect(last.step).toBe('over');
      // Side 1 kept committing, the AI flying it: it fired or moved at some point.
      expect(steps(clients[0]).some((m) => m.events.some((ev) => ev.type === 'revealed' && ev.side === 1 && (ev.played.cards.length > 0 || ev.played.thrust !== 0)))).toBe(true);
      expect(JSON.stringify(clients[0].wire).includes('disconnect')).toBe(false);
    });
  });
});

/** A fake connection: what the lobby sent it, and whether it was closed. */
class FakeConn implements Conn {
  readonly got: ToClient[] = [];
  closed = false;
  events!: ConnEvents;
  send(text: string) {
    this.got.push(JSON.parse(text) as ToClient);
  }
  close() {
    this.closed = true;
  }
  say(msg: object) {
    this.events.message(JSON.stringify(msg));
  }
}

describe('the lobby', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  const lobbyOf = () => new Lobby({ rng: mulberry32(9), think: () => 0 });
  const connect = (lobby: Lobby) => {
    const c = new FakeConn();
    c.events = lobby.connect(c);
    return c;
  };
  const joinAs = (lobby: Lobby, e: PvpEntry) => {
    const c = connect(lobby);
    c.say({ t: 'join', entry: e });
    return c;
  };

  it('matches two players within the window, tells both their side and when the fight starts, then starts it', async () => {
    const lobby = lobbyOf();
    const a = joinAs(lobby, entry(1, 2));
    await vi.advanceTimersByTimeAsync(3000);
    const b = joinAs(lobby, entry(2, 2 + PVP.matchWithin));
    const matched = [a, b].map((c) => c.got.find((m) => m.t === 'matched') as Extract<ToClient, { t: 'matched' }>);
    expect(matched.map((m) => m.side).sort()).toEqual([0, 1]);
    expect(matched.every((m) => m.startIn === PVP.waitMs)).toBe(true);
    expect(a.got[0]).toEqual({ t: 'queued' });
    await vi.advanceTimersByTimeAsync(PVP.waitMs - 1);
    expect(a.got.some((m) => m.t === 'step')).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    for (const c of [a, b]) expect(c.got.find((m) => m.t === 'step')).toMatchObject({ t: 'step', step: 'turnStart' });
    expect(lobby.counts).toEqual({ players: 2, waiting: 0 });
  });

  it('meets the one who has waited longest', async () => {
    const lobby = lobbyOf();
    const first = joinAs(lobby, entry(1, 2));
    await vi.advanceTimersByTimeAsync(100);
    const far = joinAs(lobby, entry(2, 2 + 2 * PVP.matchWithin));
    await vi.advanceTimersByTimeAsync(100);
    const both = joinAs(lobby, entry(3, 2 + PVP.matchWithin));
    expect(first.got.some((m) => m.t === 'matched')).toBe(true);
    expect(both.got.some((m) => m.t === 'matched')).toBe(true);
    expect(far.got.some((m) => m.t === 'matched')).toBe(false);
  });

  it(`tells a player nobody met within ${PVP.waitMs} ms so, and closes; players too far apart meet nobody`, async () => {
    const lobby = lobbyOf();
    const a = joinAs(lobby, entry(1, 1));
    const b = joinAs(lobby, entry(2, 2 + PVP.matchWithin));
    await vi.advanceTimersByTimeAsync(PVP.waitMs - 1);
    expect(a.closed).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    for (const c of [a, b]) {
      expect(c.got).toEqual([{ t: 'queued' }, { t: 'noMatch' }]);
      expect(c.closed).toBe(true);
    }
    expect(lobby.counts).toEqual({ players: 0, waiting: 0 });
  });

  it('refuses a bad entry, a connection that never joins, and one past the limit', async () => {
    const lobby = lobbyOf();
    const bad = connect(lobby);
    bad.say({ t: 'join', entry: { ...entry(1), callsign: 'Free Text' } });
    expect(bad.got).toEqual([{ t: 'refused', error: 'callsign' }]);
    expect(bad.closed).toBe(true);
    const silent = connect(lobby);
    await vi.advanceTimersByTimeAsync(PVP.server.joinMs);
    expect(silent.got).toEqual([{ t: 'refused', error: 'join' }]);
    expect(silent.closed).toBe(true);
    const saved = PVP.server.maxPlayers;
    PVP.server.maxPlayers = 1;
    try {
      connect(lobby);
      const extra = connect(lobby);
      expect(extra.got).toEqual([{ t: 'refused', error: 'full' }]);
    } finally {
      PVP.server.maxPlayers = saved;
    }
  });

  it('drops a queued player whose connection closes, so nobody is matched with them', async () => {
    const lobby = lobbyOf();
    const gone = joinAs(lobby, entry(1, 2));
    gone.events.closed();
    expect(lobby.counts).toEqual({ players: 0, waiting: 0 });
    const next = joinAs(lobby, entry(2, 2));
    expect(next.got).toEqual([{ t: 'queued' }]);
    expect(gone.got).toEqual([{ t: 'queued' }]);
  });

  it('hands a matched player’s ship to the AI when their connection closes, and the other plays to the end', async () => {
    const lobby = lobbyOf();
    const a = joinAs(lobby, entry(1, 2));
    const b = joinAs(lobby, entry(2, 2));
    b.events.closed();
    // a plays: it acks every step and commits nothing but Thrust in, until the fight ends.
    const played = new Set<number>();
    for (let i = 0; i < 400 && !a.closed; i++) {
      for (const m of a.got) {
        if ((m.t === 'step' || m.t === 'prompt') && !played.has(m.seq)) {
          played.add(m.seq);
          a.say(m.t === 'step' ? { t: 'ready', seq: m.seq } : { t: 'answer', seq: m.seq, answer: { ...EMPTY_COMMIT, thrust: 1 } });
        }
      }
      await vi.advanceTimersByTimeAsync(1000);
    }
    expect(a.closed).toBe(true);
    expect(a.got.filter((m) => m.t === 'step').at(-1)).toMatchObject({ step: 'over' });
    expect(lobby.counts).toEqual({ players: 0, waiting: 0 });
  });
});
