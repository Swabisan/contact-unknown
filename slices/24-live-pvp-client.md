---
status: review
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
### Review round (2026-12-19)
The owner reviewed the first hand-back and asked for changes, and played live fights on a local test: "functionality passes at least on a local test". Each change below is its own commit, and every commit passes typecheck and tests. The first round's record follows under its own heading; where this round replaced something there, it says so here.

#### What changed
- **The enemy's hull shows from Medium** (82770a0): `TUNING.reveal.hull: 2`, the deck list's level, so only Long hides it, and an Active Scan at Long shows it. The tests now read the band from `TUNING.reveal` instead of naming Medium or Close.
- **The Monitor carries an Active Scan in its core** (de7f785): "a good reason for monitor to have active scan". I also took the scan out of its pool, so a Monitor holds exactly one. The seed ghost build that had no scan gains one, since the core check would refuse it. On a deployed server, stored Monitor builds from before (no scan) now fail the client's check and are skipped; new runs replace them.
- **Any two players meet, and their fight starts at once** (1665084): no encounter window ("any player can encounter any player"). The player waiting longest meets the next to join. An empty queue still waits `PVP.waitMs` (10 s) for someone. Gone: `PVP.matchWithin`, `PVP.onTime`, the matched message's `startIn`, and `jumpTail`. The server starts the fight on the match. Its first step waits for both screens to play it (up to `PVP.stepMs`), so a jump still dropping out holds nothing up.
- **The jump is travel to the next system, and a match is an interdiction** (0df5c24):
  - A navigation hologram at the top reads `[JUMP DRIVE ACTIVE]` over `ARRIVING IN 00:12`, your words, counting down to the ETA: the queue's wait plus the drop-out. It flickers on as the jump starts, and holds at 00:02 rather than reach 00:00 while a late queue keeps it waiting.
  - Your deck runs down the left, a line per card. Point at one, or reach it with the arrows or Tab, and its panel shows on the right, as on the ship screen.
  - With nobody found, the jump drops out at its ETA. With a player found, the jump is torn open. The tunnel buckles out of line and turns violet, and a jagged rift opens across it behind your ship, with a new sound (`jumpInterdict`, a wrench). The hologram switches to a stuttering violet line (a placeholder). After 0.9 s (`UI_TIMING.jump.tearMs`) it drops out early, in a violet flash.
  - The scene now extends the kit's `Screen`, for the focus, keys, footer and music. The kit gains a `sky` flag so the jump keeps its own sky. H is off on the jump: the jump lands on its own time and would leave the how-to-play overlay open over the fight.
  - **A bug fixed on the way**: the scene started its timeline from its own clock, which Phaser refreshes only at the scene's first update. So a jump could open with a stale start and skip the drive charging. It now reads the game loop's clock, as the kit's input delay does.
- **The round timer shows across the screen** (557840c, d69ecdf): COMMIT's whole background drains with the time left, in place of the first round's thin line along its foot. A second bar drains across the gutter between their hand and your panel, and the edge of the screen left of the log glows and dims slowly (`UI_TIMING.roundPulseMs`) while the timer runs. The glow leaves the log out, so it frames the viewport and your panel and the countdown sits in its middle. With 10 s left (`roundWarnMs`), the bars and the edge turn red, the edge beats once a second, and the seconds left count down in the viewport's middle, large and translucent over the grid. Under `npm run dev`, `?live` fights the run's contact as a live fight with no server, so the timer can be seen and shot on its own.

- **A player whose connection drops disengages** (a87534c), instead of the AI flying their ship: "since players have more hull I think it would be more fair to disengage". The dropped ship commits a disengage at its first chance, the prompt open then included. While a disengage is blocked (a Scrambler on it, or a toll that would take its last hull) it commits nothing, and can be destroyed. The other player sees the enemy disengage, and wins as any disengage gives it: streak, no haul. The server finds out a player is gone when their socket closes, at once for a closed tab, or within 10–20 s for a network that vanished (a ping every `PVP.server.pingMs`, 10 s, and a connection that missed the last one is dropped). The dropped player's own run takes it as before: a free disengage at the hull last seen.

