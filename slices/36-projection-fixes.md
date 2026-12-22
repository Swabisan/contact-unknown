---
status: review
branch: slice/36-projection-fixes
worktree: .worktrees/36-projection-fixes
port: 5209
started: 2026-12-21
---
# Three small fixes: the Jammer's tag, a move that undoes your dodge, and the I hint on the title

**From:** the owner, 2026-12-21: "bundle those two minor bugs", and their playtest ("inspect deck exists on the home screen but does nothing").

## Done when
- **The Jammer's projection tag** (`sensorsTag` in projection.ts) no longer overprints "On them" when Tackle holds them. Since slice 30 widened the sensors line, the tag (about 300 px of words) starts in the "On them" column. Place it clear of both, at any sensors line length (level 4 wraps to two lines).
- **A move that undoes your draft's dodge shows it.** With Afterburner drafted, pointing at Hard Reverse nets the moves to nothing, so the kinetic shot the Afterburner dodged would land. The projection rings only the shots a move adds; it should also mark a shot it gives back (from the forecast with and without the card, as every projection is). Any new words are drafted in the owner's voice and listed (CLAUDE.md rule 2).
- **The how-to-play panel's key line** ("I deck inspector · M sound · H this panel") shows I only where I does something: over a fight, not on the title or the other screens.
- Each fix is its own commit, with a test where the logic allows (the projection's rings come from the forecast). `npm run shots:set -- --compare main`: Hand-back lists the pictures that differ and why.

## Hand-back

Four commits, one fix each: be0fa04 (the sensors tag), 66bc266 (a dodge your draft loses), f017eb2 (the I hint), 6b23bf2 (the how-to-play panel's sensors row, asked for at hand-back). Play it with `npm run dev` in this worktree (port 5209). Typecheck, `npm test` (484 passed) and `npm run build` pass.

**The Jammer's tag.** The words of both sensor cards now sit under the Close line, where the projection puts every word about your ship: their Jammer's ("enemy sensors fail, then see 1 level less") at the end of its zigzag, which already ran to your ship, and your Active Scan's ("sees 1 level deeper next round"). The dashed box still rounds the sensors line for their Jammer. Your own Jammer's words stay above them, as before. I first looked for room beside the sensors line: under it, right of their deck list, is where the enemy ship sits at Long, with its own tag (y 65 to 94), so any place up there collides at some band; the strip under the Close line is clear at every band and any sensors line length. If you'd rather keep the words up by the sensors line, say so and I'll look again.
- See it: `npm run shots -- --seed 2 --ship 4 --query ghost=6 --keys-at 1:4,e --turns 2 --point 90,161`: an Interdictor Webs the Corvette ghost in round 1, and in round 2 the pointer rests on their Jammer in the deck list, with "On them" showing. On main the tag starts at x 556 and overprints "On them"; here it is under the Close line.
- Your Active Scan: `npm run shots -- --seed 1 --ship 3 --keys-at 1:r,2 --turns 2 --point 792,550` (a Monitor at Close, pointing at the Active Scan in slot 5).
- No unit test: it is a place to draw words, with no logic to hold.

**A dodge your draft loses.** `lostDodges` (cardSpots.ts, no Phaser) compares the forecast without the card and with it: each shot landing on you that your draft dodges by moving and that lands with the card. The projection rings each in danger red with the kinetic glyph, and says so under your ship. It runs after every card's and ability's projection, not only a move's, since the rule is the forecast's: so it also covers a Station Keep (yours or theirs) holding the range your move would change, and their maneuvers cancelling yours. A disengage escapes the shot, so it is not one.
- Test: tests/cardSpots.test.ts, "a dodge your draft loses": Hard Reverse with Afterburner drafted (the slice's case), Hard Reverse alone (none), their Station Keep against your Thrust, and a disengage (none). Written first; it failed on the missing function, then passed.
- See it: `npm run shots -- --seed 2 --ship 3 --query ghost=4 --keys-at 2:q --turns 2 --point 90,123`: a Monitor at Medium in round 2, the Interdictor ghost's Railgun landing now, Thrust out drafted (which dodges it), the pointer on their Station Keep in the deck list. The Railgun's mark is ringed red, and "you no longer dodge 1 kinetic shot" shows under your ship. The slice's own case needs Afterburner and Hard Reverse in one hand, which only a looted card gives (Hard Reverse is only in the Monitor's pool, Afterburner only the Corvette's), so the test holds it rather than a picture.

**The I hint.** The how-to-play panel names I only over a fight: the title's panel and the panel over the screens between fights read "M sound · H this panel". The fight passes `{ overFight: true }` when it opens the panel. The tutorial is a fight too, and a step of it opens the inspector, so it keeps I. Phaser hands a scene launched with no data the data it was last given (node_modules/phaser/src/scene/Systems.js, `start`), so a panel opened over a fight and later over the loot would have kept I. The screens' `openOverlay` now launches with empty data.
- See it: `npm run shots -- --screen title`, `npm run shots -- --screen loot --keys h` (no I), `npm run shots -- --seed 7 --keys h --turns 1` (over a fight, with I).
- No unit test: the choice is one line in a Phaser scene; the pictures show each place.

**The sensors row of the how-to-play panel** (asked for at hand-back, 2026-12-22): "Active Scan stored energy" ran past the panel's right edge, on main too. The row's items now flow onto a second line where they would run past it (`flow` in geometry.ts, tested in tests/geometry.test.ts, written first), and the rows under it move down, as every label in the panel does. With today's words the Active Scan item takes the second line; the panel's last row ends about 11 px above its bottom edge. Each item's words are made once and measured as they stand, so the panel makes as many text objects as before (see For main for why that matters). See it: `npm run shots -- --screen title` and `npm run shots -- --seed 7 --keys h --turns 1`.

**Screenshot set.** `npm run shots:set -- --compare db264e4`, the commit this slice started from: 3 of 354 pictures differ, `screen-title`, `screen-first` and `help-7`. All three are the how-to-play panel: its key line lost "I deck inspector · " on the title, and its sensors row wraps everywhere. No fight picture changed: no command in the set points at a sensor card or at a dodge a card loses. Against main itself (d9326f0, with slice 37 merged since this slice began) 348 of 372 differ, from slice 37's change to the jump into each fight, so the comparison is against the merge base.

**Words for you to review** (src/data/text.ts):
- New, `TEXT.projection.lostDodge`: "you no longer dodge {count} {shot}{s:count}", read as "you no longer dodge 1 kinetic shot", in red under your ship.
- New, `TEXT.help.screenKeys`: "M sound · H this panel", your key line with "I deck inspector · " dropped. `TEXT.help.keys` is unchanged and still shows over a fight.

**Review.** No model from another family was available, so no adversarial critic ran. A same-family review (`/code-review` on projection.ts, 2026-12-22) reported five correctness findings, which I checked against the code (read, not run):
1. Active Scan marks the panels it clears from the band the ships are in now, but the next round's level comes from the band after this round's maneuvers (`revealLevel`, encounter.ts:534), so a drafted move makes it mark the wrong panels. Confirmed; from before this slice. Not fixed: For main.
2. With a Disengage drafted, a hand card projects as if the disengage stayed, but picking a card drops it (draft.ts:45; `cardPlay` keeps it). Confirmed; from before this slice. Not fixed: For main.
3. Their instant kinetic shot can take your move's dodge from a shot already in flight; the red ring then says "you no longer dodge" that older shot. That is true: it lands. What misleads is their card's beam, drawn hitting you though your move dodges it, which is the `hit` verb, from before this slice. The reviewer's fix (ring only when the move's total dodges fall) would hide a true fact, so I didn't take it: For main, for the `hit` verb.
4. Switching your drafted Thrust to the other way can lose a dodge, and the ability's projection doesn't show it: its forecast without the ability has no Thrust at all (`withoutAbility`), not your drafted one (draft.ts:50 replaces it). Confirmed; this is the new lost-dodge ring's reach. Open: the owner's call.
5. With a Disengage drafted, the off Redraw button's projection says it draws a new hand, though R does nothing (draft.ts:75; `redrawRefused` doesn't know the disengage). Confirmed; from before this slice. Not fixed: For main.

## For main
- The screenshot set's fights hang on how many Phaser text objects the screens before a fight make. Each new text takes a texture key from Phaser's `UUID()` (node_modules/phaser/src/gameobjects/text/Text.js:274), which draws on `Math.random` (utils/string/UUID.js:23), and the shots tool seeds `Math.random`; so one more text on the title rolls the run differently and every play-mode picture in the set differs (seen here: a first try of the sensors row that measured its words with `Pen.measure` changed 348 of 354). A fix for the tooling: give Phaser's UUIDs a stream of their own in the shots preload, or roll the run's seed from a stream the screens don't share.
- Review findings 1, 2, 3 and 5 (Hand-back, Review): projections that disagree with what the draft or the rules would do. One follow-up slice could take them together, each read from the forecast or the draft rather than worked out beside them.
- projection.ts is 562 lines, 446 without blank and comment lines, past the 300-line ceiling (552 lines before this slice); the verbs could move to a module of their own.
- Working as intended, the owner, 2026-12-22, with a screenshot: Evasive Roll's projection rings a kinetic shot your drafted move would dodge, since the Roll overrides the move and a move's dodge isn't guaranteed (the enemy can cancel it). With two kinetic shots landing, the Roll and the move each take one. Worth a line in CLAUDE.md's decisions, so no session flags it again.
