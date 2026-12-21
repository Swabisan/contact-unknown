---
status: merged
branch: slice/32-dev-tools
worktree: .worktrees/32-dev-tools
port: 5205
started: 2026-12-20
merged: 2026-12-20
---
# The shots tool reaches every screen state, and the dev panel edits the game's words

**From:** follow-ups noted at the merges of slices 14, 17, 19 and 20, and slice 13's For main.

## Done when
- **Shots tool** (scripts/shots.mjs and scripts/README.md, Screenshots):
  - `--keys-at T:keys` presses keys at one round only, so a hand-back can show a moment with and without a draft;
  - keys on `--screen` shots (point at or focus a card, H over the loot, jump or destroyed screens);
  - `--query` takes several values, and a screen's file name carries `?seed=`, so two seeds don't overwrite each other;
  - a dev-only `?ghost` that hands the first fight a seed build, so a fight against a ghost can be shot without editing tuning.ts.
- **Proof of a comments-only change:** `npm run same-code -- <base>` compares the syntax trees of every changed .ts and .mjs file against a base commit, ignoring comments, and names any file whose code differs (slice 25 built this check by hand with rolldown's `parseSync`, since TypeScript 7 has no JS API).
- **Words in the dev panel:** the tuning panel gets a tab that finds any sentence in text.ts, edits it live, and saves it back, as numbers are saved to tuning.ts (beside tuningSource.ts). Slots stay intact: a save that drops one is refused.

## Pointers
- scripts/shots.mjs and scripts/firefox.mjs, whose Firefox code `npm run promo` (promo/build.mjs) shares: keep the promo build working. src/client/sampleScreens.ts, src/dev/ (DevPanel.ts, tuningSource.ts, the save-tuning plugin in vite.config.ts).

## Hand-back
Ten commits, one feature each: `git log --oneline 92dd7cc..` in this worktree. Typecheck, the 362 tests and the build pass.

**Shots tool** (scripts/README.md, Screenshots, has every option):
- `--keys-at T:LIST` presses keys at turn T alone, after `--keys`; give it once per turn. `npm run shots -- --seed 7 --turns 1,2,3 --out shots/without` and the same with `--keys-at 2:1,2 --out shots/with`: turn 1 is byte-identical in both, turn 2 shows the same moment with and without the two cards drafted. A turn past the last one shot is refused.
- Keys on `--screen` shots, pressed once the screen has settled past its input delay, then it settles again: `--screen loot --keys h` shows the how-to-play panel over the loot; `--screen ship --keys ArrowDown,ArrowDown` focuses a card in the picked ship's deck, its panel beside it. Space is allowed there.
- `--point X,Y`, which the Done-when's "point at" needed: the mouse moves there after the keys (at every prompt in a fight, once on a screen). `--seed 7 --turns 1 --point 449,550` lifts the hand's third card with its details and projection; `--screen ship --point 220,516` shows the pointed-at deck card's panel. The loot screen's cards have no hover state, so pointing there shows nothing: focus them with keys.
- `--query` takes several values (`--query seed=3 --query palette=greybox`), and **every** picture's name now carries them, a fight's too: `--query live=1` writes `live-1-seed-7-turn-1.png`, so a ghost or live picture never overwrites a plain one. A screen's name already carried `?seed=` (`screen-ship-seed-3-seed-1.png`: the sample decks' seed, then the page's); names without `--query` are unchanged.
- `?ghost`, dev only: a new run's first fight meets one of the ghost server's seed builds (`?ghost=3` the third), with no server and no tuning change. `npm run shots -- --seed 7 --query ghost --keys e --turns 3,end` shows "CONTACT: ASHEN PIKE · CORVETTE" and "The pilot was Ashen Pike, a player." It needed one rules change: `nextEncounter(run, { meetGhost: true })` meets the ghost the run holds for sure; a run holding none draws the same stream (tests/ghost.test.ts). The release bundle holds none of the seed decks (checked by grepping `dist/` for two of them, with the callsign word list as the positive control).
- shots.mjs was 554 lines: its options moved to `shots-options.mjs` and what it runs in the page to `shots-in-page.mjs`, unchanged. Evidence the shots work changed nothing it shouldn't: a baseline before any change (`--seed 7 --turns 1,3,end --keys 1,2`, `--screen loot`, `--screen tutorial --query step=20`, `--seed 7 --turns 2 --query live=1`) and the same commands after give byte-identical PNGs, and `npm run promo -- shots` rewrites all seven promo screenshots with no git diff. `--seats 2 --seed 7 --turns 1 --keys-at 1:1` still plays a live fight from both seats.

**`npm run same-code -- <base> [<head>]`** (scripts/README.md, Same code): parses each changed code file at both ends with Vite's `parseAst` and names any whose tree differs with positions left out; exits 1 if any does. Without a head it compares the working tree, untracked files included; with one, two commits, so main can check a branch before merging. Evidence: slice 25's comment commits, `npm run same-code -- 9e4b24c 66219d5`, read "100 changed code files: comments and layout only", the count slice 25 reported; the `?ghost` commit names its 4 files; a scratch comment edit passed and a one-character string edit was named. `tests/sameCode.test.ts` holds the comparison to both.

**Words in the dev panel**: the panel is a shell with two tabs, NUMBERS (as before) and WORDS. WORDS finds any of text.ts's 509 sentences by its words or its path (`haul`, `fight.cant`), up to 40 at a time; with an empty search it lists your unsaved edits. Typing into a sentence's box changes the live TEXT, so a screen shows it the next time it draws (any key or focus move); the box turns yellow, and Esc puts it back. An edit that drops or adds a slot turns the box red, says which slots, and stays out of the game; the save refuses it too. "Save N to text.ts" writes through the dev server and the page reloads on the new file; unsaved edits survive a reload. `textSource.ts` finds the literals by path from the parser's tree, and writes an edit in whichever quote mark needs fewer escapes, leaving every other byte alone (tests/devText.test.ts: every sentence the panel lists is found with the same words; edits with quotes, an apostrophe, a newline and a backslash round-trip; slot changes and unknown paths are refused). Driven once in Firefox from a throwaway script (scratchpad, not in the repo): search, edit `title.start` (the title's button changed live, and Space typed into the box did not start a run), a slot-dropping edit of `title.extracted` (refused, red, kept out), save (only the good edit reached text.ts, the page reloaded clean); then text.ts was restored. Both save routes were also posted to on a live dev server: saves, an unknown path and a dropped slot each answer as they should.