Replaced from the first round: the AI flying a dropped player's ship, the queue's random tail (decision 1, `PVP.onTime`, `jumpTail`), the drop-out at `startIn` (decision 11), the jump having no words, and "the jump runs 10–20 s" under How to see it. A jump now arrives at its ETA, about 11.5 s, or is interdicted.

#### How to see it
In this worktree, on port 5197:
- **The jump**: `http://localhost:5197/?screen=hyperspace` arrives at its ETA; `http://localhost:5197/?screen=hyperspace&interdict` finds a player 4 s in and tears the jump open. Point at your deck's lines, or use the arrows.
- **The round timer**: `http://localhost:5197/?live`, then START RUN and launch. Wait at your first prompt: the red countdown starts with 10 s left.
- **The real thing**: `npm run server` in one terminal, `npm run dev` in another, and the game at `http://localhost:5197` and `http://127.0.0.1:5197`. Launch a run in one, then in the other within 10 s: the second join interdicts both jumps into one fight. Launch one alone: it arrives at its ETA against its own contact, with the round timer running. Close one tab mid-fight: at the next reveal, the other sees the enemy disengage and wins.
- **Pictures** (look at them yourself; they land in git-ignored `shots/`):
  - `npm run shots -- --screen hyperspace --settle 3000`: the hologram at 00:09, your deck, the tunnel. `--settle 10750`: the drop-out's flash at the ETA.
  - `npm run shots -- --screen hyperspace --query interdict=1 --settle 4750`: the tunnel buckling violet, the rift opening, the hologram's placeholder line. `--settle 5500`: the rift wide as it drops out. `--settle 6200`: arrived.
  - `npm run shots -- --seed 7 --turns 1 --query live=1 --settle 8000`: COMMIT's background drained by a quarter, the gutter bar, the faint edge. `--settle 20100`: red, "10" in the middle of the glowing edge, which stops at the log. `--settle 26050`: "4".
  - `npm run shots -- --seats 2 --seed 7 --keys 1,2,3 --turns 1,end` (run at 557840c): both seats through interdicted jumps into one live fight. In the run I looked at, it went 16 rounds. Seat 1's `end` says ENEMY DESTROYED, "The pilot was Cobalt Anvil, a player", haul +100. Seat 2's says YOUR HULL IS GONE, "The pilot was Silent Hound, a player", and its `after` is the destroyed screen. The gutter bar shows in both seats' round 1.

