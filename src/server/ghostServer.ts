/**
 * The ghost server's work as plain functions with no Node, so tests call the handler directly.
 * - POST /ghosts stores one build that passes checkGhost, from a run that reached GHOSTS.uploadFrom,
 *   up to GHOSTS.server.uploads builds an address in a while.
 * - GET /ghosts?near=N hands out a few builds whose run reached nearest encounter N.
 * The store is capped, the oldest going first, and keeps nothing about who sent a build: the upload
 * limit holds each address in memory only while it counts that address's uploads.
 */
import { GHOSTS } from '../data/tuning';
import { asGhost, checkGhost, type GhostBuild } from '../rules/ghost';
import { shuffle, type Rng } from '../rules/rng';
import { seedGhosts } from './seeds';

/** Every build the server keeps, oldest first. Plain data: saveStore writes it as JSON. */
export interface GhostStore {
  ghosts: GhostBuild[];
}

/** A request as the handler sees it: no headers but the origin. */
export interface GhostRequest {
  method: string;
  /** The path and query: /ghosts?near=3. */
  url: string;
  /** The Origin header: the page a browser calls from, if any. */
  origin?: string;
  body: string;
  /** The body ran past GHOSTS.server.maxBody, and the server stopped reading it. */
  tooBig?: boolean;
  /** Who sent it, as the shell reads it (the connection's address, or forwardedAddress behind a proxy), for the upload limit alone. */
  address?: string;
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
  /** Counts each address's uploads. Left out, uploads go uncounted. */
  uploads?: UploadLimit;
}

/** Pages a browser may call from with no setting: the itch.io embed, and any local port. */
const ALLOWED = [/^https:\/\/([a-z0-9-]+\.)*itch\.zone$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];

export function originAllowed(origin: string, extra: readonly string[]): boolean {
  return extra.includes(origin) || ALLOWED.some((re) => re.test(origin));
}

/** Whether a run that reached encounter `reached` may send its build: one lost in its first fight brings only its fresh deck. */
export const uploadable = (reached: number) => reached >= GHOSTS.uploadFrom;

/**
 * The store saved in `text`, or the seed builds when there is none (null). Builds the rules no longer
 * allow, or from runs too short to send one, are dropped. Throws on text that isn't a store, so the
 * server won't start over a bad file.
 */
export function loadStore(text: string | null): GhostStore {
  if (text === null) return { ghosts: seedGhosts().map(asGhost).filter((g): g is GhostBuild => g !== null) };
  const raw: unknown = JSON.parse(text);
  const list = raw && typeof raw === 'object' ? (raw as { ghosts?: unknown }).ghosts : null;
  if (!Array.isArray(list)) throw new Error('not a ghost store: expected { "ghosts": [...] }');
  const kept = list.map(asGhost).filter((g): g is GhostBuild => g !== null && uploadable(g.reached));
  return { ghosts: kept.slice(-GHOSTS.server.cap) };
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
 * The address a proxy in front says a request came from: the last entry of its header, the one the
 * proxy itself wrote (X-Forwarded-For lists every hop, the nearest last; Fly-Client-IP holds one).
 */
export function forwardedAddress(header: string | string[] | undefined): string {
  const value = Array.isArray(header) ? header.join(',') : (header ?? '');
  return value.split(',').at(-1)!.trim();
}

/**
 * What the upload limit counts an address as: an IPv4 address as itself (written as IPv6 too, as
 * "::ffff:1.2.3.4"), an IPv6 one by its first 64 bits, the block one home or phone is given.
 */
export function addressKey(address: string): string {
  const a = address.trim().toLowerCase().replace(/%.*$/, '');
  const v4 = a.match(/^(?:::ffff:)?(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (v4) return v4[1];
  if (!a.includes(':')) return a;
  const [head, tail] = a.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return groups
    .slice(0, 4)
    .map((g) => g.replace(/^0+(?=.)/, ''))
    .join(':');
}

/** Counts each address's uploads over the last GHOSTS.server.uploads.windowMs, in memory only, and forgets them after. */
export class UploadLimit {
  private readonly times = new Map<string, number[]>();

  constructor(private readonly now: () => number = Date.now) {}

  /** Whether `address` may upload now, counting it if so. */
  take(address: string): boolean {
    const t = this.now();
    const { max, windowMs } = GHOSTS.server.uploads;
    for (const [key, list] of this.times) {
      const recent = list.filter((at) => t - at < windowMs);
      if (recent.length) this.times.set(key, recent);
      else this.times.delete(key);
    }
    const key = addressKey(address);
    const recent = this.times.get(key) ?? [];
    if (recent.length >= max) return false;
    this.times.set(key, [...recent, t]);
    return true;
  }

  /** How many addresses it holds now. */
  get size(): number {
    return this.times.size;
  }
}

/** Answers one request. `store` comes back as a new object only when a build was stored, for the caller to save. */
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
      if (options.uploads && !options.uploads.take(req.address ?? '')) return answer(429, { error: 'tooMany' });
      if (req.tooBig || bytes(req.body) > GHOSTS.server.maxBody) return answer(413, { error: 'tooBig' });
      let raw: unknown;
      try {
        raw = JSON.parse(req.body);
      } catch {
        return answer(400, { error: 'notJson' });
      }
      const checked = checkGhost(raw);
      if ('error' in checked) return answer(400, { error: checked.error });
      if (!uploadable(checked.ghost.reached)) return answer(400, { error: 'tooSoon' });
      return answer(201, { stored: true }, {}, addGhost(store, checked.ghost));
    }
    default:
      return answer(405, { error: 'method' }, { Allow: 'GET, POST, OPTIONS' });
  }
}
