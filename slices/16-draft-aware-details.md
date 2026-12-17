---
status: merged
branch: slice/16-draft-aware-details
worktree: .worktrees/16-draft-aware-details
port: 5189
started: 2026-12-17
merged: 2026-12-17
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
Built 2026-12-17 in three commits: 7fb1b0d (the Tackle pin taught, the Jammer's fit), 0528cd4 (the details follow your draft), d1d1419 (clearer test wording after the critic).

**What changed**
- **One range rule.** `maneuver()` in src/rules/encounter.ts is the range step: both moves and any Tractor pull add up, a Jammer frees its own ship from the pull, and Station Keep holds the range. `maneuverPhase` calls it, and so does `launchFrom(view, draft)`, with the enemy holding still. `launchFrom` gives the band your shots would launch from, your Target Lock, and `moved`: whether your own move is why the band differs. tests/launch.test.ts plays over 5,000 legal drafts through the real rules: every combination of Thrust, Afterburner, Hard Reverse, Station Keep, a Jammer and up to two Target Locks, at every band, under six Tackle states on you and three on them, plus a disengage. It checks the band and every shot launched, yours and theirs, against what `launchFrom` says: its damage and its landing turn.
- **Your weapons** (the hand card's band row, the detail panel, the projection) show what they would launch with from that band, Target Lock included, and the hand card's landing badge shows the flight from that band. The panel adds a row for each: "+1 from Target Lock", "Medium if they hold still".
- **The mark for "if they hold still":**
  - the band's box is dashed (`bandBox` in icons.ts; shape, not color, so the greybox reads it);
  - the projection draws a ghost of their ship at that band, with an arrow in the range color and the words "Medium if they hold still".

  With no move drafted, the box is solid and nothing is said. A Tractor pull with no move of yours moves the box, solid, and the arrow says only the band's name.
- **The enemy's cards** are projected from that same band: with Thrust out drafted at Medium, their Siege Lance draws from Long at Long's 2. Their panel boxes that band too.
- **The Tackle pin:**
  - `{pin}` in card text (`pinText`, src/rules/describe.ts) adds "Its moves won't dodge kinetic shots." to the Web, Tractor and Scrambler, and only while `TUNING.moveDodge` > 0;
  - the how-to-play Tackle sentence adds ", and its moves won't dodge kinetic shots";
  - the On them line ends with "their moves won't dodge kinetic shots", from the same helper as your own Tackle line.

  Under a Scrambler, both lines leave out the Web's cost and the pin, which can't apply there: a scrambled ship can't move unless a Jammer breaks every Tackle on it. So three Tackles at once fit in two lines. If your own line would still need a third line, it drops to a shorter form.
- **Text fits its card.** New card text:
  - Jammer: "Breaks the Tackle on you. Enemy sensors fail this turn and see 1 level less next turn."
  - Scrambler: "Next turn: no enemy Thrust, maneuvers or disengage. Its moves won't dodge kinetic shots."

  A hand card's text now wraps at its face's width less 6 (it was less 16), at 12px (`CARD_TEXT` in handLayout.ts). A test holds every non-weapon card's text to the room on its face.
- **Unchanged:** the face-off, the shots in flight, the threat number, the band labels, their deck list and hand (still at the band you're in) and the inspector. Picking and then unpicking Thrust and a Target Lock gives a byte-identical screenshot to never picking them.

**How to see it.** Run `npm run dev` in this worktree (port 5189) and start a run. Hover a weapon in your hand, press E (Thrust in), and watch the box turn dashed, the number change, the panel's rows appear and the projection's ghost ship. Pick a Target Lock and every weapon gains its +1. Hover their deck list's weapons with a move drafted. P cycles to the greybox.

**Evidence.** Typecheck, 164 tests (8 new) and the build pass. The screenshots, each command with `--out` so they don't overwrite each other:
- `npm run shots -- --seed 11 --keys ArrowRight,ArrowRight`: the Railgun focused, nothing drafted. Add `e,` before the arrows for Thrust in (M boxed dashed, 7, flight 1), `2,` for a Target Lock (5/8/5), `e,2,` for both (8 at Medium, both rows in the panel), and `--query palette=greybox` for the greybox. `--keys e,2,e,2,ArrowRight,ArrowRight` matches the plain shot byte for byte.
- `--seed 8 --keys 1,ArrowRight`: Afterburner drafted, so the Pulse Laser is "Close if they hold still", 3.
- `--seed 3 --turns 2 --keys q,ArrowUp,ArrowUp,ArrowUp`: Thrust out drafted, and their Siege Lance projected from Long at 2.
- `--seed 22 --keys ArrowRight,ArrowRight` (the Jammer) and `--seed 22 --keys ArrowRight,ArrowRight,ArrowRight` (the Scrambler): both in hand, text inside the card.
- `--seed 3 --turns 2 --keys 5`: the On them line after your Web lands. `--seed 3 --turns 6`: the Tackle on you line.
- `--screen title`: the how-to-play sentence. `--screen loot`: the Tractor's panel with the pin.
- Three Tackles at once can't be reached from a seed. I shot them in a throwaway copy whose Web and Scrambler carry all three effects, with the run summary stretched to ENCOUNTER 12 · STREAK 11 · HAUL 7400 · BEST 7400. On them and Tackle on you each fit in two lines, the latter keeping "(a Jammer breaks it)". So did Web plus Tractor without a Scrambler.

**Critic** (qwen3.5:9b), three findings, all rejected:
- [high] "`{pin}` leaves a leading space": intended. The slot follows the sentence before it, so the space is the gap between sentences; with the rule off nothing is left, not even a trailing space, and a test checks both. d1d1419 adds a comment saying so.
- [medium] "the launch test lets up to 3 mismatches pass": it doesn't, since any non-empty list failed it; the slice only limited what it printed. d1d1419 rewords the assertion so it reads that way.
- [low] "`held` is computed without Station Keep": it is computed only inside the Station Keep branch, as before. The event tests pass unchanged.

## For main
- **SPEC, Screen, Card details:** replace "A Target Lock in your draft counts in your weapons' projected damage." with: "Your draft counts (slice 16): your weapons' hand cards, panel and projection show what they would launch, Target Locks included, from the band your drafted moves and any Tractor pull would leave if the enemy holds still, and the enemy's cards are projected from there too. Where your own move changes the band, its box is dashed and the words say it rests on the enemy holding still." Also add: "The Tackle cards, the how-to-play panel and both Tackle lines say a held ship's moves won't dodge kinetic shots."
- **The threat number:** I propose it follows your draft too, as "THREAT 3 → 6" or a dashed figure, computed on screen with `maxVolley` from their revealed hand at `launchFrom`'s band. Their weapons fire after the maneuvers, so today a Thrust out can make the projection of their Siege Lance say 2 while the threat still counts its 3. The view's `threat` can stay as it is: the AI uses it.
- **Their deck list and hand cards** still show their damage at the band you're in, so with a move drafted they disagree with the projection of the same card (M 3 on the line, 2 in the projection). A follow-up could pass them the launch band with the same dashed box. Left out because the Done-when named only the projections.
- **The Scrambler's pin is redundant:** a scrambled ship can't move unless a Jammer frees it, so "its moves won't dodge" never bites. The Done-when asked for it on the card, so it's there; the Tackle lines leave it out under a Scrambler. The owner may want `{pin}` off the Scrambler.
- **A Tractor pull alone** moves the box to the pulled band, solid and with no note, per "with no move in your draft, nothing about that note shows". The pull also rests on them not playing Station Keep. Worth a look when you play it.
- **Screenshot tooling:** `npm run shots` can't set a config number for a shot, so the three-Tackle lines needed a throwaway copy. A `--tune PATH=N` option, as roster and runs have, would make that reproducible.
- **Card text wrap:** every non-weapon card's text now wraps 10px wider, so a few cards break their lines differently. Glance at your hand.
