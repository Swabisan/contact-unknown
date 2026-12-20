---
status: building
branch: slice/34-fight-screen-modules
worktree: .worktrees/34-fight-screen-modules
port: 5207
started: 2026-12-20
---
# The fight screen's round timer and band labels live in modules of their own, and nothing is defined twice

**From:** slice 25's For main, read against the owner's code preferences (files and modules under about 300 lines, logic in pure functions, framework classes thin).

## Goal
EncounterScene.ts is back up to 1,334 lines since live PvP added its round timer. Slice 23 moved its other concerns out; two are left, and two small helpers are written twice.

## Done when
- **The round timer** (`drawTimer`, `timeUp`, the round fields, and the timer's drawing) is a module of its own beside cardTable.ts and choreography.ts. What it decides (time left, warning, when to commit) is a pure function, tested; the module only draws.
- **The band labels** (`bandLabel`, `revealBands`: each band's name, kind meters, Tackle and toll, fading in under the pointer) are a module of their own.
- **`css`** (a color number as '#rrggbb'), written in both HyperspaceScene.ts and ShipScene.ts, lives once in palette.ts beside `hex`.
- **One star recipe:** FIGHT_SKY (fightLayout.ts) and SCREEN_SKY (ui.ts) repeat the bright share, radius and alpha ranges and seed. One function builds both from what differs.
- **The pictures are byte-identical**, as in slice 23: its screenshot set, plus `?live` shots of the timer (`--query live=1 --during …`), hashed before the first change and after each move. One move per commit.
- Typecheck, tests and `npm run build` pass. CLAUDE.md names the new modules.

## Out of scope
- Any change to how the fight looks, sounds or plays.
