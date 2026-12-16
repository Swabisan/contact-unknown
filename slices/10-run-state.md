---
status: building
branch: slice/10-run-state
worktree: .worktrees/10-run-state
port: 5183
started: 2026-12-16
---
# Fights string into a run: hull carries over, the streak and haul count up, and each contact is tougher

**From:** slice 05, split by the coordinator on main on 2026-12-16 (05's pointer: "a design session should settle the numbers and split this"). This is the run's state and flow. Slice 11 is its screens.

## Goal
SPEC's Run, Goal and How you lose sections: a run is a string of encounters with one random build. Hull damage is permanent for the run, every encounter makes the next enemy tougher, a kill grows the streak and the haul, and extracting banks the haul. Today the game plays one encounter and starts a fresh one, so nothing is at stake. The run loop is the game's core, and the jam's critical path.

## Done when
- `src/rules/run.ts` holds a `Run` as plain data (CLAUDE.md rule 5): the build, hull and max hull, streak, haul, encounter number, best score and stash. Pure functions start a run, roll the next contact, apply an encounter's result, take a loot card and extract. A test saves a run as JSON mid-run and reloads it, as `tests/state.test.ts` does for an encounter.
- The player's ship starts each encounter at the run's hull, and hull lost to hits and tolls stays lost. Nothing repairs it.
- Results change the run as SPEC says:
  - a kill: streak +1, haul grows, and a loot pick is owed (the pick is a run function; slice 11 shows it);
  - the enemy disengages: streak +1, no loot, no haul;
  - you disengage, or both disengage: nothing changes but your hull;
  - your hull hits 0 (mutual destruction included): the run is over, and its haul is lost.
- Extracting banks the haul (the best score is the highest banked haul) and sets the stash (a run function takes the card; slice 11 asks which). A new run adds the stash card to its build.
- Escalation is data in tuning.ts, as plain literals: which hull classes and personas each encounter number draws from (SPEC, Progression: Difficulty), and the haul a kill pays at each encounter number. It changes the enemy's pattern, not its hull.
- The best score and the stash survive a reload, under one localStorage key. The run in progress does not (LATER.md: saving a run in progress).
- The client plays the loop with the screens it has: the result box offers FIGHT ON and EXTRACT after a fight you survive, and NEW RUN after one you don't, each on a key. Your ship panel shows the streak, haul and best score. Slice 11 replaces the box with real screens.
- `?watch` still runs AI against AI, one encounter at a time as now.
- A seeded run simulation, the AI flying your ship through the real run loop and never extracting, reports how many encounters a run survives. Hand-back gives the median and the 10th and 90th percentiles at the starting numbers.
- Typecheck, tests and the build pass. WIKI.md is regenerated (CLAUDE.md rule 1).

## Out of scope
- The title, loot, jump and destroyed screens: slice 11. Here, a loot pick may stay owed and unshown, and extraction may stash nothing.
- Saving a run in progress, upgrades, rarity, card tiers (LATER.md and SPEC's Open items).
- Wolves (a silhouette that doesn't match its build), and new captains or personas. Tiers draw from the classes and personas tuning.ts has.
- Multiplayer and ghosts.

## Pointers
- **Starting numbers.** The owner decided the shape on 2026-12-15 (SPEC, Open items: Run-level hull) and left the numbers to tune, so first guesses are fine and day 5 tunes them in tuning.ts:
  - Player hull: 3× the class hull (36–45 today).
  - NPCs on the same scale (max hull 3× class), arriving partly damaged as if mid-run: first guess, a random 25–40% of their max, about one class hull, so a fight still lasts the 4–6 turns the roster is tuned for. A wide spread keeps the enemy's hull bar from telling a human from an NPC later.
  - Tiers, from SPEC's Progression: encounters 1–2 the Monitor and the Corvette, single-type decks; 3–4 the Frigate and the Interdictor join (mixed decks, Tackle); 5 and on, all five classes, and Tamsin Rook (the patient captain who banks for a big turn) joins the personas.
  - Haul: 100 for a kill at encounter 1, ×1.3 for each encounter after (scripts/progression-mc.mjs: `haul0`, `haulGrowth`). SPEC says every encounter, won or run, raises the haul, so key it to the encounter number, not the win count.
- **A per-encounter starting hull.** `newShip` takes hp and maxHp from the class today. The AI judges whether it is losing the race from `maxHp − hp` (src/ai/captain.ts:176–177), the damage taken this fight, and calls itself hurt below `hurtBelow` of max (captain.ts:238). With run hull, both need the hull the ship started this encounter with, not its max. Add it to `Ship` or the view, and keep `tests/state.test.ts` passing.
- The run lives on the client side of the rules: `src/rules/run.ts` has no DOM; localStorage reads and writes sit in the client (rule 4).
- Events: an encounter's result is already the `over` step. If the run adds moments the screen reacts to (loot owed, run over, extracted), make them events or plain return values; never let a screen guess by comparing states (rule 6).
- Client: `startEncounter()` in src/client/EncounterScene.ts rolls both combatants (`rollBuild`, `rollNpc`); the result box is `drawResult()`, and its button is in the ship panel (`NEW ENCOUNTER  Space`).
- A forced disengage is a win with nothing attached (SPEC, decided 2026-12-15).
- HANDOFF's earlier run-through of the real rules with carried hull: median 1 encounter at class hull, 3 at 3×, 4 at 3× against enemies at 0.75. The simulation here repeats that with tiers.
- Slice 06 (card motion) is building in the same scene file. Keep the client changes to the result box, the ship panel's status lines and `startEncounter()`, and expect a rebase.

## Hand-back
<Builder: what changed, how to see it (port, seed, what to look at), the evidence, the critic's findings.>

## For main
<Builder: SPEC changes you want, follow-up slices, anything you noticed outside this slice.>
