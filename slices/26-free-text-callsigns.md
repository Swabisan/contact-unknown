---
status: building
branch: slice/26-free-text-callsigns
worktree: .worktrees/26-free-text-callsigns
port: 5199
started: 2026-12-21
---
# Players write their own callsign, and the server keeps the ghost pool clean

**From:** slice 24's For main (the owner: "players would wanna write their own callsigns"), and slice 14's open items on the ghost pool (2026-12-17).

## Goal
Today a callsign is two words rolled from text.ts's lists, so there is nothing to moderate. Players want to name themselves. Other players see a callsign on a ghost or in a live fight, so free text needs moderation on the server.

## Done when
- The title lets you type a callsign, or keep rolling one (C). The kit has no text field: a DOM input over the canvas, or a field typed into in Phaser, is the builder's call. The rolled words stay as the default.
- A callsign is checked the same way on both ends (`checkGhost`, `checkEntry`): a length cap, a character set (letters, digits, spaces), and a word filter on the server. A refused one says why, in a `[write: …]` placeholder.
- Stored builds whose callsign fails the new check are skipped when fetched, as today.
- **Ghost pool hygiene:**
  - a minimum encounter before a run uploads (`GHOSTS.uploadFrom`), so a run destroyed at encounter 1 doesn't upload a fresh random deck;
  - a per-address rate limit on uploads.
- Tests cover the check at both ends, the filter, the rate limit and the upload minimum. The numbers are in tuning.ts.

## Out of scope
- Accounts, and tying a callsign to a person. Callsigns stay unclaimed: two players may share one.

## Pointers
- src/rules/ghost.ts (`checkGhost`, `callsigns`), src/rules/pvp.ts (`checkEntry`), src/server/ghostServer.ts, src/client/TitleScene.ts, src/client/bankedStore.ts (the saved callsign).
- SPEC, Multiplayer, Hidden pilot ("no free text, so nothing needs moderating") changes with this: say how under For main.
