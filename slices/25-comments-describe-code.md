---
status: merged
branch: slice/25-comments-describe-code
worktree: .worktrees/25-comments-describe-code
port: 5198
started: 2026-12-20
merged: 2026-12-20
---
# Every comment in the code reads cleanly to a developer who has none of our context

**From:** the owner, 2026-12-20, on a comment in src/data/text.ts ("Entries marked [write: …] are the owner's to write"): "these are your context notes for my preferences, imagine another dev trying to make sense of it, the code should speak for itself, it should be simple, readable and elegant, this is busy, vibecoded, we fix it by having structured prompts context and handoff, you have a place for notes." CLAUDE.md rule 11 now says so; this slice brings the existing code up to it.

## Goal
The repo is public. A stranger reading any file should find comments that say what the code does, and why where the code can't say it, in a line or two. The notes on how the game came to be, such as who decided, on which date, in which slice, and what the owner prefers, already live in git history, the slice files, SPEC and CLAUDE.md. They don't belong in code.

The bar is elegance, not only deletion. The owner, on the artistic code movement: "even though source code is becoming more akin to machine code those concepts still hold weight." Where a comment can be one clear line instead of four, make it one. Where a well-named function says it already, let the comment go.

## Done when
- **Every comment in src/, tests/ and scripts/ follows rule 11:**
  - No provenance: no "(the owner, 2026-12-19)", "(slice 14)", "decided 2026-12-15", "first guesses from…". About 60 such lines today: `grep -rnE -i "the owner|owner's|slice [0-9]+|2026-12-[0-9]+" src tests scripts`. In projection.ts, "the owner's color" means the card's owner, and stays.
  - No notes on how the owner works or what they prefer.
  - No chains of SPEC references ("(SPEC, Screen, Projected numbers)"). Keep a pointer only where a reader truly needs the design document to follow the code.
  - Doc comments say what the code does, in a line or two. A comment that only repeats the code goes.
  - Keep comments that explain something the code can't, such as a non-obvious why ("draws before discarding, so the old hand can't come straight back").
- **Comments only: no code changes.** Show it: the client bundle from `npm run build` is byte-identical before and after, since the build strips comments. For the server build and the scripts, show a comment-stripped comparison, or another check that only comments changed. Say in Hand-back how you checked.
- **tuning.ts:** WIKI.md prints the captain numbers' comments, and the dev panel reads the file, so keep each number's `key: literal, // comment` shape. Run `npm run wiki`, and commit WIKI.md if it changed.
- **text.ts:** its comments follow the rule. Its sentences, the strings themselves, don't change.
- One commit per area (rules, AI, client, server, data, tests, scripts), so the owner can review a piece at a time. Typecheck, tests and `npm run build` pass at each.
- **For the owner to review:** Hand-back lists a few before-and-after examples from the biggest files (EncounterScene.ts, tuning.ts, encounter.ts) and a count of comment lines before and after.

## Out of scope
- Any code change: renames, refactors, moving code. Note what you'd change under For main.
- CLAUDE.md, SPEC.md, the slice files and README.md. Those are the notes, where provenance belongs.
- The player's words in text.ts and tuning.ts (card text, names, blurbs).

## Pointers
- CLAUDE.md rule 11. CLAUDE.md's file list describes each module at length, so code comments can stay short.
- The biggest files: src/client/EncounterScene.ts, src/data/tuning.ts, src/rules/encounter.ts (its `resolveTurn` doc comment is the order of operations, worth keeping in a cleaner form), src/client/fx.ts, src/client/cheatSheet.ts, src/client/projection.ts.
- 132 files in src/, tests/ and scripts/.

## Hand-back
Comments only, in seven commits, one per area: rules, AI, client, server, data (with src/dev and vite-env.d.ts), tests, scripts. Typecheck and the 352 tests pass at each; the build passes at the end, and since every commit changes comments alone, it builds the same code at each.

**What changed.** Every SPEC, slice, date and "the owner" note is out of the code comments: 70 such lines in .ts and .mjs files before, 0 now, and 58 SPEC pointers before, 0 in comments now (the three left are strings the scripts print; see For main). Long doc comments are cut to what the code does and, where it can't say so itself, why. Module headers that repeated CLAUDE.md's file list, or described a screen's layout in prose, are two or three lines now. Comments that explain something the code can't stay, tightened: `resolveTurn`'s order of operations, the draw-before-discard Redraw, why the forecast seats the enemy at a stand-in hull, the shots tool's seeded clock, the server's environment variables.

