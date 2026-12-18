/**
 * The live PvP lobby (SPEC, Multiplayer; slice 22): each WebSocket connection is a player, who joins
 * the queue with their entry (src/rules/pvp.ts), is matched by the rule in match.ts, and fights a
 * PvpFight (pvpFight.ts), or is told nobody came, to fight their own contact. No Node here: the
 * shell (pvpSocket.ts) hands it each connection as a `Conn`, and tests hand it fakes.
 *
 * - A connection that hasn't joined within PVP.server.joinMs, or sends an entry checkEntry
 *   refuses, is told why and closed; past PVP.server.maxPlayers connections, a new one is refused.
 * - Matched players are both told so, with the time their fight starts: PVP.waitMs after the match,
 *   the end of the later one's jump, so the earlier one's jump runs as long as an unmatched one
 *   can (PVP.onTime). The server keeps nothing about a player once their connection closes.
 * - A player whose wait runs out is told so and closed. One whose connection drops leaves the
 *   queue, or once matched, leaves their ship to the AI.
 */
import { PVP } from '../data/tuning';
import { asToServer, type PvpEntry, type ToClient } from '../rules/pvp';
import type { Rng } from '../rules/rng';
import type { Side } from '../rules/types';
import { expire, join, leave, type Waiting } from './match';
import { PvpFight } from './pvpFight';

/** A player's connection, as the lobby sees it: text out, and a way to end it. */
export interface Conn {
  send(text: string): void;
  close(): void;
}

/** What the shell tells the lobby about a connection: each message's text, and that it closed. */
export interface ConnEvents {
  message(text: string): void;
  closed(): void;
}

export interface LobbyOptions {
  /** Which player flies side 0, and each fight's seed. */
  rng: Rng;
  /** The clock, in ms. */
  now?: () => number;
  /** A person's time to commit, for the AI that takes over a dropped ship. Tests pass () => 0. */
  think?: () => number;
}

interface Player {
  id: number;
  conn: Conn;
  state: 'new' | 'queued' | 'matched' | 'done';
  timer: ReturnType<typeof setTimeout> | null;
  entry: PvpEntry | null;
  fight: { fight: PvpFight; side: Side } | null;
}

export class Lobby {
  private queue: Waiting[] = [];
  private readonly players = new Map<number, Player>();
  private nextId = 1;
  private readonly now: () => number;

  constructor(private readonly options: LobbyOptions) {
    this.now = options.now ?? Date.now;
  }

  /** Players connected now, and how many of them wait in the queue. */
  get counts() {
    return { players: this.players.size, waiting: this.queue.length };
  }

  /** A new connection. */
  connect(conn: Conn): ConnEvents {
    const say = (msg: ToClient) => conn.send(JSON.stringify(msg));
    if (this.players.size >= PVP.server.maxPlayers) {
      say({ t: 'refused', error: 'full' });
      conn.close();
      return { message: () => {}, closed: () => {} };
    }
    const p: Player = { id: this.nextId++, conn, state: 'new', timer: null, entry: null, fight: null };
    this.players.set(p.id, p);
    p.timer = setTimeout(() => {
      if (p.state !== 'new') return;
      say({ t: 'refused', error: 'join' });
      this.end(p);
    }, PVP.server.joinMs);
    return { message: (text) => this.message(p, text), closed: () => this.closed(p) };
  }

  private send(p: Player, msg: ToClient) {
    if (p.state !== 'done') p.conn.send(JSON.stringify(msg));
  }

  /** Close a player's connection and forget them. */
  private end(p: Player) {
    if (p.timer) clearTimeout(p.timer);
    p.timer = null;
    if (p.state === 'queued') this.queue = leave(this.queue, p.id);
    p.state = 'done';
    this.players.delete(p.id);
    p.conn.close();
  }

  private message(p: Player, text: string) {
    const msg = asToServer(text);
    if (!msg) return;
    if (p.state === 'matched' && msg.t !== 'join') return p.fight!.fight.receive(p.fight!.side, msg);
    if (p.state !== 'new' || msg.t !== 'join') return;
    if ('error' in msg) {
      this.send(p, { t: 'refused', error: msg.error });
      return this.end(p);
    }
    if (p.timer) clearTimeout(p.timer);
    p.entry = msg.entry;
    p.state = 'queued';
    this.send(p, { t: 'queued' });
    const now = this.now();
    const out = join(this.queue, { id: p.id, encounter: msg.entry.encounter, since: now }, now);
    this.queue = out.queue;
    if (out.match) return this.startFight(out.match);
    p.timer = setTimeout(() => this.expireWaits(), PVP.waitMs);
  }

  /** Tell everyone whose wait has run out that nobody came, and close them. */
  private expireWaits() {
    const out = expire(this.queue, this.now());
    this.queue = out.queue;
    for (const w of out.expired) {
      const p = this.players.get(w.id);
      if (!p) continue;
      this.send(p, { t: 'noMatch' });
      this.end(p);
    }
    // A timer that fired a moment early checks again.
    const next = Math.min(...this.queue.map((w) => w.since + PVP.waitMs - this.now()));
    if (Number.isFinite(next) && next <= 0) setTimeout(() => this.expireWaits(), 1);
  }

  /** Two players met: tell both, and start their fight when their jumps end. */
  private startFight([first, second]: [Waiting, Waiting]) {
    const pair = [this.players.get(first.id)!, this.players.get(second.id)!];
    for (const p of pair) if (p.timer) clearTimeout(p.timer);
    const sides = this.options.rng() < 0.5 ? pair : [pair[1], pair[0]];
    const seed = Math.floor(this.options.rng() * 2 ** 32);
    const fight = new PvpFight([sides[0].entry!, sides[1].entry!], [(m) => this.send(sides[0], m), (m) => this.send(sides[1], m)], { seed, think: this.options.think, now: this.now });
    sides.forEach((p, side) => {
      p.state = 'matched';
      p.timer = null;
      p.fight = { fight, side: side as Side };
      this.send(p, { t: 'matched', side: side as Side, startIn: PVP.waitMs });
    });
    setTimeout(() => {
      void fight.run().then(() => sides.forEach((p) => p.state !== 'done' && this.end(p)));
    }, PVP.waitMs);
  }

  private closed(p: Player) {
    if (p.state === 'done') return;
    if (p.state === 'matched') {
      p.fight!.fight.drop(p.fight!.side);
      p.state = 'done';
      this.players.delete(p.id);
      return;
    }
    this.end(p);
  }
}
