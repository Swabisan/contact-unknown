---
status: merged
branch: slice/15-tackle-pins-dodge
worktree: .worktrees/15-tackle-pins-dodge
port: 5188
started: 2026-12-17
merged: 2026-12-17
---
# A ship held by Tackle can't dodge kinetic shots by moving, so kinetic builds hunt with Tackle

**From:** the owner, 2026-12-17, after merging slice 08: "I want kinetic builds to rely on tackle, I wasn't aware that dodging still works while tackled, I would like to fix that." Asked which dodges Tackle stops, the owner chose moves only.

## Goal
Slice 08 made a ship's own move dodge the hardest kinetic shot landing on it. Today only a Scrambler stops that, because a Scrambled ship can't Thrust. A Webbed or Tractored ship still Thrusts and dodges. The owner wants Tackle to be what makes a kinetic build work: land a Tackle, and your kinetic shots can't be dodged by moving. That gives Tackle the second job slice 08's Goal hoped for, and makes "Web plus Railgun at Medium" a combo. The Web lands this turn and holds next turn, which is when the Railgun lands.

It should also pull the roster back toward even. With the move's dodge on, the kinetic hulls (Frigate 38%, Interdictor 34%) trail the Monitor (71%) (SPEC, Open items: Kinetic dodge). Both kinetic hulls already carry Tackle in their core decks.

## Done when
- While any Tackle holds a ship (a Web, Tractor or Scrambler that landed last resolution: `Ship.tackle`), its own moves dodge no kinetic shots. Evasive Roll still dodges under a Web or a Tractor, and a Scrambler still stops it, as today (it stops maneuver cards).
- A Jammer that breaks the Tackle on its own ship that turn frees its moves to dodge again, as it frees its Thrust today.
- Rules tests show: a Webbed ship that Thrusts is hit; a Tractored ship that Thrusts is hit; a Webbed ship with Evasive Roll dodges; a ship that breaks its Tackle with a Jammer and Thrusts dodges; with no Tackle, a move still dodges as slice 08 built it.
- The AI knows it both ways:
  - a ship held by Tackle doesn't count on a move's dodge when it scores a commit or judges what it can stop;
  - a captain flying kinetic weapons values landing a Tackle the turn before its kinetic shots land, and counts its kinetic shots at full damage against a held target. The Web, the Tractor and the Scrambler each count for this, not just the Scrambler (`tackleWorth` in src/ai/captain.ts today gives a Web half and a Tractor only when it wants the target closer).
- The screen says it where a move's dodge would be expected: the Tackle line on your ship panel ("Tackle on you next turn: …") says your moves won't dodge kinetic shots. The log says why a kinetic shot hit a ship that moved under Tackle, as an event (CLAUDE.md rule 6). Wording through the existing helpers; slice 13 will move all text later.
- Hand-back has `npm run roster -- --fights 4000` before and after: each hull class's score, turns per fight, the share lasting 4–6 turns, disengage %, both-destroyed %, and kinetic shots hit, dodged by a move and dodged by Evasive Roll.
- Typecheck, tests and the build pass; WIKI.md is regenerated if its rules text changes.

## Out of scope
- Changing what a Web, Tractor or Scrambler does otherwise, or their costs.
- Retuning decks, hulls or card numbers. If the kinetic hulls still trail after this, propose a retune under For main with a roster run behind it.
- Slice 08's other variants (graze, maneuver cards only, range must change).

## Pointers
- `dodgesByMove(thrust, cards, from)` in src/rules/encounter.ts:259 gives a ship's move dodge; its call at encounter.ts:420 is where the ship's `tackle` is at hand. `breaksTackle(hand, commit)` (encounter.ts) says whether a Jammer in the commit breaks it. The resolution clears a broken Tackle and emits `tackleBroken` around encounter.ts:378.
- The `dodged` event's `by` (types.ts:149) says what dodged a shot; a hit on a held mover needs its own event or field, with its log line in `describeEvent` (src/rules/describe.ts).
- AI: captain.ts:176 and :231 read `TUNING.moveDodge` to decide whether a move would dodge; both need the ship's Tackle. `tackleWorth` is at captain.ts:292.
- Timing reminder (SPEC, Weapons: time to impact; CLAUDE.md, Decisions): Tackle lands during one resolution and holds the target the next turn. A kinetic shot fired at Medium lands next turn, and at Close at once, so a Tackle can pin a Close shot only if it landed the turn before.
- Slice 08's hand-back (slices/08-kinetic-dodge.md) has the roster table and the hit/dodge counts this slice compares against; `npm run roster` reads the `dodged` event's `by`.
- Slice 12 (projection danger) is building in projection.ts and EncounterScene.ts; keep this slice's screen change to the ship panel's Tackle line and the log.

