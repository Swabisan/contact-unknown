---
status: building
branch: slice/15-tackle-pins-dodge
worktree: .worktrees/15-tackle-pins-dodge
port: 5188
started: 2026-12-17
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
<Builder: what changed, how to see it (port, seed, what to look at), the evidence, the critic's findings.>

## For main
<Builder: SPEC changes you want, follow-up slices, anything you noticed outside this slice.>
