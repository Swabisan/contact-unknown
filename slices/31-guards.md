---
status: merged
branch: slice/31-guards
worktree: .worktrees/31-guards
port: 5204
started: 2026-12-20
merged: 2026-12-20
---
# Tests catch the drift that only review catches today

**From:** follow-ups noted at the merges of slices 13 and 19.

## Done when
- **The cheat sheet's resolve steps** (`RESOLVE_STEPS` in screenText.ts) are held to `resolveTurn`'s phases by a test, so reordering the rules fails it until the sheet follows.
- **No sentence in a screen file:** a lint-style test over src/client fails when a string literal that reads as prose reaches `label()`, `button()` or a Phaser text, instead of a sentence from TEXT. It allows numbers, keys, symbols and dev-only screens. If it's too noisy to keep, say so and leave it out.
- **The sample screens' notes** (sampleScreens.ts, dev only) come from the game's own functions (`outcomeText` and friends) instead of hand-written copies, so they stay true after a rewording.

## Pointers
- src/client/screenText.ts, src/rules/encounter.ts (`resolveTurn`), tests/screenText.test.ts, tests/terms.test.ts (a test that already scans TEXT), src/client/sampleScreens.ts.

## Hand-back

Three commits, one per Done-when item. No new player text, so no `[write: …]` placeholders.

**Resolve steps** (`tests/resolveSteps.test.ts`). The test maps each event type to the step of `resolveTurn` that records it (`STEP_OF`, typed over every event, so a new event fails the typecheck until it is given a step or null), and checks two hand-built rounds: one where every step but disengage has something to do (move, Brace, a Jammer against a Target Lock, a Torpedo landing for one more than the Brace stops), and one where you disengage while they move in and Brace. The steps each round's events came from must come in `RESOLVE_STEPS`'s order, and the two rounds must take every step between them. Checked by breaking it: swapping the sensors and shields phases in `resolveTurn` fails it, and so does moving disengage after the maneuvers.

**No prose in a screen file** (`tests/noProse.test.ts`). It reads each file in src/client as a syntax tree with Vite's own `parseSync` (no new dependency) and fails on:
- two words in a row in any string literal or template, anywhere: what caught the sample screens' notes;
- a word in capitals or with a capital (`'HULL'`, `'Ready'`) in a call that puts text on screen: `label`, `button`, Phaser's `text` and `setText`, `addText`, `drawButton`, callbacks given to them excepted.

Why capitals rather than "any word in the text argument": the screens' `button`s take their text in different places (the kit's 6th, EncounterScene's 5th, the cheat sheet's 3rd), so the test can't tell the text argument by position; ids and states, the other strings in those calls, are lower case (`'btn:deck'`, `'idle'`). The gap: one lower-case word written straight into a text call (`` `${n} hull` ``) passes. Numbers, the keys in `KEYS` (Esc, Space, Enter, Tab), single letters, symbols, styles, console messages, Errors, types and import paths pass; the font stack is allowed by name (`FONT`). Not noisy: src/client passes as it is. Checked by breaking it: the old sampleScreens.ts and a `this.label(…, "STREAK", …)` in JumpScene.ts fail it, each line named with file and line number.

Dev-only screens: the tuning panel is in src/dev, outside the scan. sampleScreens.ts is scanned: after this slice it holds no prose, so the scan keeps the third item true. If a dev screen in src/client ever needs words of its own, skip its file in the test.

**Sample screens' notes.** flow.ts wrote the loot sentence inline; it is now `lootText(card | null)` in screenText.ts, which flow.ts and the samples share. The samples build their notes from `outcomeText`, `lootText`, `extractedText` and `haulAt` (the kill pays what the game pays at the sample's encounter), and one `encounter` (3) sets the jump's NEXT and the destroyed screen's encounter. What changes on screen: loot → pick → jump reads "Enemy destroyed for 169 haul. You lost 3 hull. A Railgun is added to your deck." (the card you picked), LEAVE IT reads "… You left its cards behind.", and extract → X → title reads "Extracted after 3 encounters: 1,469 banked. A new best score!".

**To see it:** `npm test` (32 files, 359 tests pass), `npm run typecheck`, `npm run build` pass. `npm run dev` in this worktree (port 5204), then `localhost:5204/?screen=loot`, pick a card, and `?screen=extract`, X. Screenshot: `npm run shots -- --screen jump` shows the jump note from `outcomeText` and ENCOUNTER 4.

## For main

- The DEV badge in the bottom-left corner covers the start of the footer on the jump screen ("DEVF fight on"), seen in `npm run shots -- --screen jump`.
- The shots tool takes no keys with `--screen`, so it can't reach the loot → jump or extract → title notes (slice 32's ground).
- The prose test's word-on-screen rule knows the calls the slice named. Wrappers that draw text (the cheat sheet's `word` and `row`, the choreography's banners) are held only by the phrase rule; add one to `SINKS` in the test if it starts taking literals.
- No SPEC changes.
