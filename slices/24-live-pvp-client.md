---
status: draft
---
# A run's next fight can be another player, played live from the jump screen

**From:** slice 22, split at the owner's request (2026-12-18) so the EncounterScene refactor (slice 23) could run between its server half and its client half. Start this once 23 has merged.

## Goal
Slice 22's Goal, unchanged: two players whose runs are within 3 encounters may meet in a live fight, each result counting in each player's own run. Slice 22 built and merged the server half: the matching rule, fights the server runs, and the lobby at `/pvp` (merge 2dd732f). This slice builds the rest, on the refactored scene.

## Done when
- Slice 22's Done-when items for the client, the queue, the timer, words, numbers, docs and "Seen working" (slices/22-live-pvp.md), built as its For main lays out steps 2–4:
  - the client playing a remote fight (`src/client/pvp.ts`, the scene taking its side from the server);
  - the queue as a jump transition of the same length every jump, the round timer, NPC and ghost commits on human timing (`thinking`) with a server live;
  - deploy notes for WebSockets in scripts/README.md.
- The owner's three decisions are made (22's Hand-back): every jump waits the same; fake timing, no lock-in indicator; the `ws` package.
- Before the client work, the owner answers 22's Noticed 1 (the jump's tail), 2 (the hull bar telling a human from Long) and 3 (your own connection dropping mid-fight).

## Pointers
- slices/22-live-pvp.md: its Done-when, Hand-back (what the server does and sends) and For main (the step-by-step plan, where side 0 is hard-coded in the scene, the SPEC changes wanted).
- slices/23-split-encounter-scene.md: where the scene's driver wiring lives after the refactor.
