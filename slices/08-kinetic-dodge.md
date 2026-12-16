---
status: review
branch: slice/08-kinetic-dodge
worktree: .worktrees/08-kinetic-dodge
port: 5181
started: 2026-12-16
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

**What changed**
- `TUNING.moveDodge` (tuning.ts, a plain literal, 1 on this branch, 0 turns it off): a ship whose own commit moves it (Thrust in or out, Afterburner, Hard Reverse) dodges that many of the hardest kinetic shots landing on it that turn, after any Evasive Roll's. The commit counts, not the range: a clamped move, a move the enemy's cancels and a move Station Keep holds all dodge; a Tractor pull does not; a Scrambled ship can't move unless a Jammer breaks it. `dodgesByMove` in encounter.ts is the one place that decides it, shared with the AI.
- The `dodged` event has a `by`: `'card'` (Evasive Roll) or `'move'`. The log reads "Railgun: dodged" for Evasive Roll and "Railgun: dodged by moving" for a move. When both dodge, Evasive Roll takes the hardest shots and the move the next. The screen plays its usual dodge effect for either.
- AI (captain.ts): it counts a move's dodge when it scores a commit and when it judges what it can stop (`stoppable`, which decides running). One change beyond counting it: after a turn when both ships moved, a captain may hold still (`yieldRate`); it no longer does when a move would dodge a kinetic shot landing now. Otherwise it would never score the commits that dodge on those turns.
- `npm run roster` prints a new line: of the kinetic shots that land, the share that hit, are dodged by a move, or are dodged by Evasive Roll.
- WIKI.md: the rule in Rules at a glance, and "your own move" among the kinetic counters, both shown only while the count is above 0.
- Tests: tests/rules.test.ts has a "moving dodges kinetic shots" block: a mover dodges the hardest shot (Thrust either way, Afterburner, Hard Reverse); a ship holding still is hit (with Brace or Station Keep too); missiles and energy shots aren't dodged; a Tractor pull isn't a move; clamped, cancelled and Station-Kept moves dodge; the move's dodge adds to Evasive Roll's; the count sets how many; the Scrambler pins and a Jammer frees; at 0 nothing changes. tests/events.test.ts covers the event and both log lines. The new tests/captain.test.ts has the AI move to dodge a shot it would otherwise run from, run from it at count 0, and move even when it would otherwise hold still. I broke each AI change on purpose and checked that a test fails. `pinMoveDodge` (fixtures.ts) pins the count at 1 in those three files, as `pinBands` pins the bands.
- "Shots fired on the way in land together" used to have the target Thrust on the turn its Railgun landed. Now the shooter does the closing and the target holds still, so the test checks the same thing.
- tests/sim.test.ts has a 30-second timeout. 500 fights take about 5.7 s with the rule on (fights are a third longer) against Vitest's 5-second default; they took about 4.2 s before.

