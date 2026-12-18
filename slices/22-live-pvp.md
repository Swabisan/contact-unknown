---
status: building
branch: slice/22-live-pvp
worktree: .worktrees/22-live-pvp
port: 5195
started: 2026-12-18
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
<Builder: what changed, how to see it (port, seed, what to look at), and the evidence.>

## For main
<Builder: SPEC changes you want, follow-up slices, anything you noticed outside this slice.>