#### Evidence
- **Tests**: 29 files, 347 tests pass. New or rewritten: the matching rule (anyone meets anyone, the longest waiting first), the lobby (a fight starts at once; a third player waits on), `tests/hyperspace.test.ts` (the ETA, the countdown and its format, holding while the queue runs late, the interdiction's tear and drop-out, the first word holding), the flow (the jump carries your deck and ETA; a match interdicts it), and a dropped player's ship (it disengages in round 1, its open prompt answered; one whose toll would take its last hull commits nothing and is destroyed; through the lobby, the other's fight ends with the enemy disengaged).
- **Screenshots**: a new baseline at de7f785, with both rules changes in: slice 23's 31 commands, 284 pictures. The hull at Medium and the Monitor's scan change what some seeded fights show and how long they run, so a few requested rounds no longer exist (293 before). Byte-identical at 0df5c24 (the jump), 557840c (the timer) and d69ecdf (the last code commit), each run from a clean copy of that commit. The shots tool runs with live PvP off, so none of its pictures meet the jump or the timer.
- **Sims**, before the review round (0aebe30) → after both rules changes (de7f785):
  - `npm run roster -- --fights 4000`: **Monitor 55% → 52%**, frigate 49% → 50%, ironclad 47% → 48%; corvette 49% and interdictor 51% unchanged. The Monitor disengages more (4% → 6% of its fights). Fights 6.2 → 6.1 rounds, 20% → 21% end in a disengage. Rook 57% → 56%.
  - `npm run runs -- --runs 2000`: median 4 encounters both; reach encounter 5: 65% → 63%. By class, reach 5: Monitor 55% → 53%, corvette 70% → 65%, frigate 71% → 69%, interdictor 69% → 68%, ironclad 59% → 60%. Haul lost p90 905 → 956.
- `npm run typecheck`, `npm run build` and `npm run build:server` pass.

#### Words for the owner
- `hyperspace.active` and `hyperspace.arriving` are your words as you gave them: `'[JUMP DRIVE ACTIVE]'` and `'ARRIVING IN {countdown}'`. `{countdown}` reads 00:12.
- New placeholders in src/data/text.ts:
  - `hyperspace.interdicted`: `'[write: the hologram once another player pulls your ship out of hyperspace early: the jump is interdicted, something is waiting]'`. It shows in place of both lines, in violet.
  - `hyperspace.deck`: `'[write: the heading over your deck list during the jump]'`
  - `hyperspace.footer`: `'[write: the keys on the jump: the arrows or the pointer show a card of your deck in full]'`. The kit adds "M sound on" after it.
- The jump's details panel reuses the ship screen's sentences: `ship.pointAt` ("Point at a card to see it in full.") and `ship.panelHeader` ("the {hull} carries {count}").
- The countdown in the fight's middle is a bare number, with no words.

#### Decided in this round
Each with the alternative I didn't take.
1. **The scan left the Monitor's pool** as it went into the core. Alternative: keep the pool's, for a chance of a second scan.
2. **An interdiction tears for 0.9 s before the drop-out**, so it reads as a pull. Alternative: drop out at once, which looks like a glitch.
3. **A player found while the ship is still leaving** tears the jump once the stretch begins, so every jump enters hyperspace before it is torn.
4. **A queue lost to a dropped server also arrives at the ETA**, so the countdown never jumps. Alternative: drop out at once (about 4 s), as before.
5. **The countdown includes the drop-out**, and holds at 00:02 while a late queue keeps the jump waiting, never showing 00:00 before the drop-out. Alternative: count to the drop-out's start.
6. **The round timer's colors**: the gutter bar in the text color, red in the last 10 s. The edge glow is faint while the timer has time (alpha 0.05 to 0.15) and strong when it beats. Make the calm glow stronger if it reads too quietly.
7. **The countdown number sits over the viewport's ship and grid**, translucent (30% to 70%), rather than behind the ship, where the viewport's background would hide it.
8. **`?live`** as a dev-only query, so the timer can be seen and shot without a server.
9. **The jump's deck** works as the ship screen's does: lines with hover, focus and a details panel. Enter on a line only keeps its details up.
10. **H is off on the jump** (above).
11. **A dropped ship that may not disengage commits nothing** until it may, and can be destroyed (a kill pays the other player). Alternative: let the AI fly it only while it can't disengage, which brings back the hull problem for those rounds.
12. **The dropped ship disengages at once**, with no person's time to commit. Its commit is hidden until the reveal, so nothing tells the other player early.

### First round (overnight)
All five parts are built, A to E, plus the two-seat mode for the shots tool. Every commit passes typecheck and tests. With no server, slice 23's screenshot set stays byte-identical to part A's to the end (checked at five commits along the way, the last code commit among them).

#### What changed
- **The enemy's hull is sensor information** (part A; 62ba100, 9e8888f). `TUNING.reveal.hull: 3`, the hand's level. Below it, `PlayerView.enemy` carries `null` for hull, max hull and start hull, and `taken` (the hull your hits took, public anyway through the hit events) always. Close shows it, and so does an Active Scan at Medium; a Jammer hides it again. The hull bar is sensor static captioned "needs Close", as the other hidden panels are. The forecast seats the enemy at a stand-in hull no shot can reach. The sensors line and the cheat sheet say "hand, pilot and hull" at Close, and WIKI.md's reveal table gains "their hull". The AI guesses a hidden hull as its class's hull less `taken` (`enemyHull` in captain.ts).
- **The client plays a fight the server runs** (part C; 4fc33f5, c6e2d11). `src/client/pvp.ts`: `PvpClient.queue(entry)` never rejects and settles offline, none or match. A match's `RemoteFight` hands over the server's messages in order, and sends answers and readies. The fight screen plays the server's steps through the same `playStep` a local fight uses, from the side the server gave (the spots that hard-coded side 0 now read `view.side`). The run starts the encounter with `startLive` and takes the end through `applyEnd` (`remoteEnd`, with the loser's deck after a kill). A connection that drops mid-fight ends it as a free disengage at the hull last seen (`lostEnd`); one that drops before the first step plays the run's own contact, as today.
- **The hyperspace jump** (part D; fcb741c). `HyperspaceScene.ts`, with its timeline in `hyperspace.ts` (`JumpClock`, no Phaser). Your ship faces you while its drive charges and the stars stream away into the point behind it. A flash and a ring of light open into a tunnel of the game's octagons, which fall away behind the ship and warm from the grid's color to yours. The tunnel holds for as long as the wait runs. Once the fight's start is known, it rushes, flashes, thumps, and the stars snap back from streaks to points; then it fades to the fight. Two new synth sounds, `jumpDrive` (rising) and `jumpDrop` (the thump), and the bridge music. No words, and no key but M.
- **The queue** (part D; 288213d). With a server, the ship screen's launch and the jump's FIGHT ON go through the hyperspace jump, joining the queue as it starts. It lands by how the queue ended: against another player (a match drops out at `startIn`, when the fight starts), against the run's own contact (nobody came: `jumpTail`, decision 1), or as today (the server was lost on the way). The client asks whether the server is up at the title and after each fight (`check`), so a jump to a server that is down goes straight to the fight as today.
- **The round timer and a person's time** (part D; 2e2c777). In a live fight, a thin bar drains along COMMIT's foot while your prompt is open, turning danger red with `UI_TIMING.roundWarnMs` left. A remote fight's timer is the server's (`ms`, then `timeUp`). When it is up, the prompt drops and the status line says so. After a queue that met nobody, the scene keeps the timer itself (`PVP.turnMs`, committing nothing when it runs out) and wraps the contact's captain in `thinking`, so the fight behaves as a fight against a player does.
- **The shots tool** (5ead04a, c8bc0f3): `--screen hyperspace`, and `--seats 2`, a live fight from both seats against a live server in the same command (scripts/README.md, Screenshots). Its normal mode now runs with `VITE_PVP=off`, so its pictures never wait on a queue, whether or not a server runs on the machine.
- **Deploy notes** (part E; e33f5b1) in scripts/README.md, The ghost server: what `/pvp` is, WebSocket upgrades over TLS (Caddy as is, nginx's three lines), one copy only, and where to host it: a VPS or Railway; Render's free tier sleeps; a Cloudflare Quick Tunnel for an evening from the owner's machine.
- CLAUDE.md is updated for all of it (fd8d663).

#### How to see it
In this worktree, on port 5197:
- **The jump alone**: `npm run dev`, then `http://localhost:5197/?screen=hyperspace`. The sample queue answers 4 s in, then a fight opens.
- **The real thing**: `npm run server` in one terminal and `npm run dev` in another. Open the game at `http://localhost:5197` and at `http://127.0.0.1:5197` (two hosts keep separate saves and callsigns), and launch a run in each within 10 s of the other. Both jumps drop out together into one fight, each from its own seat. Launch only one and it meets nobody: the jump runs 10–20 s and lands against the run's own contact, with the round timer and the contact taking its time. Stop the server and play on: from the next fight's end (or the title) jumps go straight to the fight again. With no server running, `npm run dev` plays as today: the check at the title finds none long before you can launch.
- **Pictures** (look at them yourself; they are in git-ignored `shots/`):
  - `npm run shots -- --screen hyperspace --settle 800`: leaving (stars streaming away behind your ship, its drive glowing); `--settle 3000`: the tunnel of octagons; `--settle 4400`: the tunnel rushing as the drop-out begins; `--settle 4700`: its flash; `--settle 5000`: the stars back as short streaks, the ring of light running out.
  - `npm run shots -- --seats 2 --seed 7 --keys 1,2,3 --turns 1,2,end`: both seats in one live fight. `seat-1-seed-7-turn-1.png` and `seat-2-…` show two different decks and the enemy's hull behind static; the round timer runs along COMMIT. In the run I looked at, it went 17 rounds: seat 1's `end` says ENEMY DESTROYED, the pilot "Cobalt Anvil, a player", haul +100, and its `after` is the loot screen offering four cards of seat 2's deck (Web and Tractor among them). Seat 2's `end` says YOUR HULL IS GONE, the pilot "Silent Hound, a player", and its `after` is the destroyed screen, the run over. Its pictures can differ from run to run (real time).
  - **A dropped connection**, checked with a throwaway copy of the tool (not committed) that closed seat 1's socket at its round 3 prompt: seat 1's result box shows the two connection-lost placeholders, and CONTINUE opens the jump screen with the run at the hull it had (35/36, no toll, streak 0, encounter 2 next); the jump's existing words say "You disengaged. The fight cost you 1 hull." Seat 2 fought on against the server's AI, which still showed as the player "Silent Hound", and was destroyed in round 11.

#### Evidence
- **Screenshots, byte for byte**: slice 23's 31 commands, run in their own folders (293 pictures; commands that differ only in `--keys` would overwrite each other's files otherwise), hashed at 9e8888f (part A done) as the baseline. Identical at c6e2d11, 288213d, 2e2c777, fd8d663 and c8bc0f3 (the last code commit), each run from a clean copy of that commit. The commits between only add code nothing calls without a server, or tooling and docs, and each is contained in a later one that was checked.
- **Tests**: 29 files, 342 tests pass (316 after part A). New: `tests/pvpClient.test.ts` (the queue's three answers against a fake, the URL, a match's messages in order, the server check, the jump's tail, `startLive`/`remoteEnd`/`lostEnd`, and two clients against the real lobby over Node's WebSocket), `tests/pvpFlow.test.ts` (the jump to a fight with a live server, through a fake client), `tests/hyperspace.test.ts` (the jump's timeline, and every queue answer dropping out between `waitMs` and twice it). Added to: rules (hidden hull at each level, scan and jammer, `taken`), forecast (no projected number moves when the enemy's hull is hidden), pvp (no hidden hull on the wire), captain (`enemyHull`), screenText (the sensors rows, the time-up status), tutorial.
- `npm run typecheck`, `npm run build`, `npm run build:server` pass. The release bundle holds no server address: its `PvpClient` endpoint is null and `check` and `queue` call nobody.
- **Part A's sims**, before → after:
  - `npm run roster -- --fights 4000`: **byte-identical** (NPC fights at class hull: every guess is exact). 6.2 rounds, 49% last 4–6; 80% end in a kill, 17% both destroyed, 20% in a disengage. Hull classes: corvette 49%, frigate 49%, **monitor 55%**, interdictor 51%, ironclad 47%: monitor sits at the edge of 45–55%, as before this slice.
  - `npm run runs -- --runs 2000`: median 4 encounters both, p10 2, p90 7; reach encounter 5: 63% → 65%. Haul lost p90 1102 → 905. By pilot, reach 5: Marrow 56% → 59%, Quorne 63% → 67%, Rook 72% → 69% (Rook's median 5 → 4). By class, reach 5: corvette 71% → 70% (median 5 → 4), frigate 69% → 71%, monitor 54% → 55%, interdictor 65% → 69%, ironclad 58% → 59%. By encounter: at 1, kills 79% → 82% and they ran 20% → 16%; at 5, kills 40% → 34% and you ran 18% → 22%. Rounds per fight 4.9 → 5.0 at encounter 1, 3.8 → 3.7 at 5. Why: each AI now guesses a hidden hull at its class's hull. A contact arrives with less, so your ship's AI expects a longer race and runs a little more; a contact guesses your run hull low, so it runs a little less. Not clearly broken, so no retune.
- **The tutorial** walks whole. Its fight's last steps are at Close, where the hull shows; no step points at or names their hull while it is hidden.

#### Words for the owner
New placeholders in src/data/text.ts:
- `fight.result.connectionLost`: `'[write: the result box title: your connection was lost]'`
- `fight.result.connectionLostLine`: `'[write: the fight ends for you as if you disengaged, with no toll and no winner; your run goes on with the hull you had]'`
- `fight.status.timeUp`: `'[write: the round timer is up and you had not committed: your ship commits nothing this round, and you wait for the enemy]'`

The jump has no words, and the round timer is a bar with no number or label. After a lost connection, the jump screen shows the outcome of a disengage in its existing words ("You disengaged. The fight cost you 1 hull."); you may want a line of its own there. If you want a number of seconds beside it, it needs a sentence with a `{seconds}` slot.

A reword to review: `fight.reveals` was one phrase per level (`['hull class', 'deck list', 'hand and pilot', 'stored energy']`) and is now one word per thing (`hullClass: 'hull class', deckList: 'deck list', hand: 'hand', pilot: 'pilot', hull: 'hull', energy: 'stored energy'`), joined per level with `joinAnd`. So the sensors line and the cheat sheet's row at Close read "hand, pilot and hull" where they read "hand and pilot".

#### Decided overnight
Each with the alternative I didn't take.
1. **The AI's guess at a hidden hull**: its class's hull less `taken`, at least 1. Alternative: the class's hull at the run's scale (3×) less `taken`, which would overestimate contacts more; or the true hull, read past the view, which would break "the AI flies from its view".
2. **The forecast always seats the enemy at a stand-in hull**, shown or hidden, so the projection never depends on whether the hull shows. Alternative: the true hull when shown. No number on screen changes either way today (nothing projects the enemy's hull), and this way no future one can leak it.
3. **`taken` is in the view always.** It only adds up the hit events you already see. Alternative: leave it out and have the AI re-add the hit events itself.
4. **`TEXT.fight.reveals` keyed per thing** (above), so moving a reveal level in tuning.ts moves its words. Alternative: keep one phrase per level and edit level 3's to "hand, pilot and hull".
5. **The client asks whether the server is up before each jump** (`check`, at the title and after each fight), so an unreachable server plays as today with no jump. Alternative: start the jump blind and land as today when the queue answers offline. That shows a short jump on every jump to a dead server, which the slice's "an unreachable server plays as today" rules out.
6. **An offline answer still finishes the jump it started** (the check was stale): leave, its shortest stretch, drop-out, about 4 s. Alternative: cut to the fight mid-jump.
7. **`npm run dev` looks for a server on port 8787 (as ghosts do), so it plays the jump whenever `npm run server` runs.** Alternative: live PvP only with `VITE_GHOSTS_URL` set explicitly. `VITE_PVP=off` turns it off alone.
8. **After a queue that met nobody, the contact commits on a person's time and the round timer runs** (`live` in EncounterData). Without it, a contact that commits at once with no timer would say "this is no player" the moment the fight starts. After an offline answer the fight is today's (no timer, no thinking). Alternative: thinking only, no timer.
9. **The local round timer commits nothing when it runs out**, as the server does, and its bar drains from `PVP.turnMs` at the round's first prompt; a redraw keeps the same round's timer. Alternative: restart it after a redraw.
10. **The shots tool runs with `VITE_PVP=off`** (new env switch, typed in vite-env.d.ts). Alternative: `VITE_GHOSTS_URL=` (empty), which also hides the title's callsign and so changes the title pictures.
11. **The drop-out begins at the fight's start** (`startIn`), so the first step can arrive while the drop plays (the scene buffers it). Alternative: drop out `dropMs` earlier, ending exactly at the start.
12. **Jump numbers**: leave 1.6 s, shortest stretch 0.6 s, drop-out 1.5 s, a ring every 230 ms, the flash 45% into the drop (`UI_TIMING.jump`); `PVP.connectMs: 3000`; `UI_TIMING.roundWarnMs: 10000`. All first guesses.
13. **The cutscene's look**: the camera ahead of your ship, looking back, the world falling away behind it into the vanishing point the ship hides, and the tunnel made of the game's octagons. Original; it is all ships.ts's art, the palette, and the starfield's way with stars. Alternative: a side view with the ship streaking across.
14. **A drop before the first step** (matched, then the connection closes before the fight starts) plays the run's own contact at once, as today, with no timer. Alternative: a lost-connection result with no fight.
15. **One commit for the round timer and the person's time**, since both are "a fight through the queue plays as a live one" and share the `live` flag.

## For main
- **SPEC, the reveal table** (Screen, or wherever the sensors levels are listed): level 2 (Medium) shows the deck list **and the enemy's hull** (`TUNING.reveal.hull`). The enemy's hull is sensor information, hidden only at Long, so an Active Scan at Long shows it.
- **SPEC, the Monitor**: Active Scan is in its core, not its pool.
- **SPEC, Multiplayer, Disconnect** ("the AI takes over the absent ship"): a dropped player's ship disengages at its first chance, and commits nothing while a disengage is blocked (the owner, 2026-12-19: a player's ship flown by the AI brings a player's hull to the other's fight).
- **SPEC, Multiplayer** (slice 22's list, as built after the review round): any two players in the queue meet, wherever their runs are, the longest waiting first, and their fight starts at once. An empty queue waits `PVP.waitMs` for someone. The jump is travel to the next system: a navigation hologram counts down to its ETA, and your deck shows to read on the way. A player found interdicts the jump, tearing it open early in the enemy's color. No skip. The round timer (`PVP.turnMs`, nothing committed when it runs out) drains COMMIT's background and a bar across the gutter between the hands, and glows at the edge of the screen left of the log, with a countdown in the last `roundWarnMs`. NPCs and ghosts take a person's time to commit (`PVP.think`) when a server is up and the queue met nobody. No lock-in indicator. Your own connection dropping mid-fight is a free disengage, with no toll, no win and no loss. CLAUDE.md's "Spec changes not yet applied" now says these are built; drop both items once SPEC has them.
- **Proposal: free-text callsigns, as their own slice** (the owner: "players would wanna write their own callsigns"). Today callsigns come only from text.ts's word lists, so there is nothing to moderate. Free text needs: a text field on the title (the kit has none: a DOM input over the canvas, or a typed field drawn in Phaser), and the server's `checkGhost` and `checkEntry` taking it. It also needs moderation: a length cap, a character set (letters, digits, spaces), and a word filter on the server, since the server is what shows a callsign to other players. Ghosts carry callsigns too, so stored builds would need the same check on fetch.
- **Proposal: players as boss fights, an A/B test** (the owner: "something ominous like 'Something feels off about this ship', perhaps that's achieved by the existing tells, so it's a potential candidate for AB testing"). The interdiction now announces a player before the fight. The open question is whether the fight itself should say more: for example a line in the result box or the sensors row once a player is identified, against none.
- **Proposal for LATER.md** (the owner: "a potential LATER feature"): when several players wait in the queue, downweight those who just fought a live fight, so playing at off hours, when the queue is thin, gives no high-score advantage. `partnerFor` in src/server/match.ts is where it would go; the server keeps nothing about a player between connections today, so it needs a short memory of who just fought (by callsign, or a token the client keeps).
- **The sound lab**: three new sounds (`jumpDrive`, `jumpDrop`, `jumpInterdict`). Rebuild it (`npm run sound-lab`) and update its artifact after the merge.
- **Proposal: a short offline jump** for every jump with no server (the slice left it out): the same scene with a short ETA, so jumps look the same everywhere. It takes any wait: `etaMs` short and `wait: () => Promise.resolve({ interdicted: false, next })`. Its countdown would say the arrival is near, honestly.
- **The shots tool's two-seat mode** externalizes `ws` and gives Vite its own cache folder in seats mode only (the plugin changes the prebundle hash, which would otherwise rebuild `node_modules/.vite` under any other dev server in the checkout).
- **The Monitor at 52%** in the roster, down from 55% with the scan in its core and the hull at Medium: inside 45–55% now.
- **npm in the sandbox**: `npm ci` failed here with EROFS on the npm cache; `npm ci --cache "$TMPDIR/npm-cache"` works. The slice's Pointers say `npm ci` works.
