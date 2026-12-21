---
status: building
branch: slice/27-player-fights-feel-different
worktree: .worktrees/27-player-fights-feel-different
port: 5200
started: 2026-12-21
---
# A fight against another player can feel like a boss fight, and a playtest says whether it should

**From:** slice 24's For main (the owner: "something ominous like 'Something feels off about this ship', perhaps that's achieved by the existing tells, so it's a potential candidate for AB testing").

## Goal
Live players arrive with their run's hull and a human's play, so they are often the hardest fights. The owner wants to try saying so, and to compare that with saying nothing, in a playtest.

## Done when
- **Decided** (the owner, 2026-12-20): the interdiction stays a tell, "a subtle tell to subconsciously get the player thinking different, we're directing their attention" (SPEC, Hidden pilot). Variant B builds on it, so keep it subtle: B adds to the interdiction's cue rather than announcing a player outright.
- Two variants, picked by a dev query and by a tuning switch for a playtest build:
  - A, today: nothing more is said.
  - B, ominous: once a live player is identified, or interdicts you, a line on the sensors row or the contact line (a `[write: …]` placeholder; the owner's example: "Something feels off about this ship") and a distinct sting in the music or sound.
- Ghosts arrive at the ETA, as NPCs do, and B says nothing for them: only a live player interdicts.
- Hand-back says how to run each variant in a playtest, and what to watch for.

## Pointers
- src/client/HyperspaceScene.ts (the interdiction), src/rules/view.ts and types.ts (`seenPilot`), src/client/EncounterScene.ts (the contact line), src/client/music.ts and fightMusic.ts.
