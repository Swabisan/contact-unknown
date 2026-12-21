---
status: building
branch: slice/30-screen-polish
worktree: .worktrees/30-screen-polish
port: 5203
started: 2026-12-21
---
# Small fixes on the fight and run screens

**From:** follow-ups noted at the merges of slices 17 to 21.

## Done when
- **The jump's NEXT note** says what the next encounter brings, not every tier ("Tougher enemies at encounters 3 and 5" lists both): the next tier's arrival when it's next, nothing extra otherwise. Code and words (`TEXT.jump.nextNote`; any new line is `[write: …]`).
- **The status line** never overflows its 910 px: a two-digit round with both warnings ("13 damage lands, you take 11. 2 energy will be wasted.") is near the edge today. Give the warnings their own line, or shorten the instruction once the player has seen it.
- **The destroyed screen** ends at its stats with empty room below. Fill it: the wreck of the ship you flew, drawn from ships.ts (its data needs your hull class), or a tighter layout. Sketch both for the owner (AskUserQuestion with previews) before building.
- **Their hand's mini cards:** the dashed band box sits tight against the kind glyph; give it 2–3 px.
- **The loot screen, first visit after the tutorial:** point at the pick once, as the tutorial does, so a new player knows the cards are the choice.
- **The DEV badge** (bottom left, `npm run dev` only) covers the first letters of every screen's footer ("DEVF fight on" on the jump screen). Move it clear of the footers.
- **The loot screen's cards don't react to the pointer** (no lift, no hover), while the ship screen's deck and the fight's hand do. Possibly deliberate: ask the owner before changing it.
- **The sensors line at reveal level 4** (Close plus an Active Scan) reads about 84 characters ("Sensors 4/4 at Close: hull class, deck list and hull, hand and pilot, stored energy."), which runs past its room (`SENSORS` in fightLayout.ts) into the "On them" line when Tackle holds them. Noticed by slice 27's builder from the layout, not shot: shoot it first (an Active Scan at Close, with a Web on them), then make it fit. The words are the owner's, so prefer layout; a shorter wording is a draft for the owner.
- **Unused sentences** in text.ts since slice 20 (`TEXT.destroyed.newBuild`, `build`, `fromStash` and any others nothing reads) are removed, with a test that every sentence in TEXT is read somewhere, if it isn't noisy.

## Pointers
- src/client/JumpScene.ts and screenText.ts (`nextNoteText`), EncounterScene.ts (`statusText`), DestroyedScene.ts, cardFace.ts (`miniCard`), LootScene.ts and tutorialGuide.ts.
