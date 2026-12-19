/**
 * Live PvP's WebSockets (slice 22): the `ws` package on the ghost server's own HTTP server, at
 * /pvp, handing each connection to the lobby (lobby.ts) as text in and out. `npm run build:server`
 * bundles ws into dist-server/server.mjs, so the server still deploys as one file.
 *
 * - The same pages may connect as may call /ghosts (originAllowed in ghostServer.ts): the itch.io
 *   embed, local ports, and the origins the server is started with. A script that sends no Origin
 *   isn't a page, and may.
 * - A message longer than PVP.server.maxMessage bytes, or a binary one, ends the connection.
 * - Each connection is pinged every PVP.server.pingMs; one that didn't answer the last ping is
 *   dropped, so a player whose network vanished disengages from their fight.
 */
import type { Server } from 'node:http';
import { WebSocketServer } from 'ws';
import { PVP } from '../data/tuning';
import { originAllowed } from './ghostServer';
import type { Lobby } from './lobby';

/** The path the game connects to. */
export const PVP_PATH = '/pvp';

/** Whether an upgrade to `url` from a page at `origin` (none from a script) may become a PvP connection. */
export function upgradeAllowed(url: string, origin: string | undefined, origins: readonly string[]): boolean {
  const path = URL.canParse(url, 'http://pvp.invalid') ? new URL(url, 'http://pvp.invalid').pathname : null;
  return path === PVP_PATH && (origin === undefined || originAllowed(origin, origins));
}

/** Take WebSocket upgrades to /pvp on `server`, each a player for `lobby`. */
export function attachPvp(server: Server, lobby: Lobby, origins: readonly string[]) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: PVP.server.maxMessage });
  server.on('upgrade', (req, socket, head) => {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    if (!upgradeAllowed(req.url ?? '/', origin, origins)) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      let alive = true;
      const events = lobby.connect({
        send: (text) => ws.readyState === ws.OPEN && ws.send(text),
        close: () => ws.close(),
      });
      const ping = setInterval(() => {
        if (!alive) return ws.terminate();
        alive = false;
        ws.ping();
      }, PVP.server.pingMs);
      ws.on('pong', () => (alive = true));
      ws.on('message', (data, isBinary) => (isBinary ? ws.terminate() : events.message(data.toString())));
      ws.on('error', () => ws.terminate());
      ws.on('close', () => {
        clearInterval(ping);
        events.closed();
      });
    });
  });
}
