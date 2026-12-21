---
status: merged
branch: slice/28-offline-jump
worktree: .worktrees/28-offline-jump
port: 5201
started: 2026-12-21
merged: 2026-12-21
---
# Every jump to a fight plays the hyperspace jump, server or not

**From:** slice 24's For main (proposal: "a short offline jump for every jump with no server").

## Goal
With a live server, each fight opens through the hyperspace jump; without one, the game cuts straight to the fight. One look everywhere: a short jump on every jump, so offline play gets the travel too.

## Done when
- With no server configured (or one that is down), FIGHT ON and the ship screen's launch play the hyperspace jump with a short ETA (a tuning number, a few seconds), and it always arrives: no queue, no interdiction.
- Its countdown says the arrival is near, honestly: it counts the short ETA.
- The jump still can't be skipped with a server up. Offline it may be, with Space, since no wait tells anything there: the builder's call, written down.
- `npm run shots` play mode still reaches the fights (its menu steps may need the jump). `npm run shots:set -- --compare main` shows the fights themselves unchanged; Hand-back lists any picture that differs and why.

## Pointers
- src/client/HyperspaceScene.ts and hyperspace.ts (`JumpClock`, `etaMs`), src/client/flow.ts (where a jump starts), scripts/shots.mjs (play mode's menu steps).

## Hand-back

**What changed.** Every jump to a fight, FIGHT ON and the ship screen's LAUNCH alike, now plays the hyperspace jump. While a live server is up it is the jump slice 24 built, over the queue. With no server configured, or one down at its last check, it is a short jump: no queue is joined, nothing can interdict it, and it always lands in a plain fight (`fight()` in src/client/flow.ts: the wait answers `offline` at once and lands through the same `landing` a lost server does).

- **The short ETA** is `UI_TIMING.jump.offlineEtaMs`: 3500 ms, so with the 1.5 s drop-out the jump lands 5 s after it starts: the drive charging (1.6 s), about 1.9 s of tunnel, then the drop-out. The dev panel's NUMBERS tab tunes it. The countdown is the scene's own, from the clock: it reads 00:05 as the hologram flickers on and runs out as the jump lands (the hologram fades out during the drop-out, as on the live jump).
- **No skip offline either: my call.** The jump is about 5 s. A skip key would need a hint on screen (a new sentence for you to write), and it would make the offline jump look and behave unlike the live one, against "one look everywhere". If it feels long in play, lower `offlineEtaMs` first. A skip is a few lines if you want one after playing.
- **No new player text.** The hologram's sentences fit both jumps. Only the comment over `TEXT.hyperspace` changed.
- `?screen=hyperspace&offline` (dev sample) opens the short jump, so the shots tool can shoot it.
- Tests: flow.test.ts walks every launch and FIGHT ON through the short jump (always arrives, at the short ETA, into a plain fight). pvpFlow.test.ts's "straight to a local fight" test is now the short jump with no server or a down one, its fake queue primed to answer a match, so a queue joined by mistake would show as an interdiction. hyperspace.test.ts holds the short jump's countdown to its arrival, for whatever `offlineEtaMs` is set to.

**How to see it.** In a terminal in this worktree: `npm run dev` (port 5201), with no `npm run server` running. START, then LAUNCH: the 5 s jump, then the fight. Finish a fight and press FIGHT ON: the jump again. With `npm run server` running in another terminal, jumps are the live ones again: the 11.5 s countdown and the queue.

**Evidence.**
- `npm run typecheck`, `npm test` (429 passed) and `npm run build` pass.
- `npm run shots -- --seed 7 --turns 1,end`: play mode reaches the fight with no change to the tool. It already waits through any scene that isn't the title or the ship screen, so it waits through the jump.
- `npm run shots -- --screen hyperspace --query offline=1 --settle 300 --out shots/offline-300` (and 2600, 4200, 4900): the hologram reads 00:05 at 0.3 s and 00:03 at 2.6 s in the tunnel; the drop-out flash comes at 4.2 s and the stars are back at 4.9 s. I looked at each picture.
- `npm run shots:set -- --compare main`: **347 of 373 pictures differ, all of them play-mode fights, and the fights themselves are unchanged.** main is f5000de, this branch's base.
  - Both sides took the same 373 pictures, so every fight lasted the same number of rounds.
  - The 26 that match are exactly those that don't go through a launch: the 7 sample screens, the 11 tutorial pictures, the 5 hyperspace samples and the 3 `--watch` pictures (watch opens its fights directly).
  - The 347 differ because each fight now opens about 5 s later in game time. What moves with game time is drawn differently. I checked where the differing pixels fall with a one-off comparison in my scratchpad (not committed):
  - 224 differ only inside the viewport: the stars drifted, the enemy ship is at another point of its bob, and the sensor static crawls differently.
  - Of the 67 prompt and end pictures, 58 differ only inside the viewport. 9 also differ outside it, none in content: the 5 `?live` prompts (the round timer's glow along the screen's edge), 2 single pixels on the viewport's bottom border (point-card-7, point-picked-7 turn 1), and the 2 redraw-7 prompts. In those, the freshly dealt fifth card sits a fraction of a pixel off (edge differences up to 57 levels, the same card and text).
  - 114 of the 280 mid-round (`--during`) pictures also differ outside the viewport. These are camera shake and effects in flight. In cards-1 turn 4 at 2900 ms, the whole frame is shaken a few pixels differently, with the same log, the same "Torpedo −2" and the same hull. That shake and spark scatter draw on game time and `Math.random` is inference from the code (Phaser's shake, fx.ts's `rand`). I didn't trace which.
  - Pairs I compared by eye, the same fight in each: cards-7 turn 2, redraw-7 turn 1, live-3 turn 3, cards-1 turn 4 at 2900.
  - Once this merges, main's set matches itself again.

## For main

- **SPEC.md**, Live PvP (the paragraph built 2026-12-19): replace "With no server, or one that is down, jumps go straight to the fight as before." with "With no server, or one that is down, every jump is still the hyperspace jump: a short one (`UI_TIMING.jump.offlineEtaMs`, landing about 5 s in) that always arrives, with no queue, no interdiction and no skip (slice 28)."
- **The shots set** can only say a picture differs. A change that moves game time, as this one does, makes hundreds differ with no way to tell ambient motion from content. To show the fights unchanged, I ran a one-off per-region comparison (differing pixels inside and outside the viewport, plus the largest channel difference in a box). If such changes will recur, main could give `shots:set --compare` a region report. Your call; tooling is main's.
- **Set entries for the short jump**, if you want it in the set: `--screen hyperspace --query offline=1 --settle 2600` (the countdown in the tunnel) and `--settle 4200` (the flash). I left shots-set-commands.mjs alone.
- **Seen, not changed (from slice 24):** with a server configured but not yet checked when you launch (`pvp.up` still null), the jump takes the live ETA. If the server is unreachable, the queue answers offline after `PVP.connectMs` (3 s), but `JumpClock.arrive` holds the drop-out to the 10 s ETA, so the countdown runs its full 11.5 s for nothing. The check runs at the title and after each fight, so this needs a launch within about 3 s of either. A small follow-up could cut that jump to the short one once the queue answers offline.
