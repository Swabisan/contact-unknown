---
status: building
branch: slice/33-how-to-play-rework
worktree: .worktrees/33-how-to-play-rework
port: 5206
started: 2026-12-21
---
# The how-to-play panel, presented differently

**From:** the owner, 2026-12-17: the how-to-play panel needs a rework, presented differently.

## Goal
The cheat sheet (slice 19) packs the core principles into one dense panel of icons. The owner wants it presented another way. How is theirs to say: this slice starts with sketches.

## Done when
- **First, the owner picks a direction** (AskUserQuestion with ASCII previews), from two or three sketches. For example: pages you step through; one principle per tab; the panel opening on the part of the screen you're looking at; or the tutorial's own pictures reused.
- Built in the chosen direction, with every number from tuning.ts and every word from TEXT (new ones drafted in the owner's voice and listed in Hand-back, as CLAUDE.md rule 2 says), opened with H from any screen as today.
- `tests/screenText.test.ts` still holds its numbers to tuning.ts.

## Pointers
- src/client/cheatSheet.ts, src/client/screenText.ts (`cheatSheet()`), src/client/HelpScene.ts, SPEC, Screen.
