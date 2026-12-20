---
status: building
branch: slice/31-guards
worktree: .worktrees/31-guards
port: 5204
started: 2026-12-20
---
# Tests catch the drift that only review catches today

**From:** follow-ups noted at the merges of slices 13 and 19.

## Done when
- **The cheat sheet's resolve steps** (`RESOLVE_STEPS` in screenText.ts) are held to `resolveTurn`'s phases by a test, so reordering the rules fails it until the sheet follows.
- **No sentence in a screen file:** a lint-style test over src/client fails when a string literal that reads as prose reaches `label()`, `button()` or a Phaser text, instead of a sentence from TEXT. It allows numbers, keys, symbols and dev-only screens. If it's too noisy to keep, say so and leave it out.
- **The sample screens' notes** (sampleScreens.ts, dev only) come from the game's own functions (`outcomeText` and friends) instead of hand-written copies, so they stay true after a rewording.

## Pointers
- src/client/screenText.ts, src/rules/encounter.ts (`resolveTurn`), tests/screenText.test.ts, tests/terms.test.ts (a test that already scans TEXT), src/client/sampleScreens.ts.
