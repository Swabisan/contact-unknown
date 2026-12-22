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

Three commits, one fix each: be0fa04 (the sensors tag), 66bc266 (a dodge your draft loses), f017eb2 (the I hint). Play it with `npm run dev` in this worktree (port 5209). Typecheck, `npm test` (481 passed) and `npm run build` pass.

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

**Screenshot set.** `npm run shots:set -- --compare main` (main at db264e4): 2 of 354 pictures differ, `screen-title` and `screen-first`. Both are the title's panel, whose key line lost "I deck inspector · ". No fight picture changed: no command in the set points at a sensor card or at a dodge a card loses.

**Words for you to review** (src/data/text.ts):
- New, `TEXT.projection.lostDodge`: "you no longer dodge {count} {shot}{s:count}", read as "you no longer dodge 1 kinetic shot", in red under your ship.
- New, `TEXT.help.screenKeys`: "M sound · H this panel", your key line with "I deck inspector · " dropped. `TEXT.help.keys` is unchanged and still shows over a fight.

**Review.** No model from another family was available in this session, so no adversarial critic ran.

## For main
- The how-to-play panel's SENSORS row runs past the panel's right edge: "Active Scan stored energy" is clipped at the title's panel edge, and over a fight it runs past the panel's border (seen in the pictures above; it is so on main too, `screen-title` and `help-7`).
- projection.ts is 562 lines, 446 without blank and comment lines, past the 300-line ceiling (552 lines before this slice); the verbs could move to a module of their own.
- Inference from projection.ts, not seen on screen: with a move drafted that dodges a lone kinetic shot, pointing at Evasive Roll rings that shot as one the Roll stops, though your draft already dodges it (the Roll takes it first and the move's dodge goes spare). A player could read that as the Roll adding something.
