/**
 * The client's side of live PvP (slice 24; src/client/pvp.ts): the queue settles with how it ended
 * and never rejects (offline, none or match), a matched fight hands over the server's messages in
 * order, the jump's length varies the same way however the queue ends, and a client queues against
 * the real server over Node's WebSocket, the one browsers share.
 */
import { createServer, type Server } from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PVP } from '../src/data/tuning';
import { PvpClient, jumpTail, webSocket, type Connect, type LinkEvents, type QueueAnswer } from '../src/client/pvp';
import { callsigns } from '../src/rules/ghost';
import { entryFor, lostEnd, remoteEnd, type PvpEntry, type ToClient } from '../src/rules/pvp';
import { mulberry32 } from '../src/rules/rng';
import { applyEnd, newRun, startLive } from '../src/rules/run';
import type { PlayerView } from '../src/rules/types';
import { Lobby } from '../src/server/lobby';
import { attachPvp } from '../src/server/pvpSocket';

const entry = (seed: number, encounter = 1): PvpEntry => {
  const run = newRun({ best: 0, stash: null }, seed);
  return entryFor({ ...run, encounter: encounter - 1 }, callsigns()[seed % callsigns().length]);
};

/** A server the test speaks for: what the client sent, and the way to answer it. */
function fake() {
  const sent: unknown[] = [];
  const urls: string[] = [];
  let on: LinkEvents | null = null;
  let closed = false;
  const connect: Connect = (url, events) => {
    urls.push(url);
    on = events;
    return { send: (text) => sent.push(JSON.parse(text)), close: () => (closed = true) };
  };
  return {
    connect,
    sent,
    urls,
    open: () => on!.open(),
    say: (msg: ToClient) => on!.message(JSON.stringify(msg)),
    drop: () => on!.closed(),
    get closed() {
      return closed;
    },
  };
}

describe('the queue', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('with no server, answers offline at once and calls nobody', async () => {
    const f = fake();
    const client = new PvpClient(undefined, f.connect);
    expect(client.on).toBe(false);
    await expect(client.queue(entry(1))).resolves.toEqual({ kind: 'offline' });
    expect(f.urls).toEqual([]);
  });

  it("calls the ghost server's address at /pvp, its scheme a WebSocket's, and joins with the entry", () => {
    for (const [base, url] of [
      ['http://localhost:8787', 'ws://localhost:8787/pvp'],
      ['https://ghosts.example/', 'wss://ghosts.example/pvp'],
    ]) {
      const f = fake();
      void new PvpClient(base, f.connect).queue(entry(1));
      f.open();
      expect(f.urls).toEqual([url]);
      expect(f.sent).toEqual([{ t: 'join', entry: entry(1) }]);
    }
  });

  it('answers offline when the connection fails, closes before the queue takes it, the server refuses, or nothing comes in time', async () => {
    const throws = new PvpClient('http://x.test', () => {
      throw new Error('mixed content');
    });
    await expect(throws.queue(entry(1))).resolves.toEqual({ kind: 'offline' });

    const cases: ((f: ReturnType<typeof fake>) => void)[] = [
      (f) => f.drop(),
      (f) => {
        f.say({ t: 'queued' });
        f.drop(); // dropped before a match: today's game
      },
      (f) => f.say({ t: 'refused', error: 'full' }),
      () => vi.advanceTimersByTime(PVP.connectMs),
    ];
    for (const act of cases) {
      const f = fake();
      const answer = new PvpClient('http://x.test', f.connect).queue(entry(1));
      f.open();
      act(f);
      await expect(answer).resolves.toEqual({ kind: 'offline' });
    }
  });

  it('answers none when nobody came, or when the server never says, once the wait has run its length; and closes', async () => {
    const f = fake();
    const told = new PvpClient('http://x.test', f.connect).queue(entry(1));
    f.open();
    f.say({ t: 'queued' });
    vi.advanceTimersByTime(PVP.connectMs + 1); // queued in time: no longer offline
    f.say({ t: 'noMatch' });
    await expect(told).resolves.toEqual({ kind: 'none' });
    expect(f.closed).toBe(true);

    const g = fake();
    let answer: QueueAnswer | null = null;
    void new PvpClient('http://x.test', g.connect).queue(entry(1)).then((a) => (answer = a));
    g.open();
    g.say({ t: 'queued' });
    vi.advanceTimersByTime(PVP.waitMs);
    await Promise.resolve();
    expect(answer).toBeNull();
    vi.advanceTimersByTime(PVP.connectMs);
    await Promise.resolve();
    expect(answer).toEqual({ kind: 'none' });
    expect(g.closed).toBe(true);
  });

  it('answers a match with your side and the start, and the fight hands over the server’s messages in order until the connection closes', async () => {
    const f = fake();
    const answer = new PvpClient('http://x.test', f.connect).queue(entry(1));
    f.open();
    f.say({ t: 'queued' });
    f.say({ t: 'matched', side: 1, startIn: PVP.waitMs });
    const a = await answer;
    expect(a).toMatchObject({ kind: 'match', startIn: PVP.waitMs });
    if (a.kind !== 'match') return;
    expect(a.fight.side).toBe(1);
    expect(f.closed).toBe(false);
    const view = { side: 1 } as PlayerView;
    f.say({ t: 'step', seq: 0, step: 'turnStart', view, events: [] });
    f.say({ t: 'prompt', seq: 1, view, ms: PVP.turnMs });
    expect(await a.fight.next()).toMatchObject({ t: 'step', seq: 0 });
    expect(await a.fight.next()).toMatchObject({ t: 'prompt', seq: 1 });
    const waiting = a.fight.next();
    f.say({ t: 'timeUp', seq: 1 });
    expect(await waiting).toEqual({ t: 'timeUp', seq: 1 });
    a.fight.ready(0);
    a.fight.answer(1, { redraw: true });
    expect(f.sent.slice(1)).toEqual([
      { t: 'ready', seq: 0 },
      { t: 'answer', seq: 1, answer: { redraw: true } },
    ]);
    f.say({ t: 'step', seq: 2, step: 'committed', view, events: [] });
    f.drop();
    expect(await a.fight.next()).toMatchObject({ t: 'step', seq: 2 });
    expect(await a.fight.next()).toBeNull();
  });
});

