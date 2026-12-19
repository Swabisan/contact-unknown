/**
 * The client's side of live PvP (slice 24; the server is src/server/lobby.ts and pvpFight.ts). With
 * a server, each jump joins the queue with the run's entry (entryFor in src/rules/pvp.ts), and the
 * queue call settles with how the queue ended. It never rejects and never shows an error:
 *
 * - offline: no server, or none to reach: the socket failed, the server refused or was full, the
 *   connection dropped before a match, or nothing came within PVP.connectMs. Play today's game.
 * - none: queued, and nobody came within PVP.waitMs: fight the contact the run would have met anyway.
 * - match: another player is the enemy. Their fight is a RemoteFight: the server's messages in order,
 *   and the way to answer them. The fight starts `startIn` ms after the match, when both jumps end.
 *
 * jumpTail says when the jump's drop-out begins, so every jump takes the same time however the queue
 * ends (the owner, 2026-12-18). No Phaser here: tests run the queue against fakes and the real server.
 */
import { PVP } from '../data/tuning';
import type { CommitAnswer } from '../rules/driver';
import { asToClient, type PvpEntry, type ToClient, type ToServer } from '../rules/pvp';
import type { Side } from '../rules/types';
import { SERVER_URL } from './ghosts';

/** A connection to the server, as the client sees it: text out, and a way to end it. */
export interface Link {
  send(text: string): void;
  close(): void;
}

/** What a connection tells the client: it opened, a message's text, and that it closed (or failed). */
export interface LinkEvents {
  open(): void;
  message(text: string): void;
  closed(): void;
}

/** Opens a connection to `url`. It may throw, as a browser's WebSocket does for an address it won't call. */
export type Connect = (url: string, on: LinkEvents) => Link;

/** The browser's WebSocket (Node 24 has the same one). A failure and a close both say closed, once. */
export const webSocket: Connect = (url, on) => {
  const ws = new WebSocket(url);
  let done = false;
  const closed = () => {
    if (done) return;
    done = true;
    on.closed();
  };
  ws.onopen = () => on.open();
  ws.onmessage = (ev) => {
    if (typeof ev.data === 'string') on.message(ev.data);
  };
  ws.onclose = closed;
  ws.onerror = closed;
  return {
    send: (text) => {
      if (ws.readyState === WebSocket.OPEN) ws.send(text);
    },
    close: () => ws.close(),
  };
};

/** How the queue ended. */
export type QueueAnswer = { kind: 'offline' } | { kind: 'none' } | { kind: 'match'; fight: RemoteFight; startIn: number };

/** What the server sends during a fight. */
export type FightMessage = Extract<ToClient, { t: 'step' | 'prompt' | 'timeUp' }>;

const isFightMessage = (m: ToClient): m is FightMessage => m.t === 'step' || m.t === 'prompt' || m.t === 'timeUp';

/**
 * A fight the server runs, from one side: its messages, in order, until the connection closes, and
 * the answers back. The scene plays each step and says when it has (ready), and answers each
 * prompt with a commit or a redraw (answer).
 */
export class RemoteFight {
  private readonly inbox: FightMessage[] = [];
  private waiting: ((m: FightMessage | null) => void) | null = null;
  private gone = false;

  constructor(
    readonly side: Side,
    private readonly link: Link,
  ) {}

  /** A message from the server. */
  push(msg: ToClient) {
    if (!isFightMessage(msg) || this.gone) return;
    const w = this.waiting;
    this.waiting = null;
    if (w) w(msg);
    else this.inbox.push(msg);
  }

  /** The connection closed: once what came before is read, next() says so. */
  closed() {
    this.gone = true;
    const w = this.waiting;
    this.waiting = null;
    if (w && !this.inbox.length) w(null);
  }

  /** The next message, in the order the server sent them; null once the connection has closed and nothing is left. */
  next(): Promise<FightMessage | null> {
    const m = this.inbox.shift();
    if (m) return Promise.resolve(m);
    if (this.gone) return Promise.resolve(null);
    return new Promise((done) => (this.waiting = done));
  }

