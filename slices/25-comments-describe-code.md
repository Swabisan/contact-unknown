---
status: building
branch: slice/25-comments-describe-code
worktree: .worktrees/25-comments-describe-code
port: 5198
started: 2026-12-20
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
