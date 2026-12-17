---
status: merged
branch: slice/08-kinetic-dodge
worktree: .worktrees/08-kinetic-dodge
port: 5181
started: 2026-12-16
merged: 2026-12-17
---
# A ship that moves dodges the kinetic shots landing on it: a prototype on a switch

**From:** the owner, in a main session on 2026-12-16, after asking whether attacks resolve before or after range changes.

## Goal
The owner's idea: "what if missiles had a target lock which is why they can't be dodged but kinetics can, which is the weakness for having optimal medium range?" Build that as a rule you can switch on and off, play it, and measure it in the roster sim, so the owner can decide whether to keep it.

Why: with steep falloff, a kinetic gun never drops below half damage (bands ½, 1, ½), while missiles and energy weapons fall to a quarter two bands off. The Frigate, the kinetic hull, scored 61% before the roster retune (SPEC, Open items: Roster). Today the kinetic weakness is Evasive Roll, a card you may not draw. If moving dodges kinetic shots, avoiding them costs you your band, as SPEC's "avoiding damage is a dilemma" asks. It also gives Tackle a second job: pinning the target for the gunner. The risk is overcorrecting. Thrust is always there for 1 energy, and shots in flight are always visible, so the target can see every kinetic shot coming and dodge it.

The rule, as decided for the prototype:
- A ship whose own commit moves it (Thrust in or out, Afterburner, Hard Reverse) dodges the hardest kinetic shots landing on it that turn. How many comes from a number in tuning.ts (0 turns the rule off), added to any Evasive Roll's count.
- The ship's own commit counts, not where the range ends up. A move still dodges if it clamps at a band edge, if the enemy's move cancels it, or if Station Keep holds the range (the dodge is the juke). Being pulled by a Tractor is not a move. A Scrambled ship can't move, so it can't dodge this way unless a Jammer breaks the Scrambler.
- Missiles home, so moving never dodges them: Point Defense stays their only counter. Energy weapons land at once, as now.

## Done when
- tuning.ts holds the count as a plain literal (0 = off), and the dev panel and `npm run roster -- PATH=N` can set it. On this branch it is 1, so the owner plays the rule.
- Rules tests show:
  - with the rule on, a ship that moves dodges the hardest kinetic shot landing that turn;
  - a ship that holds still is hit;
  - missiles and energy shots are not dodged;
  - a Tractor pull is not a move;
  - a move that clamps at a band edge, or that Station Keep holds, still dodges;
  - with the count at 0, nothing changes.
- Every existing test passes with the rule on.
- A move's dodge is an event (CLAUDE.md rule 6), and its log line reads differently from an Evasive Roll's.
- The AI counts a move's dodge when it scores a commit and when it judges what it can stop.
- Hand-back holds a table from `npm run roster -- --fights 4000` with the count at 0, 1 and high enough to dodge every kinetic shot. For each count it gives:
  - each hull class's score;
  - turns per fight and the share of fights that last 4–6 turns;
  - disengage %;
  - both-destroyed %;
  - how often a landing kinetic shot hits, is dodged by a move, or is dodged by Evasive Roll.

## Out of scope
- Retuning kinetic damage, hulls or decks to make up for the rule: report the numbers and propose a retune under For main.
- Teaching the rule on screen beyond the log line. Slices 03 (readability) and 04 (card details) cover that ground.
- Calling missiles "homing" in card text. The owner hasn't decided yet; note that "Target Lock" is already a sensor card's name.
- Changing Station Keep, Evasive Roll, Point Defense or Tackle.
- SPEC edits: write them under For main.

## Pointers
- SPEC, Weapons: time to impact. The counter table, "Range is checked at launch" and "Avoiding damage is a dilemma" are what this rule touches; the first two change if the owner keeps it.
- src/rules/encounter.ts:
  - `shieldPhase` builds each ship's `Guard`, including its `dodge` count.
  - `weaponPhase`'s `hardest('kinetic', …)` takes out the hardest kinetic shots landing on a ship.
  - `maneuverPhase` sums `p.played[s].thrust` and the cards' `move`; the dodge reads the commit, not `e.range`.
- Pitfall: in tests/rules.test.ts, "shots fired on the way in land together" has the target Thrust on the turn a railgun lands, so with the rule on it dodges. tests/fixtures.ts pins weapon bands with `pinBands` so band experiments don't break tests; the count can be pinned the same way.
- src/ai/captain.ts:
  - `score()` builds `countered` from the cards' `dodge`.
  - `stoppable()` skips every commit with a Thrust in it today.
  - Dodged damage already counts as blocked (`guardWorth`), so a new `CaptainDef` number is probably not needed.
