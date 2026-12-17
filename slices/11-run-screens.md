---
status: review
branch: slice/11-run-screens
worktree: .worktrees/11-run-screens
port: 5184
started: 2026-12-16
---
# A run has its screens: title with how to play, loot, jump and destroyed

**From:** slice 05, split by the coordinator on main on 2026-12-16. Slice 10 is the run's state and flow; this is what the player sees between fights.

## Goal
SPEC, Screen: "Five screens: title and queue, encounter, loot (pick 1 of the enemy's cards), jump (fight on or extract), and destroyed (see your new build)." The run's choices (which card to loot, whether to push on, what to stash) are the game's push-your-luck, and they need room to be read. The title screen carries the one how-to-play panel SPEC allows instead of a tutorial, for the day-5 playtest with people who have never seen the game.

## Done when
- **Title:** the game opens on it. The name, your best score and stash card, a how-to-play panel, and a key and a button to start a run. Its first click or key also unlocks audio.
- **How to play:** one panel, reachable from the title and with a key during a fight. It covers the turn (draw, commit face-down, reveal), that you may spend all your energy in one turn, range and weapon kinds, disengaging and its toll, and the run (hull never repairs, extract to bank the haul). Its numbers come from tuning.ts, as `cardText` does for cards.
- **Loot:** after a kill, pick one card from the enemy's deck, each shown with its full text. It joins your deck.
- **Jump:** after a fight you survive: your hull, streak, haul and best score, and the next encounter number. FIGHT ON or EXTRACT. Extracting asks which card of your deck to stash, then banks the haul.
- **Destroyed:** what destroyed you, the haul you lost, your best score, and the new build you roll, then on to the next run.
- Every screen works by mouse and by keyboard (SPEC, Controls), reads in the greybox palette, and has no text under 12px.
- Every timing number is in tuning.ts (CLAUDE.md rule 1). Typecheck, tests and the build pass.

## Out of scope
- The queue (multiplayer), pilot usernames, ghosts.
- Run rules and numbers: slice 10. If a screen needs a rules change, write it under For main.
- Card details on hover across the encounter screen: slice 04. The loot and stash pickers show full card text on their own.
- A "next fight costs about X hull" estimate on the jump screen (SPEC, Progression numbers, suggests it): propose it under For main if it fits.

