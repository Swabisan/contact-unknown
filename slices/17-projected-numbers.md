---
status: building
branch: slice/17-projected-numbers
worktree: .worktrees/17-projected-numbers
port: 5190
started: 2026-12-17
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
<Builder: what changed, how to see it (port, seed, what to look at), the evidence, the critic's findings.>

## For main
<Builder: SPEC changes you want, follow-up slices, anything you noticed outside this slice.>
