---
status: building
branch: slice/07-damage-time-range-icons
worktree: .worktrees/07-damage-time-range-icons
port: 5180
started: 2026-12-16
---
# Damage, timing and range read at a glance, in icons instead of prose

**From:** the owner's feedback on the wireframes of the current UI, 2026-12-16 (https://claude.ai/artifact/JjdYsaxVakNNagXbpKARzT). The owner meant to think it over before it is built.

## Goal
The owner's four points, in their order:

1. "Need to redesign outgoing attacks, at the min move to left of viewport."
2. "Redesign damage, time, and range and current range info on cards, attempt a more clear universal icon based approach, rn it's busy and prose placeholder."
3. "General range indicators have too much prose": the band labels, such as "missile, kinetic 50%, energy 25% · run −1".
4. "Redesign conveying info of time to hit for projectiles, convey imminence, dodgability."

One idea runs through all four. Damage, flight time and range are the numbers each turn's decision rests on (SPEC, Weapons: time to impact), and today they are written out in words, in four places, four different ways. One icon set, used everywhere, would make them readable at a glance.

## Done when
- **One icon set.** The same icons stand for damage, turns until impact, range band and the current band on hand cards, band labels, shots in flight, the deck list and the deck inspector.
- **Your shots** in flight sit at the left of the viewport at least, not as the text list at the bottom right. Each shows its kind, damage and turns until impact.
- **Hand cards:** a weapon's damage at each band, when its shot lands and the band you're in read from icons and numbers, without the "N damage at Close, less elsewhere." line. No card's text runs into another part of the card.
- **Band labels:** each band shows how hard each kind hits there, whether Tackle reaches it and the disengage toll, in icons and short numbers. They fit, and no shot label overlaps them (the wireframes show it does today at Medium and Close).
- **Incoming shots** show how soon they land, in a way you see without reading. They also show whether they can be stopped: a kinetic shot by Evasive Roll, a missile by Point Defense.
- In the greybox palette (P under `npm run dev`) all of it still reads: shapes and numbers carry the meaning, not color.
- Every figure shown comes from card stats and `TUNING` (`damageAt`, `flightOf`, `bestRange`), so it stays true when the numbers change. Typecheck, tests and the build pass.

## Out of scope
- The kind icons themselves (missile chevron, kinetic slug, energy bolt), effects, motion and ship art: slice 02. This slice uses those icons.
- Card details on hover or focus (slice 04). Card motion (slice 06).
- Text size and the embed (slice 03), apart from the band labels and card text above.
- Rules changes and new events: `ShotView` (card, damage, `landsIn`) and the hand in `PlayerView` already hold everything shown here.

## Pointers
- **Start after slice 02 merges.** 02 draws the kind icons and changes `card()`, `drawShotMark` and the band labels, the same code this slice changes. Slice 06 also changes `card()`; whichever of 06 and 07 goes second rebases.
- **Overlaps with slice 03, for the owner to settle before either starts:** 03's Done-when includes the band labels fitting and the Scrambler's text running into its band row. Both belong to this slice's redesign. Proposed: move them here.
- **Prose that leaves the card face** must still be readable somewhere. That is slice 04's details panel; if 04 hasn't merged, keep a way to read it.
- **SPEC:** Weapons: time to impact (the kinds table: where each hits hardest, when it lands, what counters it; "Shots in flight toward you are always fully visible: their damage and the turns until impact"). Screen: Art direction (kind icons, the greybox rule) and Encounter screen (grid lines labeled with each kind's strength and the price of running).
- **Code, in src/client/EncounterScene.ts:**
  - your shots in flight: the `YOUR SHOTS` label in `drawViewport`, from `shotList`;
  - cards: `card()`, its band row and `kindLine`; the text comes from `cardText` (src/rules/describe.ts) filling the templates in tuning.ts;
  - band labels: `bandLabel` and the loop over `BAND_Y` in `drawViewport`;
  - incoming shots: `placeShots` and `drawShotMark`.
- **Data:** `damageAt`, `flightOf` and `bestRange` in src/rules/cards.ts. `CARDS[id].dodge` and `.intercept` are what Evasive Roll and Point Defense stop.
- **Open for the owner** (show a first try on one card, one band label and one shot before carrying it through the screen):
  - the icons for damage, turns until impact, range band and current band;
  - where your outgoing shots go: a column at the left, or flying up the grid as the mirror of incoming ones;
  - how imminence shows: size, brightness, a pulse or a countdown ring as the shot nears;
  - whether "can be stopped" always shows the counter's kind, or lights up only when that counter is in your hand.
- Sizes that are only visual stay in the client; any new timing goes in `UI_TIMING` (CLAUDE.md rule 1).

## Hand-back
**Decided with the owner (2026-12-16), before building:**
- Your shots climb the left half of the grid toward the enemy, one line a turn, landing from the Long line: the mirror of incoming shots, which fall down the right half.
- Imminence: turns until impact in a ring; an incoming shot grows and brightens a step each turn nearer, and on its landing turn the ring turns solid and the shot pulses.
- Counters: every missile shows the Point Defense icon and every kinetic shot the Evasive Roll icon, dim, lit when that card is in the hand of the ship it flies at. The same icons sit on those two cards.
- A first try on the hand cards, the band labels and the shots, for the owner to look at before the deck list, the inspector and their hand get the icons.

<Builder: what changed, how to see it (port, seed, what to look at), the evidence, the critic's findings.>

## For main
<Builder: SPEC changes you want, follow-up slices, anything you noticed outside this slice.>
