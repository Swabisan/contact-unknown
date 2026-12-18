---
status: merged
branch: slice/17-projected-numbers
worktree: .worktrees/17-projected-numbers
port: 5190
started: 2026-12-17
merged: 2026-12-18
---
# Every number about this turn follows your draft, by one rule and with one mark

**From:** the owner, 2026-12-17, on slice 16's For main. Yes to the threat number following your draft, and yes to taking the pin off the Scrambler's card. Then: "how to handle projected numbers is a topic of its own, let's nip it in the bud." The rule is in SPEC (Screen, Projected numbers).

## Goal
Slices 12 and 16 made some numbers follow the commit you're building, one case at a time, and each hand-back found more that don't. Settle it once. Every number on the fight screen that predicts this turn's outcome reads the same way: from your draft, assuming the enemy holds still, with one mark where your draft or a known effect changes it from the here-and-now. That way the screen never contradicts itself at the moment you choose. It is also the owner's direction from playtests (SPEC, Art direction: make what hits you, how hard and how soon readable at a glance).

## Done when
- **An inventory in Hand-back:** every number and lit icon on the fight screen, each marked as a prediction about this turn's outcome or a fact already fixed, with what it shows now. The table below is main's first pass; correct it if the code says otherwise.
- **The threat number follows your draft:** the most their revealed hand can launch at the band your draft would leave (`launchFrom`), capped by their energy at reveal level 4, as today. When that differs from the here-and-now it carries the mark (for example "THREAT 3 → 6", or the mark the builder settles on). Below level 3 it stays "?": hidden information is never assumed. The view's `threat` stays as it is, since the AI reads it.
- **Their deck list and their hand** show each weapon's damage at that same band, with the mark when it moved, as your hand cards do since slice 16.
- **Shots landing on you this turn** show what your draft does to them, by the rules' own choice of which shots a card stops: a move's dodge (unless Tackle pins you, slice 15) and Evasive Roll take the hardest kinetic shots, Point Defense the hardest missiles, and your drafted shields (Brace, Deflector, Aegis Screen) block damage. A stopped shot reads as stopped; the shield amount shows against what's landing. With nothing drafted, the marks are as today. Your shots landing on them don't change, since their draft is unknown.
- **One mark everywhere:** slice 16's dashed box (`bandBox(..., { dashed })`) or what the builder settles on, used the same way by every number above. Its words, where there are any, say what it rests on: your move, a Tractor pull on you, or the enemy holding still. A Tractor pull alone is marked too; slice 16 left it solid with no note.
- **The Scrambler's card text drops `{pin}`** (owner, 2026-12-17): a scrambled ship can't move, so the pin never bites. The Web and the Tractor keep it.
- **Shared code, no copies:** the predictions call the same rules functions the resolution uses (`launchFrom` and `maneuver` for the band; the guard as `shieldPhase` builds it and the `hardest` picks in `weaponPhase` for what stops which shot). Tests hold the predictions to `resolveTurn` with the enemy holding still, over drafts with moves, Tractor pulls, a Jammer, Station Keep, Tackle pins, shields, Evasive Roll and Point Defense.
- Unpicking everything puts every number back as it is today. The greybox still reads. No text under 12px.
- Screenshots from `npm run shots`: the threat, their deck list and a landing shot, each with and without a drafted move and a drafted guard. Typecheck, tests and the build pass. WIKI.md is regenerated (the Scrambler's text).

## Main's first pass at the inventory

| Number on screen | About this turn's outcome? | Follows your draft today |
|---|---|---|
| Your hand cards' damage band row, the detail panel, the projection | yes | yes (slice 16) |
| THREAT | yes | no |
| Their deck list's and hand's damage at your band | yes | no |
| Shots landing on you: whether a counter or shield of yours stops them (the counter icon lights when you *hold* the card today, not when you draft it) | yes | no |
| A Tractor pull on you moving the band | yes | moves it, unmarked |
| Commit button's energy left | yes | yes |
| Shots in flight: damage and turns until impact | fixed at launch | stays |
| Disengage toll on the button | fixed: disengage resolves first, at the current band | stays |
| Band labels' rows (each kind's share at a band, Tackle's reach, the toll) | static facts | stays |
| The face-off | after the reveal: actual, not predicted | stays |

## Out of scope
- Guessing the enemy's move or commit.
- Changing any rule, or the AI. Only the display follows the rules.
- The face-off and the band labels.
- Rewording beyond the few new words this needs. Slice 13 has merged: every sentence the player reads lives in src/data/text.ts (CLAUDE.md rule 2), so put the new words there.

## Pointers
- `launchFrom(view, commit)` at src/rules/encounter.ts:314 and `maneuver()` above it give the band (slice 16). `shieldPhase` (encounter.ts:469) builds each ship's `Guard`, including dodge, intercept and the move's dodge. `weaponPhase` (:491) picks the hardest shots with `hardest`. Expose what a prediction needs rather than copying it.
- `maxVolley(cards, range, energy, atOnce)` in src/rules/threat.ts:10 is the threat. The HUD draws it at src/client/EncounterScene.ts:873.
- Their deck list is drawn around EncounterScene.ts:881 (their hand nearby). Shot marks are built around :1098, with `lit` from `holds()` at :1111 and drawn by `drawShotMark`. The face-off's marks at :1828 are actual, so leave them.
- Slice 16's dashed box: `bandBox(..., { dashed })` in src/client/cardPanel.ts:94 and :172 and in EncounterScene.ts's `card()` around :2677 and :2700. The draft is read through `this.pending ? launchFrom(v, this.draft()) : …` at EncounterScene.ts:492.
- The Scrambler's text is src/data/tuning.ts:71; `{pin}` is filled in `cardText` (src/rules/describe.ts).
- Slice 16's hand-back (slices/16-draft-aware-details.md) has the threat proposal ("THREAT 3 → 6") and the deck-list mismatch (M 3 on the line, 2 in the projection).

## Hand-back
**What changed.** The owner's steer while building: define how cards resolve once, as an order of operations, instead of predicting each card interaction case by case. So:
- **One order of operations.** `resolveTurn`'s doc comment (src/rules/encounter.ts) now lists the steps, 0 to 5: disengage, maneuvers, sensors, shields, weapons, hull. Every card's effect belongs to one step, a step reads only what the steps before it settled, and a tie goes to the older shot. It is the one definition of how cards resolve. `resolveTurn` now also returns what each landing shot did (`Landed`: stopped by Point Defense, a card or a move; blocked by shields; what reached the hull; pinned), the same as its events say.
- **One forecast, from the rules themselves.** `forecast(view, draft)` (src/rules/forecast.ts, new) sets your view's table out as an encounter. Both ships are seated from what you can see, with the shots in flight. It plays your draft through `applyCommits` and `resolveTurn`, with the enemy committing nothing. From that it reads:
  - the band, and why it moved (`'move'`, or `'pull'` for a Tractor pull alone)
  - your Target Lock and shield
  - each shot's verdict
  - the threat at that band (`threatAt`, which the view uses too)
  - why the rules would refuse the commit

  `WhatIf` adds a card, yours or theirs, for a card's projection. `launchFrom`, slice 16's copy of the maneuver rules, is gone. Nothing on screen predicts the turn any other way, so a new card or rule needs no prediction code.
- **The screen asks it once a render** (`EncounterScene.fc`). The threat, their deck list and hand, your hand's band rows, the details panel, the projection, the shots landing on you and the status line all read it. A card's projection is the forecast with the card against the forecast without it (`Play`). So it rings exactly the shots the rules would have the card stop, and a card the rules would refuse says why.
- **One mark:** the dashed box, wherever the draft or a Tractor pull changes a number. Its words: "Medium if they hold still", or "Pulled to Close if they hold still" for a pull alone (new in text.ts).
- **The Scrambler's text drops `{pin}`** (its own commit; WIKI.md regenerated).

**How to see it.** `npm run dev` in this worktree, http://localhost:5190.
- Bring missiles onto yourself and draft Point Defense: the hardest is struck through with its icon, and the status line says "13 damage lands, you take 4." Hover Point Defense to see the ring.
- Draft Brace: the oldest shot gets "−2" in a dashed box.
- At Close, press Q with their hand revealed: "THREAT 6 → 4", and their deck list and hand show Medium damage in dashed boxes.
- Unpick everything: every number goes back.

**Evidence.** Shots from `npm run shots` on the rebased branch, in `shots/r/` (git ignores it):
- `-- --seed 4 --turns 3 --keys b`: Brace puts −2 in a dashed box on the older Swarm 4, the Torpedo 9 is unchanged, and the status reads "13 damage lands, you take 11." `--keys b,b` (picked, then unpicked) is byte-identical to the plain `-- --seed 4 --turns 3` (checked with `cmp`).
- `-- --seed 10 --turns 5 --keys q`: Thrust out at Close. It shows "THREAT 6 → 4" with the 4 in a dashed box. Their deck list and hand read Pulse Laser M 2 and Siege Lance M 3, dashed, and your Siege Lance's M box is dashed. Without a move (`-- --seed 10 --turns 5`) the threat stands alone, undashed. `--keys` presses every turn, so that run reaches a different turn 5.
- `-- --seed 8 --turns 4 --keys 3`: the Afterburner is drafted, so the landing Railgun 4 is struck through with the move glyph in a dashed box ("4 damage lands, you take 0."). `-- --seed 8 --turns 4` shows it unmarked.
- `-- --seed 2 --turns 3 --keys 1,ArrowRight,ArrowLeft`: Point Defense is drafted and focused. The projection rings the Torpedo 9, the hardest, while the Swarm 4 still hits.
- Greybox: the seed 10 and seed 4 commands above with `--query palette=greybox`. The dashed boxes, "6 → 4" and "−2" all read.
- Not shot, because no seed reached them and the shots script can't vary keys by turn:
  - a Tractor pull alone
  - a pinned shot
  - a shield card's "N lands on you" with a stop also drafted

  Tests cover the first two. The pinned glyph was checked once with a temporary forced value, since reverted.
- Tests: 189 pass. Typecheck and the build pass. WIKI.md is regenerated.
  - `tests/forecast.test.ts` hand-builds 13 cases: the move vs Evasive Roll order, a move to nowhere, a Web pin, a Roll under a Web, a Jammer freeing the move, Point Defense on the hardest missile, shields oldest first, a disengage, a Tractor pull, Station Keep, their Jammer cancelling your lock, the threat hidden and at a band, what-ifs, and a refusal.
  - Its property test plays 150 AI fights. At every prompt it checks the AI's commit, an empty commit and up to 6 random drafts against `resolveTurn` on the real state: over 5000 drafts, covering every verdict.
  - Mutation check: reversing the table's shot order makes 535 of 7803 forecasts disagree.

**Inventory** (main's table, corrected against the code):

| Number or lit icon | About this turn's outcome? | Now |
|---|---|---|
| Your hand cards' band row (damage per band, box at the firing band) and flight badge | yes | follows the draft; the box is dashed when the band moved, or when a Target Lock adds |
| A Tackle card's reach row | yes | follows; dashed when the band moved |
| Details panel: band row, "if they hold still" row, "+1 from Target Lock" | yes | follows |
| Projection: shot damage, band shift, which shots a stop card rings, a shield's "N lands on you", refusals | yes | follows. New here: the rings come from the forecast, the shield's number counts only what the rest of the draft lets land, and a refused card says why |
| THREAT | yes | "6 → 4" (the 4 dashed) when the draft moves the band; "?" below level 3; `view.threat` unchanged for the AI |
| Their deck list's weapon damage | yes | follows; dashed when moved |
| Their hand's weapon damage | yes | follows; dashed when moved |
| Shots landing on you this turn | yes | follows: struck through with what stops them (card icon or move glyph), "−N" for a shield, the Tackle glyph when Tackle pins your move; each mark in a dashed box |
| A counter lit on a shot landing on you | yes | lit only for a counter in hand that isn't already drafted |
| Status line: "N damage lands" | yes | "N damage lands, you take M." when the draft changes it (main's table missed this one) |
| Status line: "N energy will be wasted"; commit button's energy left | yes | already followed the draft |
| A Tractor pull on you | yes | marked, worded "Pulled to …" |
| Shots landing on them, and your shots in flight | their draft is unknown | stay |
| Shots in flight: damage, turns until impact | fixed at launch | stay |
| Disengage toll; band labels' rows | fixed or static | stay |
| Web's +2 on the Thrust buttons; the Tackle lines | facts: the Tackle landed last resolution | stay |
| Hull bars, energy pips (yours, theirs at level 4), deck and discard counts, the run line | facts | stay |
| Sensors line and hidden blocks | facts; a scan changes next turn | stay (a scan's projection marks what clears NEXT TURN) |
| Ships on the grid, the lit band line | the here-and-now | stay; a maneuver's projection draws the shift |
| Face-off, log, inspector | actual | stay |

**Critic** (on the diff before the last one-line commit, 3442cda). All three findings were rejected:
- *"The destroyed check and `endEncounter` were removed from `resolveTurn`."* No: they are at its end, after the hull step.
- *"`landing` is undefined in `weaponPhase`."* No: it is built from `e.shots` there. The removed line was in `launchFrom`.
- *"`landings[i]` in `placeShots` may not line up with the shots."* No: `Forecast.incoming` holds one entry per `view.incoming` shot, null when that shot doesn't land this turn, and it is read only for your incoming shots.

## For main
- **SPEC, Core loop, Turn, step 3** ("Otherwise everything resolves in order…"): replace the one sentence with the order of operations, as `resolveTurn`'s doc states it:
  0. **Disengage:** the ship pays its toll and leaves, dropping the rest of its commit. Nothing else resolves.
  1. **Maneuvers:** a Jammer breaks the Tackle on its own ship. Station Keep holds the range; otherwise both ships' moves and the Tractor pulls on held ships add up and move the range once.
  2. **Sensors:** a Jammer cancels the other ship's Active Scan and Target Lock; Target Locks add to this turn's weapons.
  3. **Shields,** set before any shot lands: Brace and shield cards add up; Point Defense and Evasive Roll count the shots they stop; a ship whose own move goes somewhere dodges `moveDodge` kinetic shots unless Tackle holds it.
  4. **Weapons:** everything fires at the band the maneuvers left. Then every shot due lands: Point Defense takes the hardest missiles, Evasive Roll the hardest kinetic shots and a move the next hardest, and shields soak the rest, oldest shot first.
  5. **Hull:** both ships take damage at once.

  Every effect belongs to one step, a step reads only what the steps before it settled, and ties go to the older shot. The screen's projected numbers come from running this same resolution (Screen, Projected numbers).
- **SPEC, Screen, Projected numbers**, a few things this slice settled that the paragraph doesn't say:
  - The status line's "N damage lands" follows too: "N damage lands, you take M."
  - A Target Lock in your draft dashes the weapon's box, as a moved band does.
  - A shot your move would have dodged but for Tackle wears the Tackle glyph.
  - A card the rules would refuse with your draft says why in its projection.
  - A counter lights a landing shot only while it's still in your hand, not in your draft.
- **The status line is near its width.** "TURN 3 · Play every card your energy covers, then Space.  13 damage lands, you take 11.  2 energy will be wasted." fills about 885 of its 910px. A two-digit turn with both warnings could overflow. Either shorten "Play every card your energy covers, then Space." once players know it, or give the warnings their own line. A small follow-up, or a note for slice 13's text.
- **A follow-up for `npm run shots`:** `--keys` presses the same keys every turn, so a slice can't show one moment with and without a draft. Only toggles that undo themselves (`b,b`) give an identical pair. A per-turn option (`--keys-at 5:q`) would let a hand-back show the same turn both ways, and reach a Tractor pull or a pinned shot by seed.
- **Cosmetic:** on their hand's mini cards, the dashed box sits tight against the kind glyph ("⚡[M 2]"). It reads, but 2–3px more room would help.
