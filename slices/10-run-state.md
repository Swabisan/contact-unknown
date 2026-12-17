---
status: merged
branch: slice/10-run-state
worktree: .worktrees/10-run-state
port: 5183
started: 2026-12-16
merged: 2026-12-17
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
**What changed:**
- **A per-encounter starting hull** (rules): a `Combatant` may bring its hull (`hull: { hp, maxHp }`), and `Ship.startHp` and both views record the hull each ship started the fight with. The AI reads damage taken this fight (captain.ts `shouldRun`) and whether it is hurt (`hurtBelow`) from `startHp`, not `maxHp`. At class hull nothing changes: the 500-fight sim line is identical before and after.
- **`src/rules/run.ts`**: `Run` as plain data (status, build, hull and max hull, streak, haul, encounter number, best score, stash, loot owed, its random stream). Each function returns a new Run: `newRun(banked, seed)` (a random build plus the stash card, at 3× class hull), `nextEncounter(run)` (you on side 0 at the run's hull, the contact on side 1 from the encounter's tier, the encounter seeded from the run's stream), `applyResult(run, e)` (returns the run and a plain `RunOutcome`: kill, enemyRan, youRan, bothRan or destroyed, with hull lost, haul paid, haul lost), `takeLoot(run, card | null)`, `extract(run, stash?)`, `banked(run)`. Statuses: `jump`, `fighting`, `destroyed`, `extracted`.
- **Results** as the slice says: a kill is streak +1, haul + `haulAt(n)`, and a loot pick of each different card in their deck; they disengage is streak +1 only; you disengage or both do changes only your hull; your hull at 0 (mutual destruction included) ends the run and loses its haul.
- **Decided here** (CLAUDE.md, Decisions): an owed loot pick lapses at the next jump, fighting on or extracting, so this slice's client can leave it unshown; `extract` with no card keeps the stash as it was; the stash rides into every new run, death included, until an extraction replaces it.
- **`RUN` in tuning.ts**, plain literals: `hullScale` 3; `contact.hullScale` 3 with `arriveMin` 0.25 and `arriveMax` 0.4; `haul.first` 100, `haul.growth` 1.3; `stash: true` (SPEC's on/off switch); `tiers`: encounters 1–2 Monitor and Corvette, 3–4 add Frigate and Interdictor, 5 on all five and Tamsin Rook, with Marrow and Quorne throughout. The dev panel lists them in a Run section; its rows now show a range band's name only for the range-indexed arrays (`toll`, `bands`, `byRange`), not for `tiers`.
- **WIKI.md** has a Runs section (your hull by class, contacts' arrival hull, results, extraction, the tiers, the haul by encounter), and its hull class and persona intros point to it.
- **Simulation:** `fightOn` and `simulateRuns` in src/ai/sim.ts; `npm run runs` (scripts/runs.mjs → runs-sim.ts) reports it, with `PATH=NUMBER` changes compared on the same seeds. scripts/README.md, README.md and CLAUDE.md list it.
- **Client:** `startEncounter()` plays the run's next encounter, or a new run's first when the run is over. The result box says what the fight did to the run and holds its choices, each a button and a key: FIGHT ON (Space) and EXTRACT (X) after a fight you survive; NEW RUN (Space) after you are destroyed or extract. The ship panel's lower status line shows ENCOUNTER · STREAK · HAUL · BEST on the right; a flash or Tackle warning on the left wraps short of it. The status line says what Space and X do. The best score and stash are saved under `contact-unknown:banked` (src/client/bankedStore.ts, validated on load); the run in progress is not. `button()` takes a container, so the box's buttons draw above the ship and shots. `?watch` is unchanged: single AI-vs-AI encounters at class hull.
- **Economy sim** now passes the carried hull through `Combatant.hull` instead of setting `hp` after the encounter is made, so its enemy AI no longer counts the player's earlier losses as damage dealt that fight. Its numbers move a point or two.

**How to see it:** in a terminal in this worktree, `npm run dev` (port 5183), then http://localhost:5183. Look at:
- your hull bar's max (36 to 45 by class) and the enemy's, which arrives part-empty (a 42-hull Monitor at 11 to 17);
- the ship panel's lower right: ENCOUNTER 1 · STREAK 0 · HAUL 0 · BEST (your saved best);
- after a fight you survive, the result box: how it ended, the pilot, your hull ("nothing repairs it"), streak and haul, the next encounter, and FIGHT ON / EXTRACT. Fight on and your hull bar starts where it ended. Tab or the arrows reach the buttons, Enter presses one;
- a kill grows the haul by 100 at encounter 1, 130 at 2, 169 at 3; a fleeing enemy adds to the streak and says only a kill pays;
- EXTRACT: EXTRACTED, the haul banked, "A new best score!" when it is, and NEW RUN. Reload the page: BEST keeps it;
- destroyed: YOUR HULL IS GONE, the haul lost, encounters survived, NEW RUN;
- escalation: Monitors and Corvettes flown by Kesh Marrow or Ilse Quorne at encounters 1–2, Frigates and Interdictors from 3, Ironclads and Tamsin Rook from 5. To get deep fast, raise `hullScale` in the dev panel's Run section and press New encounter (it starts a new run);
- `?watch`: as before.

**Evidence:**
- `npm run typecheck` 0 errors; `npm test` 7 files, 91 tests passed (24 new: the starting hull, and tests/run.test.ts: a new run, hull carrying over, each result, escalation by tier, contact hull, haul, loot, extraction and stash, a run saved as JSON between encounters playing on the same over 12 seeds, and runs all ending); `npm run build` passed (the usual chunk-size warning); `npm run wiki` after the last commit leaves WIKI.md unchanged; rebased on main at f253b58, with slice 01 merged; typecheck and tests rerun after it.
- The 500-fight sim line is the same before and after the starting-hull change: 5.5 turns; hull 365, disengage 130, both disengage 5.
- **`npm run runs`** at the starting numbers, 1000 runs (seeds 1–1000, the three personas in turn flying your ship, a random loot card per kill, never extracting): **encounters survived median 3, 10th percentile 1, 90th 5**; 40% live to fight encounter 5. Streak at the end: median 2; haul lost: median 230. By pilot: Marrow median 3 (31% reach 5), Quorne 3 (45%), Rook 3 (44%). By your hull class all medians are 3; the Interdictor reaches 5 most (47%), the Monitor least (34%). By encounter:

  | Encounter | Fights | Kill | They ran | You ran | Destroyed | Turns | Hull in | Hull lost |
  |---|---|---|---|---|---|---|---|---|
  | 1 | 1000 | 64% | 33% | 1% | 1% | 6.7 | 100% | 13.6 |
  | 2 | 988 | 54% | 27% | 7% | 13% | 6.4 | 67% | 12.5 |
  | 3 | 863 | 36% | 20% | 18% | 26% | 4.9 | 42% | 9.7 |
  | 4 | 642 | 20% | 10% | 32% | 38% | 3.6 | 25% | 6.3 |
  | 5 | 398 | 12% | 6% | 34% | 48% | 2.9 | 15% | 4.1 |
  | 6 | 205 | 5% | 3% | 31% | 60% | 2.4 | 10% | 3.0 |

  Nobody both-disengaged. HANDOFF's earlier run-through (median 3 at 3× hull) agrees.
- **Two variants** on the same seeds (`npm run runs -- <change>`): contacts arriving with 15–25% instead of 25–40% (`RUN.contact.arriveMin=0.15 RUN.contact.arriveMax=0.25`): median 5, 10th 2, 90th 8, 73% reach encounter 5, and the first fight lasts 4.6 turns and costs 8.5 hull. Your hull at 4× instead of 3× (`RUN.hullScale=4`): median 4, 10th 2, 90th 6, 62% reach encounter 5; the first fight is unchanged (6.7 turns, 13.8 hull).
- **Screenshots** (slice 01's tool; I looked at each), taken with `npm run shots -- --seed 7 --turns 1,end --keys 1,2,3,4,5` and `npm run shots -- --seed 1 --turns end --keys 1,2,3,4,5`:
  - `seed-7-turn-1.png`: your Ironclad at 39/39 (3× its 13), the Monitor contact arriving at 16/42; the panel's lower line reads ENCOUNTER 1 · STREAK 0 · HAUL 0 · BEST 0 on the right, clear of a "Can't: not enough energy." warning on the left.
  - `seed-7-end.png`: MUTUAL DESTRUCTION at turn 7: "The run is over. You came through 0 encounters. Best score: 0." and NEW RUN Space; the status line reads "Your run is over. Space starts a new run."
  - `seed-1-end.png`: ENEMY DESTROYED at turn 3 (a Corvette against Kesh Marrow's Corvette): "You win, and your haul grows by 100.", "Hull 12/36, and nothing repairs it. Streak 1, haul 100.", the next-encounter line wrapping to two, and FIGHT ON Space beside EXTRACT X. The box ends near y 370, inside the viewport (to 408). The panel reads ENCOUNTER 1 · STREAK 1 · HAUL 100 · BEST 0.
  - Not shot: the EXTRACTED box and encounters past the first. The tool plays one encounter and stops at its result (For main). No text under 12px in any of them.

**Critic** (qwen3.5:9b), three findings, all rejected:
- "nextEncounter clears an owed loot pick, which should lapse only at extraction": the jump is fight on or extract, and a pick lapses at either, by design (run.ts docs, CLAUDE.md Decisions); a test covers both.
- "fightOn doesn't guard takeLoot against a bad card": the picker chooses from the very list it is handed, `loot` is checked before the call, and a picker bug should fail the sim loudly rather than be swallowed.
- "simulateRuns' loop may run past maxEncounters": `run.encounter` counts encounters started, so the loop fights at most `maxEncounters` and a run alive after the last is marked `capped`, as its comment says.

## For main
- **SPEC, Run and Goal:** a loot pick is one of each different card in the enemy's deck, and one not taken lapses at the next jump; extracting without naming a card keeps the stash; the stash rides into every new run until an extraction replaces it, death included (SPEC's step 1 implies this; say it).
- **SPEC, Open items, Run-level hull:** record the first guesses (RUN in tuning.ts) and `npm run runs`: median 3 encounters survived (10th 1, 90th 5), 40% reach encounter 5. The first fight costs about 14 hull, a third of your ship, over 6.7 turns; the Monte Carlo's candidate had about 3 hull in 3 turns. A contact at 25–40% of 3× its class hull is about one class hull, but it deals full damage for every turn it lives, and at encounter 1 a third of contacts run when nearly dead. Contacts arriving weaker (15–25%) shorten fights to the 4–6 turns the roster is tuned for and lift the median run to 5; a bigger player hull lifts it to 4 without shortening fights. Both live in RUN, for day 5.
- **SPEC, Progression, Difficulty:** "encounters 1–2 face single-type decks": tiers pick hull classes, and the two early ones aren't strictly single-type. The Corvette's core carries a Tractor (Tackle) and its pool Webs, Scramblers and an Autocannon; the Monitor's pool has a Railgun. Strictly single-type early contacts need deck variants: new data, not this slice.
- **Slice 11 (building)** wires its screens to this: the scene's `this.run` and `this.outcome` after each fight. Loot: `takeLoot(run, card | null)` while `run.loot` is set, before the jump, since `nextEncounter` and `extract` lapse it. Jump: `extract(run, stash)` then `saveBanked(banked(run))`, as `extractRun()` does. Destroyed: `outcome.lost`, `run.encounter − 1`, `run.streak`; to show "the new build you roll", roll it there with `newRun(saved, seed)` and fight with that run, since `startEncounter()` today rolls a new run itself when the run isn't at the jump. The result box and the X key are what slice 11 replaces; the panel's run line can stay.
- **Loot ignores `TUNING.maxCopies`:** a fourth copy of a card can join the deck. SPEC says the deck only grows; say whether the copy limit holds for loot.
- **Dev panel:** its New encounter button now starts a new run (the scene restarts); its label could say so.
- **Follow-up:** the economy sim (scripts/economy-sim.ts) still models its own run loop at class hull with no escalation. It could play the real one through `fightOn`, keeping its good and bad player models.
- **HANDOFF:** the run sim numbers above, for day 5's tuning.
- **Screenshots (`npm run shots`):** it plays one encounter and stops at its result, so a run's later screens are out of its reach: it can't press X at the result box to extract, or fight on into encounter 2 and beyond. Slice 11's loot, jump and destroyed screens will want the same. A way to press keys at the result, or to shoot encounter N, would cover both. Its probe reads `view`, `pending` and `resultReady`, which this slice left as they were.
- **Tuning, seen on screen:** seed 1's first fight, Corvette against Corvette, cost 24 of 36 hull in three turns. A contact at a third of its run hull still fires a full deck.
