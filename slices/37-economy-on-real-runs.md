---
status: building
branch: slice/37-economy-on-real-runs
worktree: .worktrees/37-economy-on-real-runs
port: 5210
started: 2026-12-21
---
# The economy simulation plays the real run loop

**From:** the owner, 2026-12-21: "economy-sim should test the real run loop" (slice 25 noticed it modeled runs its own way).

## Goal
`npm run economy` models a run in its own code, while `npm run runs` plays the real one (`simulateRuns`). Two models of one loop drift apart. Make the economy simulation play the game's own run loop, so its sources and sinks are the game's.

## Done when
- scripts/economy-sim.ts plays runs through `simulateRuns` (src/ai/sim.ts), or what it is built on, with the AI flying your ship, instead of its own run model. Its player models (a good and a bad player: pace, when they extract) stay in the script, as numbers about the simulated person, and decide when a real run extracts, which `simulateRuns` doesn't do today: add extraction to it (or beside it), tested.
- Its report keeps its sections (sources and sinks, the 10-minute good-vs-bad comparison), now from real runs. Hand-back compares the numbers before and after and says what moved and why.
- scripts/README.md and CLAUDE.md describe it as it is. `npm test` and `npm run runs` still pass and read the same.