- scripts/roster.mjs takes `PATH=NUMBER` overrides for any number the dev panel can name.
- After changing tuning.ts, run `npm run wiki` and commit WIKI.md with it (CLAUDE.md rule 1).

## Hand-back

**Rework (the owner, in this builder session, 2026-12-16):** "Rework kinetic time to hit to be based on distance, close = 0 turns (blockable by evasive maneuvers), medium = 1, long = 2. Kinetic dodge behaves as evasive maneuvers: it blocks 1 and the effect is stackable with evasive maneuvers." Built as asked. A move's dodge already counted 1 and stacked with Evasive Roll, so that part is unchanged. The first version's numbers (a kinetic shot always took 1 turn) stay below for comparison.

**A move must go somewhere (the owner, 2026-12-17, "option 2"):** the Goal said a move that clamps at a band edge still dodges. The owner noticed that this makes Thrust in at Close a 1-energy dodge that keeps your band, and chose to change it. Now a move dodges only if the ship's own commit would move it from the range the turn started at. Thrust in at Close, Thrust out at Long, and moves that cancel each other (Afterburner with Hard Reverse) dodge nothing. A move the enemy's cancels, or that Station Keep holds, still dodges, because the ship tried to move.

**What changed**
- Kinetic flight by distance. Each kind's `TUNING.weapons[kind].flight` is now a list by band (Long, Medium, Close), like its damage `bands`: missiles `[2, 2, 2]`, kinetic `[2, 1, 0]`, energy `[0, 0, 0]`. `flightOf(card, range)` and `landsAtOnce(card, range)` (cards.ts) take the band the shot fires at. A kinetic shot fired at Close lands the turn it fires, so Evasive Roll or a move's dodge meets it only on a guess. Moving out of Close makes it a Medium shot that flies a turn.
- `TUNING.moveDodge` (a plain literal, 1 here, 0 turns it off): a ship whose own commit would move it from where the turn started (Thrust in or out, Afterburner, Hard Reverse) dodges that many of the hardest kinetic shots landing on it that turn, after Evasive Roll's, and the two stack. A move that can't go anywhere dodges nothing (Thrust in at Close, out at Long, moves that cancel each other). A move the enemy's cancels, or that Station Keep holds, still dodges; a Tractor pull does not; a Scrambled ship can't move unless a Jammer breaks it. `dodgesByMove` (encounter.ts) decides it, for the rules and the AI.
- The `dodged` event has a `by`: `'card'` (Evasive Roll) or `'move'`. The log reads "Railgun: dodged" for Evasive Roll and "Railgun: dodged by moving" for a move. When both dodge, Evasive Roll takes the hardest shot and the move the next. The screen plays its usual dodge effect for either.
- AI (captain.ts): it counts a move's dodge when it scores a commit and when it judges what it can stop (`stoppable`, which decides running). After a turn when both ships moved, a captain may hold still (`yieldRate`); it no longer does when a move would dodge a kinetic shot landing now. The threat number and the AI count a kinetic shot at Close among those that land at once. At Close, a dodge left spare after the shots landing now counts against the hardest kinetic shot the AI fears will be fired at it.
- Screen: the time-to-impact badges show the flight from the band the card is shown at: your hand and the deck inspector at the current range, and their hand and deck list at the band you're in. A kinetic shot that lands at once has no mark in flight; it plays from the ship or from mid-way, the path energy shots take.
- `npm run roster` prints a new line: of the kinetic shots that land, the share that hit, are dodged by a move, or are dodged by Evasive Roll.
- WIKI.md: kinetic "Lands" by band; the move's dodge in Rules at a glance and among the kinetic counters (only while the count is above 0). scripts/economy-sim.ts reads the flight by band.
- Tests, in tests/rules.test.ts:
  - The move's dodge: a mover dodges the hardest shot (Thrust either way, Afterburner, Hard Reverse); a ship holding still is hit (with Brace or Station Keep too); missiles and energy shots aren't dodged; a Tractor pull isn't a move; Thrust in at Close, Thrust out at Long, Afterburner at Close and moves that cancel each other dodge nothing, while Thrust out at Close, Thrust in at Long and an Afterburner from Medium do; cancelled and Station-Kept moves dodge; the move's dodge adds to Evasive Roll's; the count sets how many; a Scrambler pins and a Jammer frees; at 0 nothing changes.
  - Flight by distance: kinetic shots land 2, 1 and 0 turns after they fire from Long, Medium and Close. One fired at Close is dodged that turn by Evasive Roll or a move, and becomes a Medium shot if the target moves out. A move and Evasive Roll together dodge two shots fired at Close. The threat number counts kinetic shots at Close among those that land at once.

  tests/events.test.ts covers the event and both log lines. The new tests/captain.test.ts checks five things: the AI moves to dodge a shot it would otherwise run from; it runs from that shot at count 0; it moves even when it would otherwise hold still; at Close it braces against a Railgun it fears will land at once, since a Thrust in there dodges nothing; and with a kinetic shot landing on it, it moves out from Close and in from Long to dodge. I broke each AI change on purpose, and a test failed each time. `pinBands` (fixtures.ts) now pins the flight times too; I kept its name, so other slices that call it don't conflict. `pinMoveDodge` pins the count at 1.
