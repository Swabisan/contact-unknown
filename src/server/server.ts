/**
 * The ghost server (slice 14), which also runs live PvP fights (slice 22): plain Node, and the `ws`
 * package for WebSockets, bundled in. `npm run server` builds it to one file, dist-server/server.mjs,
 * and runs it; to deploy it, copy that file to the host and run it with Node (scripts/README.md, The
 * ghost server). The work is ghostServer.ts's and lobby.ts's; this file only reads requests, saves
 * the store, hands WebSocket upgrades at /pvp to the lobby (pvpSocket.ts), and reads its settings
 * from the environment:
 *
 * - PORT: the port it listens on (8787, where `npm run dev` looks for it: LOCAL_SERVER in src/client/ghosts.ts).
 * - GHOSTS_FILE: the JSON file it keeps the builds in (ghosts.json in the folder it runs from).
 *   Until a build is stored, it serves the seed builds and writes nothing.
 * - GHOSTS_ORIGINS: pages besides the itch.io embed and local ports that may call it or connect to
 *   it, comma-separated origins such as https://example.com.
 *
 * It logs nothing about who calls it.
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import process from 'node:process';
import { GHOSTS } from '../data/tuning';
import { handle, loadStore, saveStore } from './ghostServer';
import { Lobby } from './lobby';
import { attachPvp } from './pvpSocket';

/** Tooling, not gameplay, so it stays out of tuning.ts, as the dev server's port does. */
const DEFAULT_PORT = 8787;

const port = Number(process.env.PORT ?? DEFAULT_PORT);
const file = process.env.GHOSTS_FILE ?? 'ghosts.json';
const origins = (process.env.GHOSTS_ORIGINS ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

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
    let out: ReturnType<typeof handle>;
    try {
      out = handle({ method: req.method ?? 'GET', url: req.url ?? '/', origin, body, tooBig }, store, { origins, rng: Math.random });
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