describe('whether the server is up', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('a check opens a connection and closes it as soon as it opens: the server is up', () => {
    const f = fake();
    const client = new PvpClient('http://x.test', f.connect);
    expect(client.up).toBeNull();
    client.check();
    client.check(); // one at a time
    expect(f.urls).toEqual(['ws://x.test/pvp']);
    f.open();
    expect(client.up).toBe(true);
    expect(f.closed).toBe(true);
    expect(f.sent).toEqual([]); // it never joins
  });

  it('a check that fails, closes, or hears nothing in time finds it down', () => {
    const refused = fake();
    const a = new PvpClient('http://x.test', refused.connect);
    a.check();
    refused.drop();
    expect(a.up).toBe(false);
    const silent = fake();
    const b = new PvpClient('http://x.test', silent.connect);
    b.check();
    vi.advanceTimersByTime(PVP.connectMs);
    expect(b.up).toBe(false);
    expect(silent.closed).toBe(true);
    const c = new PvpClient('http://x.test', () => {
      throw new Error('mixed content');
    });
    c.check();
    expect(c.up).toBe(false);
  });

  it('joining the queue tells it too: up once the connection opens, down if it never did', async () => {
    const f = fake();
    const client = new PvpClient('http://x.test', f.connect);
    const answer = client.queue(entry(1));
    f.drop();
    await answer;
    expect(client.up).toBe(false);
    const g = fake();
    const again = new PvpClient('http://x.test', g.connect);
    const settled = again.queue(entry(1));
    g.open();
    expect(again.up).toBe(true);
    g.say({ t: 'refused', error: 'full' });
    await settled;
    expect(again.up).toBe(true); // a full server is up: the next jump tries again
  });

  it('with no server, a check calls nobody', () => {
    const f = fake();
    const client = new PvpClient(undefined, f.connect);
    client.check();
    expect(f.urls).toEqual([]);
    expect(client.up).toBeNull();
  });
});