## Pointers
- **Depends on slice 10** for the run: `Run`, its loot, extract and new-run functions, and the flow in `startEncounter()`. Start after 10 merges, or alongside it: build each screen as its own Phaser scene in its own file, fed by a plain data object, and wire it to the run when you rebase onto 10. Until then a dev-only URL flag can open a screen with sample data.
- Today the whole client is one scene, src/client/EncounterScene.ts (about 2000 lines), registered in src/client/main.ts. Separate files keep this slice out of slices 06 and 10's way.
- Draw with the scene's vocabulary: colors from `P` (src/client/palette.ts) and no color of your own, icons from src/client/icons.ts, the hull classes from src/client/ships.ts. The destroyed screen's title is danger red (SPEC, Art direction).
- Card text: `cardText` in src/rules/describe.ts fills in the numbers. `describePilot` names the pilot.
- `drawResult()` in EncounterScene.ts says how the fight ended; the loot, jump and destroyed screens follow it.
- Audio: sfx.ts unlocks the audio context on the first pointerdown, and music.ts starts the loop.
- The art mood board (https://claude.ai/artifact/CfPbLyr8vcwjwMoM76Zuwe, private to the owner, 2026-12-16) has a "jump" rule among six proposals the owner hasn't picked from. Ask before leaning on it.

## Hand-back
**Built on slice 10 before it merged** (the owner's call, 2026-12-16), then **rebased onto main on 2026-12-17** (345ab49), after slices 01, 10 and 04 had merged. The conflicts, all resolved keeping both sides: `timeBadge` and `FONT` had moved to icons.ts (slice 04), so the screens import them from there; `main.ts` keeps slice 01's `window.__game` beside `BootScene`; EncounterScene keeps slice 04's card panel and log names beside this slice's help key and result box; CLAUDE.md keeps both slices' notes.

**What changed:**
- **Title** (`TitleScene.ts`): the game opens here. The name and pitch, an unidentified contact bobbing in the enemy's violet, your best score ("—" before your first extraction) and your stash card drawn in full, START RUN (Space, Enter or a click), and the how-to-play panel beside them. Its first key or click unlocks the audio and starts the music: every scene now shares one `sfx` (sfx.ts), so the fight plays on the same audio context. `?watch` skips it.
- **How to play** (`helpPanel.ts`, words in `screenText.ts`): one panel. The turn (draw, commit face-down, reveal and its order), "You may spend all your energy in one turn" drawn bright with an accent bar, range, a table of the weapon kinds (each band's share of damage under its key cap, when it lands as a turn badge, what stops it), shields, what the sensors show by band, Tackle, disengaging and its toll, and the run (hull never repairs, loot, streak, haul, extract to bank, destroyed loses the haul). Every number comes from tuning.ts. On the title it sits beside START RUN; in a fight, or on any screen between fights, **H** opens it as an overlay that takes the keys until H, Esc or a click closes it. The log's key line now reads `H help   M sound on`. The text is 13px, or 12px if that is what fits; never smaller.
- **Loot** (`LootScene.ts`): after a kill, each different card in the enemy's deck drawn in full (`cardFace.ts`: cost, name, kind and landing badge, damage at each band, the card's text plus when a weapon lands and what stops it), noted "you have 2" or "new to your deck", with your deck listed below. Pick with a click, 1–9 or the arrows; take with a second click, Space or Enter. **LEAVE IT** (Esc) uses `takeLoot(run, null)`, for a lean deck. The pilot is named only if your sensors identified it.
- **Jump** (`JumpScene.ts`): what the fight did ("Enemy destroyed: your haul grows by 130. The fight cost you 9 hull. The Railgun joins your deck."), your ship, HULL (bar and numbers, "nothing repairs it"), STREAK, HAUL ("lost if you are destroyed"), BEST ("Extract now for a new best score" when the haul beats it), NEXT ENCOUNTER n. **FIGHT ON** (F) and **EXTRACT** (X); neither starts focused, so Enter alone doesn't choose. Extracting asks which card of your deck to stash (the one in your stash now is marked; BACK on Esc), then banks the haul and returns to the title, which shows "Extracted after 4 encounters: 1,469 banked. A new best score!" and the new record.
- **Destroyed** (`DestroyedScene.ts`): DESTROYED in danger red, what took your last hull ("A Siege Lance from the Corvette took your last hull."; mutual destruction says so), the pilot if identified, HAUL LOST, STREAK, the encounter it ended at, BEST SCORE, then YOUR NEW BUILD: its ship, class, hull, role and deck, the stash card marked "from your stash". NEXT RUN (Space) goes straight to that run's first fight.
- **Wiring** (`flow.ts`, no Phaser): the run passes between scenes as the scene's data. EncounterScene plays the next encounter of the run it is handed (a new run's first when handed none). Its result box still says how the fight ended; its one button, **CONTINUE** (Space), opens loot (if a pick is owed) then jump, or destroyed. Slice 10's X key and FIGHT ON / EXTRACT / NEW RUN buttons in the box are gone: extraction lives on the jump. What destroyed you is the last hit on your hull, read from the fight's public events.
- **Every screen** works by mouse and keyboard: Tab and the arrows move the focus (the first arrow shows where it is), Enter presses it, and each screen's footer lists its keys and M (and H). A new screen ignores keys and clicks for `UI_TIMING.screens.inputDelayMs` (350), so a Space meant for the result box doesn't choose on the next screen; screens fade in over `UI_TIMING.screens.fadeMs` (250).
- **Dev:** `?screen=title|first|loot|jump|destroyed` (with `?seed=n`) opens a screen with sample data, and its choices lead through the other samples; the release build leaves it out (checked in dist/). The dev panel's New encounter starts a new run from whichever screen is showing (a scene started with no data keeps its last start's data, so it passes `{}`).