**How to see it.** `npm run dev` in this worktree serves on port 5181. Fly to Medium against a Frigate or Interdictor; when a Railgun or Autocannon shot shows "lands next turn", Thrust (either way) that turn: the log says "dodged by moving" and the shot streaks past. Hold still and it hits. `?watch` shows AI against AI. To compare with the rule off, set `TUNING.moveDodge` to 0 in the tuning panel (`` ` ``).

**Evidence.** Typecheck, all 80 tests and the build pass. Roster, `npm run roster -- --fights 4000 TUNING.moveDodge=0` and `... TUNING.moveDodge=5`, seeds 1–4000 (each run's hull scores are good to ±1 point). 5 is enough to dodge every kinetic shot a moving ship takes: a hand of 5 fires at most 5, and they all land together.

| | 0 (off) | 1 (this branch) | 5 (every shot on a mover) |
|---|---|---|---|
| Corvette | 50% | 66% | 68% |
| Frigate | 49% | 29% | 22% |
| Monitor | 50% | 76% | 78% |
| Interdictor | 47% | 20% | 21% |
| Ironclad | 54% | 58% | 60% |
| Turns per fight | 5.5 | 7.2 | 7.5 |
| Fights of 4–6 turns | 51% | 40% | 39% |
| Ending in a disengage | 30% | 26% | 27% |
| Both destroyed | 11% | 8% | 7% |
| Kinetic shots landing | 12,892 | 20,125 | 21,528 |
| … hit | 83% | 23% | 13% |
| … dodged by a move | 0% | 69% | 81% |
| … dodged by Evasive Roll | 17% | 7% | 6% |

- At 0, the roster matches a run of the code before this slice in every number (diffed whole), so the switch truly turns the rule off.
- Why kinetic shots still hit with the rule on (a scratch count over 2000 fights, from the target's view when it committed). At 1: 63% hit a ship that could have moved and didn't, 33% were a second shot at a ship that moved, 4% hit a Scrambled ship. At 5: 93% could have moved and didn't, 7% Scrambled. None hit a ship that couldn't afford Thrust.

**Reading.** The rule overcorrects, as the slice feared, and hard. Thrust costs 1 of the 3 energy a turn and every kinetic shot is in plain sight, so a ship dodges almost every one it sees. The two kinetic hulls lose 20–27 points. The Monitor gains 26, mostly from them (86% against the Frigate, 94% against the Interdictor), since moving never dodges missiles. Fights grow 1.7 turns longer, and fewer fall in the 4–6 target. Tackle's "second job" barely shows: a Scrambler pinned the target for 4–7% of the kinetic hits, and no hit landed on a ship that a Web, or anything else, had priced out of Thrust. The AIs also move far more (Ilse Quorne moves on 36% of turns, up from 16%; Tamsin Rook on 49%, up from 30%), and both ships' moves add up, so a dodge likely also moves the kinetic shooter off Medium, its own band. That is a likely reason the kinetic hulls lose twice over, not a measured one.

**Two retune probes** (4000 fights each, count 1; not applied, since retuning is out of scope):

| | count 1 | Thrust costs 2 | Railgun 10, Autocannon 6 |
|---|---|---|---|
| Corvette | 66% | 65% | 66% |
| Frigate | 29% | 33% | 30% |
| Monitor | 76% | 76% | 74% |
| Interdictor | 20% | 22% | 25% |
| Ironclad | 58% | 53% | 54% |
| Turns per fight | 7.2 | 6.7 | 7.1 |
| Fights of 4–6 turns | 40% | 49% | 40% |
| Kinetic shots hit / dodged by a move | 23% / 69% | 53% / 34% | 17% / 75% |

Neither number brings the kinetic hulls back. A dearer Thrust halves the dodging but taxes every move, and harder kinetic guns just get dodged.

**Critic.** `critic.py` (qwen3.5:9b) on `git diff main...HEAD`: NO DEFECTS FOUND.

## For main

- **The owner's call: keep, rework or drop the rule.** My read from the numbers: don't keep it as built. If you like how it plays, rework the rule in code; tuning the numbers didn't rescue it (the probes above). Variants worth a slice, each a code change:
  1. Only maneuver cards dodge (Afterburner, Hard Reverse), not Thrust. Dodging then needs a card you may not hold, like Evasive Roll, but it still costs the band.
  2. A move grazes: it halves the kinetic shots landing on the ship instead of dodging them.
  3. A move dodges only if the ship ends in a different band, reversing this slice's "the commit counts" decision. Station Keep, Tractor and the band edges then pin the target, which gives Tackle its second job for real.
- **If the rule is dropped:** drop the slice, or set `TUNING.moveDodge` to 0 and merge to keep the switch for those variants (at 0 the roster matches the old code exactly). The roster's kinetic hit/dodge line is useful either way, but it reads the event's `by`, so it needs the rule's code (which changes nothing at 0).
- **The AI only half knows the rule.** It dodges, but when it fires a kinetic weapon it still counts the shot at full damage, never expecting the target to move. Under any version of the rule, the captain should discount a kinetic launch by the chance the target can move (for example, unless a Scrambler holds it next turn), or the sim will understate the kinetic hulls. Judge the rule by playing it too.
- **SPEC, only if a version of the rule is kept** (Weapons: time to impact):
  - Counter table, Kinetic row: "Evasive Roll dodges it; so does any move of your own (Thrust, Afterburner, Hard Reverse)".
  - "Range is checked at launch" gets a second sentence: "A kinetic shot misses a ship that moves the turn it lands; missiles and energy shots don't."
  - "Avoiding damage is a dilemma": dodging a kinetic shot costs Thrust's energy and your band.
  - Open items, Roster: the table above.
- **scripts/economy-sim.ts** models kinetic counters as Evasive Roll only. If a version of the rule stays, add the move there too.
- **Teaching it on screen** (slices 03 and 04): the screen shows a move's dodge with the same effect and "DODGED" float as Evasive Roll's. If the rule stays, a kinetic shot that lands next turn could say "move to dodge".
- Out of scope but noticed: "Target Lock" is already a sensor card's name, if missiles' "can't be dodged" ever gets a name.
