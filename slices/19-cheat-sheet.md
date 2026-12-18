---
status: merged
branch: slice/19-cheat-sheet
worktree: .worktrees/19-cheat-sheet
port: 5192
started: 2026-12-18
merged: 2026-12-18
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
**What changed.** The how-to-play panel is now a cheat sheet, the same 760×700 panel on the title beside START RUN and over any screen with H (`HelpScene`; H, Esc or a click closes it).
- `src/client/cheatSheet.ts` (was `helpPanel.ts`) draws it. Every glyph is the fight's own: kind icons, band key caps, `timeBadge`, `bandBox` solid and dashed, the counter and Tackle glyphs, `effectIcon`'s verbs, and the fight's real shot mark and card back. Those last two moved from EncounterScene into `src/client/marks.ts` (own commit), so the sheet and the fight draw them with the same code.
- `cheatSheet()` in `src/client/screenText.ts` is the sheet as plain data: every label filled and every number the glyphs show, from tuning.ts. `helpSections`, `distanceText` and the old prose went.
- `TEXT.help` (src/data/text.ts) holds the sheet's words. The old prose sentences are gone. Each entry's comment says how much room it has (characters a line, lines). A longer label wraps, and the rows below it move down.

**The layout and list, for your approval** (top to bottom):
1. **THE TURN.** A strip: a fanned hand of `handSize` cards over `energyPerTurn` of `energyMax` pips → your card back over theirs, then the fight's own buttons (◀ OUT Q, IN ▶ E, BRACE +2 B, REDRAW ●● R, DISENGAGE −n D, COMMIT Space) → both cards face-up. Under it, the six resolve steps in `resolveTurn`'s order, one glyph each: disengage, move, eye, shield arc, the three kinds, hull bar. Then a bright row: energy pips full → empty, "spend it all".
2. **RANGE AND WEAPONS.** The band table: each kind's share by band (full in its color), when it lands (kinetic from each band), what stops it, with "or a move" beside Evasive Roll while `moveDodge` is on. A DISENGAGE row gives the toll under each band, as the band labels do (a crossed run glyph where barred), then what it does. A sensors row shows what each band reveals, plus what Active Scan adds, in the fight's own words (`TEXT.fight.reveals`). A shields row reads "Brace, Deflector, Aegis Screen", then what shields do.
3. **READING THE SCREEN** (left). A real incoming missile mark (damage, turns-until-impact ring, counter), a solid L box → dashed M box, a danger-red projection line, and THREAT n.
   **TACKLE** (right). The cards and the bands they fire at, the hold glyph, the pin (only while `moveDodge` > 0; it reads "Their moves won't dodge kinetic shots" from `TEXT.tackle.pin`), and Jammer with `TEXT.effects.free`.
4. **THE RUN.** "Your hull never repairs" sits bright on the head line. Below it, LOOT, FIGHT ON F, EXTRACT X and DESTROYED, each by its screen's own words, with what it means.

Additions beyond the slice's first pass, for you to keep or cut: the buttons in the commit step, the sensors row and the shields row. Disengaging became a row of the band table rather than its own section, to fit.

**Words reused, not written:** the section titles THE TURN, RANGE AND WEAPONS and THE RUN; LANDS, STOPPED BY, "only shields", the shares (full ½ ¼ —), the close hint and the keys line (all kept from the old panel). From the fight: its button labels, the face-off's DISENGAGE plate, THREAT, `reveals`, `tackle.pin`, `effects.free`, the inspector key's "n", and `played.brace`. The screens' titles LOOT, FIGHT ON, EXTRACT and DESTROYED. Card, kind and range names come from tuning.ts. Any of these can be swapped for a new entry if you want different words on the sheet.

**Placeholders for you to write** (`grep -n '\[write:' src/data/text.ts`). All are in `TEXT.help`. `draw` has the slots {hand}, {energy} and {max}.
- turn: `draw`, `commit`, `reveal`, `resolve` (the caption left of the steps), `steps.disengage`, `steps.maneuvers`, `steps.sensors`, `steps.shields`, `steps.weapons`, `steps.hull`, `spendAll`
- range and weapons: `orMove`, `escape` (the disengage row), `sensors`, `shields`, `shieldsNote`
- reading the screen: `screenTitle`, `incoming`, `dashed`, `danger`, `threat`
- Tackle: `hold`
- the run: `noRepair`, `loot`, `fightOn`, `extract`, `destroyed`

**Fit.** With the placeholders, the sheet ends about 15px above the panel's bottom at 1280×720. The placeholders are longer than final labels will be (the step cells and the commit label wrap a line more than budgeted). By my count, words within each entry's stated room fit with about 30px to spare; that is arithmetic, not a screenshot. No text is under 12px. Nothing on the sheet is focusable. The title keeps its keyboard (START RUN on Space or Enter), and the overlay closes on H or Esc.

**Room for slice 18's button.** The title's left column is unchanged. The contact ship there fills whatever room is left between the pitch and the best score, so a tutorial button can take that room and the ship shrinks.

**How to see it.** In this worktree, `npm run dev` (port 5192). The title shows the sheet. Start a run and press H for the overlay, and P (dev) cycles to the greybox.

**Evidence.**
- `npm run shots -- --screen title`: `shots/screen-title-seed-1.png`
- `npm run shots -- --screen first`: `shots/screen-first-seed-1.png` (empty stash, no best score)
- `npm run shots -- --screen title --query palette=greybox --out shots/greybox`: reads without color (kinds by icon, bands by key cap, strong rows by their bar)
- `npm run shots -- --seed 7 --turns 1 --keys h`: `shots/seed-7-turn-1.png`, the overlay over a fight

I looked at all four.
- tests/screenText.test.ts holds the sheet to tuning.ts. That covers the hand, energy and cap; the buttons' numbers; each band's toll, and none where `disengage.closest` bars it; each kind's shares, flights and counters; the move dodge and the Tackle pin turning off with `moveDodge` 0; the Tackle cards and bands; what sensors show by band (`reveal.byRange`) and what a scan adds; the shield cards; and the sample shot's damage and flight. Each "follows a change" test tunes a number and checks that the sheet changes.
- `npm run typecheck`, `npm test` (195 passed) and `npm run build` pass after rebasing on main (08b4a31).

**Critic.** qwen3.5:9b on `git diff main...HEAD`: NO DEFECTS FOUND.

## For main
- **SPEC, Screen:** the "Five screens" paragraph still says the title shows "the how-to-play panel beside START RUN; H opens the same panel". Suggested: the title shows the cheat sheet (Tutorial, above) beside START RUN, and H opens the same sheet over a fight or any screen between fights. The Card details bullet mentions "the how-to-play panel" saying a held ship's moves won't dodge; that is now the sheet's Tackle row.
- **SPEC, Turn:** the sheet shows the six steps as disengage, maneuvers, sensors, shields, weapons, hull (`RESOLVE_STEPS` in screenText.ts, from `resolveTurn`'s doc comment). If the order changes, update that list too; nothing checks it against the rules.
- **Slice 18:** both slices touch the title. This one changed only the right-hand panel; the left column and its layout are as they were. Whichever merges second: the tutorial button goes in the left column, where the contact ship gives way.
- **Screenshot tool:** `--screen` takes no keys, so the overlay over the loot, jump or destroyed screens can't be shot. It is the same scene as over a fight (`seed-7-turn-1.png`), so I didn't need it. `--keys h` in a fight works, but only for the first turn: Space can't commit while the overlay is open, so the next turn never comes.