Two comments were wrong, and now match the code: view.ts's header and the text.ts `reveals` example both had the enemy's hull showing at Close. It shows at Medium. One label in tuning.ts, "The screens around the fights", had ended up above `jump` when `jump` was added; it is back above `screens`.

Left as they were: the `CaptainDef` comments, which WIKI.md prints (so WIKI.md is unchanged); the per-number comments in tuning.ts; the room notes in text.ts ("about 32 characters a line"), which the person writing the words needs; the `@ts-expect-error` and `@vite-ignore` directives; and "the owner" in slice.mjs and slice-worktrees.py, where it names a role in the slice protocol.

**Comment lines**, counted from the parsed comments of every .ts and .mjs file:

| area | before | after |
|---|---|---|
| src/rules | 627 | 426 |
| src/ai | 131 | 98 |
| src/client | 1981 | 1373 |
| src/server | 182 | 106 |
| src/data, src/dev, vite-env | 561 | 499 |
| tests | 330 | 290 |
| scripts | 454 | 427 |
| **all** | **4266** | **3219** |

**Before and after.**

encounter.ts, `dodgesByMove`:
```
- * Kinetic shots a ship's own commit would dodge by moving (TUNING.moveDodge): when its Thrust and
- * maneuver cards together would move it from `from`, the range the turn started at. A move that can't
- * go anywhere dodges nothing: Thrust in at Close or out at Long, or moves that cancel each other. A
- * Tractor pull is not a move. Any Tackle holding the ship (`tackle`) stops its moves from dodging,
- * unless one of its cards is a Jammer, which breaks the Tackle. The turn also needs the range to have
- * changed (shieldPhase): a move the enemy's cancels, or that Station Keep holds, dodges nothing. This
- * alone is what the commit promises if the enemy holds still, as the AI reads it.
+ * Kinetic shots a ship dodges by moving: its Thrust and maneuvers must take it somewhere from `from`,
+ * the range the turn started at, and no Tackle may hold it unless it plays a Jammer. A Tractor pull is
+ * not a move. shieldPhase also asks that the range really changed; this alone assumes the enemy holds still.
```

encounter.ts, the phase functions, which restated `resolveTurn`'s list:
```
-/**
- * 0. Disengage, before anything else: the ship pays its toll and leaves, and nothing
- * else this turn resolves. Every shot in flight is lost. Returns whether anyone left.
- */
+/** 0. Disengage. Returns whether anyone left. */
```

EncounterScene.ts, the header (14 lines):
```
+/**
+ * The fight screen: the cockpit viewport on top, your ship below, the log on the right. It draws only
+ * what your PlayerView holds, and animates from the driver's events, never by comparing views.
+ * It runs the fight, takes your input and draws each render; what lives between renders has its own
+ * module (enemyShip, shotsInFlight, cardTable, choreography, guidedFight). ?watch plays AI against AI.
+ */
```

EncounterScene.ts, `timeUp`:
```
-   * The round timer ran out on your open prompt: your ship commits what you had drafted (the owner,
-   * 2026-12-19), as COMMIT would. Against a player the server already took the last draft it was sent.
+  /** The round timer ran out on your open prompt: commits your draft as COMMIT would. A server already holds it. */
```

tuning.ts, `moveDodge`:
```
-   * Moving dodges kinetic shots (a prototype, slice 08): a ship whose own commit would move it from where
-   * the turn started (Thrust, Afterburner, Hard Reverse) dodges this many of the hardest kinetic shots
-   * landing on it that turn, after any Evasive Roll's. A move that can't go anywhere (in at Close, out at
-   * Long) dodges nothing, nor does one the enemy's move cancels or Station Keep holds: the range must
-   * change (2026-12-18). A Tractor pull is not a move. Moving never dodges missiles or energy shots. 0 turns the rule off.
-   * Tackle pins a ship (slice 15): while a Web, Tractor or Scrambler holds it, its moves dodge nothing,
-   * unless it plays a Jammer, which breaks the Tackle. Evasive Roll dodges as ever.
+   * Kinetic shots a ship dodges, after Evasive Roll's, when its own move changes the range. A Tractor pull
+   * is not a move, and Tackle on the ship stops it unless the ship plays a Jammer. 0 turns the rule off.
```

