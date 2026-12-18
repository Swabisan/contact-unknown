/**
 * The ghost server (slice 14; src/server/ghostServer.ts), by calling its handler: no network. Its
 * checks, its cap with the oldest going first, handing out builds near an encounter, which pages
 * may call it, and its store's file.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GHOSTS, HULLS, type HullClassId } from '../src/data/tuning';
import { callsigns, checkGhost, type GhostBuild } from '../src/rules/ghost';
import { mulberry32 } from '../src/rules/rng';
import { newRun } from '../src/rules/run';
import { addGhost, handle, loadStore, nearest, saveStore, type GhostRequest, type GhostStore } from '../src/server/ghostServer';
import { seedGhosts } from '../src/server/seeds';

const ITCH = 'https://html-classic.itch.zone';
const options = { origins: ['https://example.com'], rng: mulberry32(1) };

/** A real run's build, reaching `reached`. */
function build(seed: number, reached = 3): GhostBuild {
  const run = newRun({ best: 0, stash: null }, seed);
  return { callsign: callsigns()[seed % callsigns().length], hullClass: run.build.hullClass, cards: run.build.cards, reached };
}

const empty = (): GhostStore => ({ ghosts: [] });
const call = (req: Partial<GhostRequest>, store: GhostStore = empty()) => handle({ method: 'GET', url: '/ghosts', body: '', ...req }, store, options);
const post = (body: unknown, store?: GhostStore, origin?: string) => call({ method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), origin }, store);
const json = (r: { response: { body: string } }) => JSON.parse(r.response.body) as Record<string, unknown>;

describe('storing a build', () => {
  it('stores a build that fits the rules as the newest, keeping only its four fields', () => {
    const before: GhostStore = { ghosts: [build(1)] };
    const out = post({ ...build(2), ip: '10.1.2.3', userAgent: 'x' }, before, ITCH);
    expect(out.response.status).toBe(201);
    expect(out.store?.ghosts).toEqual([build(1), build(2)]);
    expect(Object.keys(out.store!.ghosts[1]).sort()).toEqual(['callsign', 'cards', 'hullClass', 'reached']);
    expect(before.ghosts).toHaveLength(1); // a new store, the old one as it was
  });

  it('refuses anything else, saying why in a code, and stores nothing', () => {
    const g = build(3);
    const cases: [string | object, number, string][] = [
      ['{"callsign":', 400, 'notJson'],
      [[g], 400, 'notAnObject'],
      [{ ...g, callsign: 'Free Text Here' }, 400, 'callsign'],
      [{ ...g, hullClass: 'dreadnought' }, 400, 'hullClass'],
      [{ ...g, cards: [...g.cards, 'deathRay'] }, 400, 'unknownCard'],
      [{ ...g, cards: g.cards.filter((c) => c !== HULLS[g.hullClass].core[0]) }, 400, 'core'],
      [{ ...g, cards: [...g.cards, ...Array(GHOSTS.server.maxCards).fill('laser')] }, 400, 'deckSize'],
      [{ ...g, reached: -1 }, 400, 'reached'],
      [JSON.stringify(g) + ' '.repeat(GHOSTS.server.maxBody), 413, 'tooBig'],
    ];
    for (const [body, status, error] of cases) {
      const out = post(body);
      expect(out.response.status, error).toBe(status);
      expect(json(out), error).toEqual({ error });
      expect(out.store, error).toBeNull();
    }
    // The shell stopped reading a body past the limit.
    expect(call({ method: 'POST', body: '', tooBig: true }).response.status).toBe(413);
  });

  it('counts the body in bytes', () => {
    const g = build(4);
    const pad = GHOSTS.server.maxBody - JSON.stringify(g).length; // ASCII up to the limit fits
    expect(post(JSON.stringify(g) + ' '.repeat(pad)).response.status).toBe(201);
    expect(post(JSON.stringify(g) + ' '.repeat(pad - 1) + 'é').response.status).toBe(413); // 'é' is two bytes
  });
});

describe('the cap', () => {
  const saved = GHOSTS.server.cap;
  beforeEach(() => void (GHOSTS.server.cap = 3));
  afterEach(() => void (GHOSTS.server.cap = saved));

  it('keeps the newest GHOSTS.server.cap builds: the oldest goes first', () => {
    let store = empty();
    for (let seed = 1; seed <= 5; seed++) store = post(build(seed), store).store!;
    expect(store.ghosts).toEqual([build(3), build(4), build(5)]);
    expect(addGhost(store, build(6)).ghosts).toEqual([build(4), build(5), build(6)]);
  });

  it('and a saved file longer than that loads as its newest builds', () => {
    const long = { ghosts: [1, 2, 3, 4, 5].map((s) => build(s)) };
    expect(loadStore(saveStore(long)).ghosts).toEqual([build(3), build(4), build(5)]);
  });
});