**Pick from the game** (added at the owner's request after hand-back): a button beside Save and Reset all. The next click on the game never reaches it: the press, release and click stop at the window, before any listener of the game's (`nextClick.ts`); Esc, or the button again, gives up, and Esc doesn't reach the game either. Pointer moves still do, so a card lifts under the pointer and its panel's words can be picked. The topmost text object under the click is read from the active scenes (`gameText.ts`), and its words are matched to the sentences that make them up (`sentenceMatch.ts`: each sentence a pattern its filled-in words match, whatever the case or line breaks; a sentence filled into another's slot is listed too; words that are only part of a longer sentence aren't; several sentences with the very same words are all listed, since any may be the one shown). They are listed for editing, in the order they appear. Words text.ts doesn't hold (a card name) are quoted, with a pointer to tuning.ts. Tests in tests/devText.test.ts: a filled sentence capitalized and wrapped, the status line's three sentences, a sentence filled into another, twins, a short sentence only as all of the words, a card name. Driven in Firefox with real clicks on the loot screen, where a leaked click would pick a card or leave: picking the loot line listed `loot.intro`, `loot.pilot` and `pilot.npc`; a card name pointed to tuning.ts; picking LEAVE IT listed `loot.leave` and stayed on the loot screen; empty sky said so; Esc gave up and stayed; the next ordinary click on LEAVE IT reached the game and left for the jump screen.

To try it: `npm run dev` in this worktree (port 5205), press `` ` ``, pick WORDS, search `start run`, change `title.start`, press Tab in the game to see the title redraw. Then press Pick from the game and click any words in the game. Saving writes src/data/text.ts: put it back with `git checkout src/data/text.ts`.

Along the way:
- **Keys typed into the panel's boxes stop at the panel.** Before, a digit typed into a number box also played that card (the screens read keys from the window), and Escape in a box could leave a fight. Its own commit.
- DevPanel.ts was 341 lines: it's now the shell (83), with `numbersTab.ts` (the old panel's numbers, unchanged), `wordsTab.ts`, and `dom.ts`, `paths.ts`, `texts.ts` beside them; `tunables.ts` uses `paths.ts`. The slot pattern moved from `fill` to `src/rules/slots.ts`, which imports nothing.
- The save plugins in vite.config.ts load their editors through the dev server (`ssrLoadModule`) instead of importing them. Importing textSource.ts would have pulled an extensionless import into the config (Vite warns its coming native config loader can't follow one), and text.ts into the config's dependencies would restart the server on every save. Now the config imports nothing from src/. The tuning save behaves as before.
- **tests/forecast.test.ts's 150-fight test got `{ timeout: 30_000 }`**, as sim.test.ts's has. It takes 3 s alone and 3.5 to 6 s in the full suite; with this slice's two new test files beside it, it passed the 5 s default in most full runs. The base passes with or without it, and the test itself is no slower here (3.0 s alone on both).
- scripts/README.md said ghosts come "from encounter 3 on"; `GHOSTS.from` is 2. It now names the setting.
- No player sentences were added, so text.ts has no new `[write: …]` placeholders. The panel's own words are dev-facing, written in its files as the numbers tab's were.

## For main
- **The shots tool can't click or type into the page's own fields**, so it can't shoot the dev panel's WORDS tab mid-edit (opening the panel works: `` --screen title --keys '`' ``). I drove it once with a throwaway BiDi script instead. If the panel is to be shot, a `--click X,Y` and typing into a focused field would cover it; main's call.
- **Slice 34 is building in parallel** and moves code out of EncounterScene.ts. This slice changed only `startEncounter`'s run branch there (the `devGhost` import and three lines around `ghosts.offer()`), so a merge should combine cleanly; if it conflicts, keep both.
- **same-code at merge time**: a slice that claims comments only can be checked with `npm run same-code -- main slice/NN-slug` before `slice:merge`. Whether slice:merge should run it when a slice says so is for main.
- **The loot screen's cards don't react to the pointer** (no lift, no hover), while the ship screen's deck and the fight's hand do. Possibly deliberate; noticed while testing `--point`.
- SPEC: nothing to change. `meetGhost` is a dev hook; how ghosts come in play is unchanged.

