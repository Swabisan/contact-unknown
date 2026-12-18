/**
 * Live PvP over real WebSockets (slice 22; src/server/pvpSocket.ts): Node's own WebSocket client,
 * the one browsers share, against the ws server on a local port. Two clients join, are matched and
 * play a fight to the end; which pages may connect; a message past the limit ends the connection.
 */
import { createServer, type Server } from 'node:http';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { npcCaptain } from '../src/ai/captain';
import { PVP, type PersonaId } from '../src/data/tuning';
import { callsigns } from '../src/rules/ghost';
import type { PvpEntry, ToClient } from '../src/rules/pvp';
import { mulberry32 } from '../src/rules/rng';
import { newRun } from '../src/rules/run';
import { Lobby } from '../src/server/lobby';
import { attachPvp, upgradeAllowed } from '../src/server/pvpSocket';

function entry(seed: number, encounter: number): PvpEntry {
  const run = newRun({ best: 0, stash: null }, seed);
  return { callsign: callsigns()[seed % callsigns().length], hullClass: run.build.hullClass, cards: run.build.cards, encounter, hp: run.hp };
}

describe('which upgrades become players', () => {
  it('takes /pvp from the pages that may call /ghosts, and from scripts', () => {
    expect(upgradeAllowed('/pvp', 'https://html-classic.itch.zone', [])).toBe(true);
    expect(upgradeAllowed('/pvp', 'http://localhost:5195', [])).toBe(true);
    expect(upgradeAllowed('/pvp', 'https://example.com', ['https://example.com'])).toBe(true);
    expect(upgradeAllowed('/pvp', undefined, [])).toBe(true);
    expect(upgradeAllowed('/pvp', 'https://evil.example', [])).toBe(false);
    expect(upgradeAllowed('/ghosts', undefined, [])).toBe(false);
  });
});

describe('a fight over WebSockets', () => {
  let server: Server;
  let port = 0;
  const saved = PVP.waitMs;

  beforeEach(async () => {
    PVP.waitMs = 50;
    server = createServer((_req, res) => {
      res.writeHead(404, {});
      res.end();
    });
    attachPvp(server, new Lobby({ rng: mulberry32(3), think: () => 0 }), []);
    await new Promise<void>((done) => server.listen(0, done));
    port = (server.address() as { port: number }).port;
  });

  afterEach(async () => {
    PVP.waitMs = saved;
    server.closeAllConnections();
    await new Promise<void>((done) => server.close(() => done()));
  });

  /** A client flown by an AI captain: it joins, plays every step at once, and keeps all it was sent until the server closes. */
  const play = (e: PvpEntry, persona: PersonaId) =>
    new Promise<ToClient[]>((resolve, reject) => {
      const captain = npcCaptain(persona, mulberry32(e.hp));
      const ws = new WebSocket(`ws://127.0.0.1:${port}/pvp`);
      const got: ToClient[] = [];
      ws.onopen = () => ws.send(JSON.stringify({ t: 'join', entry: e }));
      ws.onerror = () => reject(new Error('socket error'));
      ws.onclose = () => resolve(got);
      ws.onmessage = (ev) => {
        const msg = JSON.parse(String(ev.data)) as ToClient;
        got.push(msg);
        if (msg.t === 'step') ws.send(JSON.stringify({ t: 'ready', seq: msg.seq }));
        if (msg.t === 'prompt') void captain.commit(msg.view).then((answer) => ws.send(JSON.stringify({ t: 'answer', seq: msg.seq, answer })));
      };
    });

  it('matches two clients and plays their fight to the end', async () => {
    const [a, b] = await Promise.all([play(entry(1, 2), 'rook'), play(entry(2, 3), 'marrow')]);
    for (const got of [a, b]) {
      expect(got[0]).toEqual({ t: 'queued' });
      expect(got.find((m) => m.t === 'matched')).toMatchObject({ t: 'matched', startIn: PVP.waitMs });
      const last = got.filter((m) => m.t === 'step').at(-1) as Extract<ToClient, { t: 'step' }>;
      expect(last.step).toBe('over');
      expect(last.view.result).not.toBeNull();
    }
    const sides = [a, b].map((got) => (got.find((m) => m.t === 'matched') as Extract<ToClient, { t: 'matched' }>).side);
    expect(sides.sort()).toEqual([0, 1]);
  }, 30000);

  it('tells a lone client nobody came, and ends a connection that sends too much', async () => {
    const alone = await play(entry(3, 1), 'quorne');
    expect(alone).toEqual([{ t: 'queued' }, { t: 'noMatch' }]);
    const code = await new Promise<number>((resolve) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/pvp`);
      ws.onopen = () => ws.send('x'.repeat(PVP.server.maxMessage + 1));
      ws.onclose = (ev) => resolve(ev.code);
    });
    expect(code).toBe(1009); // message too big
  });
});
