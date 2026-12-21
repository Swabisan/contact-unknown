/**
 * The ghost and live PvP server's Node shell: it reads requests, saves the store and hands WebSocket
 * upgrades to the lobby. It logs nothing about who calls it. Settings come from the environment:
 * - PORT: the port it listens on (8787).
 * - GHOSTS_FILE: the JSON file it keeps builds in (ghosts.json); nothing is written until a build is stored.
 * - GHOSTS_ORIGINS: comma-separated origins, besides the itch.io embed and local ports, that may call it.
 * - GHOSTS_ADDRESS_HEADER: behind a proxy, the header it writes the caller's address in (X-Forwarded-For),
 *   which the upload limit counts by. Without it, the limit counts by the connection's own address.
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import process from 'node:process';
import { GHOSTS } from '../data/tuning';
import { forwardedAddress, handle, loadStore, saveStore, UploadLimit } from './ghostServer';
import { Lobby } from './lobby';
import { attachPvp } from './pvpSocket';

/** A deployment setting, not a gameplay number, so it lives here rather than in tuning.ts. */
const DEFAULT_PORT = 8787;

const port = Number(process.env.PORT ?? DEFAULT_PORT);
const file = process.env.GHOSTS_FILE ?? 'ghosts.json';
const origins = (process.env.GHOSTS_ORIGINS ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const addressHeader = process.env.GHOSTS_ADDRESS_HEADER?.trim().toLowerCase() || null;
const uploads = new UploadLimit();

let store = loadStore(existsSync(file) ? readFileSync(file, 'utf8') : null);

/** Write the store whole beside the file, then move it over, so a crash never leaves half a file. */
function save() {
  writeFileSync(`${file}.tmp`, saveStore(store));
  renameSync(`${file}.tmp`, file);
}

const server = createServer((req, res) => {
  let body = '';
  let tooBig = false;
  req.setEncoding('utf8');
  req.on('data', (chunk) => {
    if (tooBig) return;
    body += chunk;
    // Characters, not bytes: never more than the bytes, and the handler counts those.
    if (body.length > GHOSTS.server.maxBody) {
      tooBig = true;
      body = '';
    }
  });
  req.on('error', () => res.destroy());
  req.on('end', () => {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    const address = addressHeader ? forwardedAddress(req.headers[addressHeader]) : (req.socket.remoteAddress ?? '');
    let out: ReturnType<typeof handle>;
    try {
      out = handle({ method: req.method ?? 'GET', url: req.url ?? '/', origin, body, tooBig, address }, store, { origins, rng: Math.random, uploads });
    } catch (err) {
      // No request may stop the server: answer this one with an error and serve the next.
      console.error(`ghost server: ${(err as Error).message}`);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end('{"error":"server"}');
      return;
    }
    if (out.store) {
      store = out.store;
      try {
        save();
      } catch (err) {
        console.error(`ghost server: could not save ${file}: ${(err as Error).message}`);
      }
    }
    res.writeHead(out.response.status, out.response.headers);
    res.end(out.response.body);
  });
});

// Live PvP: players connect at /pvp, and the lobby matches them and runs their fights.
attachPvp(server, new Lobby({ rng: Math.random }), origins);

server.on('error', (err) => {
  console.error(`ghost server: ${err.message}`);
  process.exit(1);
});
server.listen(port, () => {
  console.log(`ghost server: listening on port ${port}, ${store.ghosts.length} builds from ${existsSync(file) ? file : 'the seeds'}; live PvP at /pvp`);
});
