/**
 * The client's side of the ghost server: it shrugs off a server that is down, slow or talking nonsense,
 * and the flow fetches and sends builds when it should. A fake fetch keeps every test off the network.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GHOSTS, type CardId } from '../src/data/tuning';
import { afterFight, titleScreen, type FightEnd } from '../src/client/flow';
import { GhostClient, type Fetcher } from '../src/client/ghosts';
import type { JumpData } from '../src/client/JumpScene';
import type { TitleData } from '../src/client/TitleScene';
import { callsigns, isCallsign, type GhostBuild } from '../src/rules/ghost';
import { NOTHING_BANKED, applyResult, newRun, nextEncounter } from '../src/rules/run';

/** What the game's client sends, through the fake fetch below. */
const net = vi.hoisted(() => ({ calls: [] as { url: string; method: string; body?: string }[] }));

vi.mock('../src/client/ghosts', async (real) => {
  const mod = await real<typeof import('../src/client/ghosts')>();
  const fetcher: Fetcher = async (url, init) => {
    net.calls.push({ url, method: init.method, body: init.body });
    return { ok: true, json: async () => ({ ghosts: [] }) };
  };
  return { ...mod, ghosts: new mod.GhostClient('http://ghosts.test/', fetcher) };
});

/** The browser's localStorage, in memory: the callsign is saved there. */
beforeEach(() => {
  const store = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  };
  net.calls.length = 0;
});

function build(seed: number, reached = 4): GhostBuild {
  const run = newRun(NOTHING_BANKED, seed);
  return { callsign: callsigns()[seed % callsigns().length], hullClass: run.build.hullClass, cards: run.build.cards, reached };
}

const answer = (body: unknown, ok = true) => Promise.resolve({ ok, json: async () => body });

describe('a dead server', () => {
  afterEach(() => void vi.useRealTimers());

  it('with no address, the client is off and never calls out', async () => {
    const fetcher = vi.fn<Fetcher>();
    const client = new GhostClient(undefined, fetcher);
    expect(client.on).toBe(false);
    await client.prefetch(3);
    await client.upload(build(1));
    expect(fetcher).not.toHaveBeenCalled();
    expect(client.offer()).toBeNull();
  });

  it('a server that refuses the connection: nothing thrown, nothing at hand, and what was at hand stays', async () => {
    let up = true;
    const client = new GhostClient('http://ghosts.test', () => (up ? answer({ ghosts: [build(1)] }) : Promise.reject(new TypeError('Failed to fetch'))));
    await client.prefetch(3);
    expect(client.count).toBe(1);
    up = false;
    await expect(client.prefetch(4)).resolves.toBeUndefined();
    await expect(client.upload(build(2))).resolves.toBeUndefined();
    expect(client.offer()).toEqual(build(1));
  });

  it('a server that never answers, and ignores the abort, is given up on after GHOSTS.timeoutMs', async () => {
    vi.useFakeTimers();
    let aborted = false;
    const client = new GhostClient('http://ghosts.test', (_url, init) => {
      init.signal.addEventListener('abort', () => (aborted = true));
      return new Promise(() => {}); // never settles
    });
    let done = false;
    void client.prefetch(3).then(() => (done = true));
    void client.upload(build(1));
    await vi.advanceTimersByTimeAsync(GHOSTS.timeoutMs - 1);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toBe(true);
    expect(aborted).toBe(true);
    expect(client.offer()).toBeNull();
  });

  it('an answer that is an error, not JSON, or builds the rules refuse: only the builds that fit are kept', async () => {
    const good = build(3);
    const replies = [
      answer({ ghosts: [build(1)] }, false),
      Promise.resolve({ ok: true, json: () => Promise.reject(new SyntaxError('Unexpected token <')) }),
      answer('ghosts'),
      answer({ ghosts: 'many' }),
      answer({ ghosts: [good, { ...build(4), callsign: '<script>' }, { ...build(5), cards: ['nuke'] }, null, 7] }),
    ];
    const client = new GhostClient('http://ghosts.test', () => replies.shift()!);
    for (let i = 0; i < 4; i++) await client.prefetch(3);
    expect(client.count).toBe(0);
    await client.prefetch(3);
    expect(client.count).toBe(1);
    expect(client.offer()).toEqual(good);
  });
});

describe('the builds at hand', () => {
  it('asks for builds near an encounter, and a build met is not offered again, even if a later fetch brings it', async () => {
    const urls: string[] = [];
    const client = new GhostClient('http://ghosts.test/', (url) => {
      urls.push(url);
      return answer({ ghosts: [build(1), build(2)] });
    });
    await client.prefetch(5);
    expect(urls).toEqual(['http://ghosts.test/ghosts?near=5']);
    client.met(build(1));
    expect(client.offer()).toEqual(build(2));
    await client.prefetch(6);
    expect(client.count).toBe(1);
    expect(client.offer()).toEqual(build(2));
  });
});