- "Shots fired on the way in land together" used to have the target Thrust on the turn its Railgun landed. Now the shooter does the closing and the target holds still, so the test checks the same thing.
- tests/sim.test.ts has a 30-second timeout. With the rule on, 500 fights run past Vitest's 5-second default because fights are longer.

**The rebase onto slices 01, 04, 06, 10 and 11** (2026-12-17):
- Conflicts:
  - CLAUDE.md, the tests line: main's, plus the AI tests.
  - CLAUDE.md, the weapon-bands bullet: mine, beside main's new hand-ids bullet.
  - EncounterScene.ts, the hand card's kind row: main's `this.target`, with `flightOf(c, o.range)`.
- Calls on main that merged cleanly but met the new `flightOf(card, range)`:
  - In the fight, at the current range: the face-off and hand (`card()`), their hand and deck list (`miniCard`, `deckLine`), and the projection (projection.ts:134; slice 12 is building there).
  - Where a card is shown in full, every band. A new `flightByBand(card)` (cards.ts) says when a weapon's flight differs by band, which is kinetic. Then slice 04's detail panel and the deck inspector draw a small badge beside each band's damage, and other weapons keep their one badge. `landsText` reads "Lands 2 turns later from Long, next turn from Medium, at once from Close." for kinetic and is unchanged for the rest. WIKI.md already listed every band.
- The how-to-play panel (slice 11):
  - `KindRow.flight` is a list by band, and `byBand` marks kinetic. Its LANDS cell shows each band's key cap and badge.
  - A sentence built from tuning.ts goes before "Shields block any kind": "Kinetic shots land in 2 turns from Long, next turn from Medium and at once from Close."
- Tests: my event test's log lines carry slice 04's `cards`. tests/details.test.ts sets flight as lists and checks the per-band words. tests/screenText.test.ts checks the per-band row and sentence, and that they go away when every band's flight is the same.
- After the rebase and option 2, I reran the roster at counts 0 and 1. Count 0 matches the pre-rebase "by distance, 0" column in every number the table shows, so the rebase didn't change the roster.

