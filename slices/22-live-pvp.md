---
status: merged
branch: slice/22-live-pvp
worktree: .worktrees/22-live-pvp
port: 5195
started: 2026-12-18
merged: 2026-12-18
---
# Two players in runs at the same time can meet in a fight, if their runs are within 3 encounters

**From:** the owner, 2026-12-18: "draft a slice for proper multiplayer, the rule being that two players playing a run at the same time may matchmake with each other within 3 levels of a run".

## Goal
Live PvP inside the run loop. When a player jumps to their next fight, another player whose run is within 3 encounters of theirs may be their contact. Both are humans flying their own run's build. Each fight's result counts in each player's own run: hull, streak, haul, loot and death.

SPEC's Multiplayer section already describes the experience; this slice builds it.
- **Queue:** live PvP if another human is waiting; otherwise, after about 10 seconds, the contact you'd have met anyway.
- **Hidden pilot:** a human shows as their callsign once Close range reveals them, just as a ghost does.
- **Turn timer:** about 30 seconds; when it runs out, that ship commits nothing.
- **Disconnect:** the AI takes over the absent ship.
- **Hosting:** the server needs TLS (wss://).

Multiplayer was deferred, not cut (the owner, 2026-12-16). Ghosts (slice 14) were the first step of SPEC's build order; this is the second.

## Done when
- **The matching rule.**
  - A player waiting to start encounter `a` and one waiting to start encounter `b` may be matched when |a − b| ≤ `PVP.matchWithin` (3, in tuning.ts). Encounter numbers count from 1, as `Run.encounter` + 1 does.
  - Among the players a waiting player may meet, the one who has waited longest goes first.
  - A player nobody matches within `PVP.waitMs` (about 10 s, SPEC) gets the contact `nextEncounter` would have given them: a ghost or an NPC, as today.
  - The rule is plain functions on the server with tests, the way src/server/ghostServer.ts is built: pairing within the window, nobody outside it, oldest first, the wait running out.
- **The server runs the fight.**
  - It builds the Encounter from the two players' builds, their run hulls and their pilots (`{ kind: 'human', callsign }`), and runs it with src/rules' own `runEncounter`. Each side's controller is a socket.
  - A controller that doesn't answer within `PVP.turnMs` commits nothing (SPEC, Turn timer). One whose player disconnects is flown by the AI for the rest of the fight (SPEC, Disconnect; `captainFor`, with a persona from the tier).
  - Redraw works as it does locally: an answer of `{ redraw: true }`, then a second prompt.
  - Each client receives only its own `PlayerView` and its own side's events (`DriverHooks`, `events(side)`); the full Encounter never leaves the server.
  - A test plays a whole fight between two fake clients and checks that nothing sent to one side holds the other's hidden cards. Another test covers the timer, and another the AI taking over.
- **The client plays a fight it doesn't run.**
  - EncounterScene takes its steps, views and events from the server instead of running `runEncounter` itself, through the same `onEvent` path, so the face-off, animations, sound and music all work unchanged.
  - Your commits and redraws go to the server. LocalController's input path stays as it is.
  - The screen shows the turn timer.
- **Both runs carry on.** When the fight ends, each player's run takes the result as it takes an NPC's (`applyResult`):
  - hull carried over;
  - streak and haul;
  - a loot pick from the opponent's deck after a kill;
  - death ends the run.
  
  Whatever the client needs that its view hides, such as the opponent's deck for the loot draw, arrives with the result. A finished run still uploads as a ghost.
- **What the server accepts:** each player's build passes `checkGhost` (src/rules/ghost.ts), plus a hull no higher than the class's run hull. Nothing else is trusted beyond that.
- **Failure leaves today's game.** With no server configured, an unreachable server, or a dropped connection before matching, the game plays exactly as today, the way src/client/ghosts.ts never waits on the server or shows its errors. A build without the server's address makes no network call.
- **The owner decides before the client work begins** (AskUserQuestion), with a sketch:
  1. **Hiding the pilot:** if only PvP fights wait up to 10 s for a match, the wait itself tells you a human might be coming. Should every jump take the same time, should the wait hide behind the jump screen's transition, or is the tell accepted?
  2. **The lock-in tell:** an "enemy has committed" indicator (CLAUDE.md, Spec changes not yet applied) means NPC and ghost fights must fake human timing too (SPEC, Hidden pilot). Build both, or leave the indicator out?
  3. **The WebSocket server:** written by hand in plain Node, keeping the server dependency-free, or the `ws` package as a server-only dependency.
- **Words** (CLAUDE.md rule 2): anything new the player reads (the queue, the timer, a disconnect) is a `'[write: …]'` placeholder in src/data/text.ts, listed in Hand-back, in the glossary's words (src/data/glossary.ts, slice 21: a round, not a turn, so the timer is the round timer on screen; the enemy, not the opponent). `tests/terms.test.ts` fails on a retired word.
- **Numbers** (`PVP.matchWithin`, `waitMs`, `turnMs`, anything new) are plain literals in tuning.ts, and `npm run wiki` is rerun.
- **Docs:** scripts/README.md covers running the server and deploying it with WebSockets. CLAUDE.md's layout section names the new files. Typecheck, tests and both builds (`build`, `build:server`) pass.
- **Seen working:** `npm run server` plus two browser tabs on the dev server play a fight from both seats. Hand-back shows a screenshot from each.

## Out of scope
- Accounts, friends, invites, chat, spectating, and rejoining a fight after a disconnect (the AI flies the ship instead).
- Matching on anything but encounter distance: skill-based matching is undecided (SPEC, Open items, Who plays together).
- Anti-cheat beyond `checkGhost` and the hull check, and a ranked ladder or leaderboard.
- Changing the run's rules for PvP: haul, escalation and loot work as they do against NPCs.

## Pointers
- **Design:** SPEC.md, Multiplayer (queue, hidden pilot, turn timer, disconnect, hosting). CLAUDE.md, Spec changes not yet applied: a human's own name waits for live multiplayer, and the callsign is the name it uses; the lock-in tell.
- **Rules to reuse:**
  - src/rules/driver.ts: `Controller` (one `commit(view)` call) and `DriverHooks` (`events(side)` is what one side may see).
  - src/rules/run.ts: `nextEncounter`, `applyResult`, `lootOffer`.
  - src/rules/ghost.ts: `checkGhost`, `GhostBuild`.
  - src/rules/types.ts: `Pilot` and `seenPilot`.
  
  All of it is free of Phaser so the server can run it (CLAUDE.md rule 5), and the Encounter is plain data (rule 6).
- **The server:**
  - src/server/ghostServer.ts is the pattern: plain functions that tests call, with server.ts as the Node shell. Node 24 has no built-in WebSocket server; browsers and Node 24 both have the client.
  - The ghost server's address is a build setting (`VITE_GHOSTS_URL`). The match endpoint can live on the same server.
- **The client:**
  - src/client/EncounterScene.ts, `startEncounter`, which today calls `runEncounter` with a LocalController and the AI.
  - src/client/flow.ts, where a run's next fight starts.
  - src/client/ghosts.ts, for fetching from a server without ever waiting on it.
- **Hosting:** the owner's burndown sheet (https://claude.ai/artifact/LBN4UMjSgKMtEgKsVTz212) plans the ghost server's host. A Cloudflare Quick Tunnel carries WebSockets; Render's free tier sleeps when idle; Railway or a VPS stays up.
- **Size:** this is the biggest slice yet. Build it in this order, checking with the owner after each step:
  1. matching plus a server-run fight, tested headless;
  2. the client playing a remote fight;
  3. the queue, the timer and the three decisions above;
  4. deploy notes.

## Hand-back
**Partial, at the owner's request (2026-12-18):** step 1 of 4 (matching, and a fight the server runs, tested headless) is built and handed back so main can merge it before a refactor. Steps 2–4 (the client playing a remote fight, the queue and timer on screen, deploy notes) are not built; For main says where they stand. Merging this changes nothing a player sees: no client code calls `/pvp` yet, so the game plays exactly as today.

**The owner's decisions** (AskUserQuestion, 2026-12-18; they shape steps 2–3):
1. **Hiding the pilot, the wait:** *same wait every jump.* FIGHT ON plays a jump transition that lasts the queue's time for every fight, matched or not, so the wait never tells.
2. **The lock-in tell:** *fake timing, no indicator.* With a PvP server live, NPC and ghost commits wait a random human-like time from the round's start (`PVP.think`), so the reveal never comes the instant you commit. No "enemy has committed" indicator.
3. **The WebSocket server:** *the `ws` package*, as a server-only dependency bundled into `dist-server/server.mjs`, so deploying is still one file.

**What changed**
- `src/data/tuning.ts`: `PVP` (matchWithin 3, waitMs 10000, onTime 0.5, turnMs 30000, stepMs 20000, think 2500–12000 ms, server limits). The dev panel shows it as "Live PvP". WIKI.md doesn't print it, so `npm run wiki` changed nothing.
- `src/rules/pvp.ts`: `PvpEntry` (callsign, hull class, cards, the encounter about to start, the run's hull), `checkEntry` (`checkGhost` plus a whole hull from 1 to the class's run hull: all the server trusts), `asAnswer` (a commit or redraw from the wire), and the protocol both ends speak (`ToServer`, `ToClient`).
- `src/rules/run.ts`: `runHull`; `applyResult` now reads the encounter's end for one side (`encounterEnd`) and hands it to `applyEnd`, which a client with only its view will call. Behavior unchanged; the run tests pass as before.
- `src/ai/thinking.ts`: `thinking(controller)`, committing no sooner than a person's time into each round (a redraw still comes at once). The server's takeover AI uses it now; NPC fights will in step 3.
- `src/server/match.ts`: the matching rule as plain functions (`mayMeet`, `partnerFor`, `join`, `expire`, `leave`).
- `src/server/pvpFight.ts`: one fight. It builds the Encounter from both entries (`{ kind: 'human', callsign }` pilots, run hulls) and runs it with `runEncounter`. Each side gets only `viewFor`/`eventsFor` of its own side; after a kill, the winner's last step also carries the loser's deck (`enemyDeck`), and nothing else the view hides is sent. The driver waits for both screens to play each step ('ready', at most `PVP.stepMs`), so the round timer starts fairly. A prompt not answered within `PVP.turnMs` of the round's first one commits nothing and sends `timeUp`; a redraw gets a second prompt on the same round timer. A dropped player's ship is flown by the captain of a persona from their tier, on human timing capped at the round timer, and nobody is told.
- `src/server/lobby.ts`: connections in, queue, match, fight. Matched players are told their side and `startIn` (`PVP.waitMs`: both fights start when the later player's jump ends); an unmatched one gets `noMatch` and is closed; bad entries, silent connections and connections past `maxPlayers` are refused with a code.
- `src/server/pvpSocket.ts`: ws at `/pvp` on the ghost server's HTTP server, for the pages that may call `/ghosts` (`originAllowed`), with a message size cap and a ping to drop vanished connections. `server.ts` attaches it. `node.d.ts` types the `upgrade` event and the part of ws used.
- `vite.config.ts`: the SSR build bundles ws (`ssr.noExternal`) and writes `dist-server/licenses.md` (ws's MIT notice), as the game build does for Phaser.
- `package.json`: `ws` ^8.23.4 in devDependencies (bundled, so the server needs no node_modules).
- CLAUDE.md's layout names the new files.

**How to see it.** Nothing on screen yet. `npm run server` logs "live PvP at /pvp". To watch the queue answer, with the server running in another terminal: a Node client that joins with a seed ghost's build (as in the smoke test below) gets `queued` at once and `noMatch` 10 s later.

**Evidence**
- `npm run typecheck`, `npm test` (278 tests, 21 new), `npm run build` and `npm run build:server` pass.
- `tests/pvp.test.ts`: the matching rule (pairs within 3, nobody farther, the longest waiting first, a wait running out); the entry check; a whole fight between two fake clients flown by AI captains over six seeds, each client's run taking its end through `applyEnd` and a kill's winner getting the loser's deck; nothing sent to a side ever holds the encounter's private keys (`ships`, `deck`, `pilots`, `rng`, `commits`), the enemy's hand or deck list before sensors show them, or the enemy's callsign before that side identifies them; a fight held at Long where no card only the enemy holds ever reaches the other side; a redraw's second prompt with a new hand on the same timer; the round timer (no answer → `timeUp`, an empty commit, round 2 asks again, a late answer ignored); the AI taking over a dropped ship to the end with nothing more sent to the dropped side; the lobby (matching, oldest first, `noMatch`, refusals, a queued player leaving, a matched player's ship handed to the AI).
- `tests/pvpSocket.test.ts`: two Node WebSocket clients (the client browsers share) matched over a real ws server and playing a fight to the end; a lone client told `noMatch`; a message past the limit closing the connection (1009); which origins and paths may upgrade.
- The built file, run by hand: `PORT=8799 node dist-server/server.mjs`, and a client joining with a seed ghost's build printed `0.0s {"t":"queued"}`, `10.0s {"t":"noMatch"}`, `closed`.
- No new sentences for the player: step 1 adds no text, so there are no `[write: …]` placeholders yet.

## For main
**The rest of this slice (steps 2–4), for whoever continues it after the refactor.** Its Done-when still holds for them; the decisions above are made. The plan as it stood:
- **Step 2, the client plays a remote fight.** A `src/client/pvp.ts` beside `ghosts.ts`: a `PvpClient` on the same base URL as the ghost server (http(s) → ws(s), path `/pvp`), whose queue call never rejects and resolves to *offline* (no server, can't connect: play today's game at once, no wait), *none* (queued, nobody came: the contact `nextEncounter` gives, after the same wait) or *match* (a `RemoteFight`: its side, its messages in order, `answer(seq, a)`, `ready(seq)`). In EncounterScene, the `onEvent` handler in `startEncounter` becomes a method taking the player's side (it hard-codes side 0 in about six places: `view(0)`, `events(0)`, `ev.target === 0`, `applyResult(this.run, e, 0)`; the rest of the scene already reads `v.side`). A remote fight feeds it the server's steps and answers 'ready' when each has played; a prompt goes through a `LocalController`, as local input does, and its answer is sent. The run advances with a small `startPvp(run)` (status fighting, encounter + 1, ghost kept) and takes the end through `applyEnd` with the last view's hull and the step's `enemyDeck`.
- **Step 3, the queue, the timer and the decisions.** A jump-transition scene between FIGHT ON (and the ship screen's launch) and the fight, only when a server is configured. Its length: a match starts at `startIn` from the 'matched' message; an unmatched jump ends at `waitMs` with chance `PVP.onTime`, else up to `waitMs` later, matching a matched player whose partner joined later (see Noticed, 1). With a server live, NPC and ghost controllers are wrapped in `thinking`. The round timer shows while a prompt is open (`ms` from the prompt); `timeUp` drops the prompt and says so. New words as `[write: …]` placeholders: the jump transition, the round timer, time running out, a lost connection.
- **Step 4, deploy notes** in scripts/README.md, The ghost server: WebSockets need a host and proxy that pass upgrades (`/pvp`) and TLS (wss://, since itch serves HTTPS); a Cloudflare Quick Tunnel carries them; Render's free tier sleeps; Railway or a VPS stays up.

**SPEC changes wanted** (Multiplayer), once the client is built: the queue as built (every jump waits the same, `PVP.waitMs` plus the matched-start rule), the round timer's numbers, NPCs taking a person's time to commit when a server is live, and the lock-in indicator left out (CLAUDE.md, Spec changes not yet applied, can drop that item then).

**Noticed**
1. **The same-wait rule needs a tail.** Two players are matched when the later one joins, and their fight can only start when the later one's jump ends, so the earlier one's jump runs up to twice `waitMs`. To keep that from telling, unmatched jumps should vary the same way: half end at `waitMs`, the rest run up to `waitMs` longer (`PVP.onTime`, already in tuning.ts). Mean jump about 12.5 s. Proposed to the owner in the step-1 check-in; not yet confirmed.
2. **The hull bar tells a human from Long.** NPC and ghost contacts arrive at 15–25% of max hull (`RUN.contact`) so a fight takes about 5 rounds; a player arrives with their run hull, usually far higher. That names a human before Close does, and PvP fights will run longer. Changing it is a change to the run's rules (out of this slice's scope): the owner's call.
3. **Your own connection dropping mid-fight.** The server's AI flies your ship to the end, but your client never learns the result. Proposal: the fight ends for you as if you had disengaged with no toll, at the hull you last saw, and the result box says the connection was lost. The alternative, counting it as destroyed, punishes a real network drop. Not yet confirmed by the owner.
4. **npm in the sandbox:** `npm install` fails with EROFS on `~/.npm/_cacache`; `npm install --cache "$TMPDIR/npm-cache"` works. `npm ci` reads the cache and is fine.