describe('handing out builds', () => {
  const store: GhostStore = { ghosts: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => build(n, n)) };

  it('hands out GHOSTS.server.handOut builds, those whose run reached nearest the encounter asked about first', () => {
    const out = call({ url: '/ghosts?near=6' }, store);
    expect(out.response.status).toBe(200);
    expect(out.store).toBeNull();
    const reached = (json(out).ghosts as GhostBuild[]).map((g) => g.reached);
    expect(reached).toHaveLength(GHOSTS.server.handOut);
    expect(reached[0]).toBe(6);
    const away = reached.map((r) => Math.abs(r - 6));
    expect(away).toEqual([...away].sort((a, b) => a - b));
  });

  it('orders ties at random', () => {
    const firsts = new Set<number>();
    for (let seed = 1; seed <= 40; seed++) firsts.add(nearest(store, 5.5, mulberry32(seed))[0].reached);
    expect([...firsts].sort()).toEqual([5, 6]);
  });

  it('takes any near, and none', () => {
    expect((json(call({ url: '/ghosts' }, store)).ghosts as GhostBuild[])[0].reached).toBe(1);
    expect((json(call({ url: '/ghosts?near=junk' }, store)).ghosts as GhostBuild[])[0].reached).toBe(1);
    expect((json(call({ url: '/ghosts?near=99999' }, store)).ghosts as GhostBuild[])[0].reached).toBe(10);
    expect(json(call({ url: '/ghosts?near=3' })).ghosts).toEqual([]);
  });
});

describe('who may call', () => {
  const allowed = [ITCH, 'https://html.itch.zone', 'https://itch.zone', 'http://localhost:5187', 'http://localhost:5173', 'http://127.0.0.1:4173', 'https://example.com'];
  const refused = ['https://evil.example', 'https://itch.zone.evil.example', 'http://html.itch.zone', 'https://localhost:5173', 'null'];

  it('the itch.io embed, local ports and the origins the server was given; a browser on any other page is refused', () => {
    for (const origin of allowed) {
      const out = call({ origin });
      expect(out.response.status, origin).toBe(200);
      expect(out.response.headers['Access-Control-Allow-Origin'], origin).toBe(origin);
    }
    for (const origin of refused) {
      const out = post(build(1), undefined, origin);
      expect(out.response.status, origin).toBe(403);
      expect(out.response.headers['Access-Control-Allow-Origin'], origin).toBeUndefined();
      expect(out.store, origin).toBeNull();
    }
    // A script sends no Origin: it isn't a page, and CORS doesn't apply.
    expect(call({}).response.headers['Access-Control-Allow-Origin']).toBeUndefined();
    expect(call({}).response.status).toBe(200);
  });

  it('answers a browser’s preflight for a JSON post', () => {
    const out = call({ method: 'OPTIONS', origin: ITCH });
    expect(out.response.status).toBe(204);
    expect(out.response.headers).toMatchObject({
      'Access-Control-Allow-Origin': ITCH,
      'Access-Control-Allow-Methods': expect.stringContaining('POST'),
      'Access-Control-Allow-Headers': 'Content-Type',
    });
  });

  it('serves nothing but /ghosts, and only GET and POST there', () => {
    expect(call({ url: '/' }).response.status).toBe(404);
    expect(call({ url: '/ghosts/1' }).response.status).toBe(404);
    expect(call({ method: 'DELETE' }).response.status).toBe(405);
    expect(call({ method: 'PUT', body: JSON.stringify(build(1)) }).store).toBeNull();
  });

  it('answers a request target it cannot parse, and keeps serving', () => {
    for (const url of ['http://[', '//[::1', 'http://ghosts:99999/ghosts']) expect(call({ url }).response.status, url).toBe(404);
  });
});

describe('the store', () => {
  it('starts from the hand-made seed builds, every one fitting the rules, of every hull class', () => {
    const store = loadStore(null);
    expect(store.ghosts).toHaveLength(seedGhosts().length);
    for (const g of seedGhosts()) expect(checkGhost(g), g.hullClass).toEqual({ ghost: g });
    expect(new Set(store.ghosts.map((g) => g.hullClass))).toEqual(new Set(Object.keys(HULLS) as HullClassId[]));
  });

  it('saves as JSON and loads back the same, dropping builds the rules no longer allow', () => {
    const store: GhostStore = { ghosts: [build(1), build(2)] };
    expect(loadStore(saveStore(store))).toEqual(store);
    const stale = JSON.stringify({ ghosts: [build(1), { ...build(2), cards: ['retiredCard'] }, { ...build(3), callsign: 'Old Words' }] });
    expect(loadStore(stale).ghosts).toEqual([build(1)]);
  });

  it("won't start over a file it can't read", () => {
    expect(() => loadStore('not json')).toThrow();
    expect(() => loadStore('[1, 2]')).toThrow('not a ghost store');
  });
});
