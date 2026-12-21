---
status: merged
branch: slice/35-fight-screen-split
worktree: .worktrees/35-fight-screen-split
port: 5208
started: 2026-12-20
merged: 2026-12-21
---
# The fight screen comes down toward the 300-line ceiling, and refactors prove themselves with one command

**From:** slice 34's For main. EncounterScene.ts is 1,198 lines, four times the ceiling in the owner's code preferences.

## Goal
Slices 23 and 34 moved most of the fight screen into modules, each time checked by a set of byte-identical screenshots run by hand from a hand-back. Finish the split, and make the check something any refactor can run.

## Done when
- **First, the check as tooling:**
  - `npm run shots:set` runs a fixed set of screenshot commands in parallel (each with its own `--out` folder and port), and with `-- --compare <base>` names any picture whose hash differs from the base's. The set: slices 23's and 34's commands, live-timer shots included, and hover states through the shots tool's `--point x,y` (slice 32): band labels, a card's lift, card details by pointer. scripts/README.md documents it.
  - Each move also passes `npm run same-code` where it claims to move code unchanged (slice 32): a file moved whole compares equal under its new name only by hand, so say in Hand-back how you checked.
- **Then the split**, one move per commit, the set byte-identical before and after each:
  - the card details (`cardSpot`, `coverSpot`, `detailSpot`, `showDetails`, `drawDetails`, `play`, `stage`);
  - their side of the viewport (`drawViewport`'s HUD, deck list, hand and energy, and `threat`);
  - the log (`drawLog`, `logNames`);
  - the keys and focus movement (`onKey`, `moveFocus`, `focusToward`);
  - your panel (`drawPlayer`).
  
  Logic that decides anything becomes a pure function with tests. The modules only draw.
- `contains(rect, point)` in geometry.ts, used by `BandLabels.update` and the card details.
- EncounterScene.ts holds the fight's lifecycle and the driver wiring, as near 300 lines as the moves allow. Hand-back gives the count.
- Typecheck, tests and `npm run build` pass. CLAUDE.md names the new modules.

## Out of scope
- Any change to how the fight looks, sounds or plays.

## Pointers
- Slice 34's Hand-back: its shot set (41 commands), how to run it in parallel, and what hover needs checked by hand.
- The shots tool's modules since slice 32: scripts/shots.mjs, shots-options.mjs (its options) and shots-in-page.mjs (what it runs in the page); `--point`, `--keys-at`, keys on `--screen`.
- slices 23 and 34 for the pattern: src/client/cardTable.ts, choreography.ts, roundTimer.ts (a clock of pure functions and a module that only draws).

## Hand-back
**What changed.** The check is tooling now, and EncounterScene.ts went from 1,198 lines to **670** (551 without comments and blank lines). Each step is its own commit, and the screenshot set matched the untouched code (4e86473) after every one.

**The check: `npm run shots:set`.** It runs a fixed set of shots commands (`scripts/shots-set-commands.mjs`, 52 of them, 373 pictures), 8 at a time on this machine, each with its own `--out` folder and a free port, and hashes the pictures: about 75 s. `-- --compare <commit>` also runs the set on the commit and names every picture whose hash differs, or that only one run has, and exits 1. The commit is exported with `git archive` to a temporary folder, with a copy of `node_modules` and the files under `src/` that git ignores (the battle music), and shot with its own shots tool; its pictures stay in `shots/set/<hash>/`, so the next compare only shoots the working tree, unless the set has changed. `--list` prints the commands. scripts/README.md, The screenshot set, documents it. The set is slices 23's and 34's commands, the live timer's included, plus:
- the pointer (`--point`): the Medium band's label, your third card (lift, panel, projection), a picked card under the pointer through a round, their deck list, their hand, a card named in the log, a card in the inspector, and the tutorial's "point at the Swarm Missile" step, which the pointer moves on;
- Enter on the focused card, M (the log's key line reads sound off) and H (the how-to-play panel over the fight).

**The split.**

| Moved | To | Lines |
|---|---|---|
| Point-in-rectangle, written twice | `contains` in geometry.ts, used by `BandLabels.update` and the card details, with a test | |
| The card details: `cardSpot`, `coverSpot`, `detailSpot`, `showDetails`, `drawDetails`, `play`, `stage`, the `Spot` type and the hover/focus mode | `cardDetails.ts` (`CardDetails`) draws; `cardSpots.ts` decides which spot shows (`shownSpot`, `spotAt`), where the panel docks (`dockY`) and the forecasts a projection compares (`cardPlay`), with tests | 181 + 89 |
| Their side of the viewport: the HUD, the threat, the deck list, their hand and energy | `theirSide.ts` (`drawTheirSide`); what it decides is in `fightPanels.ts`: their panels your sensors hide (`hiddenPanels`), the threat's change (`threatShift`), energy pips (`pipStates`), with tests | 138 |
| The log: `drawLog`, `logNames` | `fightLog.ts` (`drawLog`); `logSpots.ts` gives each line's focus id and tone and places each card name across the line's wrapping (`placeNames`), with tests | 73 + 59 |
| The keys and focus movement: `onKey`, `moveFocus`, `focusToward`, the key listener | `fightKeys.ts` (`listenKeys`), no Phaser: what each key asks for is data (`anyTimeKey`, `playKey`), and where an arrow goes is `arrowTarget`, with tests | 150 |
| Your panel: `drawPlayer`, and the shape helpers it used | `yourPanel.ts` (`drawYourPanel`); your buttons' labels and states (`actionButtons`) and the warning over them (`yourWarning`) are in `fightPanels.ts`, with tests | 133 |
| Beyond the list: the grid and the band pulse (`drawViewport`'s grid, `drawPulse`) | `viewportGrid.ts` (`ViewportGrid`) | 78 |
| Beyond the list: the result box (`drawResult`) | `resultBox.ts` (`drawResultBox`); its color is `resultTone` in `fightPanels.ts`, with a test | 53 |

What the scene keeps: `init`, `create`, `startEncounter`, the driver wiring (`playStep`, `playRemote`, `onPending`, `timeUp`, `connectionLost`), the tutorial's wiring, the actions your keys and buttons ask for (the draft's toggles, redraw, commit, continue, inspector, mute, help, palette), `update()` and `render()`, which hands the view to the modules. CLAUDE.md names each new module and says what the scene keeps.

**Judgment calls.**
- **Each drawing module has a Phaser-free companion for its logic** (`cardSpots.ts`, `fightPanels.ts`, `logSpots.ts`), as draft.ts and handLayout.ts sit beside theirs: Phaser can't load under Vitest, and the drawers need modules that load it. `fightKeys.ts` needs no Phaser, so its logic and its listener share one file. `fightPanels.ts` serves their side, your panel and the result box.
- **Their hidden panels are a pure function of the view** (`hiddenPanels`). The scene used to collect them while drawing, for the projection; now the projection reads them from the view, and the scene keeps no list.
- **Places named once in fightLayout.ts**: the details panel's dock (`DETAILS`), the sensors' line (`SENSORS`, which the projection marks too), the static over their hull, deck list and energy (`SENSOR_SCREENS`, `THEIR_ENERGY`), and their hand's row (`theirHandRow`). The numbers are the ones the scene drew at.
- **One set of actions for keys and buttons**: `FightActs`, one object on the scene that the keys and your panel's buttons both call. `addButton` in ui.ts is a button the focus reaches, for your panel and the result box, so the scene's own shape helpers (`rect`, `label`, `button`, `bar`, `pips`, `graphics`, `clickable`) are gone.
- **Two moves beyond the slice's list**, the grid and the result box: the slice asks for a scene that holds the lifecycle and the wiring, and these were the drawing left in it. Each is its own commit (9992be4, 4c7895a), so either can be dropped.
- **`--compare` takes a commit**, not a folder of pictures: one command then proves a branch against main, as `npm run same-code -- main` does for comments.

**How I checked each move.** `npm run same-code -- HEAD~1 HEAD` after each move named only the files that move meant to change: the scene, the new modules and their tests, and the files it deliberately touched (fightLayout.ts for the places, cardDetails.ts and cardSpots.ts when the hidden panels moved, fightKeys.ts and ui.ts for the shared actions and button). No move claims a file unchanged, and same-code can't pair a method with its new home in another file, so the code moved was checked by reading each moved function against the original as I moved it (the order of every object added to a layer, every focus stop and every call with a side effect), by the screenshot set after each commit, and by the tests. The last commit, the scene's header, passes same-code as comments only.

**Evidence.**
- `npm run typecheck`, `npm test` (428 pass, up from 385: cardSpots, fightPanels, logSpots, fightKeys, contains), `npm run build` and `npm run build:server` pass.
- `npm run shots:set -- --compare 4e86473`: all 373 pictures match the untouched code. The base is shot from the commit's own files in a temporary folder; against HEAD before any change, all pictures matched, so the export doesn't change a pixel. Moving the log's key line down 1 px made 356 of 368 pictures differ, so the set sees a pixel.
- I looked at the hover pictures (the band label's details, the card lifting with its panel and projection, their deck list's and hand's cards, a log name, the inspector's card, the tutorial moving on) and the new key ones.

**What the pictures can't show, so please play it.** Run `npm run dev` in a terminal in this worktree (port 5208) and check:
- **clicks**: every button in your panel (OUT, IN, BRACE, REDRAW, DISENGAGE, COMMIT, the deck button), a card in your hand, and CONTINUE. The shots tool presses keys and moves the pointer, but can't click;
- the band labels' details fading in under the pointer and out after, and a card lifting under it;
- Esc out of the tutorial, and the tutorial's pointing step;
- P under `npm run dev` (the palette's banner and colors), and typing in the dev panel's boxes, which mustn't play;
- keys while the H panel is open, which mustn't reach the fight;
- `?live`, and a live fight with `npm run server` and two browsers, letting the timer run out.

## For main
- **EncounterScene.ts is 670 lines** (551 of code), still over the 300 ceiling. What's left is the fight's own: its lifecycle, the driver and server wiring, the tutorial's wiring, and the actions. Next candidates: the four draft toggles share one pattern (check the prompt and the tutorial, change the draft, share it with the server, redraw) that one `changeDraft(action, change)` would hold; the actions could become a module of their own beside fightKeys.ts; `playRemote` and `connectionLost` are live PvP's wiring alone.
- **The shots tool can't click.** Buttons by click, cards by click and touch show in no picture. A `--click x,y` beside `--point` would let the set press them.
- **The `card:` id convention** is written out in cardTable.ts, the scene's `pickArea`, guidedFight.ts, picker.ts, ShipScene.ts and HyperspaceScene.ts. cardSpots.ts now names it for the fight (`inHand`, `handIndex`); the others could share it.
- **guidedFight.ts's 'details' area** repeats the panel's dock (`LOG.x + 4`, `LOG.y + 32`). It could read `DETAILS` from fightLayout.ts.
- **screenText.ts is 410 lines**, over the ceiling too.