describe('the flow, with a ghost server', () => {
  const end = (): FightEnd => ({ enemy: { hullClass: null, pilot: null }, lastHit: null, mutual: false });
  const gets = () => net.calls.filter((c) => c.method === 'GET').map((c) => c.url);
  const posts = () => net.calls.filter((c) => c.method === 'POST').map((c) => JSON.parse(c.body!) as GhostBuild);

  it('the title shows your callsign, saved, rolls another on C, and fetches builds for the first encounter that may meet one', () => {
    const title = titleScreen().data as TitleData;
    expect(title.callsign).toBeDefined();
    const first = title.callsign!.name;
    expect(isCallsign(first)).toBe(true);
    expect((titleScreen().data as TitleData).callsign!.name).toBe(first); // saved
    const rolled = title.callsign!.onReroll();
    expect(rolled).not.toBe(first);
    expect((titleScreen().data as TitleData).callsign!.name).toBe(rolled);
    expect(gets()[0]).toBe(`http://ghosts.test/ghosts?near=${GHOSTS.from}`);
  });

  it('a fight survived fetches builds for the next encounter, and extracting sends the run’s build, loot and all, under your callsign', () => {
    const { run, encounter: e } = nextEncounter({ ...newRun({ best: 0, stash: 'railgun' }, 4), encounter: GHOSTS.from });
    e.result = { winner: 0, how: 'disengage', destroyed: [false, false], toll: [0, 1] };
    const after = applyResult(run, e);
    const jump = afterFight(after.run, after.outcome, end()).data as JumpData;
    expect(gets()).toEqual([`http://ghosts.test/ghosts?near=${GHOSTS.from + 2}`]);
    expect(posts()).toEqual([]);
    jump.onExtract('railgun' as CardId);
    const callsign = (titleScreen().data as TitleData).callsign!.name;
    expect(posts()).toEqual([{ callsign, hullClass: run.build.hullClass, cards: run.build.cards, reached: GHOSTS.from + 1 }]);
  });

  it('being destroyed sends the run’s build too', () => {
    const { run, encounter: e } = nextEncounter({ ...newRun(NOTHING_BANKED, 5), encounter: GHOSTS.uploadFrom - 1 });
    e.ships[0].hp = 0;
    e.result = { winner: 1, how: 'hull', destroyed: [true, false], toll: [0, 0] };
    const after = applyResult(run, e);
    expect(afterFight(after.run, after.outcome, end()).key).toBe('destroyed');
    expect(posts()).toMatchObject([{ hullClass: run.build.hullClass, cards: run.build.cards, reached: GHOSTS.uploadFrom }]);
    expect(gets()).toEqual([`http://ghosts.test/ghosts?near=${GHOSTS.from}`]);
  });

  it(`a run that ends before encounter ${GHOSTS.uploadFrom} sends nothing: its deck is the one it started with, near enough`, () => {
    const { run, encounter: e } = nextEncounter({ ...newRun(NOTHING_BANKED, 6), encounter: GHOSTS.uploadFrom - 2 });
    e.ships[0].hp = 0;
    e.result = { winner: 1, how: 'hull', destroyed: [true, false], toll: [0, 0] };
    const after = applyResult(run, e);
    expect(after.run.encounter).toBe(GHOSTS.uploadFrom - 1);
    expect(afterFight(after.run, after.outcome, end()).key).toBe('destroyed');
    expect(posts()).toEqual([]);
  });

  it('a callsign you type is kept, its spaces tidied, and sent with your build; one checkCallsign refuses leaves yours as it was', () => {
    const title = titleScreen().data as TitleData;
    expect(title.callsign!.onRename('  Iron   Duck 9 ')).toBe('Iron Duck 9');
    expect((titleScreen().data as TitleData).callsign!.name).toBe('Iron Duck 9');
    expect(title.callsign!.onRename('Iron-Duck')).toBe('Iron Duck 9');
    expect((titleScreen().data as TitleData).callsign!.name).toBe('Iron Duck 9');
    const { run, encounter: e } = nextEncounter({ ...newRun(NOTHING_BANKED, 7), encounter: GHOSTS.uploadFrom });
    e.ships[0].hp = 0;
    e.result = { winner: 1, how: 'hull', destroyed: [true, false], toll: [0, 0] };
    const after = applyResult(run, e);
    afterFight(after.run, after.outcome, end());
    expect(posts()).toMatchObject([{ callsign: 'Iron Duck 9' }]);
  });
});