**How to see it:** in a terminal in this worktree, `npm run dev` (port **5184**), then http://localhost:5184. Look at:
- the title: whether the how-to-play panel reads well and fits (13px if it fits, else 12px: my arithmetic puts 13px right at the edge), and the stash card once you have one;
- press a key or click: the music starts. START RUN;
- in the fight, **H**: the panel over the fight; H, Esc or a click closes it;
- win a fight by a kill: the result box, CONTINUE, then loot (pick, take, or LEAVE IT), then the jump. FIGHT ON, or EXTRACT → stash a card → the title with the new best and stash. Reload: they stay;
- be destroyed: to get there fast, set the dev panel's Run → `hullScale` to 1, then New encounter. The cause line, the haul lost, the next build;
- keyboard only, start to finish: Space, F, X, 1–9, arrows, Enter, Esc;
- **P** (dev) for the greybox on every screen: the picked card carries the word TAKE or STASH, DESTROYED is a word, the kinds keep their icons, the two key help lines keep their bar;
- quick looks: http://localhost:5184/?screen=loot (or jump, destroyed, title, first).

**Evidence:**
- After the rebase onto main: `npm run typecheck` 0 errors, and each of this slice's commits typechecks on its own; `npm test` 10 files, **115 tests** passed (15 of them this slice's): `tests/screenText.test.ts` holds the how-to-play text to tuning.ts (it names the hand size, energy, cap and tolls, and follows a change to `energyMax`, a toll, the Redraw cost, `disengage.closest` and a missile band), the kinds table to `TUNING.weapons`, card details, what destroyed you, and the outcome and extraction lines; `tests/flow.test.ts` walks the screens through the real run rules: a kill opens loot with each different card in their deck and the taken card joins yours, leaving it keeps the deck, FIGHT ON plays the same run's next encounter, extracting banks the haul and stashes the card and a reload's title reads both back with the card in the next run's deck, a fight without a kill goes straight to the jump, and destruction shows the cause, haul lost and best score and fights the next run with the build it showed.
- `npm run build` passed (the usual chunk-size warning); the sample screens are not in dist/.
- Every text on the new screens is 12px or more (the turn badge's number included).
- **Not seen rendered:** no screenshot tool yet (slice 01 is building), and the owner's browser can't reach a sandboxed server. Layout checked by arithmetic, with monospace at 0.6 em a character and 1.2 em a line: the help panel's text ends about 677px down a 678px limit at 13px, 607px at 12px, and the panel steps down to 12px itself if 13 overflows; the longest card text (Jammer) is 4 lines on the narrowest card (188px), which fits under the band row with room for the note; the screens' buttons sit above a footer line at y 690.

**Critic** (qwen3.5:9b), two runs, nine findings, all rejected:
- First run (the screens before the wiring), three: "a memory leak: shutdown leaves `focusables` and `ships` set": Phaser destroys a scene's objects on shutdown, and `init()` and `render()` reset both lists before the scene runs again. "The sample enemy is always a Corvette": sample data, fixed on purpose, and the file says so. "H is handled before a screen's own keys": by design; `helpKey` turns it off per screen, documented where it is declared.
- Second run (the whole slice, diffed against slice 10's branch since this one sits on it), six: "`getScenes` isn't a Phaser method and a scene instance has no `.start`": `SceneManager.getScenes` exists (phaser/src/scene/SceneManager.js:861) and a scene's `.scene` is its ScenePlugin, whose `start` stops that scene and starts the target; `game.scene.start` would leave the current screen running under the fight. "DestroyedScene reads a missing `maxHp`": it draws no bar and reads no `maxHp`. Three on "watch mode uses saved state / makes a new run": `?watch` takes its own branch with two NPCs; `newRun(loadBanked())` is only on the player's branch. "The X key was removed from the fight": intended; extraction moved to the jump screen, and README lists F / X there.

## For main
- **Overlap with slice 04, which merged first:** its slice file says whichever of 04 and 11 merges second reuses the other's card helper, and that is this slice. Not done in the rebase, since it changes how the loot and stash cards look; the owner's call. What overlaps: `cardFace.ts` (a card in full, at a fixed size, for the pickers) beside slice 04's `drawCardPanel` (a card's details as a panel of its own height, for the log column); and in `screenText.ts`, `counterCard`, `landsText` and the weapon half of `cardDetails` beside slice 04's `counterCard` (src/rules/cards.ts) and `landsText` and `stopText` (src/rules/describe.ts). The text ones are a quick swap; the card face needs a look at whether the panel reads at picker size.
- **`npm run shots` (slice 01) and the title:** once this merges, the game opens on the title, so play mode waits at turn 1 until it times out: `probe` looks for the `encounter` scene's prompt, which comes only after START RUN. `--watch` still works (`?watch` skips the title). The script should press Space at the title first. A `--screen loot` option (this slice's `?screen=` under the dev server) would let it shoot the screens between fights too. The tool is main's, so I left it alone.
- **SPEC, Controls:** add H (the how-to-play panel, anywhere), F and X on the jump, 1–9 / Space / Esc on the loot and stash pickers, and Space to continue after a fight. Extraction is no longer a key in the fight.
- **SPEC, Screen:** the title shows the how-to-play panel beside START RUN, and H opens the same panel over a fight or a screen between fights. After a fight, the result box says how it ended and CONTINUE opens the loot, jump or destroyed screen.
- **SPEC, Run, step 2:** a player may leave the loot (LEAVE IT), keeping the deck as it is, which `takeLoot` already allows: it lets "a lean deck is a hard counter" be a choice. Say so in SPEC, or say loot is compulsory and the screen drops the button.
- **Follow-up slice: "the next fight costs about X hull" on the jump** (SPEC, Progression numbers, suggests it; out of scope here). It fits under the HULL row. Slice 10's `npm run runs` gives hull lost per encounter (13.6, 12.5, 9.7, ...) that could feed a table in tuning.ts, rather than the Monte Carlo's formula, which slice 10 found far off (3 hull predicted for the first fight, 14 seen).
- **Follow-up:** EncounterScene keeps its own copies of what `ui.ts` now holds (buttons, labels, focus, the starfield). Once slice 06 lands, it could use the kit. (`timeBadge` and `FONT` live in icons.ts since slice 04, and the screens use them from there.)
- **Dev panel:** New encounter starts a new run (slice 10 noted it too); the label could say New run.
- **Loot and `maxCopies`** (slice 10's note): the loot screen shows "you have 3", so a fourth copy is at least visible. Whether the cap applies to loot is still open.
- **The art mood board's "jump" proposal** was not used: the jump screen is plain, as the slice asked.
- **Proposed slice (the owner asked for it on 2026-12-17): the text in one place.** Main: write it as the next free number from this draft.

  ````markdown
  ---
  status: draft
  ---
  # Every sentence the player reads can be rewritten in one file

  **From:** the owner, 2026-12-17, in slice 11's builder session: "I want to rewrite most of the text so is it configurable in one place?", then "draft a slice to refactor it for content management".

  ## Goal
  The owner wants to rewrite most of the game's text, and today it is spread over about a dozen files, much of it built in code. Every sentence the player reads should live in one file as plain text, so a rewrite is an edit to that file, with no code to touch, as tuning.ts already is for every number (CLAUDE.md rule 1).

  ## Done when
  - Every string the player reads comes from one file: the title, the how-to-play panel, the loot, jump and destroyed screens, the fight screen (HUD, status line, banners, buttons, result box, deck inspector, key hints), and the log. No screen file and no `describe.ts` holds player-facing prose; they hold only which sentence to show and the values for its slots.
  - Sentences are plain text with named slots (`'Enemy destroyed: your haul grows by {paid}.'`), filled from tuning.ts and the game state as card text's `{stat}` is today. No number is written into a sentence.
  - A test fails if a sentence uses a slot that its caller does not fill, so a raw `{paid}` can never reach the screen.
  - Rewording a sentence breaks no test: tests that pin exact wording today read it from the text file instead, as the tests read card numbers from `CARDS`.
  - The game reads the same as before: the text moves word for word, and the owner rewrites it afterwards. `npm run shots` with the same options gives byte-identical PNGs before and after, and the title and screens between fights look the same at the dev server's `?screen=` samples.
  - CLAUDE.md gains a rule beside rule 1: player-facing text lives in the text file. WIKI.md is regenerated if anything it reads moved.
  - Typecheck, tests and the build pass.

  ## Out of scope
  - Rewriting the text. This slice only moves it; the owner rewrites it after.
  - Translations, or a language setting (LATER.md: settings beyond mute).
  - Editing text live in the dev panel and saving it back, as numbers are: propose it under For main if it turns out cheap.
  - Text only developers read: the dev panel, console messages, script output, WIKI.md's own prose in scripts/wiki-page.ts, code comments.

  ## Pointers
  - **Start after slices 04 and 06 merge** (they are rewriting EncounterScene's cards and hand, and its text with them), and after 10 and 11.
  - **Where the text lives** (slice 11's branch, 2026-12-17):
    - `src/client/screenText.ts`: the how-to-play panel, card details, what destroyed you, the jump and extraction lines. Built in code from tuning.ts; its sentences need slots.
    - `TitleScene.ts`, `LootScene.ts`, `JumpScene.ts`, `DestroyedScene.ts`, `HelpScene.ts`, `helpPanel.ts`, `ui.ts` (footer keys): headings, button labels, captions, about 40 strings.
    - `src/client/EncounterScene.ts`: the fight screen, about 75 lines with text (`REVEALS`, `BLOCKED`, `statusText`, `wasteText`, `drawResult`, banners, button labels, the inspector's key).
    - `src/rules/describe.ts`: the log, `describePilot` and `describePlayed`. It is in `src/rules/`, which the server will reuse, so the text file must import nothing from the client: `src/data/`, beside tuning.ts, works for both.
    - `src/data/tuning.ts`: card names and texts (`{stat}` slots, filled by `cardText`), hull class names and `about`, persona names and blurbs, captain names, `RANGE_NAMES`.
  - **Proposed format** (Claude's proposal; the owner asked for the slice, not the format, so confirm it before building on it): `src/data/text.ts`, a plain object of string literals grouped by screen, each sentence a template with named slots, and one `fill(template, values)` that generalizes `cardText`'s `{stat}`, `{s:stat}` and `{best}`. A TypeScript object, not JSON, so a missing key is a type error and Vite reloads it live.
  - **Open for the owner:** do card names and texts, hull `about`, persona names and blurbs move into the text file, or stay in tuning.ts beside their numbers? They are player-facing, but `scripts/wiki-page.ts` writes WIKI.md from them, `src/ai/sim.ts` keys its tallies by `CAPTAINS[id].name`, and tests read `CARDS[id].name`. Moving them means pointing those at the new file.
  - **Tests that pin wording today:** `tests/events.test.ts` (the log lines, around line 140), `tests/screenText.test.ts`, `tests/flow.test.ts`, and a few in `tests/rules.test.ts` and `tests/run.test.ts`.
  - Text with a number in it must stay true when tuning changes (CLAUDE.md, Decisions: card text holds no numbers). The slot check above is what keeps that true for every sentence, not just cards.
  - Keep the 12px floor and the greybox in mind when the owner rewrites: longer sentences wrap, and the layouts were sized to today's words (slice 11's Hand-back has the tight spots, the help panel first).

  ## Hand-back
  <Builder: what changed, how to see it (port, seed, what to look at), the evidence, the critic's findings.>

  ## For main
  <Builder: SPEC changes you want, follow-up slices, anything you noticed outside this slice.>
  ````
