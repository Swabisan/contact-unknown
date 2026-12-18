# Slices: building in worktrees

A **slice** is one piece of work written down before it is built: the step from "I want X" to "code a solution for X". Each slice is built by its own Claude Code session in its own git worktree, and comes back to main only when the owner has played it and said yes.

Slices are for two things: work that runs alongside other work, in a session of its own, and work queued for later. They are not a ticket system. Work done now, in the session the owner is talking to, goes straight on main as an ordinary commit, with no slice file, worktree or hand-back.

Set up 2026-12-16 for the Contact: Unknown jam. After the jam the owner means to export this protocol for general-purpose development, so it is written to carry over: what is specific to this repo sits in [This project](#this-project) at the end and in the `PROJECT` block at the top of `scripts/slice.mjs`. Keep it that way when changing either.

## Roles

- **Main checkout** (the repo folder, on `main`): the docs home, and the only place branches come together. Investigate, design and architect sessions run here. They edit SPEC.md, CLAUDE.md, HANDOFF.md and slice files, and they write and start slices. Work done now, in the session the owner is talking to, is built here too, as ordinary commits.
- **Builder:** a session the owner opens in `.worktrees/NN-slug/`, on branch `slice/NN-slug`. It builds one slice, starting cold from its slice file.
- **Coordinator:** not a separate session. Whichever session is open on main starts and merges slices; `npm run slice:*` does the mechanical steps the same way every time, and [the worktree hook](#the-worktree-hook) does the two its sandbox can't.

## Writing a slice

A slice can come up at any point in a session on main: the owner asks for something, or Claude's own reasoning turns one up (an investigate verdict, a design decision, a gap found while doing something else). Write one when the work should be built alongside other work, in its own session, or wait for later. Work the owner wants done now, in this session, needs no slice: do it on main.

1. Take the next free number (`npm run slice:list`) and write `slices/NN-slug.md` from the template below. The slug is a few lowercase words joined by hyphens.
2. If the owner asked for it, start it. If Claude found it, leave it a draft and offer to start it in one line: the owner reads it first.

A slice holds what a builder needs to start cold, and no more. It points to SPEC's sections instead of repeating them. A draft queued for later can be a few lines, a Goal and a Done-when; fill in the rest when it starts.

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
- creates branch `slice/NN-slug` in the worktree `.worktrees/NN-slug/`, and installs dependencies there (`--no-install` skips it). In a sandboxed session it can't write the git folder's `worktrees/`, so it checks that first and leaves the worktree to [the worktree hook](#the-worktree-hook), which makes it as the command ends; nothing is installed, so the builder installs first;
- prints the folder to open and its port.

Run again in a terminal, it finishes a start that stopped halfway: a slice committed as `building` whose worktree is missing.

The owner then opens a Claude Code session in that folder, at its root: under the sandbox, `git commit` works from a worktree's root but fails with an `index.lock` error from a subfolder. Opening the session is the go-ahead to build.

## Building

Rules for the builder:

- Your first step is installing dependencies in your worktree (`npm ci` here): a start in the sandbox can't install into a worktree that doesn't exist yet.
- Work only in your worktree. Never edit the main checkout or another worktree.
- Build what your slice says. Anything else you notice goes under **For main**.
- You may edit CLAUDE.md to keep it true for the code you change. Don't edit SPEC.md: write the change you want under **For main**, and a main session applies it. Don't write new slices either; propose them under **For main**.
- CLAUDE.md's rules hold here too.
- `npm run dev` in your worktree serves on your slice's port (in its header) with no flags, so builders and main never collide. Under the sandbox each command has its own network: a server you start is reachable only within that same command, never from the owner's browser.
- Don't build your own screenshot or browser tooling. Tooling is main's, so no builder has to rediscover it. For screenshots, use the shared tool ([This project](#this-project)). If it doesn't do what you need, say so under **For main**, and say what the owner should look at instead.

## Handing back

When the Done-when holds:

1. Typecheck, tests and the build pass. Don't rebase onto main, even if it has moved: bringing slices together is main's job, at merge time.
2. Show it working: observe the Done-when and record the evidence: tests, sim output, screenshots from the shared tool ([This project](#this-project)). Look at the screenshots yourself. In **Hand-back**, give the command that took them, so the owner can take the same ones.
3. Run the different-family critic on your diff, as two separate commands, each the whole of its Bash call:
   - `git diff main...HEAD --output=.critic.diff`
   - the critic command in [This project](#this-project), exactly as written.

   The second runs outside the sandbox, through an exemption in the owner's settings that matches that one command line and nothing else. Never add a pipe, `&&`, `;`, `cd` or redirect to it: the exemption would no longer match, and must not. In **Hand-back**, list every finding as fixed (with the commit) or rejected (with the reason). If the critic can't reach the model, say so and go on; don't work around it.
4. Fill in **Hand-back** and **For main**, set the slice's status to `review`, and commit.
5. Tell the owner it's ready to play, with the command to run in a terminal in your worktree (`npm run dev`, which serves on the slice's port) and what to look at. Don't leave a server running for them; they can't reach it.

## The gate

The owner's explicit approval, after playing the branch on its port, is the only gate. The builder's evidence and the critic's findings support it; they don't replace it. No session merges a slice until the owner says so in their own words.

## Merging

After the owner approves: `npm run slice:merge -- NN`, from the main checkout. It:

- refuses unless the branch is handed back (`review` in its slice file) and its worktree has no uncommitted changes;
- if main hasn't moved since the branch began, runs the checks in the worktree and fast-forwards main to the branch;
- if main has moved, combines the two off to the side, in `.worktrees/merge-NN-slug/`, with its own index, and never in main's files, which every session on main shares. When they combine cleanly, it runs the checks there on the exact result, then brings it onto main as a merge commit. No builder is asked to rebase;
- marks the slice `merged` on main, and removes the worktree and the branch: itself in a terminal, through [the worktree hook](#the-worktree-hook) in a sandboxed session.

**Conflicts are main's to resolve.** When combining conflicts, slice:merge stops with nothing on main changed. It leaves the combined files, conflict markers and all, in `.worktrees/merge-NN-slug/`, and lists the conflicted files. The session on main resolves them there: it has the slice's Hand-back, main's history, and dependencies installed in that folder to run scripts. Then `npm run slice:merge -- NN --continue` checks the result and merges it; `--abort` drops it. Only when a conflict can't be settled without knowing what one of the slices meant does the session ask the owner, never the builder. The owner played the branch, not the combined result: when a resolution changes game code, tell them what changed before they push. `npm run slice:list` shows a merge waiting on conflicts.

Run again in a terminal, it finishes a merge that stopped halfway: a slice `merged` on main whose worktree or branch is still there.

Then a main session applies **For main**: SPEC changes as their own commit, follow-ups as new slices or HANDOFF notes. Pushing stays with the owner.

To drop a slice (the owner's call): `git worktree remove --force .worktrees/NN-slug`, `git branch -D slice/NN-slug`, and set its status to `dropped` on main.

## The worktree hook

A sandboxed session can't make or remove a worktree: Claude Code's sandbox mounts the git folder's `worktrees/` read-only, so `git worktree add` and `git worktree remove` fail there. Hooks run outside the sandbox, so `scripts/slice-worktrees.py`, a Claude Code hook, does those two steps for it.

**What it does.** After a Bash call that runs `slice:start` or `slice:merge` (or `scripts/slice.mjs start|merge`) in a repo's main checkout that has `slices/`, it brings every slice in line with its status as committed on HEAD:

- a `building` slice gets its worktree, `.worktrees/NN-slug`, on branch `slice/NN-slug` (new from HEAD, unless the branch exists);
- a `merged` slice loses its worktree and its branch.

Any other status, `dropped` included, is left to the owner. Claude gets a note beside the call's result saying what the hook did. On every other Bash call, in builder sessions (linked worktrees) and in repos without `slices/`, it exits at once and says nothing.

**What it may do.** It runs unsandboxed on a session's say-so, so it trusts nothing a session can write beyond a slice number and a filename:

- Names come only from filenames matching `^\d{2}-[a-z0-9-]+\.md$` in `git ls-tree HEAD slices/`, never from a slice's header.
- It refuses when `.worktrees`, or the folder it would make or remove, is a symlink or resolves outside the repo.
- It changes things only with `git worktree add`, `git worktree remove` and `git branch -d`: never `-D`, npm, or any code from the repo.
- It removes a merged slice's worktree only when the branch is merged into HEAD and nothing would be lost: the files match the branch, and nothing untracked is there but the sandbox's empty placeholders. Ignored files (`node_modules`, `dist`) go with it, as with git's own check. The hook makes that check itself, from the main repository, because git's own check runs git with the worktree's git files, which its builder can write. Only then does it pass `--force`, which by then can drop nothing but placeholders. Otherwise it leaves the worktree, and the branch, for the owner.
- git runs as `/usr/bin/git` (the `GIT` line at the top of the hook, for a machine that keeps it elsewhere) in a fixed environment, with no system or global config, `core.hooksPath=/dev/null` and `core.fsmonitor=false`. It runs only when the repo's own `.git/config` holds plain settings (`SAFE_CONFIG` in the hook), since a key such as `core.fsmonitor`, a filter or an include could make git run a program.

**What it reports.** It appends each action and refusal to `~/.local/state/slice-worktrees.log`, with the time, repo, slice, git command and result. A refusal or failure also reaches Claude (exit 2, stderr) and leaves things as they were. Running the same slice command again in a terminal finishes the job.

**Installing it.** What runs is an installed copy, out of every session's reach, so no session can change the code that runs outside the sandbox; installing a new version is the owner's review step. It needs only the system Python and git.

1. Run its tests: `npm run slice:test` (throwaway repos, standard library only).
2. Install it: `install -m 755 scripts/slice-worktrees.py ~/.local/bin/slice-worktrees`.
3. Register it, once, in `~/.claude/settings.json`; sessions started afterwards pick it up:

   ```json
   {"hooks": {"PostToolUse": [{"matcher": "Bash", "hooks": [{"type": "command", "command": "$HOME/.local/bin/slice-worktrees", "timeout": 60}]}]}}
   ```

   Add `--open` to the command to have it also open each new worktree in a VS Code window (`code --new-window`). Tried on 2026-12-16 on Linux: the hook's own `open_window`, run with the exact environment Claude Code's VS Code extension gives its hooks, opened the window in the running VS Code in about a second. Not tried from Claude Code in a plain terminal. When it fails, the hook's note says so and names the folder anyway.

Without the hook, a sandboxed `slice:start` or `slice:merge` says what it left undone, and the same command in a terminal finishes it.

## Running in parallel

Any number of slices may build at once, alongside work done straight on main. They will conflict, mostly in the files every change touches. Each builder works on its own branch and never rebases; slice:merge brings each one together with main as it merges, and the session on main resolves any conflict ([Merging](#merging)). The owner never carries rebase requests between sessions.

## Statuses

`draft` → `building` (slice:start) → `review` (the builder, on its branch) → `merged` (slice:merge), or `dropped`. A draft whose work moved into another slice is `folded into NN`: the owner's call, like dropped, and its file stays as the record. `npm run slice:list` reads a building slice's status from its branch, so it shows `review` as soon as the builder commits it.

## HANDOFF.md

Untracked (`.git/info/exclude`) and main-only; builders never see it. It is the coordinator's scratchpad, for to-dos and topics that run across sessions, and the owner's page for "where do things stand". It opens with that: slices building, slices waiting for the owner's playtest, drafts, then to-dos. Update it when a slice starts, hands back or merges. The slice files are the record; HANDOFF is a view of them for a person.

## This project

- `npm run dev` takes its port from its folder (vite.config.ts): Vite's default, 5173, in the main checkout, and 5173 + NN in `.worktrees/NN-slug`, where it fails rather than take another port. The owner runs it in a terminal in the worktree.
- The critic command: `python3 /home/swabisan/dev/notes/critic-test/critic.py .critic.diff --kind diff`. It sends the diff to a local Ollama model and prints its findings; `.critic.diff` is in .gitignore. The owner's `~/.claude/settings.json` lists this exact line under `sandbox.excludedCommands`, since a sandboxed command can't reach Ollama on 127.0.0.1:11434. Until that entry exists, the critic step fails to connect.
- Checks: `npm run typecheck` and `npm test` (slice:merge runs both), and `npm run build` at hand-back.
- The owner writes every sentence the player reads (CLAUDE.md rule 2): a builder puts a `'[write: …]'` placeholder in src/data/text.ts for each new sentence, and lists them in Hand-back so the owner can write them.
- WIKI.md is generated from tuning.ts. When a merge conflicts in it, don't resolve it by hand: settle tuning.ts first, then run `npm run wiki` in the merge folder and continue.
- tuning.ts is the file most slices touch (CLAUDE.md rule 1); its conflicts are usually one number each.
- `.worktrees/` is in .gitignore, and vite.config.ts keeps the dev server's file watcher and Vitest out of it.
- Empty dotfiles in a checkout's root (.bashrc, .vscode and so on) are sandbox placeholders: never stage them. slice:merge and the worktree hook remove a worktree that holds only those.
- Shared tooling owned by main: screenshots of the running game, `npm run shots -- --seed 7 --turns 1,3,end` (`--watch` for AI vs AI). It starts its own dev server on the checkout's port and a headless Firefox in the one command, so it works in the sandbox, and it stops both. The PNGs go to `shots/`, which git ignores. Claude Code's Read tool shows them. The same command gives the same pictures. [scripts/README.md](../scripts/README.md), Screenshots, has the options.
- The worktree hook's installed copy, `~/.local/bin/slice-worktrees`, and its registration in `~/.claude/settings.json` (command `/home/swabisan/.local/bin/slice-worktrees`) are mirrored in `~/dev/machine/home/`, which `bootstrap.sh` copies into place. Update the mirror whenever you install a new version.
