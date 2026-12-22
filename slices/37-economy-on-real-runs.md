---
status: merged
branch: slice/37-economy-on-real-runs
worktree: .worktrees/37-economy-on-real-runs
port: 5210
started: 2026-12-21
merged: 2026-12-21
---
# The economy simulation plays the real run loop

**From:** the owner, 2026-12-21: "economy-sim should test the real run loop" (slice 25 noticed it modeled runs its own way).

## Goal
`npm run economy` models a run in its own code, while `npm run runs` plays the real one (`simulateRuns`). Two models of one loop drift apart. Make the economy simulation play the game's own run loop, so its sources and sinks are the game's.

## Done when
- scripts/economy-sim.ts plays runs through `simulateRuns` (src/ai/sim.ts), or what it is built on, with the AI flying your ship, instead of its own run model. Its player models (a good and a bad player: pace, when they extract) stay in the script, as numbers about the simulated person, and decide when a real run extracts, which `simulateRuns` doesn't do today: add extraction to it (or beside it), tested.
- Its report keeps its sections (sources and sinks, the 10-minute good-vs-bad comparison), now from real runs. Hand-back compares the numbers before and after and says what moved and why.
- scripts/README.md and CLAUDE.md describe it as it is. `npm test` and `npm run runs` still pass and read the same.

## Hand-back

**What changed.**
- `src/ai/sim.ts`: `playRun` plays one run, the AI flying your ship. It fights the encounter it is about to start, then at each jump asks `stop` and then an `Extractor`, which names the card to stash (none keeps the stash). It ends `destroyed`, `extracted`, `stopped` or `unfinished` (`RunEnd`). `simulateRuns` is now a loop of `playRun` calls with no extractor and `maxEncounters` as its `stop`, so `RunRecord.ended`'s `capped` is now `stopped`. `fightOn` passes the driver's `onEvent` hook through.
- `scripts/economy-sim.ts`: the economy sim's own run model is gone (class hull, no tiers, 1 haul per kill, a stash used once). So are its two fight controllers, `GoodPlayer` and `BadPlayer`, which were a second model of how fights play (their own range, shield and kill estimates). Each session chains real runs: `newRun` → `playRun` → `banked` → `newRun`. The AI captain flies both players: the personas take turns by session seed, and good and bad get the same pilot and the same run seeds on a seed. The players differ only in `PLAYERS`, `PACE` and their choices between fights. The good player takes the loot card worth most and extracts at streak 5, or below 60% of the run's hull once it has a haul to bank, stashing its best card. The bad player takes a random loot card and never extracts.
- `scripts/economy-report.ts` (new): the report's text, split out so neither file passes the 300-line ceiling. Same sections. The run part of sources and sinks now reads `RUN` (run hull, the haul formula and the first five pays, the loot offer, the stash, contacts' arrival hull, the tiers), and the per-session table gains "best score".
- `tests/run.test.ts`: six tests. A run with no extractor or stop fights on until destroyed; it extracts at the first jump its rule asks, banking the haul and stashing the named card; it always fights its first encounter and keeps the old stash when no card is named; it stops alive, with `stop` asked before the extractor; `onEncounter` sees before, encounter, outcome and after; `fightOn` passes `onEvent` through. All six failed first for the expected reasons (`playRun is not a function`, no steps seen).
- CLAUDE.md and scripts/README.md describe the code as it now is.

**How to see it.** In this worktree: `npm run economy` (about 55 s), `npm run runs`, `npx vitest run tests/run.test.ts`.

**Evidence.**
- `npm run typecheck`, `npm test` (46 files, 483 tests) and `npm run build` pass.
- `npm run runs` prints byte-for-byte what it printed before the change (`diff` of the two outputs: identical).
- `npm test`'s logged numbers (`runs: 30, encounters survived median 4, max 8` and the sim's balance line) match the base commit's, run on a `git archive` export. Only the test count and timing differ.

**Before and after** (`npm run economy`, 200 sessions of 10 minutes, seeds 1–200):

