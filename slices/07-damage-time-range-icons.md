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

**Folded in from slice 03** (2026-12-16, the owner's call; from the first outside playtest, where the screen needed browser zoom on itch.io):
- At the embed's size, every piece of text reads without zoom: bigger text, fewer small labels. The embed is 1280 × 720 (README, Publishing to itch.io), the game's own size, so text shows at the size the code draws it.
- The Commit button shows the energy left.
- The screen tells the player to play as many cards as their energy covers.
- (03's other two items, the band labels fitting and the Scrambler's text, were already in this slice.)

## Out of scope
- The kind icons themselves (missile chevron, kinetic slug, energy bolt), effects, motion and ship art: slice 02. This slice uses those icons.
- Card details on hover or focus (slice 04). Card motion (slice 06).
- A phone layout (LATER.md).
- Rules changes and new events: `ShotView` (card, damage, `landsIn`) and the hand in `PlayerView` already hold everything shown here.

## Pointers
- **Start after slice 02 merges.** 02 draws the kind icons and changes `card()`, `drawShotMark` and the band labels, the same code this slice changes. Slice 06 also changes `card()`; whichever of 06 and 07 goes second rebases.
- **Slice 03** is folded in (its file stays, status `folded into 07`). SPEC, Screen: "Text must be readable in the itch.io embed without browser zoom."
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
  - whether "can be stopped" always shows the counter's kind, or lights up only when that counter is in your hand;
  - from slice 03: a nudge when committing with energy and playable cards left (the playtest suggested "maybe").
- Sizes that are only visual stay in the client; any new timing goes in `UI_TIMING` (CLAUDE.md rule 1).

## Hand-back
**Decided with the owner (2026-12-16), before building:**
- Your shots climb the left half of the grid toward the enemy, one line a turn, landing from the Long line: the mirror of incoming shots, which fall down the right half.
- Imminence: turns until impact in a ring; an incoming shot grows and brightens a step each turn nearer, and on its landing turn the ring turns solid and the shot pulses.
- Counters: every missile shows the Point Defense icon and every kinetic shot the Evasive Roll icon, dim, lit when that card is in the hand of the ship it flies at. The same icons sit on those two cards.
- A first try on the hand cards, the band labels and the shots, for the owner to look at before the deck list, the inspector and their hand get the icons.

**Decided with the owner after the first try:**
- The range band icon is the band's letter, L, M or C, in a key cap: option E of six drawn on a canvas (grid lines, ship size, gap, range rings, letters, grid and letter), https://claude.ai/artifact/S6x5qoKNjtRokMBZuK32jo.
- After playing the review build: a band label's details (kind meters, Tackle, the toll) are ghosts, shown in full only while the pointer is over that label, to keep the grid uncluttered.

**What changed:**
- **One icon set**, in src/client/icons.ts: 02's kind icons, plus the band key cap (`bandIcon`, its letter drawn in strokes), Tackle's link, the disengage arrow, the counter icons (crosshair for Point Defense, swerve for Evasive Roll) and a meter. Turns until impact is a number in a ring, a solid "!" disc on the turn it lands (`timeBadge` in the scene).
- **Hand cards:** a weapon's type line is its kind icon, kind and flight ring; below it a band row of key caps over the damage at each band, the best band's number large in the kind's color, the band you're in boxed. The prose line and the "not here" tag are gone. Point Defense and Evasive Roll show their counter icon and the kind they stop. Tackle cards keep their text, shrunk to fit if needed (the Scrambler), above a band row of links, with a slash where it doesn't reach.
- **Band labels:** the name with its key cap, then a row: each kind's icon and a meter of its strength there, Tackle's link where it reaches, the disengage arrow and its toll (barred where disengaging isn't allowed). That row is a ghost (a fifth of its strength) until the pointer is over the label, then fades in (`UI_TIMING.bandHoverMs`); the key cap and name stay. 02's single best-kind icon by the name gave way to the key cap, since the meters show every kind.
- **Shots in flight:** yours climb the left half of the grid and land from the Long line; 02's YOUR SHOTS list is gone. Theirs fall down the right half, growing and brightening a step each turn nearer; on the landing turn the ring turns solid and the mark pulses (`UI_TIMING.ambient.landingMs`). Each shows kind, damage, the ring, and the counter's icon: dim, lit in the defender's color when the ship it flies at holds that card. Your marks follow 02's lifecycle: they rise from below the canopy as the launch effect plays and fade as the hit, intercept or dodge plays (`launchMark(card, true)`, `landOut`).
- **Their deck list and hand:** each card's glyph (kind, Tackle link, or counter icon in the enemy's color); a weapon shows the key cap of the band you're in with its damage there, and its flight ring. Tackle that can't reach your band is dimmed.
- **Deck inspector:** your deck as a table, key caps across the top, each weapon's damage per band, the band you're in boxed, flight rings, Tackle's links. Hand, draw pile and discard list each card with its glyph. A key under the title says what every icon stands for: that is where the weapon prose that left the cards can be read until slice 04. Rows tighten when a pile is long, down to 21 pixels for the largest possible deck (11 distinct cards).
- `counters()` in src/rules/cards.ts (which kind of shot a card stops). The prose helpers (`bandLabel`, `bandKind`, `shotLine`, `kindLine`) and 02's `icon()` helper went with their last callers.

**How to see it:** in a terminal in this worktree, `npm run dev` (port 5180), then http://localhost:5180. `?watch` shows AI vs AI with shots both ways soonest; P cycles to the greybox palette; I opens the inspector. Look at: a weapon card's band row as the range changes; the band labels at each band, their details ghosted until you point at one; an incoming missile two turns out growing as it nears, pulsing on its landing turn, its crosshair lit when you hold Point Defense; your shots climbing the left half; their deck list and hand once revealed (Medium, Close); the inspector's table and key.

**Evidence:** `tsc --noEmit` exit 0; `npm test` 6 files, 67 tests passed; `npm run build` passed (the usual chunk-size warning); `npm run wiki` left WIKI.md unchanged; rebased on main at de45e70. Layout checked by arithmetic, not on screen: no screenshot tool yet (slice 01), and I haven't seen it rendered. Band labels span x 733 to 938 above their lines; shot marks sit below their lines, incoming ones from x 560, yours left of x 400, clear of their deck list (x 20 to 216) unless three of your shots share a line. The inspector's key ends at y 124 and its last row's middle is at y 380 for the largest deck, inside the box (to y 398).

**Critic** (qwen3.5:9b), three findings, all rejected:
- "`bestRange` isn't exported from cards.ts": it is (src/rules/cards.ts:32); it predates the diff, and typecheck passes.
- "Nothing moves marks into `landing`, so landing handlers never find them": `placeShots` does, in its unchanged loop over `this.shots`, which pushes each mark whose shot has gone.
- "`cardGlyph`'s return value is ignored in `deckLine`": on purpose. Deck list names start in a fixed column, so they line up whether or not a card has a glyph.

## For main
- **SPEC, Art direction:** record the icon set: a band is its letter in a key cap; turns until impact a number in a ring, solid on the landing turn; a shot's counter icon dim, lit in the defender's color when the ship it flies at holds Point Defense or Evasive Roll; your shots climb the left half of the grid, theirs fall down the right and grow as they near.
- **Slice 03:** its band-label fit and the Scrambler's text running into its band row are done here; 03 can drop them.
- **Slice 04:** hand cards no longer print a weapon's prose; the inspector's key stands in until 04's details panel shows a card's full text.
- **Slice 06:** `card()` has a new layout (key and COMMIT top left, cost pips, name, type line at y+52, band row from y+72); 06 rebases onto it.
- **Rules:** encounter.ts and captain.ts hard-code which card stops which kind (`intercept` for missiles, `dodge` for kinetic); they could read `counters()` in src/rules/cards.ts. Not done here: it touches the rules.
- **Known edge:** three or more of your shots landing on the same turn put the third in a second column that can reach their deck list box at Medium and Close.
- **Keyboard:** the band labels' details show only under a mouse pointer. Without one, the same facts come from the hand cards (each weapon's damage at every band, Tackle's reach) and the Disengage button (the toll where you are). If that matters, a key could show all three rows.
- **Greybox:** the best band's number is marked by size on the hand card; in the lists and the inspector only by color, which greybox doesn't have. The number itself still reads.
