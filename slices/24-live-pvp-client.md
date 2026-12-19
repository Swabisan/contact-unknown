---
status: building
branch: slice/24-live-pvp-client
worktree: .worktrees/24-live-pvp-client
port: 5197
started: 2026-12-19
---
# A run's next fight can be another player, played live from the jump screen

**From:** slice 22, split at the owner's request (2026-12-18) so the EncounterScene refactor (slice 23) could run between its server half and its client half. The owner: "start 24", after 23 merged and passed their playtest.

## Goal
Slice 22's Goal, unchanged: two players whose runs are within 3 encounters of each other may meet in a live fight, and each player's own run counts the result. Slice 22 built and merged the server half: the matching rule, fights the server runs, and the lobby at `/pvp` (merge 2dd732f). This slice builds the client, the queue, the round timer and the deploy notes, on the refactored scene.

## Done when
- **The owner answers three questions first** (AskUserQuestion, with a sketch where it helps), before the client work. These are 22's Noticed 1–3, in its Hand-back's For main:
  1. **The jump's tail.** A matched player's jump can run up to twice `PVP.waitMs`. Should unmatched jumps vary the same way (`PVP.onTime`: half end at `waitMs`, the rest up to `waitMs` later), so a long wait doesn't tell?
  2. **The hull bar.** A human arrives with their run hull, an NPC or ghost with 15–25% of max (`RUN.contact`), so the bar names a human from Long, and PvP fights run longer. Accept it, or change it? A change to the run's rules is the owner's call.
  3. **Your own connection dropping mid-fight.** 22 proposed: the fight ends for you as a disengage with no toll, at the hull you last saw, and the result box says the connection was lost. Or count it as destroyed?
- **The client plays a fight it doesn't run.** This is 22's step 2, as its For main lays out: a `PvpClient` beside ghosts.ts whose queue call never rejects (*offline*, *none*, *match*). The scene takes its side from the server and plays the server's steps through the same path local fights use. Your commits and redraws go to the server. The run takes the end through `applyEnd`, with the loser's deck for the loot after a kill.
- **The queue, the timer and the decisions.** This is 22's step 3:
  - with a server configured, a jump transition that lasts the same however the queue ends;
  - NPC and ghost commits on human timing (`thinking`);
  - the round timer while a prompt is open, and `timeUp` dropping the prompt.
  
  The owner's decisions in 22's Hand-back hold: every jump waits the same; fake timing with no lock-in indicator; the `ws` package.
- **Both runs carry on**, as 22's Done-when says: hull, streak, haul, loot from the enemy's deck after a kill, and death ending the run. A finished run still uploads as a ghost.
- **Failure leaves today's game.** With no server configured, an unreachable server, or a connection dropped before matching, the game plays as today. A build without the server's address makes no network call.
- **Local fights are untouched.** With no server, slice 23's screenshot set (its Hand-back lists the 31 commands) is byte-identical before and after this slice. Take the baseline before the first change.
- **Words** (CLAUDE.md rule 2): every new sentence (the jump transition, the round timer, time running out, a lost connection) is a `'[write: …]'` placeholder in src/data/text.ts, in the glossary's words (a round, not a turn; the enemy, not the opponent), and listed in Hand-back.
- **Numbers** are plain literals in tuning.ts (`PVP` already holds the server's), and `npm run wiki` is rerun.
- **Deploy notes** (22's step 4) in scripts/README.md, The ghost server: the host and proxy must pass WebSocket upgrades at `/pvp` and serve TLS (wss://, since itch serves HTTPS). A Cloudflare Quick Tunnel carries them; Render's free tier sleeps; Railway or a VPS stays up.
- **Seen working:** the server plus two clients play a fight from both seats, each run taking the result. Hand-back shows a screenshot from each seat. In the sandbox the server and both clients must run in one command (each command has its own network). A two-seat mode for scripts/shots.mjs, or a script beside it, is fair game.
- Typecheck, tests, `npm run build` and `npm run build:server` pass. New logic without Phaser (the client's queue states, the jump's length, the end of a remote fight) has tests.

## Out of scope
- 22's Out of scope holds: accounts, friends, invites, chat, spectating, rejoining after a disconnect, matching on anything but encounter distance, anti-cheat beyond `checkEntry`, a ladder, and changes to the run's rules for PvP. The one exception is if the owner chooses a change in question 2.
- Server changes beyond what the client needs. If the protocol needs one, keep src/server's tests passing and say why in Hand-back.
- Refactoring the screens further. 23's For main lists what was left as it is.

## Pointers
- **slices/22-live-pvp.md** is this slice's source:
  - its Done-when;
  - its Hand-back: what the server does and sends (`ToServer`/`ToClient` in src/rules/pvp.ts, `startIn`, `noMatch`, `timeUp`, `enemyDeck`, 'ready' per step);
  - its For main: the step-by-step plan, and the SPEC changes wanted once the client is built.
- **Where the driver meets the screen** (after slice 23): `startEncounter`, `onPending` and `onEvent` in src/client/EncounterScene.ts. The `onEvent` handler there hard-codes side 0: `view(0)`, `events(0)`, `ev.target === 0`, `ev.side === 0`, `applyResult(this.run, e, 0)`. `CardTable`, `ShotsInFlight` and `Choreography` work from a `PlayerView` and the events, so a view from the server feeds them the same way.
- **The run:** src/rules/run.ts's `applyEnd` (a client with only its view calls it) and `runHull`. The flow of screens is src/client/flow.ts.
- **The server's address** is the ghost server's (`VITE_GHOSTS_URL`; `npm run dev` without one looks for `npm run server` on port 8787). src/client/ghosts.ts is the pattern for never waiting on the server or showing its errors.
- **Sandbox:** `npm ci` works. `npm install` fails on npm's cache, and `npm install --cache "$TMPDIR/npm-cache"` works. A slice worktree has no battle song, so fights play the theme.

## Hand-back
<Builder: what changed, how to see it (port, seed, what to look at), and the evidence.>

## For main
<Builder: SPEC changes you want, follow-up slices, anything you noticed outside this slice.>
