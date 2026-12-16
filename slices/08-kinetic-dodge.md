---
status: building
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

## For main
