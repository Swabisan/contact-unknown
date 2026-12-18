---
status: merged
branch: slice/20-choose-your-ship
worktree: .worktrees/20-choose-your-ship
port: 5193
started: 2026-12-18
merged: 2026-12-18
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
**Layout:** the owner chose "Row of five, deck below" from two sketches on 2026-12-17 (the other was five full columns).

**What changed**
- Rules (src/rules/run.ts): `newRun(banked, seed, hullClass?)` starts in the class given, or a random one as before. `shipChoices(banked, seed)` rolls every class's deck, stash card included, from that seed. Both go through one helper (`startBuild`), so the deck offered for a class is the deck its run gets. With no class, `newRun` is unchanged: same class, deck and stream as before, so `simulateRuns`, `?watch` and the sims don't move.
- Screen (src/client/ShipScene.ts): the five classes in a row (number, silhouette, name, run hull), the picked one in your color. Below: its name, run hull and card count, its `about` line, and its deck as a line per different card, the stash card marked. Hovering or focusing a deck line docks that card's panel (cardPanel.ts) at the right and outlines the line. 1–5 or the arrows pick a ship; down goes into its deck; Enter or Space launches; Escape goes back to the title. A click picks a ship, and a second click (or LAUNCH) launches it. A click on a deck line keeps its panel up. The class you launched last is picked first.
- Flow (src/client/flow.ts): title → ship → fight; destroyed → ship → fight; ship → Escape → title. `shipScreen(banked)` rolls one seed for the offer and the run.
- Destroyed screen: no longer rolls or shows the next build. NEXT RUN opens the ship screen. Its divider went too, since it only separated the stats from that block.
- bankedStore.ts keeps `lastClass` under the same localStorage key. Saving the best score and stash now keeps the other fields instead of overwriting them.
- Kit (ui.ts): `clickable` takes an optional `click` action apart from Enter's, so Enter on a deck line launches but a click only shows its card.
- `?screen=ship` (sampleScreens.ts; the title sample's START and the destroyed sample's NEXT RUN now lead to it) and `npm run shots -- --screen ship` (shots.mjs, scripts/README.md). CLAUDE.md names the scene and the new flow.

**How to see it:** `npm run dev` in this worktree (port 5193). START RUN opens the ship screen; `?screen=ship` opens it with sample data (the stash is a Railgun, and the Monitor is picked as the class flown last). Try 1–5, the arrows (down into the deck, up back to the ships), hovering deck lines, Enter or Space to launch, and Escape. Die in a run: the destroyed screen's NEXT RUN opens the ship screen with your last class picked.

**Evidence**
- `npm run typecheck`, `npm test` (206 passed) and `npm run build` pass.
- tests/run.test.ts, "a run in the ship you choose": a chosen class gives that class at its run hull. The offer equals each class's run build and is the same every time from the same seed. The deck is core then pool. The stash card is added to the offer and the run. No class still rolls as before (class, deck and stream). A run in each chosen class saved as JSON, both before its first fight and between fights, plays on the same.
- tests/flow.test.ts, "the ship screen": START opens it with every class, and each launch's run has that choice's build and hull. Launching the same class twice gives the same run. The stash card is in every deck. The last class is picked first and survives an extraction. Escape goes to the title. The destroyed test now goes destroyed → ship → fight.
- Screenshots: `npm run shots -- --screen ship` (and `--query seed=3` for another roll of the decks), and `npm run shots -- --screen destroyed`. I looked at them. The tool can't hover or focus, so to see the details panel I shot with a temporary, uncommitted override of the focus. The tallest panels (Tackle cards) end near y=535, clear of the buttons.

**Words** (src/data/text.ts, `TEXT.ship`): built as `[write: …]` placeholders, then written by Claude at the owner's request (2026-12-17, "write text for this slice"), in the other screens' wording: titles and buttons in capitals, `BACK  Esc` and `LAUNCH {hull}  Space` as on the loot and extract screens, `HULL {hull} · {cards} CARDS` and `from your stash` reused from the destroyed screen's build block, the footer in the loot and extract footers' form. The intro is cut to one line, since a second line runs into the ship tiles. They are first drafts for the owner to rewrite: `title`, `intro`, `hull`, `stats`, `fromStash`, `panelHeader` ("THE MONITOR CARRIES 2" over a card's details), `pointAt`, `back`, `launch`, `footer`.
**Sentences nothing uses any more** (left in place, the owner decides): `TEXT.destroyed.newBuild`, `TEXT.destroyed.build`, `TEXT.destroyed.fromStash`.

**Critic's findings** (my own review of the diff; no separate critic session ran):
- Hover can stick in one edge case. A redraw (M, or the H overlay closing) while the pointer rests on a deck line replaces that line. If the pointer then leaves in a single move event, Phaser never saw it enter the new line, so no pointerout fires, and the panel keeps that card until the next hover. Harmless: it shows a card of the picked deck.
- Hovering a deck line ignores the input delay. It only shows details and takes no action.
- A quick double-click on a ship that isn't picked picks it, then launches it, as the loot picker's second click takes a card.
- Space launches wherever the focus is, BACK included, as Space does on the title and the loot screen.
- The destroyed screen now ends at its stats, with empty room below (For main).

## For main
- **SPEC** (as the slice said): Run, step 1, Goal ("one randomly rolled build") and How you lose ("you roll a new random build") become a chosen hull class with a deck rolled from it, on the ship screen. Screen: the destroyed screen's "see your new build" moves to the ship screen, which every run now starts from.
- **The destroyed screen** has a lot of empty room below its stats now. A follow-up could show the wreck of the ship you flew there (its data would need your hull class), or lay the screen out again. Your call.
- **Shots tool** (main's tooling): `--query` keeps only its last value, so `--query seed=3 --query f=…` can't pass both. Its file name comes from `--seed`, not `?seed=`, so two `--screen ship --query seed=N` runs write the same file. It can't hover or focus on a screen between fights. Something like `--keys` for screens would let a builder shoot a focused card's panel without a temporary override.
- **At merge with 18:** the guided first fight flies a set ship and starts no run, so its path in flow.ts should skip the ship screen. With 14: a chosen class changes nothing in a ghost's uploaded build.
- EncounterScene still rolls a run with a random class when it is opened without one (the sample screens' fight and `npm run shots -- --seed`). That is dev-only, and left as is.
