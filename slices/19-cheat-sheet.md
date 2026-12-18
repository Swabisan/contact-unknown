---
status: building
branch: slice/19-cheat-sheet
worktree: .worktrees/19-cheat-sheet
port: 5192
started: 2026-12-18
---
# The title shows a visual cheat sheet of the core principles, and H opens it anywhere

**From:** the owner, 2026-12-17: the tutorial is out of date and should be presented differently, as "a guided first fight, and a visual cheat sheet on the home page outlining the core principles". This is the second prong; slice 18 is the guided fight (SPEC, Screen, Tutorial).

## Goal
Today the title carries the how-to-play panel: a dense block of prose, behind the game since slices 04–17 (card details, the projection and its dashed mark, the face-off, the move's dodge, the Tackle pin, the threat number). Replace it with a cheat sheet a player takes in at a glance: the core principles drawn with the game's own icons, few words. It's the page a player returns to after the guided fight, and H brings it up mid-fight.

## Done when
- **On the title,** the cheat sheet takes the how-to-play panel's place, beside START RUN. **H** opens the same sheet as an overlay in a fight or on any screen between fights (`HelpScene`), and H, Esc or a click closes it.
- **Icons first:** each principle is drawn with the glyphs the fight screen uses (src/client/icons.ts: the kind icons, the band key caps, `timeBadge`, `bandBox` solid and dashed, the counter and Tackle glyphs, `effectIcon`), and every number comes from tuning.ts, never typed in.
- **What it covers:** the builder proposes the sheet's layout and list in Hand-back, and the owner approves it. First pass:
  - the turn: draw, commit face-down, the reveal, and the order of operations (SPEC, Turn: disengage, maneuvers, sensors, shields, weapons, hull) as a strip of steps;
  - spend all your energy;
  - range and the weapon kinds: where each hits hardest, when it lands from each band, what stops it;
  - reading the screen: turns until impact, the dashed mark meaning "if they hold still", red projected shots aimed at you, the threat number;
  - Tackle: holds movement, pins the target against kinetic dodges, a Jammer breaks it;
  - disengaging and its toll by band;
  - the run: hull never repairs, loot, haul, extract and stash.
- **The words are the owner's** (CLAUDE.md rule 2): labels and sentences are `'[write: …]'` placeholders in src/data/text.ts (`TEXT.help`), saying what each must convey. The old prose sentences go; Hand-back lists every placeholder.
- It fits the title at 1280×720 beside START RUN, and room is left for slice 18's tutorial button. It works by keyboard, reads in the greybox, and has no text under 12px.
- tests/screenText.test.ts (or its successor) still holds the sheet's numbers to tuning.ts: a change to a toll, a band or a flight shows up on the sheet.
- Screenshots: `npm run shots -- --screen title`, and the overlay in a fight. Typecheck, tests and the build pass.

## Out of scope
- The guided fight: slice 18.
- Writing the words.
- Rules changes.

## Pointers
- Today's panel: src/client/helpPanel.ts (`HELP_PANEL`, drawn by the title at src/client/TitleScene.ts:78), the overlay src/client/HelpScene.ts, its sentences filled from tuning.ts by src/client/screenText.ts, its words in `TEXT.help` (src/data/text.ts).
- The fight screen's glyphs: src/client/icons.ts. The deck inspector's icon key (in EncounterScene.ts) is an earlier legend worth reusing.
- `fill` (src/rules/words.ts) fills slots, including in placeholders.
- Slice 18 builds the guided fight beside this and adds a tutorial button to the title: whichever merges second rebases there.
- The owner has an uncommitted rewrite of the title's pitch stashed on main. Not yours; leave the pitch's room as it is.

## Hand-back
<Builder: what changed, how to see it (port, seed, what to look at), the evidence, the critic's findings.>

## For main
<Builder: SPEC changes you want, follow-up slices, anything you noticed outside this slice.>
