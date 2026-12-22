---
status: merged
branch: slice/38-mobile
worktree: .worktrees/38-mobile
port: 5211
started: 2026-12-22
merged: 2026-12-22
---
# The game plays fully on a phone

**From:** the owner, 2026-12-21: "The game needs proper mobile support, I actually enjoy playing it on my phone the most, however some things don't work like Esc or inspecting cards in decklist."

## Goal
The owner plays on a phone more than anywhere. Everything a key or the pointer does must have a touch way to do it, and reading any card must work by tapping.

## Done when
- **An audit first**, in Hand-back: every key the game reads (Esc, H, I, M, the arrows, the number keys, the letters on buttons) and every hover-only state, on every screen, with its touch way today or none. The screens: title, credits, tutorial, ship, hyperspace, fight, how-to-play, inspector, loot, jump, extract, destroyed.
- **Every key-only action gets a touch control**, shown only where it's needed or shown to everyone if that reads better: the builder's call, listed. Esc first: leaving the tutorial, backing out of a screen, closing an overlay.
- **Tapping a card shows its details**, everywhere a card is listed but can't be picked: their deck list, their hand, a card named in the log, the ship screen's and the jump's deck lists, the inspector. A tapped card's details stay until another tap. A card you can pick (your hand, the loot) keeps picking on tap; how its details show by touch (a long press, or a second tap) is the builder's call, asked of the owner with a sketch if unclear.
- **Pointer-only projections** (a card's effect on the viewport) show for the tapped card too.
- Desktop play is unchanged: `npm run shots:set -- --compare main` shows no picture differing that the change didn't mean to change.
- New words are drafted in the owner's voice and listed (CLAUDE.md rule 2).
- **Seen on a phone:** the shots tool can't tap, so Hand-back lists what the owner should try on their phone, screen by screen.

## Pointers
- src/client/fightKeys.ts (the fight's keys), ui.ts (the screens' keys, `clickable`), focus.ts, cardDetails.ts and cardSpots.ts (what shows a card's details), picker.ts, ShipScene.ts and HyperspaceScene.ts (deck lists), TutorialOverlay.ts ("Esc leaves"), HelpScene.ts and CreditsScene.ts (overlays), callsignField.ts and textEntry.ts (slice 26's touch typing, a pattern for phones).

## Hand-back

Five commits on `slice/38-mobile`:
1. A tapped card shows its details until the next tap, in the deck inspector too.
2. The tutorial takes a tap on the card it asks to point at as pointing at it.
3. The first-launch offer goes back to the title on a click or tap off it.
4. The credits' links open as the click or tap lets go.
5. On a touch screen: buttons for what only a key does, and touch words for keys.

**Play it:** `npm run dev` in this worktree serves on port 5211, on this PC only (vite.config.ts sets no host). To reach it from a phone on the LAN, `npm run dev -- --host` makes Vite listen on every address (Vite's own flag; not tried here), then open `http://<this PC's LAN address>:5211/` on the phone. ufw denies incoming, so the phone may need a rule for 5211 (the rules live in `~/dev/machine/bootstrap.sh`). On the desktop, `http://localhost:5211/?touch` shows the touch layout with a mouse.

### How a touch screen is told apart
A device whose main pointer can't hover (`(hover: none)`: phones and tablets) plays by touch (`src/client/touch.ts`). Only there do the new buttons and touch words show, so desktop draws exactly as before. A laptop with a touchscreen and a mouse gets the desktop look, but its taps still show card details (a tap is told apart by Phaser's `wasTouch`, not by the device). `?touch` under `npm run dev` plays any device as a touch screen, for the shots tool (`--query touch`).

### The audit
How Phaser takes touch, read in `node_modules/phaser/src/input` (code read, not seen on a device): a tap is a touch pointer; Phaser fires `pointerdown` and `pointerover` as the finger lands, `pointerup` and `pointerout` as it lifts, and keeps the finger's last position after it lifts. That last part is why some hover states already worked by tap before this slice.

"Before" is the code at `b2130a5`; "now" is this branch. Keys that a button or a tap on the thing itself already did on every screen (Tab, the arrows and Enter: tap what they reach; a letter on a button: tap the button) are not repeated per screen.

**Every screen around the fights** (title, ship, hyperspace, loot, jump, extract, destroyed)
| Key or hover | Touch way before | Now |
|---|---|---|
| M sound | none | SOUND ON/OFF button, bottom left (touch only) |
| H how to play (ship, loot, jump, extract, destroyed; the title shows the sheet, hyperspace has no H) | none | HOW TO PLAY button beside SOUND (touch only) |
| P palette (dev only) | none | none, not needed |
| The footer's key line | names keys | not drawn on touch; the two buttons take its place |
| A button's key in its label (`COMMIT  Space`) | shown | dropped on touch |

**Title**
| Key or hover | Touch way before | Now |
|---|---|---|
| Space, T, C | START RUN, TUTORIAL, NEW CALLSIGN | same |
| E, type your callsign | tap the field (slice 26) | same; its hint says "Tap it" on touch |
| Enter, keep it | the keyboard's Done | same; the note says so on touch |
| Esc while typing, put the old one back | none | NEW CALLSIGN turns into CANCEL while you type (touch only) |
| Esc on the first-launch offer | none | a click or tap off the offer goes back (everyone) |

**Credits**: Esc closed it, and so did a tap: unchanged, its words say "Tap anywhere to close" on touch. Its links were tapped, but opened as the finger landed; they now open as it lifts (everyone), see "Try on your phone".

**How to play** (overlay): H or Esc closed it, and so did a tap: unchanged. On touch its words say a tap closes it, it names no keys, its buttons drop their keys, and "Hover over actions" reads "Tap actions".

**Tutorial**
| Key or hover | Touch way before | Now |
|---|---|---|
| Esc leaves | the words "Esc leaves" took a tap, unmarked | a LEAVE button on touch |
| Space or click to go on | tap the box or the dim | same, hint "Tap to go on" |
| Point at the Swarm Missile | a tap worked, but nudged first ("Not yet"), since the tap also tried to pick the card | a tap on that card ends the step with no nudge and no pick (everyone) |
| Each step's hint names keys | yes | touch hints on touch |
| I or Esc to close the inspector | a tap on it | same; a tap on a card now reads it (below), so the hint says "Tap an empty spot" |
| M, H while a step shows | none | the dim covers the log heading's buttons while a step shows, as it covers everything a step doesn't ask for; they work between steps |

**Ship**: 1–5, Space and Esc were the tiles, LAUNCH and BACK. A deck line's details on hover: a tap already showed them and kept them (the line takes the focus, which the panel falls back to). Unchanged but its placeholder reads "Tap a card" on touch.

**Hyperspace**: the same deck list as the ship's, the same before and now. No keys but M (SOUND now).

**Fight**
| Key or hover | Touch way before | Now |
|---|---|---|
| 1–9, Space, D, R, Q, E, B, I | your cards and buttons | same, buttons without their keys on touch |
| Esc closes the inspector | a tap on it, or the deck button | a tap anywhere on it but a card, or the deck button |
| H, M | none | HOW TO PLAY and SOUND in the log's heading (touch only) |
| Card details: their deck list, their hand, the log's names, the face-off | a tap showed whatever card lay under the last tap's spot, so a redraw (a new log line, the hand dealt) could swap it for another card | the tapped card itself, by its id, until the next tap; a tap off every card hides them |
| Card details: the inspector | a tap closed the inspector, so no card could be read | a tap on a card reads it, and keeps it open (everyone: a click on a card no longer closes it either) |
| Projections | showed with the tapped card's details | same, for the tapped card |
| Band labels' details | a tap lit the tapped band until the next tap | same |
| Abilities' buttons' details | a tap acts and shows them; an off button's tap shows them | same |
| The status line names Space and D | yes | touch words on touch |

**Loot**: 1–9, Space and Esc were the cards, TAKE and LEAVE IT; the first visit's pointing ends on any tap (hint "Tap to go on" on touch). Each card shows in full already. The YOUR DECK list under the row shows no details by hover either, so it's not in this audit.

**Jump** (F, X), **extract** (1–9, Space, Esc: the lines, BANK, BACK; a tapped line shows its panel) and **destroyed** (Space: NEXT RUN): every key had its button before.

### Builder's calls
- **Touch only.** The new buttons and words show only on a touch screen, so desktop is untouched; the three changes that read better everywhere apply to everyone: the offer closing on a click off it, the credits' links opening on release, and a click on an inspector card reading it.
- **Where:** HOW TO PLAY and SOUND sit where the footer's key line was, bottom left, on every screen around the fights, and in the log's heading in a fight, where its key line was. Words, not icons: no icon set to learn.
- **Your hand and the loot:** a tap picks a card and shows its details at once, as it did; a second tap takes it back out. No long press, so nothing to learn. The loot's cards are drawn in full already. I didn't ask: say if you'd rather a long press read a hand card without picking it.
- **Keys on buttons** drop by the rule text.ts's header already states (two spaces set a key apart at a label's end), so no button needed a second sentence.
- **Footers** name only keys and "a second click", so a touch screen drops them; every action they name has its button.
- **Kept on touch:** the number on each card and list line (1–9), as an ordinal.