**How to see it.** Run `npm run dev` in this worktree; it serves on port 5181. Most enemies carry a Railgun or Autocannon.
- At Medium, their kinetic shot shows "lands next turn". Thrust either way that turn: the log says "dodged by moving". Hold still and it hits.
- At Close, a kinetic shot lands the turn it fires, so dodging is a guess: play Evasive Roll, or Thrust out. A Thrust in at Close dodges nothing. A Thrust out takes you to Medium, so their kinetic shot fires from there and lands next turn, unless their Thrust in holds the range at Close, in which case your move dodges it.
- `?watch` shows AI against AI. Set `TUNING.moveDodge` to 0 in the tuning panel (`` ` ``) to compare.
- The title's how-to-play panel (H in a fight), a kinetic card's details (hover it), and the deck inspector (I) show a kinetic gun's flight from each band.

**Evidence.** After the rebase, typecheck, all 139 tests and the build pass, and `npm run wiki` changes nothing. I looked at each screenshot myself:
- `npm run shots -- --screen title`: the how-to-play table's KINETIC row shows L 2, M 1, C ! under LANDS, with the kinetic sentence below it. The stash card is a Railgun in slice 04's detail panel: a badge beside each band's damage (4 ②, 7 ①, 4 !), and the per-band "Lands" line.
- `npm run shots -- --screen loot`: energy weapons' panels keep one "!" badge and "Lands the turn it fires."
- `npm run shots -- --seed 2 --keys I --turns 1`: the deck inspector of a Frigate. The Autocannon and Railgun rows have a badge beside each band's damage; the Swarm Missile and Pulse Laser rows keep the single badge.
- `npm run shots -- --watch --seed 7 --turns 3,4`: at Long, the Railgun in hand wears a "2" badge. At turn 4 the log reads "T3 YOU Railgun launched: 4 damage, lands T5", and its slug waits on the grid with "1" to go.
- Before the rebase, `npm run shots -- --seed 1 --keys E --turns 3,5,end` (you Thrust in every turn, against an Ironclad) showed "T4 ENEMY Railgun: dodged by moving" at turn 5: a Railgun fired at Close, landing at once, missed a Thrust clamped at Close. That clamped dodge is gone under option 2. After the rebase that seed meets a Corvette, which carries no kinetic gun.
- The face-off: not shot. The tool shoots only at commit prompts, and by then the face-off has gone, even with `--settle 0`.

Roster, `npm run roster -- --fights 4000` with `TUNING.moveDodge=0` and `=5`, seeds 1–4000; hull scores are good to ±1 point. 5 dodges every kinetic shot a moving ship takes: a hand of 5 fires at most 5. The first two columns are the first version, with kinetic always 1 turn. The two "clamped moves dodge" columns are from before option 2; the last column is this branch, run after the rebase.

| | before this slice (0, kinetic 1 turn) | first version (1, kinetic 1 turn) | by distance, 0 | by distance, 1, clamped moves dodge | by distance, 5, clamped moves dodge | **by distance, 1, option 2 (this branch)** |
|---|---|---|---|---|---|---|
| Corvette | 50% | 66% | 40% | 61% | 68% | **57%** |
| Frigate | 49% | 29% | 54% | 35% | 24% | **38%** |
| Monitor | 50% | 76% | 51% | 72% | 72% | **71%** |
| Interdictor | 47% | 20% | 55% | 31% | 29% | **34%** |
| Ironclad | 54% | 58% | 50% | 51% | 56% | **50%** |
| Turns per fight | 5.5 | 7.2 | 5.0 | 6.3 | 6.6 | **6.1** |
| Fights of 4–6 turns | 51% | 40% | 51% | 48% | 46% | **49%** |
| Ending in a disengage | 30% | 26% | 24% | 22% | 23% | **21%** |
| Both destroyed | 11% | 8% | 20% | 16% | 11% | **17%** |
| Kinetic shots landing | 12,892 | 20,125 | 13,205 | 18,235 | 20,169 | **17,546** |
| … hit | 83% | 23% | 89% | 44% | 23% | **50%** |
| … dodged by a move | 0% | 69% | 0% | 50% | 75% | **43%** |
| … dodged by Evasive Roll | 17% | 7% | 11% | 6% | 2% | **7%** |

- At 0 with the first version's timing, the roster matched the code from before this slice in every number (diffed whole), so the switch truly turns the rule off.
- Kinetic shots by the band they were fired from, before option 2 (a scratch count over 2000 fights): from Long 48% hit, 47% dodged by a move; from Medium 20% hit, 72% dodged by a move; from Close 57% hit, 38% dodged by a move. Evasive Roll took the rest, 5–8%. At count 0, Close shots hit 94%.
- First version: of the kinetic shots that still hit, 63% hit a ship that could have moved and didn't, 33% were a second shot at a ship that moved, and 4% hit a Scrambled ship. None hit a ship that couldn't afford Thrust.

**Reading.**
- The two halves pull opposite ways. Flight by distance alone (count 0) makes kinetic guns strong: the Frigate and Interdictor lead at 54–55%, and the Corvette falls to 40%, since a brawler at Close now takes kinetic shots it can't see coming. Fights get shorter (5.0 turns), and both ships die more often (20%).
- The move's dodge at 1 pulls the kinetic hulls back down, and lifts the Monitor to 71–72%, since moving never dodges missiles. That is better than the first version (20–29%, fights of 7.2 turns), but still far from even.
- Option 2 helps a little. Without the free dodge at the band edges, kinetic hits rise from 44% to 50%, the Frigate and Interdictor gain 3 points (38%, 34%), and the Corvette, which used to Thrust in at Close for free, loses 4 (57%). Fights shorten slightly, to 6.1 turns, with 49% lasting 4–6.
- The dilemma the owner wanted shows up at Close: shots there land unseen, and 57% hit. At Medium, the kinetic band, a shot is seen a turn ahead and Thrust costs 1 energy, so it was a near-sure dodge (20% hit, before option 2). Option 2 doesn't change Medium, where a move always goes somewhere. That is where the rule still overcorrects.

**First version's retune probes** (kinetic always 1 turn, count 1, 4000 fights each; not applied, since retuning is out of scope):

| | count 1 | Thrust costs 2 | Railgun 10, Autocannon 6 |
|---|---|---|---|
| Frigate | 29% | 33% | 30% |
| Interdictor | 20% | 22% | 25% |
| Monitor | 76% | 76% | 74% |
| Kinetic shots hit / dodged by a move | 23% / 69% | 53% / 34% | 17% / 75% |

Neither number brought the kinetic hulls back: a dearer Thrust halves the dodging but taxes every move, and harder kinetic guns just get dodged.

**Critic.** On the first version, `critic.py` (qwen3.5:9b) on `git diff main...HEAD` found no defects. On the rework it was skipped at the owner's request (2026-12-17), so the flight-by-distance changes have had no critic pass.

## For main

- **The owner's call: keep, rework or drop each half.**
  - Flight by distance alone (`TUNING.moveDodge` 0) is the closest to even of the versions measured: 40–55%, with the Corvette weakest.
  - With the move's dodge at 1 and option 2 (this branch), the kinetic hulls sit at 34–38% and the Monitor at 71%.
  - If you like the dodge in play, the place to rein it in is Medium, where a seen shot is a near-sure dodge. Code variants worth a slice: only maneuver cards dodge (Afterburner, Hard Reverse), not Thrust; or a move grazes, halving the shot; or a move dodges only if the range actually changes (option 3), so Station Keep, a Tractor and the enemy's opposite Thrust pin the target too, and Tackle gets its second job. The probes above show that tuning numbers alone didn't fix it.
- **If the move's dodge is dropped:** set `TUNING.moveDodge` to 0 and merge to keep flight by distance and the switch, or drop the slice. The roster's kinetic hit/dodge line reads the event's `by`, so it needs this code, which changes nothing at 0.
- **The AI only half knows the rule.** It dodges, but when it fires a kinetic weapon it still counts the shot at full damage, never expecting the target to move. The captain could discount a kinetic launch by the chance the target moves (unless a Scrambler holds it), or save its kinetic fire for Close. Until then, the sim likely understates the kinetic hulls under the rule. Judge it by playing too.
- **SPEC** (Weapons: time to impact), for flight by distance if it stays:
  - The table's Kinetic row: "Lands: 2 turns later from Long, the next turn from Medium, at once from Close".
  - "Warning time is set by the type, wherever it fires" holds for missiles and energy only. A kinetic shot's warning is set by the distance it fires from.
  - CLAUDE.md's spec summary says "kinetic at Medium next turn"; it needs the same change.
- **SPEC, if the move's dodge stays:**
  - The counter table's Kinetic row: "Evasive Roll dodges it; so does any move of your own (Thrust, Afterburner, Hard Reverse)".
  - "Range is checked at launch" gets a second sentence: "A kinetic shot misses a ship that moves the turn it lands; missiles and energy shots don't."
  - "Avoiding damage is a dilemma": dodging a kinetic shot costs Thrust's energy and your band.
  - Open items, Roster: the table above.
- **Tools:** `npm run weapons` tries band layouts only; flight layouts would go well beside them. scripts/economy-sim.ts models the kinetic counter as Evasive Roll only.
- **Teaching it on screen** (slices 03 and 04): a move's dodge plays the same effect and "DODGED" float as Evasive Roll's. A kinetic shot at Close has no mark in flight, since it lands at once. If the rules stay, a kinetic card at Close could say "lands at once", and a kinetic shot landing next turn could say "move to dodge".
- **Screenshot tool:** it can't shoot the face-off, which plays between the commit and the next prompt. An option to shoot partway through a turn's resolution would cover it (slice 06's work, and this slice's face-off badge). Until then, look at the face-off in `npm run dev`. A face-off card's badge shows the flight at the range the turn started at; the tag under it shows the turn the shot really lands, if a maneuver moved the range.
- **Slice 12** is building in projection.ts, at the line this slice changed (`flightOf(x.c, st.view.range)`). Whichever merges second rebases onto the other there.
- **Wording:** the how-to-play panel says "in 2 turns" and the card details say "2 turns later" (two existing helpers, `landsIn` and `landsText`). Slice 13, which moves every sentence the player reads into one file, can make them one.
- Out of scope but noticed: "Target Lock" is already a sensor card's name, if missiles' "can't be dodged" ever gets a name.
