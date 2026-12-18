/**
 * The ghost server's work (slice 14; SPEC, Multiplayer), as plain functions with no Node in them,
 * so tests call the handler directly; server.ts is the Node shell around it. It stores the build of
 * each run that ends and hands a few back. It is no referee: the fights run in the browser.
 *
 * Two endpoints, at /ghosts:
 * - POST: store one build (GhostBuild in src/rules/ghost.ts: callsign, hull class, cards, the
 *   encounter its run reached), as JSON. checkGhost refuses anything that doesn't fit tuning.ts
 *   or the callsign word lists, and the body may be at most GHOSTS.server.maxBody bytes.
 * - GET ?near=N: GHOSTS.server.handOut stored builds, those whose run reached nearest encounter N
 *   first, ties in random order.
 *
 * The store keeps at most GHOSTS.server.cap builds, the oldest going first, and starts from the
 * hand-made builds in seeds.ts. It keeps nothing about who sent a build: the request's address and
 * headers never reach this file, and a build keeps only its four fields.
 *
 * Browsers may call it from the itch.io embed (https://*.itch.zone), from any local port, and from
 * the origins the server is started with; a call from any other page is refused.
 */
import { GHOSTS } from '../data/tuning';
import { asGhost, checkGhost, type GhostBuild } from '../rules/ghost';
import { shuffle, type Rng } from '../rules/rng';
import { seedGhosts } from './seeds';

/** Every build the server keeps, oldest first. Plain data: saveStore writes it as JSON. */
export interface GhostStore {
  ghosts: GhostBuild[];
}

/** A request as the handler sees it: no address and no headers but the origin. */
export interface GhostRequest {
  method: string;
  /** The path and query: /ghosts?near=3. */
  url: string;
  /** The Origin header: the page a browser calls from, if any. */
  origin?: string;
  body: string;
  /** The body ran past GHOSTS.server.maxBody, and the server stopped reading it. */
  tooBig?: boolean;
}

export interface GhostResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
}

export interface ServerOptions {
  /** Origins allowed besides the itch.io embed and local ports, exactly as a browser sends them. */
  origins: readonly string[];
  /** Orders the builds tied for nearest. */
  rng: Rng;
}

/** Pages a browser may call from with no setting: the itch.io embed, and any local port. */
const ALLOWED = [/^https:\/\/([a-z0-9-]+\.)*itch\.zone$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];

export function originAllowed(origin: string, extra: readonly string[]): boolean {
  return extra.includes(origin) || ALLOWED.some((re) => re.test(origin));
}

/**
 * The store saved in `text`, or the seed builds when there is none yet (null). Every build goes
 * through checkGhost again, so builds that tuning.ts or the word lists no longer allow are dropped.
 * Throws if the text isn't a saved store: the server won't start over a file it can't read.
 */
export function loadStore(text: string | null): GhostStore {
  if (text === null) return { ghosts: seedGhosts().map(asGhost).filter((g): g is GhostBuild => g !== null) };
  const raw: unknown = JSON.parse(text);
  const list = raw && typeof raw === 'object' ? (raw as { ghosts?: unknown }).ghosts : null;
  if (!Array.isArray(list)) throw new Error('not a ghost store: expected { "ghosts": [...] }');
  return { ghosts: list.map(asGhost).filter((g): g is GhostBuild => g !== null).slice(-GHOSTS.server.cap) };
}

export const saveStore = (store: GhostStore) => JSON.stringify(store);

/** The store with `ghost` added as the newest, the oldest going past GHOSTS.server.cap. */
export function addGhost(store: GhostStore, ghost: GhostBuild): GhostStore {
  return { ghosts: [...store.ghosts, ghost].slice(-GHOSTS.server.cap) };
}

/** GHOSTS.server.handOut builds, those whose run reached nearest encounter `near` first, ties in random order. */
export function nearest(store: GhostStore, near: number, rng: Rng): GhostBuild[] {
  const away = (g: GhostBuild) => Math.abs(g.reached - near);
  return shuffle([...store.ghosts], rng)
    .sort((a, b) => away(a) - away(b))
    .slice(0, GHOSTS.server.handOut);
}

const bytes = (s: string) => new TextEncoder().encode(s).length;

/**
 * Answer one request. `store` comes back changed (a new object) only when a build was stored; the
 * caller saves it then. Error answers carry a code, not a sentence: no player reads them.
 */
export function handle(req: GhostRequest, store: GhostStore, options: ServerOptions): { response: GhostResponse; store: GhostStore | null } {
  const allowed = req.origin !== undefined && originAllowed(req.origin, options.origins);
  const headers: Record<string, string> = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Vary: 'Origin' };
  if (allowed) headers['Access-Control-Allow-Origin'] = req.origin!;
  const answer = (status: number, body: object | null, more: Record<string, string> = {}, changed: GhostStore | null = null) => ({
    response: { status, headers: { ...headers, ...more }, body: body === null ? '' : JSON.stringify(body) },
    store: changed,
  });

  // A page the server doesn't know: a browser sends Origin, and a script that sends none isn't a page.
  if (req.origin !== undefined && !allowed) return answer(403, { error: 'origin' });
  const url = URL.canParse(req.url, 'http://ghosts.invalid') ? new URL(req.url, 'http://ghosts.invalid') : null;
  if (url?.pathname !== '/ghosts') return answer(404, { error: 'notFound' });

  switch (req.method) {
    case 'OPTIONS':
      return answer(204, null, {
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '86400',
      });
    case 'GET': {
      const asked = Number(url.searchParams.get('near') ?? 1);
      const near = Number.isFinite(asked) ? Math.min(GHOSTS.server.maxReached, Math.max(1, Math.round(asked))) : 1;
      return answer(200, { ghosts: nearest(store, near, options.rng) });
    }
    case 'POST': {
      if (req.tooBig || bytes(req.body) > GHOSTS.server.maxBody) return answer(413, { error: 'tooBig' });
      let raw: unknown;
      try {
        raw = JSON.parse(req.body);
      } catch {
        return answer(400, { error: 'notJson' });
      }
      const checked = checkGhost(raw);
      if ('error' in checked) return answer(400, { error: checked.error });
      return answer(201, { stored: true }, {}, addGhost(store, checked.ghost));
    }
    default:
      return answer(405, { error: 'method' }, { Allow: 'GET, POST, OPTIONS' });
  }
}