| | good before | good after | bad before | bad after |
|---|---|---|---|---|
| fights finished | 18.3 | 11.7 | 15.7 | 13.9 |
| turns per fight | 2.9 | 4.6 | 3.5 | 4.1 |
| won: enemy hull destroyed | 4% | 78% | 2% | 61% |
| won: enemy disengaged | 3% | 19% | 1% | 12% |
| you disengaged | 74% | 1% | 50% | 10% |
| you were destroyed | 18% | 2% | 46% | 16% |
| runs started | 5.0 | 5.6 | 8.2 | 3.3 |
| extractions | 0.7 | 4.4 | 0 | 0 |
| haul banked | 0.7 wins | 1065 | 0 | 0 |
| best score (new) | – | 400 | – | 0 |
| best streak | 0.9 | 3.5 | 0.5 | 4.8 |
| hull lost, current run | 5.0 of 12–17 | 7.0 of 36–51 | 2.1 | 18.9 |
| wins that loot nothing | 44% | 19% | 41% | 17% |
| committed nothing (per turn) | 26% | 2% | 15% | 5% |
| first extraction | 9:47 (52%) | 1:46 (100%) | never | never |
| first destroyed | 2:24 (100%) | not by end (22%) | 1:06 (100%) | 3:33 (100%) |

What moved, and why:
1. **Fights are winnable now.** The old model met contacts at full class hull, at your own class hull, and its hand-written players lost or ran three fights in four. A real run gives you 3× your class's hull against contacts that arrive with 15–25% of 3× theirs, and the first tiers fly single-type decks. Kills rise from 2–4% to 61–78%.
2. **Fewer, longer fights.** Almost no fight ends in an early disengage now (the old good player ran from 74%), so fights last 4–5 turns instead of 3, and a session holds 12–14 of them instead of 16–18.
3. **The bad player no longer panics.** The AI flies it, and the AI disengages only when this turn's hits would kill it or it is losing the race. It disengages in 10% of fights instead of 50%, wins more, and is first destroyed at 3:33 instead of 1:06. Its runs go deeper (best streak 4.8), so it starts fewer of them (3.3 instead of 8.2).
4. **The good player extracts far more** (4.4 instead of 0.7). Its "below 60% hull" rule trips after one or two fights, since a fight costs about 10 hull of 36–51. It banks many small hauls: its best score averages 400, and its best streak is below the bad player's. See For main.
5. **The haul and score are the game's.** A kill at encounter n pays 100 × 1.3^(n−1), so "haul banked" reads in points, and "best score" is new: the game's score is the best haul banked.
6. **The stash is the game's.** It carries into every new run until the next extraction replaces it, so "first run with a stash card" follows the first extraction straight away and stays.
7. **Loot is the game's offer**, 4 different cards of the enemy's deck rather than the whole deck. "Wins that loot nothing" is now just the share of wins where the enemy disengaged.
8. **The per-turn signs now measure the AI captain's play.** It commits something almost every turn (idle 2–5% instead of 15–26%) and spends 2.9 energy a turn.

**Decisions I made** (each yours to overturn):
- The AI flies both players, as the slice says. The old controllers, and the bad player's panic numbers with them, are gone.
- `stop` is asked before the extractor, and the first encounter is always fought, because the game shows no jump screen before a run's first fight.
- A stalemate (still going after 60 turns) now ends its run, since `fightOn` leaves the run mid-fight; the old model played on. It is 0% of fights either way.
- The time model is unchanged: `PACE` plus the resolve pause. The hyperspace jump's ETA isn't counted, as before.

**Words:** no player text added or changed (text.ts untouched).

**Review:** no critic from another model family was run. This is a same-model self-review only.

## For main

- **`PLAYERS.good.extractBelowHull`** (0.6) was set for the old model's class-scale hull. On real runs it makes the good player extract after one or two fights. I tried 0.3 once, then put 0.6 back. At 0.3: best score 578 instead of 400, haul banked 1144 instead of 1065, extractions 2.8 instead of 4.4, destroyed 4% instead of 2%. It is a number about the simulated person, so it's the owner's call.
- **Good vs bad now differ only between fights.** To bring fight skill back into the comparison, a follow-up slice could either (a) let each player name its pilot persona (the bad one Reckless, say), or (b) wrap the bad player's AI in its old panic: disengage half the time with 6 or more damage in flight. That needs `fightOn` to take a wrapper around your captain.
- **Time:** the offline jump's 3.5 s (`UI_TIMING.jump.offlineEtaMs`) isn't in the session clock. Counting it would trim about one fight per 10 minutes.
- No SPEC change needed: SPEC doesn't describe the economy sim.