  /** The answer to prompt `seq`. */
  answer(seq: number, answer: CommitAnswer) {
    this.send({ t: 'answer', seq, answer });
  }

  /** The screen has played step `seq`. */
  ready(seq: number) {
    this.send({ t: 'ready', seq });
  }

  /** Close the connection: the server's AI flies the ship from here. */
  leave() {
    this.link.close();
  }

  private send(msg: ToServer) {
    if (!this.gone) this.link.send(JSON.stringify(msg));
  }
}

export class PvpClient {
  private readonly endpoint: string | null;

  constructor(
    base: string | null | undefined,
    private readonly connect: Connect = webSocket,
  ) {
    // The ghost server's address, its scheme as a WebSocket's: http → ws, https → wss.
    this.endpoint = base ? `${base.replace(/\/+$/, '').replace(/^http/, 'ws')}/pvp` : null;
  }

  /** Whether this build has a server to call. Without one, jumps go straight to the fight and nothing calls out. */
  get on(): boolean {
    return this.endpoint !== null;
  }

  /** Join the queue with `entry`. Settles with how the queue ended, and never rejects. */
  queue(entry: PvpEntry): Promise<QueueAnswer> {
    const url = this.endpoint;
    if (!url) return Promise.resolve({ kind: 'offline' });
    return new Promise<QueueAnswer>((settle) => {
      let state: 'joining' | 'queued' | 'done' = 'joining';
      let link: Link | null = null;
      let fight: RemoteFight | null = null;
      let timer: ReturnType<typeof setTimeout> | undefined;
      /** Settle once. The connection closes unless a fight now owns it. */
      const finish = (answer: QueueAnswer) => {
        if (state === 'done') return;
        state = 'done';
        clearTimeout(timer);
        if (answer.kind !== 'match') link?.close();
        settle(answer);
      };
      const on: LinkEvents = {
        open: () => link?.send(JSON.stringify({ t: 'join', entry } satisfies ToServer)),
        message: (text) => {
          const msg = asToClient(text);
          if (!msg) return;
          if (fight) return fight.push(msg);
          if (state === 'done') return;
          if (msg.t === 'queued' && state === 'joining') {
            state = 'queued';
            clearTimeout(timer);
            // A server that never says how the wait ended: once it should have, the wait has run its length.
            timer = setTimeout(() => finish({ kind: 'none' }), PVP.waitMs + PVP.connectMs);
          } else if (msg.t === 'noMatch') {
            finish({ kind: 'none' });
          } else if (msg.t === 'refused') {
            finish({ kind: 'offline' });
          } else if (msg.t === 'matched') {
            fight = new RemoteFight(msg.side, link!);
            finish({ kind: 'match', fight, startIn: msg.startIn });
          }
        },
        closed: () => {
          if (fight) fight.closed();
          else finish({ kind: 'offline' });
        },
      };
      timer = setTimeout(() => finish({ kind: 'offline' }), PVP.connectMs);
      try {
        link = this.connect(url, on);
      } catch {
        finish({ kind: 'offline' });
      }
    });
  }
}

/**
 * When the jump's drop-out begins, in ms after the queue's answer came (the owner, 2026-12-18:
 * every jump varies the same way). A match drops out when the fight starts, `startIn` after it was
 * made: up to twice PVP.waitMs after joining, for the player who waited for the other. So a jump
 * nobody met ends at PVP.waitMs with chance PVP.onTime, else up to PVP.waitMs later. Offline, at once.
 */
export function jumpTail(answer: QueueAnswer, random: () => number = Math.random): number {
  if (answer.kind === 'match') return Math.max(0, answer.startIn);
  if (answer.kind === 'offline') return 0;
  return random() < PVP.onTime ? 0 : random() * PVP.waitMs;
}

/** The game's one client, on the ghost server's address. */
export const pvp = new PvpClient(SERVER_URL);
