# Slices: building in worktrees

A **slice** is one piece of work written down before it is built: the step from "I want X" to "code a solution for X". Each slice is built by its own Claude Code session in its own git worktree, and comes back to main only when the owner has played it and said yes.

Set up 2026-12-16 for the Contact: Unknown jam. After the jam the owner means to export this protocol for general-purpose development, so it is written to carry over: what is specific to this repo sits in [This project](#this-project) at the end and in the `PROJECT` block at the top of `scripts/slice.mjs`. Keep it that way when changing either.

## Roles

- **Main checkout** (the repo folder, on `main`): the docs home, and the only place branches come together. Investigate, design and architect sessions run here. They edit SPEC.md, CLAUDE.md, HANDOFF.md and slice files, and they write and start slices. No game code is built on main.
- **Builder:** a session the owner opens in `.worktrees/NN-slug/`, on branch `slice/NN-slug`. It builds one slice, starting cold from its slice file.
- **Coordinator:** not a separate session. Whichever session is open on main starts and merges slices; `npm run slice:*` does the mechanical steps the same way every time.

## Writing a slice

A slice can come up at any point in a session on main: the owner asks for something, or Claude's own reasoning turns one up (an investigate verdict, a design decision, a gap found while doing something else).

1. Take the next free number (`npm run slice:list`) and write `slices/NN-slug.md` from the template below. The slug is a few lowercase words joined by hyphens.
2. If the owner asked for it, start it. If Claude found it, leave it a draft and offer to start it in one line: the owner reads it first.

A slice holds what a builder needs to start cold, and no more. It points to SPEC's sections instead of repeating them.

```markdown
---
status: draft
---
# <What the owner can do or see once it's built>

**From:** <the owner's request, an investigate verdict or a design session, with the date>

## Goal
<The owner's "I want X", in their words, and why it matters.>

## Done when
- <A check someone can observe: on screen, in the sim's output, in a test.>

## Out of scope
- <What a builder might be tempted to do, and shouldn't.>

## Pointers
- <SPEC sections, files likely involved, decisions already made, known pitfalls.>

## Hand-back
<Builder: what changed, how to see it (port, seed, what to look at), the evidence, the critic's findings.>

## For main
<Builder: SPEC changes you want, follow-up slices, anything you noticed outside this slice.>
```

## Starting a slice

`npm run slice:start -- NN`, from the main checkout on main. It:

- refuses unless the slice is a draft;
- sets its status to `building` with its branch, worktree and port, and commits that file alone on main;
- creates branch `slice/NN-slug` in the worktree `.worktrees/NN-slug/`;
- installs dependencies there (`--no-install` skips it);
- prints the folder to open and the dev-server command.

The owner then opens a Claude Code session in that folder. Opening it is the go-ahead to build.

## Building

Rules for the builder:

- Work only in your worktree. Never edit the main checkout or another worktree.
- Build what your slice says. Anything else you notice goes under **For main**.
- You may edit CLAUDE.md to keep it true for the code you change. Don't edit SPEC.md: write the change you want under **For main**, and a main session applies it. Don't write new slices either; propose them under **For main**.
- CLAUDE.md's rules hold here too.
- Run the dev server on your slice's port (in its header), so builders and main never collide.
- Don't build your own screenshot or browser tooling. Tooling is main's, so no builder has to rediscover it. If what you need isn't there yet, leave the dev server running and say what to look at.

## Handing back

When the Done-when holds:

1. Rebase onto the latest main in your worktree (`git rebase main`) and sort out any conflicts there. Other slices will have merged meanwhile; that is expected, and the worktree is where conflicts are safe.
2. Typecheck, tests and the build pass.
3. Show it working: run the game on your port, observe the Done-when, and record the evidence (what you saw, sim output, screenshots once the shared tool exists).
4. Different-family critic: decided, not wired yet (deferred by the owner, 2026-12-16). Skip it and say so.
5. Fill in **Hand-back** and **For main**, set the slice's status to `review`, and commit.
6. Leave the dev server running on your port and tell the owner it's ready to play.

## The gate

The owner's explicit approval, after playing the branch on its port, is the only gate. The builder's evidence and the critic support it; they don't replace it. No session merges a slice until the owner says so in their own words.

## Merging

After the owner approves: `npm run slice:merge -- NN`, from the main checkout. It:

- refuses unless the branch is handed back (`review` in its slice file), its worktree has no uncommitted changes, and it sits on top of main. If main has moved, it says to rebase in the worktree first; if that rebase changed what the owner played, tell them before merging;
- runs the checks in the worktree;
- fast-forwards main to the branch, so main never holds a conflict;
- marks the slice `merged` on main, and removes the worktree and the branch.

Then a main session applies **For main**: SPEC changes as their own commit, follow-ups as new slices or HANDOFF notes. Pushing stays with the owner.

To drop a slice (the owner's call): `git worktree remove --force .worktrees/NN-slug`, `git branch -D slice/NN-slug`, and set its status to `dropped` on main.

## Running in parallel

Any number of slices may build at once. They will conflict, mostly in the files every change touches. That's what the worktrees are for: each conflict is sorted out in a worktree at rebase time, by the builder that knows its change, never on main.

## Statuses

`draft` → `building` (slice:start) → `review` (the builder, on its branch) → `merged` (slice:merge), or `dropped`. `npm run slice:list` reads a building slice's status from its branch, so it shows `review` as soon as the builder commits it.

## HANDOFF.md

Untracked (`.git/info/exclude`) and main-only; builders never see it. It is the coordinator's scratchpad, for to-dos and topics that run across sessions, and the owner's page for "where do things stand". It opens with that: slices building, slices waiting for the owner's playtest, drafts, then to-dos. Update it when a slice starts, hands back or merges. The slice files are the record; HANDOFF is a view of them for a person.

## This project

- Main's dev server keeps Vite's default port, 5173. Slice NN runs on 5173 + NN: `npm run dev -- --port <port> --strictPort`.
- Checks: `npm run typecheck` and `npm test` (slice:merge runs both), and `npm run build` at hand-back.
- WIKI.md is generated from tuning.ts. When a rebase conflicts in it, don't merge it by hand: take either side, run `npm run wiki`, and commit the result.
- tuning.ts is the file most slices touch (CLAUDE.md rule 1); its conflicts are usually one number each.
- `.worktrees/` is in .gitignore, and vite.config.ts keeps the dev server's file watcher and Vitest out of it.
- Empty dotfiles in a checkout's root (.bashrc, .vscode and so on) are sandbox placeholders: never stage them. slice:merge removes a worktree that holds only those.
- Shared tooling owned by main: screenshots of the running game (not built yet: slice 01).