## Hand-back

**The retune (the owner, in this builder session, 2026-12-17: "approved retune").** It was out of scope, so the first hand-back only proposed it. It is now on this branch as its own commit: Monitor hull 14 → 12, Frigate 14 → 16, Interdictor 15 → 18, and Point Defense weight 1 → 3 in the Frigate's pool and 0 → 3 in the Interdictor's.

**What changed**
- The rule: while a Web, Tractor or Scrambler holds a ship, its own moves dodge no kinetic shots. Evasive Roll still dodges under a Web or a Tractor, and a Scrambler still stops it. A Jammer that breaks the Tackle that turn frees the move to dodge again. `dodgesByMove` (encounter.ts) decides it for the rules and the AI, from the ship's `tackle`.
- The event: `hit` has a new `pinned`, true for a kinetic shot the target's move would have dodged but for Tackle. The log reads "Autocannon hits for 3: the target moved, but Tackle kept it from dodging". It is false for a ship that held still, and for a move that goes nowhere.
- The panel: the Tackle line reads "Tackle on you this turn: Tractor, pulled 1 closer · your moves won't dodge kinetic shots (a Jammer breaks it)". It is now two lines, so its text went from size 13 to 12 to fit between the cards and the buttons.
- The AI, held by Tackle: it no longer counts on a move's dodge when it scores a commit or judges what it can stop. With a Jammer in hand it plays Jammer plus a move, and dodges.
- The AI, shooting: until now it counted every kinetic shot in full, as if nobody dodged. It now expects an enemy that Tackle doesn't hold to dodge a kinetic shot in flight, with a new captain number, `expectDodge` (Reckless 0.4, Cagey 0.7, Patient 0.6). Landing any Tackle the turn before the shot lands takes that doubt away, so Web, Tractor and Scrambler all count, in the same commit as a Railgun at Medium or with one already in flight. `tackleWorth` is unchanged and still covers only the movement a Tackle stops.
- `npm run roster` also prints the share of kinetic shots that hit a ship that moved while held. WIKI.md, scripts/README.md and CLAUDE.md are updated.

**How to see it.** `npm run dev` in this worktree, port 5188.
- Fly a Frigate or an Interdictor: both always carry a Web, two Railguns and an Autocannon. At Medium, commit a Web and a kinetic gun together. Next turn the shot hits even if they move.
- Held yourself, with a kinetic shot landing: Thrust, and it hits. Jammer plus Thrust dodges it.
- `npm run shots -- --seed 17 --keys Q --turns 3,4`: turn 3 shows the Tackle line, with an Autocannon shot landing and Thrust out picked. Turn 4's log shows the shot hit, and why.

**Evidence.** On the retuned branch, on top of main with slice 12: typecheck, all 156 tests and the build pass. I looked at the screenshots above, and at `npm run shots -- --seed 3 --turns 6`.
- Rules tests cover each Done-when case, the Web plus Railgun combo, and the timing at Close, where only a Tackle from the turn before pins. Event and AI tests cover the rest. I broke 15 pieces of the change one at a time in a copy, and a test failed each time.

Roster, `npm run roster -- --fights 4000`, seeds 1–4000, hull scores good to ±1 point:

| | before | the pin | **the pin and the retune (this branch)** |
|---|---|---|---|
| Corvette | 57% | 51% | **48%** |
| Frigate | 38% | 36% | **46%** |
| Monitor | 71% | 73% | **55%** |
| Interdictor | 34% | 33% | **53%** |
| Ironclad | 50% | 56% | **48%** |
| Turns per fight | 6.1 | 5.8 | **6.4** |
| Fights of 4–6 turns | 49% | 53% | **46%** |
| Ending in a disengage | 21% | 24% | **20%** |
| Both destroyed | 17% | 17% | **17%** |
| Kinetic shots landing | 17,546 | 13,756 | **16,765** |
| … hit | 50% | 65% | **66%** |
| … dodged by a move | 43% | 26% | **26%** |
| … dodged by Evasive Roll | 7% | 8% | **8%** |

**What the retune does**
- Every hull class scores 46–55%. The cost is longer fights: 6.4 turns, with 46% lasting 4–6.
- The Monitor still beats the Frigate, 64% to 36%, the most lopsided matchup left.
- Runs are more even between hull classes (`npm run runs`, 1000 runs before and after). The share reaching encounter 5 went from 18–41% by your hull class to 26–33%, and from 27% to 30% overall. The median run survives 3 encounters, up from 2.
- The personas stay uneven: Kesh Marrow 40%, Ilse Quorne 49%, Tamsin Rook 61% (with the pin alone: 42%, 50%, 59%).
- It puts the Frigate (16) and the Monitor (12) back at their hulls from before the 2026-12-16 roster retune, which had balanced them without the move's dodge.

