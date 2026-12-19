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

## This is an overnight job: build every part back to back, then hand back once
The owner (2026-12-18): "set it up to do all 3 parts back to back before asking for review, this is an overnight job". Nobody is there to answer, so:
- **Don't stop between parts, and don't ask the owner anything** (no AskUserQuestion). 22's plan said to check in after each step. That no longer holds: build parts A to E below in order, commit as you go (CLAUDE.md rule 3, one feature per commit), and hand back once, at the end.
- **When a choice comes up that you would have asked about, make it.** Take the option closest to the decisions below and to SPEC, write it down, and keep going. Hand-back lists every such call under **Decided overnight**, each with the alternative, so the owner can reverse it in the morning.
- **If a part can't be finished** (a blocker you can't get round), commit what works, keep everything else passing, write down where it stands and what blocks it, and go on to the next part if it doesn't depend on the stuck one. A partial hand-back that says so beats a stalled session.
- **Local fights must keep working at every commit.** Typecheck and tests pass at each commit, not just at the end.

## The owner's decisions (2026-12-18, before the start)
These are 22's three decisions in its Hand-back, which still hold: every jump waits the same; fake timing, no lock-in indicator; the `ws` package. And the answers to 22's Noticed 1–3:
1. **The jump's tail: vary every jump.** A matched player's jump can run up to twice `PVP.waitMs`, so unmatched jumps vary the same way: half end at `waitMs`, the rest up to `waitMs` later (`PVP.onTime`, already in tuning.ts). The mean is about 12.5 s.
2. **The hull bar: hide the enemy's hull until Close.** It becomes sensor information, revealed at the hand's level, as their hand is. This changes every fight, not just PvP. Part A.
3. **Your own connection dropping mid-fight: a free disengage.** The fight ends for you as if you had disengaged, with no toll, at the hull you last saw: no win and no loss. The result box says the connection was lost (a `[write: …]` placeholder).

## Done when
- **Part A: the enemy's hull is hidden until Close** (decision 2). Build it first, on its own commits, before any PvP work:
  - **Rules:** a reveal level for the enemy's hull in tuning.ts, `TUNING.reveal.hull: 3`, the hand's level. Below it, `PlayerView` carries no number that gives their hull away: hull, max hull and start hull. Close shows it, and so does an Active Scan at Medium; a Jammer lowers it, as for the other reveals. Whatever else in the view or the events would give the number away has to hide too. That includes the forecast: `forecast` sets the view out as an encounter, so it needs a stand-in for the hidden hull, and no projected number may let the true one through.
  - **The screen:** the enemy's hull bar and number show sensor static below that level, captioned as the other hidden panels are, with existing words where they fit. The cheat sheet's sensor rows and SPEC's reveal table gain the hull at Close. The cheat sheet changes in the code (screenText.ts); SPEC's table goes under For main.
  - **The AI:** captain.ts reads `v.enemy.hp` and `startHp` to judge the race (`runs`) and the finishing blow (`finishWorth`). It flies from its view, so it must work with the hull hidden. Estimate from what the view shows, such as the class's hull and the damage it has seen land. Keep its play as close to today's as you can. Run `npm run roster -- --fights 4000` and `npm run runs -- --runs 2000` before and after, and put the numbers in Hand-back: fight length, disengage share, hull-class scores, how long runs last. If the hull classes spread past about 45–55%, say so. Retune only if it is clearly broken, and list any retune under Decided overnight.
  - **The tutorial:** `tests/tutorial.test.ts` still walks it whole. If a step points at or speaks of their hull while it is hidden, say so in Hand-back and leave the words to the owner.
  - **The server:** `tests/pvp.test.ts`'s check that nothing private reaches a side now covers the hidden hull too.
