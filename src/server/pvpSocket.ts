/**
 * Live PvP's WebSockets at /pvp, on the ghost server's HTTP server, open to the same pages as /ghosts.
 * A binary or oversized message ends the connection, and so does a missed ping, so a player whose
 * network vanished disengages.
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
