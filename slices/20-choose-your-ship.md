---
status: building
branch: slice/20-choose-your-ship
worktree: .worktrees/20-choose-your-ship
port: 5193
started: 2026-12-18
---
# A run starts with the ship you choose, seeing the deck it brings

**From:** the owner, 2026-12-17: "draft making players able to choose their ship to start instead of random choice".

## Goal
Today a new run rolls a random hull class and deck (SPEC, Run, step 1: "Roll a random build"). Instead, the player picks one of the five hull classes before the first fight, seeing each one's silhouette, its run hull, its `about` line and the exact deck it brings. A player who learned the Monitor can fly the Monitor again, and a player who died to a Tackle ship can try one. The deck within a class is still rolled from its core and pool, so runs still differ.

## Done when
- **Rules:** a new run can be given its hull class (`newRun` in src/rules/run.ts, or a function beside it). The deck shown for a class is the deck that run gets: the same seed and class roll the same deck, every time. With no class given it rolls one at random as today, so `simulateRuns`, `?watch` and the sims don't change. Tests: a chosen class gives that class; the offered deck equals the run's deck; the stash card is still added; a run with a chosen class saved as JSON plays on the same (CLAUDE.md rule 6).
- **Screen:** a ship screen between the title's START and the first fight, and between the destroyed screen and the next run. It shows all five classes, each with its silhouette (src/client/ships.ts), run hull (the class's hull × `RUN.hullScale`), `about` and its rolled deck as a list (src/client/cardList.ts), plus the stash card when there is one. Hovering or focusing a card in a deck shows its panel (src/client/cardPanel.ts). Arrow keys or 1–5 pick, Enter or Space launches, Escape goes back to the title; mouse works too (src/client/ui.ts's focus kit, the input delay included). The class you flew last is focused first.
- **Layout:** before building the screen, propose its layout to the owner (a sketch or a screenshot of a first pass), and build what they approve. Five full decks may not fit side by side at the game's size: one option is a row of five ships with the focused ship's deck below.
- **Destroyed:** the destroyed screen no longer rolls and shows the next run's build (`destroyedScreen` in src/client/flow.ts, its "YOUR NEW BUILD" block); its button leads to the ship screen. A sentence in text.ts that nothing uses any more is listed in Hand-back, not deleted; the owner decides.
- **Flow:** src/client/flow.ts writes the new path (title → ship → fight; destroyed → ship → fight; Escape → title), and `tests/flow.test.ts` walks it. `?screen=ship` in src/client/sampleScreens.ts opens the screen with sample data, and `npm run shots -- --screen ship` shoots it (scripts/README.md lists it).
- **Words** (CLAUDE.md rule 2): the screen's title, its key hints, the button and anything else new are `'[write: …]'` placeholders in src/data/text.ts, listed in Hand-back. Class names and `about` lines already exist in tuning.ts; reuse them.
- Typecheck, tests and the build pass. CLAUDE.md's layout section names the new scene.

## Out of scope
- Unlocking ships, or anything earned toward one: that is meta-progression (LATER.md, "Meta-progression: currency, shop, unlock tree, card collection"). All five classes are open from the start.
- Choosing cards: the deck within a class stays rolled.
- A bonus for a random pick, or a "random" button: only if the owner asks.
- Retuning the classes for choice. `npm run runs` (2026-12-17) already shows them close over a run: reach encounter 5 Corvette 32%, Frigate 29%, Monitor 30%, Interdictor 33%, Ironclad 26%.

## Pointers
- `rollBuild(rng, hullClass?)` in src/rules/encounter.ts already takes a class; `newRun(banked, seed)` in src/rules/run.ts calls it with none. Rolling every class's deck from the same seed and class, the way `newRun` will, keeps the offer and the run in step; the offer is rules code with no Phaser, so tests can read it.
- src/client/flow.ts: `titleScreen`'s `onStart` and `destroyedScreen`'s `onNext` are the two places a run starts. src/client/picker.ts picks one card for the loot and stash screens; its pattern (a row, a focused item, its panel) may carry over.
- Remembering the last class: src/client/bankedStore.ts keeps the best score and stash under one localStorage key; the last class can join them. It changes no rule.
- A new screen is a `Screen` (src/client/ui.ts; `SceneKey` lists the scenes), which gives it the input delay, keyboard focus and H for the cheat sheet (slice 19, merged) with no work of its own.
- **Built alongside 14 and 18**, which both change the title, and 18 adds a path to flow.ts: build on main as it is; slice:merge brings the branches together. The guided first fight (18) flies a set ship and doesn't start a run, so it skips the ship screen. 14's ghosts upload a run's build: a chosen class changes nothing there.
- **SPEC, for main after merge:** Run, step 1, Goal ("one randomly rolled build") and How you lose ("you roll a new random build") become a chosen class with a rolled deck.

## Hand-back
<Builder: what changed, how to see it (port, seed, what to look at), the evidence, the critic's findings.>

## For main
<Builder: SPEC changes you want, follow-up slices, anything you noticed outside this slice.>