### New words (all shown only on a touch screen)
Each beside the sentence it stands in for in `src/data/text.ts`. Read in place in the shots below.
- `keys.helpTouch`: "HOW TO PLAY" (button)
- `keys.soundTouch`: "SOUND {sound}", in capitals, so "SOUND ON" / "SOUND OFF" (button)
- `title.callsignEditTouch`: "Tap it to type your own" (for "Select or press E to type your own")
- `title.callsignTypingTouch`: "Done to save · CANCEL to put it back" (for "Enter to save · Esc to cancel")
- `title.cancel`: "CANCEL" (the button, while you type)
- `credits.closeTouch`: "Tap anywhere to close"
- `help.closeTouch`: "Tap anywhere to close"
- `help.dangerTouch`: "Tap actions to see effects." (for "Hover over actions to see effects.")
- `tutorial.stepsTouch.hover`: "Tap the {card} to read it." (for "Point at the {card} to read it.")
- `tutorial.hintsTouch`: next "Tap to go on", hover "Tap it", pick "Tap the {card}", thrust "Tap IN", inspect "Tap your deck", uninspect "Tap an empty spot to close it", commit "Tap COMMIT", start "Tap to start a run"
- `tutorial.leaveTouch`: "LEAVE" (button, for "Esc leaves")
- `fight.status.turnTouch`: "ROUND {turn} · Play every action your energy covers, then COMMIT.{landing}{waste}"
- `fight.status.disengagingTouch`: "ROUND {turn} · DISENGAGE for {toll} hull. Commit to go, or tap DISENGAGE −{toll} to take it back."
- `fight.status.overContinueTouch`: "Encounter over. Tap CONTINUE."
- `fight.inspector.noteTouch`: "Piles are grouped by card. Tap a card to read it, anywhere else to close."
- `ship.pointAtTouch`: "Tap a card to see it in full." (the ship's and the hyperspace's placeholder)

