---
status: building
branch: slice/16-draft-aware-details
worktree: .worktrees/16-draft-aware-details
port: 5189
started: 2026-12-17
---
# The projection and card details show the shot your draft would fire, and the screen teaches the Tackle pin

**From:** the owner, 2026-12-17, on slice 12's For main: "we can update the projections and details in these cases, draft a slice." Two items from slice 15's For main folded in at the owner's "yes for 16": the Jammer's card text overflowing its card, and teaching the Tackle pin on screen.

## Goal
Hovering a card should tell the truth about the commit you're building. Today two things in your draft don't reach the screen:
- **Target Lock:** slice 12 made the projection count it, but the hand card's band row and the detail panel don't, so the projection says 5 while the card says 4.
- **Your move:** a drafted Thrust, Afterburner or Hard Reverse changes where your shots fire. The rules resolve maneuvers before weapons, so with Thrust In and a Railgun both picked, the Railgun launches at the new band's damage, but every display still shows the band you're in now.

And since slice 15, a ship held by Tackle can't dodge kinetic shots by moving, but only the Tackle line on your own ship panel says so. The Tackle cards, the how-to-play panel and the "On them" line, which a kinetic player reads, are silent.

Players read these numbers as a promise. When they're wrong, the visual language slice 04 built and the owner's direction (SPEC, Art direction: intuition through visual language) mislead the player at the moment of choice.

## Done when
- **One rule for where a turn's shots launch.** A function in src/rules gives the band your shots would launch at from your draft, if the enemy holds still: your own move (Thrust and maneuver cards), plus a Tractor pull on you, clamped to the bands. A Station Keep in your draft holds the range, pull included. A Jammer in your draft breaks the Tackle on you first, so a Tractor no longer pulls. `maneuverPhase` in src/rules/encounter.ts uses the same code, so the display and the rules can't drift apart, as slice 12 did for damage with `launchDamage`. A test holds the two to each other over every combination of draft and Tackle, with the enemy holding still.
- **Your weapons, wherever their damage shows** (the hand card's band row, the detail panel, the projection):
  - the band your draft moves you to is the one marked, and the damage there is what would launch, Target Lock included (two locks add, as in the rules);
  - a kinetic shot's landing time is the flight from that band (slice 08).
- **The enemy's cards' projections** fire from that same band, since their shots also fire after the maneuvers: if you draft a Thrust out to Long, their energy weapon is projected at Long's damage.
- **The enemy's move can't be known,** so the screen says the projection assumes they hold still, in a word or a mark where the band moved (the builder proposes it; no prose paragraph). With no move in your draft, nothing about that note shows.
- **The Tackle pin is taught where Tackle shows** (while `TUNING.moveDodge` is above 0, as `pinnedText` does today):
  - the Web, Tractor and Scrambler card text says the held enemy's moves won't dodge kinetic shots, through a `{...}` slot or a rule in `cardText`, not a hard-coded sentence, so turning the rule off drops it;
  - the how-to-play panel's Tackle sentence says it too;
  - the "On them" line (Tackle you landed on the enemy) says their moves won't dodge, mirroring your own panel's Tackle line.
- **Text fits its card:** the Jammer's text no longer spills below its card's edge (slice 15 saw "less." below the edge at `npm run shots -- --seed 3 --turns 6`), and no Tackle card's longer text spills either. Shorten the words in tuning.ts, or let the card face fit its text; keep 12px as the floor. A Tackle line naming a Web, a Tractor and a Scrambler at once doesn't overlap the cards (slice 15 didn't check it on screen).
- Unpicking the move or the lock puts every display back as it is today. The face-off, the shots in flight, the threat number and the band labels are unchanged.
- Screenshots from `npm run shots` show a weapon's card, panel and projection with and without a drafted Thrust, and with a Target Lock; the Jammer and a Tackle card in hand; the "On them" line after a Web lands. Typecheck, tests and the build pass; the greybox still reads.

## Out of scope
- Guessing the enemy's move.
- The threat number (it reads "at the current range" today); propose under For main whether it should follow your draft.
- Enemy Target Locks: their draft is hidden.
- Changing any rule: only the display follows the rules.
- Rewriting other card text: only the Tackle cards' pin and the Jammer's fit.

## Pointers
- `maneuverPhase` in src/rules/encounter.ts:376 is the rule to share. It breaks a jammed ship's Tackle first, then sums each side's `thrust * TUNING.thrust.move` and the cards' `move`, adds the Tractor `pulls`, and returns early if either side's draft holds an `anchor` (Station Keep).
- `launchDamage(card, range, lock)` and `lockOf(cards)` in src/rules/cards.ts (slice 12) give a shot's damage; `flightOf(card, range)` its flight (slice 08); `dodgesByMove` (encounter.ts) reads the same move. Slice 15 (merged) made it read the Tackle on the ship.
- Display:
  - the projection's `Stage` in src/client/projection.ts:42 already carries `lock` (slice 12); it needs the launch band beside it;
  - `drawCardPanel` in src/client/cardPanel.ts:34 boxes "yours" among the bands;
  - the hand card is `card()` in src/client/EncounterScene.ts (around :2612). Its band row lights the current band.
- Tackle text: the cards' `text` in src/data/tuning.ts (web, tractor, scrambler, jammer, lines 52–71); `cardText` in src/rules/describe.ts fills slots. The how-to-play Tackle sentence is in src/client/screenText.ts:172. The "On them" line is EncounterScene.ts:870; your own Tackle line, with `pinnedText()`, is at :1223 (the helper at :2812). After changing card text, run `npm run wiki` (CLAUDE.md rule 1).
- The draft (picked cards, Thrust, Brace) lives in EncounterScene; the view (`PlayerView.me.tackle`) carries the Tackle on you.
- Slice 13 (on hold) will move every sentence into one file; keep new words few and in the existing helpers.

## Hand-back
<Builder: what changed, how to see it (port, seed, what to look at), the evidence, the critic's findings.>

## For main
<Builder: SPEC changes you want, follow-up slices, anything you noticed outside this slice.>
