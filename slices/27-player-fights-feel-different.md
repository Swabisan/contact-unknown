---
status: draft
---
# A fight against another player can feel like a boss fight, and a playtest says whether it should

**From:** slice 24's For main (the owner: "something ominous like 'Something feels off about this ship', perhaps that's achieved by the existing tells, so it's a potential candidate for AB testing").

## Goal
Live players arrive with their run's hull and a human's play, so they are often the hardest fights. The owner wants to try saying so, and to compare that with saying nothing, in a playtest.

## Done when
- **The owner decides the hidden pilot first** (AskUserQuestion). The interdiction already tells a live player apart before Close: the jump tears open only for a match. SPEC's Hidden pilot says nothing tells until Close. Keep the interdiction as a tell, and change SPEC? Or make NPC jumps interdict too, sometimes, so it tells nothing?
- Two variants, picked by a dev query and by a tuning switch for a playtest build:
  - A, today: nothing more is said.
  - B, ominous: once a live player is identified, or interdicts you, a line on the sensors row or the contact line (a `[write: …]` placeholder; the owner's example: "Something feels off about this ship") and a distinct sting in the music or sound.
- Ghosts follow whichever rule the owner picks for the hidden pilot, so a ghost is never told apart from a player.
- Hand-back says how to run each variant in a playtest, and what to watch for.

## Pointers
- src/client/HyperspaceScene.ts (the interdiction), src/rules/view.ts and types.ts (`seenPilot`), src/client/EncounterScene.ts (the contact line), src/client/music.ts and fightMusic.ts.
