---
status: building
branch: slice/13-text-in-one-place
worktree: .worktrees/13-text-in-one-place
port: 5186
started: 2026-12-17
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
<Builder: what changed, how to see it (port, seed, what to look at), the evidence, the critic's findings.>

## For main
<Builder: SPEC changes you want, follow-up slices, anything you noticed outside this slice.>
