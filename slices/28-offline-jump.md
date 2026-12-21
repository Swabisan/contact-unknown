---
status: building
branch: slice/28-offline-jump
worktree: .worktrees/28-offline-jump
port: 5201
started: 2026-12-21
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