`glossary.ts` KEEP lists "cancel" in the two callsign lines, with the reason the Esc line already has.

### Evidence
- `npm run typecheck`, `npm test` (47 files, 506 tests) and `npm run build` pass; each of the five commits' trees typechecks and passes its tests on its own.
- Desktop unchanged: `npm run shots:set -- --compare main` printed "All 354 pictures match the base's."
- New tests: `tests/touch.test.ts` (which devices play by touch; labels without keys), `tests/cardSpots.test.ts` (a tapped card stays shown by its id), `tests/tutorial.test.ts` (a tap on the point-at card ends the step, a tap on another nudges), `tests/screenText.test.ts` (the status line and the sheet on touch).
- The touch layout, looked at: `npm run shots -- --seed 7 --turns 1 --query touch`, the same with `--keys d`, `--keys i` and `--keys h`; `--screen <title|first|ship|loot|jump|extract|destroyed> --query touch`; `--screen first --keys Space --query touch` (the offer); `--screen title --keys e --query touch` (typing, CANCEL); `--screen loot --query point --query touch`; `--screen hyperspace --settle 3000 --query touch`; `--screen tutorial --query step=4 --query touch` (and step=41).
- Not observed: anything a tap does. The shots tool can't tap, and no review by another model family was available; I reviewed the diff myself (same model).