describe('the jump’s length', () => {
  it('a match drops out when its fight starts; offline, at once', () => {
    const fight = {} as never;
    expect(jumpTail({ kind: 'match', fight, startIn: PVP.waitMs })).toBe(PVP.waitMs);
    expect(jumpTail({ kind: 'offline' })).toBe(0);
  });

  it('a jump nobody met ends on time with chance PVP.onTime, else up to PVP.waitMs later, as a match’s can', () => {
    const rng = mulberry32(5);
    const tails = Array.from({ length: 4000 }, () => jumpTail({ kind: 'none' }, rng));
    const onTime = tails.filter((t) => t === 0).length / tails.length;
    expect(onTime).toBeGreaterThan(PVP.onTime - 0.03);
    expect(onTime).toBeLessThan(PVP.onTime + 0.03);
    expect(Math.max(...tails)).toBeLessThanOrEqual(PVP.waitMs);
    expect(Math.max(...tails)).toBeGreaterThan(PVP.waitMs * 0.95);
  });
});

describe('the end of a fight the client doesn’t run', () => {
  const run = startLive(newRun({ best: 0, stash: null }, 4));
  const view = (over: Partial<PlayerView>): PlayerView => ({ side: 1, ...over }) as PlayerView;

  it('starts the run’s next encounter with no contact rolled, its stream and ghost kept', () => {
    const before = newRun({ best: 0, stash: null }, 4);
    expect(run).toEqual({ ...before, status: 'fighting', encounter: 1, loot: null });
  });

  it('a kill takes the enemy’s deck from the last step, for the loot pick', () => {
    const v = view({ me: { hp: run.hp - 5 } as PlayerView['me'], result: { winner: 1, how: 'hull', destroyed: [true, false], toll: [0, 0] } });
    const end = remoteEnd(v, ['laser', 'railgun', 'web']);
    const { run: after, outcome } = applyEnd(run, end, 1);
    expect(outcome).toMatchObject({ kind: 'kill', hullLost: 5 });
    expect(after.streak).toBe(1);
    expect(after.loot?.every((c) => ['laser', 'railgun', 'web'].includes(c))).toBe(true);
  });

  it('a lost connection ends it as a free disengage at the hull last seen: no win, no loss', () => {
    const v = view({ me: { hp: run.hp - 3 } as PlayerView['me'], result: null });
    const { run: after, outcome } = applyEnd(run, lostEnd(v), 1);
    expect(outcome).toEqual({ kind: 'youRan', hullLost: 3, paid: 0, lost: 0 });
    expect(after).toMatchObject({ status: 'jump', hp: run.hp - 3, streak: run.streak, haul: run.haul, loot: null });
  });
});

describe('the queue against the real server', () => {
  let server: Server;
  let base = '';
  const saved = PVP.waitMs;

  beforeEach(async () => {
    PVP.waitMs = 300;
    server = createServer((_req, res) => {
      res.writeHead(404, {});
      res.end();
    });
    attachPvp(server, new Lobby({ rng: mulberry32(3), think: () => 0 }), []);
    await new Promise<void>((done) => server.listen(0, done));
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  });

  afterEach(async () => {
    PVP.waitMs = saved;
    server.closeAllConnections();
    await new Promise<void>((done) => server.close(() => done()));
  });

  it('matches two clients within reach, one on each side; a lone one hears nobody came; no server at the address is offline', async () => {
    const [a, b] = await Promise.all([new PvpClient(base, webSocket).queue(entry(1, 2)), new PvpClient(base, webSocket).queue(entry(2, 4))]);
    expect([a.kind, b.kind]).toEqual(['match', 'match']);
    if (a.kind === 'match' && b.kind === 'match') {
      expect([a.fight.side, b.fight.side].sort()).toEqual([0, 1]);
      expect(a.startIn).toBe(PVP.waitMs);
      a.fight.leave();
      b.fight.leave();
    }
    expect(await new PvpClient(base, webSocket).queue(entry(3, 1))).toEqual({ kind: 'none' });
    expect(await new PvpClient('http://127.0.0.1:9', webSocket).queue(entry(3, 1))).toEqual({ kind: 'offline' });
  }, 20000);
});