**Why the pin alone wasn't enough** (measured before the retune)
- A kinetic shot that lands on a held ship hits 89% of the time, against 60% on a free one. For shots fired at Medium it is 84% against 34% (a scratch count over 1500 fights). 32% of the Interdictor's kinetic shots and 16% of the Frigate's land on a held ship.
- The share that hit a ship that moved while held rounds to 0%, because the AI knows not to try. A player will try more often.
- The new expectation makes kinetic pilots better. With opponents unchanged, it lifts the Frigate's score from 34% to 40%, the Interdictor's from 30% to 36% and the Ironclad's from 46% to 54%. In the roster everyone has it, so it mostly cancels out. The Ironclad gains most: it has a Railgun but no Tackle.
- What held the kinetic hulls down was the Monitor: the Frigate scored 15% against it and the Interdictor 17%. My reading is that it stays at Long, where Tackle doesn't reach and kinetic shots do half damage, and that moving never dodges its missiles.

**Critic.** `critic.py` (qwen3.5:9b) ran twice on `git diff main...HEAD`. Every finding is rejected, after checking each against the code.

Before the retune, five findings:
- [high] "`dodgesByMove` may still be called with 3 arguments somewhere." No: it has two call sites, one in encounter.ts and one in captain.ts, and both pass the Tackle. The parameter is required, so the typecheck would fail otherwise.
- [medium] "`maneuverPhase` checks `e.ships[s].tackle` twice." The line it quotes, `const t = e.ships[s].tackle`, is one this slice removed.
- [medium] "`pinned` uses the wrong Tackle." The critic withdrew it in the same paragraph ("Actually no issue here").
- [medium] "A Jammer's break comes after the pin is worked out." It comes before: `maneuverPhase` clears a broken Tackle, then `shieldPhase` works out the dodge and the pin. The test "a ship that breaks its Tackle with a Jammer dodges by moving again" covers a Web, a Tractor and a Scrambler.
- [low] "The roster's `pinned` count should match the README." It does, and the critic says it isn't a bug.

With the retune, five more:
- [medium] "`dodgesByMove` is called with the old signature in encounter.ts." No: the same two call sites, both with the Tackle.
- [low] "`pinned` is counted without checking that it is set." The count is inside `if (ev.pinned)`.
- [low] "WIKI.md still says 14 hull." No: it says 12, 16 and 18, and `tests/wiki.test.ts` fails when it falls behind.
- [low] "The panel mentions the pin only when `moveDodge` is above 0." On purpose: at 0 no move dodges, so there is nothing to pin.
- [low] "No test covers `isHeld` with a Scrambler." One does: taking the Scrambler out of `isHeld` fails a rules test.

## For main

- **The retune's alternatives**, if you want to change it after playing (4000 fights each, all with the pin):

  | | no retune | hulls only | **hulls and Point Defense (this branch)** | Railgun 8, Autocannon 5 only |
  |---|---|---|---|---|
  | Corvette | 51% | 47% | **48%** | 49% |
  | Frigate | 36% | 45% | **46%** | 43% |
  | Monitor | 73% | 59% | **55%** | 69% |
  | Interdictor | 33% | 46% | **53%** | 38% |
  | Ironclad | 56% | 54% | **48%** | 51% |
  | Turns per fight | 5.8 | 6.0 | **6.4** | 5.6 |
  | Fights of 4–6 turns | 53% | 51% | **46%** | 52% |

  Letting Tackle fire at Long too doesn't help: without the retune, Frigate 38%, Interdictor 30%, Monitor 75%.
- **SPEC:** Weapons already has the rule. Open items, Kinetic dodge and Roster, need the retune and the roster above: the Roster item's hulls (Frigate 16 to 14, Monitor 12 to 14) are undone. The Kinetic dodge item's note that the AI "never expects a target to move when it fires kinetic" is no longer true.
- **Teaching it on screen** (left out, since this slice keeps to the Tackle line and the log): the Web, Tractor and Scrambler card text, the how-to-play panel's Tackle sentence and the "On them: Web, Thrust +2" line say nothing about pinning. "On them" matters most to a kinetic player: it could say their moves won't dodge.
- **Wording for slice 13:** the new sentences are in `describeEvent` (describe.ts) and `pinnedText` (EncounterScene.ts).
- **The Jammer's card text spills out of its card** ("less." sits below the edge). It did before this slice; the two-line Tackle line now runs close under it, and they touch at `npm run shots -- --seed 3 --turns 6`. A shorter card text would fix it.
- **Not checked on screen:** Web, Tractor and Scrambler all on you in one turn. By its length, that line wraps to three lines and would overlap the cards.