- **Part B: the baseline.** Once part A is in, take slice 23's screenshot set (its Hand-back lists the 31 commands) and keep the hashes. From here on, a fight with no server configured must keep those pictures byte-identical at every commit to the end.
- **Part C: the client plays a fight it doesn't run.** This is 22's step 2, as its For main lays out: a `PvpClient` beside ghosts.ts whose queue call never rejects (*offline*, *none*, *match*). The scene takes its side from the server and plays the server's steps through the same path local fights use. Your commits and redraws go to the server. The run takes the end through `applyEnd`, with the loser's deck for the loot after a kill.
- **Part D: the queue, the timer and the decisions.** This is 22's step 3, with decisions 1 and 3 above:
  - with a server configured, a jump transition that lasts the same however the queue ends. **It is a hyperspace jump cutscene** (the owner, 2026-12-18: "the matchmaking queue is a scene to fill with something narrative or aesthetic, I'm thinking like a hyperspace jump cutscene would do well for taking up 10ish seconds"):
    - your ship leaving normal space, a hyperspace stretch, and dropping out into the fight;
    - drawn in the game's own style: vector art from ships.ts and the starfield, in the palette's colors (P), with effects in the manner of fx.ts. Original, not modeled on any film or game's hyperspace;
    - the stretch holds or loops for as long as the queue runs (from `waitMs` to twice it, decision 1). The drop-out begins only when the fight's start is known, so the cutscene looks whole at any length and never shows the player whether a match was found;
    - no skip while a server is configured, since a skip would let the wait tell;
    - sound from the synth (`SOUNDS` in tuning.ts, built by synth.ts), say a rising drive into the jump and a thump on the drop-out. Music per the existing rule: the bridge plays between fights;
    - any words on it are `[write: …]` placeholders. It may have none.
    
    With no server configured, the game goes straight to the fight as today. A short offline version of the cutscene for every jump is a proposal for For main, not part of this slice;
  - NPC and ghost commits on human timing (`thinking`);
  - the round timer while a prompt is open, and `timeUp` dropping the prompt;
  - your own connection dropping mid-fight, ending as a free disengage (decision 3).
- **Both runs carry on**, as 22's Done-when says: hull, streak, haul, loot from the enemy's deck after a kill, and death ending the run. A finished run still uploads as a ghost.
- **Failure leaves today's game.** With no server configured, an unreachable server, or a connection dropped before matching, the game plays as today. A build without the server's address makes no network call.
- **Local fights are untouched after part A.** With no server, part B's screenshots stay byte-identical to the end.
- **Words** (CLAUDE.md rule 2): every new sentence (the jump transition, the round timer, time running out, a lost connection) is a `'[write: …]'` placeholder in src/data/text.ts, in the glossary's words (a round, not a turn; the enemy, not the opponent), and listed in Hand-back.
- **Numbers** are plain literals in tuning.ts (`PVP` already holds the server's), and `npm run wiki` is rerun.
- **Part E: deploy notes** (22's step 4) in scripts/README.md, The ghost server: the host and proxy must pass WebSocket upgrades at `/pvp` and serve TLS (wss://, since itch serves HTTPS). A Cloudflare Quick Tunnel carries them; Render's free tier sleeps; Railway or a VPS stays up.
- **Seen working:** the server plus two clients play a fight from both seats, each run taking the result. Hand-back shows a screenshot from each seat. In the sandbox the server and both clients must run in one command (each command has its own network). This slice may add a two-seat mode to scripts/shots.mjs, as slice 23 added `--during` (an exception to the README's "tooling is main's"). Document it in scripts/README.md.
- **The cutscene can be seen on its own:** a sample screen (`?screen=hyperspace` in sampleScreens.ts, with `--screen hyperspace` in the shots tool) opens it with no server. Hand-back shows it at a few moments (`--settle`): leaving, the stretch, the drop-out.
- Typecheck, tests, `npm run build` and `npm run build:server` pass. New logic without Phaser (the client's queue states, the jump's length, the end of a remote fight) has tests.

## Out of scope
- 22's Out of scope holds: accounts, friends, invites, chat, spectating, rejoining after a disconnect, matching on anything but encounter distance, anti-cheat beyond `checkEntry`, a ladder, and changes to the run's rules for PvP. Part A's hidden hull is the one rule change, and the owner chose it.
- Other ways to hide a human, such as how healthy contacts arrive (`RUN.contact`). Part A is the owner's choice. If the hull still tells, write it under For main.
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
