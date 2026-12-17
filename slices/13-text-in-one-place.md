---
status: merged
branch: slice/13-text-in-one-place
worktree: .worktrees/13-text-in-one-place
port: 5186
started: 2026-12-17
merged: 2026-12-17
---
# Every sentence the player reads can be rewritten in one file

**From:** the owner, 2026-12-17, in slice 11's builder session: "I want to rewrite most of the text so is it configurable in one place?", then "draft a slice to refactor it for content management". Drafted by 11's builder; written here by main after 11 merged.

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
- **Ready to start:** slices 04, 06, 08, 10, 11, 12, 15 and 16 have merged. Newer strings to move: slice 15's pin sentences in `describeEvent` (src/rules/describe.ts) and `pinnedText` (EncounterScene.ts); slice 16's `{pin}` card-text slot and the launch-band note ("rests on the enemy holding still") in src/rules/describe.ts. Slice 06 added strings to move: the face-off's plates (`plateTexts`), its row labels and its tags (`tagUnder`) in EncounterScene.ts. Slice 12 (projection danger) touches the projection's labels in src/client/projection.ts; if it is still building, expect a small rebase there.
- **Where the text lives** (main, 2026-12-17, after slice 11 merged):
  - `src/client/screenText.ts`: the how-to-play panel, what destroyed you, the jump and extraction lines. Card details are slice 04's `src/client/cardPanel.ts` and the projection's words in `src/client/projection.ts`. Built in code from tuning.ts; its sentences need slots.
  - `TitleScene.ts`, `LootScene.ts`, `JumpScene.ts`, `DestroyedScene.ts`, `HelpScene.ts`, `helpPanel.ts`, `ui.ts` (footer keys): headings, button labels, captions, about 40 strings.
  - `src/client/EncounterScene.ts`: the fight screen, about 75 lines with text (`REVEALS`, `BLOCKED`, `statusText`, `wasteText`, `drawResult`, banners, button labels, the inspector's key).
  - `src/rules/describe.ts`: the log, `describePilot` and `describePlayed`. It is in `src/rules/`, which the server will reuse, so the text file must import nothing from the client: `src/data/`, beside tuning.ts, works for both.
  - `src/data/tuning.ts`: card names and texts (`{stat}` slots, filled by `cardText`), hull class names and `about`, persona names and blurbs, captain names, `RANGE_NAMES`.
- **Proposed format** (Claude's proposal; the owner asked for the slice, not the format, so confirm it before building on it): `src/data/text.ts`, a plain object of string literals grouped by screen, each sentence a template with named slots, and one `fill(template, values)` that generalizes `cardText`'s `{stat}`, `{s:stat}` and `{best}`. A TypeScript object, not JSON, so a missing key is a type error and Vite reloads it live.
- **Open for the owner:** do card names and texts, hull `about`, persona names and blurbs move into the text file, or stay in tuning.ts beside their numbers? They are player-facing, but `scripts/wiki-page.ts` writes WIKI.md from them, `src/ai/sim.ts` keys its tallies by `CAPTAINS[id].name`, and tests read `CARDS[id].name`. Moving them means pointing those at the new file.
- **Tests that pin wording today:** `tests/events.test.ts` (the log lines, around line 140), `tests/screenText.test.ts`, `tests/flow.test.ts`, and a few in `tests/rules.test.ts` and `tests/run.test.ts`.
- Two helpers say when a shot lands, in different words: the how-to-play panel's "in 2 turns" and the card details' "2 turns later" (`landsIn`, `landsText`; slice 08's For main). Make them one sentence. Since slice 08, a kinetic shot's flight depends on the band it fires from.
- Text with a number in it must stay true when tuning changes (CLAUDE.md, Decisions: card text holds no numbers). The slot check above is what keeps that true for every sentence, not just cards.
- Keep the 12px floor and the greybox in mind when the owner rewrites: longer sentences wrap, and the layouts were sized to today's words (slice 11's Hand-back has the tight spots, the help panel first).

## Hand-back

**The owner's calls (2026-12-17, at the start):** the format is `src/data/text.ts`, a TypeScript object; card, hull class, persona and range names, card text, hull `about` and persona blurbs stay in tuning.ts beside their numbers; the card details and the how-to-play panel both say when a shot lands as "in 2 turns".

**What changed**
- `src/data/text.ts`: every other sentence the player reads (377 strings in a 550-line file), grouped by screen in the order a player meets them: title, how to play, the fight (HUD, your panel, buttons, status line, face-off, the words that flash, result box, log column, inspector and its key), card details, the action language's labels, projection, loot, jump, extract, destroyed, the log, and the shared words (lists, "a"/"an", kinds, types, pilots). Its header says how slots work, that a piece's leading space or punctuation is part of it, and that keys named in a sentence are only words. A comment over an entry says where it shows when the key doesn't.
- `src/rules/words.ts`: `fill(sentence, values)`. `{name}` takes a value, `{s:name}` adds an s unless it is 1 (as card text did). Its types read the slots from the sentence's literal type, so a slot the caller leaves unfilled is a type error; at run time it throws rather than show `{paid}`. Values a sentence doesn't use may come along, so you can drop a slot without touching code. Also `joinAnd`, `joinOr`, `joinCommas` and `aCard`, in the text file's words.
- Every screen file, `describe.ts`, `screenText.ts`, `flow.ts`, `cardPanel.ts` and `projection.ts` now picks a sentence and fills it; `cardText` fills card text through `fill` too.
- The rules' reasons for refusing a commit, which reached the screen as "Can't: not enough energy.", are codes now (`CommitError` in types.ts), worded in `TEXT.rejects`. `redrawBlock`'s reasons stay prose: only tests read them.
- Small things beyond the move, each reading the same today: "needs Medium" and "needs Close" on the static take their band from `TUNING.reveal` instead of naming it; the browser tab's title is set from `TEXT.game` at boot (index.html keeps its own for the first paint).
- The one wording change (its own commit, 7f2a7fb): weapon details say "Lands at once." / "Lands next turn." / "Lands in 2 turns." and "Lands in 2 turns from Long, next turn from Medium and at once from Close.", from the same phrases and joiner as the help panel's "Kinetic shots land in 2 turns from Long, …". They said "the turn it fires", "2 turns after it fires" and "2 turns later from Long, …, at once from Close". `landsIn` and `landsFromEach` live in describe.ts now, and a test holds the two to the same words.
- Tests: those that pinned wording fill the sentence they expect from `TEXT` (screenText, events, details, flow); the card-text tests give cards texts of their own. New `tests/text.test.ts`: every slot is `{name}` or `{s:name}`, `fill` refuses an unfilled slot (with `@ts-expect-error` lines that the typecheck holds), and the last test runs `tsc` over the project (0.4 s on TypeScript 7), so a slot no caller fills fails `npm test`.
- CLAUDE.md: new rule 2 beside rule 1; 2–9 became 3–10. Layout notes name text.ts, words.ts, the refusal codes and text.test.ts.

**How to see it:** `npm run dev` in this worktree (port 5186). Everything should read as before except the "Lands …" line on weapon details. Then edit a sentence in `src/data/text.ts` while it runs: Vite reloads it. Add `{bogus}` to a sentence and `npm test` fails, naming the caller. Press H in a fight for the overlay's "H or Esc closes", the one string the shots don't cover.

**Evidence**
- Shots: 51 PNGs from 25 commands, taken before any change and after each step. A second run of the same commands was byte-identical, so the comparison is exact. After the move (7405eb6), all 51 were byte-identical to the baseline. After the landing wording, 46 still are. The 5 that differ are the title (its stash Railgun's details, both palettes and both sample seeds) and the loot screens (its laser and lance panels); I looked at each, and only the "Lands …" line changed. The commands (each `npm run shots -- …` with `--out shots/<dir>`):
  `--seed 7 --turns 1,2,3,end` · `--seed 3 --keys 1,2 --turns 1,2,3,4,end` · `--seed 11 --keys 1,2,3 --turns 1,2,3,end` · `--seed 4 --keys d --turns 1,2,end` · `--seed 5 --keys e,b --turns 1,2,3` · `--seed 6 --keys i --turns 1,2` · `--seed 8 --keys r --turns 1,2` · `--seed 9 --keys ArrowRight --turns 1,2,3` · `--seed 2 --keys q,1 --turns 1,2,3,end` · `--watch --seed 7 --turns 1,3,5,end` · `--watch --seed 12 --turns 2,4,end` · `--screen S` and `--screen S --query seed=5` for S in title, first, loot, jump, extract, destroyed · `--seed 7 --keys 1 --turns 1,2,end --query palette=greybox` · `--screen title --query palette=greybox`.
- Rewording breaks no test: with every letter of every sentence's case swapped (346 lines of text.ts, slots kept) and `npm run wiki` run, all tests passed. Without the wiki step only the wiki test fails, as after a tuning change: card text carries the Tackle pin sentence, so CLAUDE.md rule 2 says to run it.
- A slot no caller fills fails the tests: adding `{haul}` to the kill outcome failed text.test.ts's typecheck, naming `src/client/screenText.ts(204,41)`, and four tests that show the sentence threw.
- `npm run typecheck`, `npm test` (174 tests) and `npm run build` pass. WIKI.md regenerates unchanged.

**The critic** (qwen3.5:9b, 7 findings), all rejected:
- [high] `BLOCK_REASONS` misses `DisengageBlock` values such as `none`: rejected; `DisengageBlock` is exactly range, hull and scrambled, and `Record<DisengageBlock, CommitError>` makes a missing key a type error.
- [high] and [medium] the codes `validateCommit` returns aren't keys of `TEXT.rejects`, which holds "You cannot disengage this close.": rejected; `TEXT.rejects` is keyed by exactly the `CommitError` codes (that sentence is `TEXT.fight.refused`, a different table), and `TEXT.rejects[ev.reason]` would not typecheck otherwise. No test showed a refused commit's log line, so I added one (ca777ef).
- [medium] `landsIn` is kept in two places: rejected; it is only in describe.ts, and screenText.ts imports it.
- [medium] TEXT doesn't follow tuning.ts, so tests break on a tuning change: rejected; numbers fill slots at run time, and "follows a change to the numbers" tunes them and passes.
- [low] slot typos pass unless the typecheck runs: rejected; the typecheck is a test in `npm test`.
- [low] `cardText` may not catch a slot at run time: rejected; a slot for a stat the card lacks throws, and a test holds it.

**For the rewrite**
- Some sentences name cards in their words, as they did before: "An Active Scan" and "A Jammer breaks it" (help), "(a Jammer breaks it)", "TRACTOR PULLS YOU IN" and the held Web/Tractor/Scrambler words (fight), "Point Defense stops missiles" and "Evasive Roll stops kinetic" (inspector key). A card renamed in tuning.ts leaves those to change here.
- Left in code, as not prose: the dev-only palette banner and "P dusk" in the log header, error messages, the "?" on a card's back and the "!" badge (icons), number formats (`amount`, a 0 cost), and the whitespace joiners (' · ' between held Tackles, three spaces between footer keys, two before a deck line's note).
- The tight layouts slice 11 listed still hold (the help panel first): longer sentences wrap, and nothing may go under 12px.

## For main
- **SPEC, Architecture rules:** add a fifth beside rule 3: every sentence the player reads lives in one text file, as plain text with named slots, and names and card text stay with their numbers in the data file.
- **CLAUDE.md rules renumbered** (2–9 became 3–10, the new rule 2 beside rule 1). The merged slice files cite old numbers: 08 (rule 6, now 7), 09 (rule 7, now 8), 10 (rules 4, 5, 6, now 5, 6, 7). I left those records alone; HANDOFF or a note may want them.
- **Slice 17 is building in parallel** and touches the HUD, the deck list and the shot marks. Whichever merges second rebases; its new words go in text.ts (rule 2). Its Scrambler `{pin}` change is in tuning.ts, which this slice didn't touch.
- **Editing text in the dev panel** (out of scope): not cheap enough to fold in. It needs a string-literal finder and rewriter beside `tuningSource.ts`, with escaping, and a searchable list of 377 strings. Vite already reloads text.ts on save, so editing the file is live. A slice if the owner wants it.
- **Sample screens' notes** (`sampleScreens.ts`, dev only) are written by hand ("Enemy destroyed: +339 haul, …") and differ from what the game says (`outcomeText`). They were left so the `?screen=` pictures stayed the same; generating them from the real functions would keep them true after the rewrite.
- **A guard against new literals:** nothing stops a later change from passing a sentence straight to `label()` or `button()`; my sweep was by hand. A lint-style test over src/client could catch it, if one turns out not to be noisy.