tuning.ts, `RunDef`:
```
- * A run (SPEC, Run, Goal and Progression; src/rules/run.ts): encounters strung together with one
- * build. Hull lost stays lost. The encounter number, won or disengaged, sets the tier the contact is
- * drawn from: new patterns at each tier's first encounter, not more hull. A kill pays more every encounter. First guesses from 2026-12-16 (slice 10), to tune on day 5.
+ * A run: encounters strung together with one build, hull lost for good. The encounter number sets the
+ * tier the contact comes from, which brings new patterns rather than more hull. A kill pays more each encounter.
```

**How I checked that only comments changed.** Three checks, all against the slice's base commit, 9e4b24c:
- The client bundle is byte-identical. The base, extracted with `git archive 9e4b24c` and built with this worktree's node_modules, gives the same sha256 for every file in dist/ (`index-tjDuwyAq.js` af8e55f2…, index.html, licenses.md, the theme) as this branch's `npm run build`.
- Every changed .ts and .mjs file (100 of them) parses to the same syntax tree as at the base, once positions are dropped. That covers the server, the tests and the scripts, which the client bundle doesn't. The parser is rolldown's, which Vite already installs. A string or a single token changed fails the check; I tried both on a scratch edit first. The script:
  ```js
  // node same-code.mjs <base>   (from the repo root)
  import { execFileSync } from 'node:child_process'
  import { readFileSync } from 'node:fs'
  import { createRequire } from 'node:module'
  const { parseSync } = await import(createRequire(process.cwd() + '/').resolve('rolldown/utils'))
  const base = process.argv[2]
  const files = execFileSync('git', ['diff', '--name-only', base, '--', 'src', 'tests', 'scripts']).toString().split('\n').filter((f) => /\.(ts|mjs|js)$/.test(f))
  const tree = (f, t) => JSON.stringify(parseSync(f, t).program, (k, v) => (['start', 'end', 'range', 'loc'].includes(k) ? undefined : v))
  const bad = files.filter((f) => tree(f, execFileSync('git', ['show', `${base}:${f}`]).toString()) !== tree(f, readFileSync(f, 'utf8')))
  console.log(`${files.length} files changed, ${bad.length} with code changes`, bad)
  ```
- The server bundle keeps its comments, so its bytes differ, but `dist-server/server.mjs` built from the base and from this branch parse to the same tree.

text.ts's sentences are strings, so the second check also shows none of them changed. WIKI.md is unchanged after `npm run wiki`.

**Nothing to play.** The bundle is the same bytes, so the game is too. Read the seven commits one at a time: `git log -p 9e4b24c..` in this worktree.

## For main
- **Strings that still carry notes.** These are code, so this slice left them:
  - tests/pvpFlow.test.ts:100 and :112: test names say "as today".
  - tests/run.test.ts: the test name says "rolls one at random as before".
  - scripts/wiki-page.ts:151: the glossary's intro in WIKI.md says "chosen by the owner".
  - scripts/economy-sim.ts:492: the report prints "Across a run (SPEC; not in the game code yet, modeled here)". That is stale now that the run loop is built.
- **scripts/README.md:49** says the economy sim "predates the game's run loop" and models its own. That's still true, but it means the economy sim and `npm run runs` model a run two ways. Worth deciding whether economy-sim should play `simulateRuns`.
- **Code I'd change, from the reading** (each its own change, none here):
  - EncounterScene.ts is 1,334 lines. Its round timer (`drawTimer`, `timeUp`, the round fields) and its band labels (`bandLabel`, `revealBands`) could move out to modules, as cardTable.ts and choreography.ts did.
  - `css` (a color number as '#rrggbb') is defined twice, in HyperspaceScene.ts and ShipScene.ts. It belongs in palette.ts beside `hex`.
  - FIGHT_SKY (fightLayout.ts) and SCREEN_SKY (ui.ts) repeat one star recipe: the 7% bright share, the radius and alpha ranges, seed 1977. One function taking the differences would do.
- **Tooling:** the syntax-tree check above would make any comments-only change provable in one command, as an npm script (`npm run same-code -- <base>`). That's main's call, as tooling is.
