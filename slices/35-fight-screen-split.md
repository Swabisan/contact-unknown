---
status: building
branch: slice/35-fight-screen-split
worktree: .worktrees/35-fight-screen-split
port: 5208
started: 2026-12-20
---
# The fight screen comes down toward the 300-line ceiling, and refactors prove themselves with one command

**From:** slice 34's For main. EncounterScene.ts is 1,198 lines, four times the ceiling in the owner's code preferences.

## Goal
Slices 23 and 34 moved most of the fight screen into modules, each time checked by a set of byte-identical screenshots run by hand from a hand-back. Finish the split, and make the check something any refactor can run.

## Done when
- **First, the check as tooling:**
  - `npm run shots:set` runs a fixed set of screenshot commands in parallel (each with its own `--out` folder and port), and with `-- --compare <base>` names any picture whose hash differs from the base's. The set: slices 23's and 34's commands, live-timer shots included, and hover states through the shots tool's `--point x,y` (slice 32): band labels, a card's lift, card details by pointer. scripts/README.md documents it.
  - Each move also passes `npm run same-code` where it claims to move code unchanged (slice 32): a file moved whole compares equal under its new name only by hand, so say in Hand-back how you checked.
- **Then the split**, one move per commit, the set byte-identical before and after each:
  - the card details (`cardSpot`, `coverSpot`, `detailSpot`, `showDetails`, `drawDetails`, `play`, `stage`);
  - their side of the viewport (`drawViewport`'s HUD, deck list, hand and energy, and `threat`);
  - the log (`drawLog`, `logNames`);
  - the keys and focus movement (`onKey`, `moveFocus`, `focusToward`);
  - your panel (`drawPlayer`).
  
  Logic that decides anything becomes a pure function with tests. The modules only draw.
- `contains(rect, point)` in geometry.ts, used by `BandLabels.update` and the card details.
- EncounterScene.ts holds the fight's lifecycle and the driver wiring, as near 300 lines as the moves allow. Hand-back gives the count.
- Typecheck, tests and `npm run build` pass. CLAUDE.md names the new modules.

## Out of scope
- Any change to how the fight looks, sounds or plays.

## Pointers
- Slice 34's Hand-back: its shot set (41 commands), how to run it in parallel, and what hover needs checked by hand.
- The shots tool's modules since slice 32: scripts/shots.mjs, shots-options.mjs (its options) and shots-in-page.mjs (what it runs in the page); `--point`, `--keys-at`, keys on `--screen`.
- slices 23 and 34 for the pattern: src/client/cardTable.ts, choreography.ts, roundTimer.ts (a clock of pure functions and a module that only draws).