### Try on your phone
1. **Title:** SOUND at the bottom left mutes and unmutes. Tap the callsign field and type: the button beside it reads CANCEL; tap it and your old callsign comes back. Type again and tap the keyboard's Done: it keeps the new one. Whether tapping CANCEL keeps the keyboard up until it acts is untested: if your typed name stays instead, say so.
2. **First launch** (clear the site's data, or a private tab): START RUN shows the offer; tap outside its box to go back.
3. **Credits:** tap a link: it should open in a new tab (before, it may have been blocked); tap anywhere else to close.
4. **Tutorial:** the LEAVE button leaves. At step 5, tap the Swarm Missile: it moves on with no "Not yet" and the card isn't played. The hints say "Tap". At the deck inspector step, tap a card in it (its details show), then an empty spot (it closes).
5. **Ship:** tap a deck line: its card shows on the right and stays after you lift your finger, until you tap another. HOW TO PLAY opens the sheet, which says "Tap anywhere to close".
6. **Hyperspace:** tap a deck line: its card shows on the right.
7. **Fight:** HOW TO PLAY and SOUND at the top of the log. Tap a card in their deck list, their hand and a name in the log: its details dock in the log column, its projection shows, and both stay until your next tap. Tap DECK to open the inspector, tap a card in it (details), then an empty spot (closes). Buttons read COMMIT, IN ▶ and so on, without keys. Draft a disengage: the status line says to tap DISENGAGE −n to take it back.
8. **Loot, jump, extract, destroyed:** HOW TO PLAY and SOUND at the bottom left; every key's action has its button.

## For main
- **SPEC, Controls** (line 138, "Mouse or touch..."): add that on a touch screen (a device whose main pointer can't hover) every key-only action has a button: HOW TO PLAY and SOUND where the keys are listed, LEAVE in the tutorial, CANCEL while typing a callsign; a tap off the first-launch offer or an overlay goes back; buttons drop their keys and sentences that name a key read touch words. **SPEC, Screen, Card details**: "hovering or focusing" gains "or tapping: a tapped card's details stay until the next tap", and the deck inspector reads a tapped card rather than closing.
- **The screenshot set** (main's tooling): add a few `--query touch` commands to `scripts/shots-set-commands.mjs` (a fight at a prompt, the inspector, the title typing, a tutorial step), so the touch layout is pinned like the desktop one. Not added here, since the set is main's.
- **The shots tool can't tap.** A `--tap X,Y` option (WebDriver BiDi pointer actions with `pointerType: "touch"`) would let a builder see a tap's result: everything in Try on your phone could then be shot.
- **The loot screen's YOUR DECK list** shows no card's details by hover, click or tap. A follow-up could make it a deck list like the hyperspace's.
- **The music on a phone may start only on the second tap** (inference, not seen): `sfx.unlock` runs on `pointerdown`, and by the HTML spec's list of activation-triggering events a touch's `pointerdown` isn't one (its `pointerup` is). Worth a look if the owner hears silence after the first tap.
