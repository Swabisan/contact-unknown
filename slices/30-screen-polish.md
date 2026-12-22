---
status: merged
branch: slice/30-screen-polish
worktree: .worktrees/30-screen-polish
port: 5203
started: 2026-12-21
merged: 2026-12-21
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

## Hand-back

Every Done-when item is built, one commit each (`git log f5000de..slice/30-screen-polish`). Typecheck, `npm test` (44 files, 438 tests) and `npm run build` pass.

**Your answers (2026-12-21, asked in this session):** the destroyed screen gets the wreck; the loot's cards lift on hover; the status line drops its instruction only when it would wrap.

**To see it:** `npm run dev` in this worktree (port 5203).
- **Jump's NEXT note:** `?screen=jump` (next is encounter 4): "Bigger hauls ahead." alone. When the next encounter starts a tier (3 or 5, from `RUN.tiers`), it shows `TEXT.jump.nextTier` instead. Held by `tests/screenText.test.ts`.
- **Status line:** when the full line would wrap past its 910 px, it's redrawn without the instruction: "ROUND 13 ·  13 damage lands, you take 11.  2 energy will be wasted." A natural overflow needs a two-digit round with both warnings, so I shot it with the room narrowed to 600 px for one shot (reverted): `npm run shots -- --seed 7 --turns 2` gave "ROUND 2 ·  3 energy will be wasted.".
- **Destroyed screen:** `?screen=destroyed`. Your hull class's art (a Frigate in the sample), darkened, windows dead, broken in two along a jagged line. The halves drift apart over 5 s and then only sway, so the wreck never leaves the screen however long you stay (`tests/wreck.test.ts` checks ten minutes). Embers glow along the break and sparks drift out. Checked with the Ironclad, the widest hull, too. `npm run shots -- --screen destroyed --settle 8000`.
- **Their mini cards:** the dashed band box now sits 3 px clear of the kind glyph.
- **Loot, first visit:** the first loot screen a player ever sees (saved as `lootPointed` in the banked record, beside the tutorial's state) dims everything but the cards, frames them the way the tutorial does, and puts a sentence under them. A key or a click ends it. A click on a card, or a number key, also picks that card. Esc only ends it and stays on the loot. `?screen=loot&point`, or `npm run shots -- --screen loot --query point`. I show it to any player on their first loot screen, whether or not they did the tutorial: someone who skipped the tutorial needs it more. The tutorial's dim, frame and box placement moved into `spotlight.ts` so both share them; `npm run shots:set -- --compare` showed all 373 pictures unchanged by that move.
- **DEV tab:** now a slim vertical tab in the middle of the right edge. Shot on the title, ship, hyperspace, jump and fight screens, it covers no text. On the fight screen it overlaps the log's right border by about 4 px in a 16:9 window; in a wider window it sits in the side bar.
- **Loot cards and the pointer:** the panel under the pointer, or the focused one when nothing is pointed at, lifts by the hand's lift height at the hand's pace, and its edge brightens. Its pointer area covers it at rest and lifted, as a hand card's does, so the focus ring encloses it. `npm run shots -- --screen loot --point 480,250`.
- **Sensors line at level 4:** shot first, as asked. It ran to about x 625 and overprinted "On them: Web, Thrust +4…". Now it wraps 12 px short of the "On them" column onto a second line, and their deck list frame starts 8 px lower (y 70) to make room; a contact's deck still fits 13 different cards. No words changed. To shoot it, I made the Frigate's core and pool all Active Scans and Webs in tuning.ts for one command, then restored it: `npm run shots -- --seed 3 --ship 2 --keys e --keys-at 3:1,2,3,4 --keys-at 4:1,2,3,4 --turns 4`. I found no seed with the real decks that gets there.
- **Unused sentences:** `TEXT.destroyed.newBuild`, `build` and `fromStash` are removed. `tests/textUsed.test.ts` reads the code as syntax trees and follows the names given to parts of TEXT. Before the removal, it failed on exactly those three and nothing else, so it isn't noisy.

**Words for you to write** (`grep -n '\[write:' src/data/text.ts`):
- `TEXT.jump.nextTier`: '[write: bigger hauls ahead, and tougher enemies from this encounter on]', under NEXT when a tier starts at the next encounter.
- `TEXT.loot.pointAt`: '[write: these cards are from its wreck: pick one to add it to your deck]', the loot pointer's sentence. Its second line reuses your `TEXT.tutorial.hints.next` ("Space or click to go on").

**Reworded, for your review:**
- `TEXT.jump.nextNote`: was 'Bigger hauls ahead. Tougher enemies at encounters {tiers}.', now 'Bigger hauls ahead.' (your first sentence, kept).
- `TEXT.fight.status.turnShort` (new, your `turn` sentence with the instruction cut): 'ROUND {turn} ·{landing}{waste}'. The warnings start with two spaces, so it reads "ROUND 2 ·  3 energy will be wasted."; trim it in the WORDS tab if you'd rather one space.

**Not seen:** the wreck bakes its halves into textures and erases one side of each. I saw it only in the headless Firefox the shots tool runs. `setTint` did nothing there (it is WebGL-only in Phaser 4), so I infer that Firefox ran Phaser's Canvas renderer. The wreck now darkens without tint, but please look at it in your browser too.

## For main

- **SPEC, Screen (the six screens paragraph):** add that the destroyed screen shows the wreck of the ship you flew, and that the loot screen points at its cards on its first visit, as the tutorial points.
- **Shots tooling:** the tool can't set up a fight state (a deck, a reveal level, a Tackle) without a temporary edit to tuning.ts, which is how I shot the sensors line. A sample fight under `?screen=` (say, Close with an Active Scan and a Web on them), or a `--query` that seeds your deck, would make that repeatable. I cropped and enlarged shots with `ffmpeg` (`-vf crop=…,scale=…`) to check 3 px gaps; a `--crop` option would save the next builder that step.
- **The projection's jam tag** (`sensorsTag` in projection.ts) sits just past the SENSORS rect's right end. With the rect widened it lands at x 556, in the "On them" column, so it collides with "On them" when Tackle holds them. It already did at its old place (x 456), since its words run about 300 px. I left it; a follow-up could tag under the sensors line instead.
- No linter or formatter is configured in this repo, so the typecheck and the tests were the only mechanical checks.

