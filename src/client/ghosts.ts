/**
 * The client's side of the ghost server (slice 14; src/server/). It fetches a few stored builds
 * ahead of time, at the title and after each fight, so the run can meet one (withGhost in
 * src/rules/run.ts), and it sends the build of each run that ends. The server's address is the
 * build's VITE_GHOSTS_URL; `npm run dev` without one looks for `npm run server` on this machine
 * (LOCAL_SERVER). A release build without one never calls out, and plays as before ghosts.
 *
 * The game never waits on the server and never shows its errors: a request that fails, or that
 * hasn't finished within GHOSTS.timeoutMs, is dropped, and contacts stay NPCs. Every build it
 * fetches goes through checkGhost (src/rules/ghost.ts) before the run sees it.
 */
import { GHOSTS } from '../data/tuning';
import { asGhost, type GhostBuild } from '../rules/ghost';

/** The part of the browser's fetch this uses, so a test can hand it a dead server. */
export type Fetcher = (url: string, init: { method: string; headers?: Record<string, string>; body?: string; signal: AbortSignal }) => Promise<{ ok: boolean; json(): Promise<unknown> }>;

/** A build's identity: the same callsign flying the same deck, whatever encounter its run reached. */
const key = (g: GhostBuild) => JSON.stringify([g.callsign, g.hullClass, g.cards]);

export class GhostClient {
  /** The builds at hand, from the last fetch that came back, less those met since. */
  private pool: GhostBuild[] = [];
  /** Builds met since the page opened: a later fetch doesn't bring them back. */
  private readonly metKeys = new Set<string>();
  private readonly endpoint: string | null;

  constructor(
    base: string | null | undefined,
    private readonly fetcher: Fetcher = (url, init) => fetch(url, init),
    private readonly rng: () => number = Math.random,
  ) {
    this.endpoint = base ? `${base.replace(/\/+$/, '')}/ghosts` : null;
  }

  /** Whether this build has a ghost server to call. */
  get on(): boolean {
    return this.endpoint !== null;
  }

  /** How many builds are at hand. */
  get count(): number {
    return this.pool.length;
  }

  /**
   * Fetch builds whose run reached near encounter `near`, in place of those at hand. A fetch that
   * fails keeps them. Settles once the server answers or is given up on, and never rejects.
   */
  async prefetch(near: number): Promise<void> {
    if (!this.endpoint) return;
    const answer = await this.request(`${this.endpoint}?near=${Math.max(1, Math.floor(near))}`, { method: 'GET' });
    const list = answer && typeof answer === 'object' ? (answer as { ghosts?: unknown }).ghosts : null;
    if (!Array.isArray(list)) return;
    this.pool = list.map(asGhost).filter((g): g is GhostBuild => g !== null && !this.metKeys.has(key(g)));
  }

  /** One of the builds at hand, at random, for the run to meet or not; null when there are none. */
  offer(): GhostBuild | null {
    if (!this.pool.length) return null;
    return this.pool[Math.floor(this.rng() * this.pool.length)];
  }

  /** The run met `ghost`: it isn't offered again. */
  met(ghost: GhostBuild) {
    this.metKeys.add(key(ghost));
    this.pool = this.pool.filter((g) => key(g) !== key(ghost));
  }

  /** Send a finished run's build. Settles once the server answers or is given up on, and never rejects. */
  async upload(build: GhostBuild): Promise<void> {
    if (!this.endpoint) return;
    await this.request(this.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(build) });
  }

  /** The server's JSON answer, or null if it failed, refused, or took longer than GHOSTS.timeoutMs. */
  private async request(url: string, init: { method: string; headers?: Record<string, string>; body?: string }): Promise<unknown> {
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    // The race, not only the abort, ends a wait on a server that never answers and ignores the abort.
    const late = new Promise<null>((done) => {
      timer = setTimeout(() => {
        abort.abort();
        done(null);
      }, GHOSTS.timeoutMs);
    });
    const call = (async () => {
      const res = await this.fetcher(url, { ...init, signal: abort.signal });
      return res.ok ? await res.json() : null;
    })().catch(() => null);
    try {
      return await Promise.race([call, late]);
    } finally {
      clearTimeout(timer);
    }
  }
}

/**
 * Where `npm run server` listens (its default PORT, src/server/server.ts). Tooling, not gameplay,
 * as the dev server's port is. Only the dev server's mode uses it: tests run in 'test' mode and the
 * release build in 'production', so neither calls out unless VITE_GHOSTS_URL says where.
 */
const LOCAL_SERVER = 'http://localhost:8787';

/**
 * The server's address the build was made with: VITE_GHOSTS_URL, else under `npm run dev` this machine's
 * `npm run server`. VITE_GHOSTS_URL= (empty) turns it off under `npm run dev`. Live PvP (pvp.ts) calls the same server.
 */
export const SERVER_URL: string | undefined = import.meta.env.VITE_GHOSTS_URL ?? (import.meta.env.MODE === 'development' ? LOCAL_SERVER : undefined);

/** The game's one client, on the server's address. */
export const ghosts = new GhostClient(SERVER_URL);
