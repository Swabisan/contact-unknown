# Slices in Contact: Unknown

The slice protocol (what a slice is, its template, and how one starts, is built, handed back, approved and merged) is general, and lives in the mine repo: `~/dev/mine/plugins/mine/SLICES.md`. Read it before writing, building or merging a slice. This file holds what is specific to this repo, and the worktree hook, whose source is here.

The settings are in [mine.json](../mine.json). The commands are `npm run slice:list`, `npm run slice:start -- NN` and `npm run slice:merge -- NN`, which run `~/dev/mine/scripts/slice.mjs`. "The owner" in this repo's documents is the protocol's "the developer".

## This project

- The shared documents a builder doesn't edit are SPEC.md and HANDOFF.md. A builder may edit CLAUDE.md to keep it true for the code it changes.
- CLAUDE.md's rules hold in a worktree too. Rule 11 in particular: notes on decisions and the owner's choices go in the slice file's Hand-back, not in code comments.
- The owner approves a slice after playing its branch on its port.
- `npm run dev` takes its port from its folder (vite.config.ts): Vite's default, 5173, in the main checkout, and 5173 + NN in `.worktrees/NN-slug`, where it fails rather than take another port. The owner runs it in a terminal in the worktree.
- Checks: `npm run typecheck` and `npm test` (slice:merge runs both), and `npm run build` at hand-back.
- The owner reviews every sentence the player reads (CLAUDE.md rule 2): a builder drafts each new sentence in the owner's voice in src/data/text.ts, and lists the new and reworded ones in Hand-back (old and new) so the owner can review them.
- WIKI.md is generated from tuning.ts. When a merge conflicts in it, don't resolve it by hand: settle tuning.ts first, then run `npm run wiki` in the merge folder and continue.
- tuning.ts is the file most slices touch (CLAUDE.md rule 1); its conflicts are usually one number each.
- `.worktrees/` is in .gitignore, and vite.config.ts keeps the dev server's file watcher and Vitest out of it.
- Empty dotfiles in a checkout's root (.bashrc, .vscode and so on) are sandbox placeholders: never stage them. slice:merge and the worktree hook remove a worktree that holds only those.
- Shared tooling owned by main: screenshots of the running game, `npm run shots -- --seed 7 --turns 1,3,end` (`--watch` for AI vs AI). It starts its own dev server on the checkout's port and a headless Firefox in the one command, so it works in the sandbox, and it stops both. The PNGs go to `shots/`, which git ignores. Claude Code's Read tool shows them. The same command gives the same pictures. [scripts/README.md](../scripts/README.md), Screenshots, has the options.
- The worktree hook's installed copy, `~/.local/bin/slice-worktrees`, and its registration in `~/.claude/settings.json` (command `/home/swabisan/.local/bin/slice-worktrees`) are mirrored in `~/dev/machine/home/`, which `bootstrap.sh` copies into place. Update the mirror whenever you install a new version.

## HANDOFF.md

Untracked (`.git/info/exclude`) and main-only; builders never see it. It is the coordinator's scratchpad, for to-dos and topics that run across sessions, and the owner's page for "where do things stand". It opens with that: slices building, slices waiting for the owner's playtest, drafts, then to-dos. Update it when a slice starts, hands back or merges. The slice files are the record; HANDOFF is a view of them for a person.

## The worktree hook

`scripts/slice-worktrees.py`, a Claude Code hook, makes and removes worktrees for sandboxed sessions in every repo that uses slices. The protocol says what it does and what it reports. This section says what it may do, and how to install it.

**What it may do.** It runs unsandboxed on a session's say-so, so it trusts nothing a session can write beyond a slice number and a filename:

- Names come only from filenames matching `^\d{2}-[a-z0-9-]+\.md$` in `git ls-tree HEAD slices/`, never from a slice's header.
- It refuses when `.worktrees`, or the folder it would make or remove, is a symlink or resolves outside the repo.
- It changes things only with `git worktree add`, `git worktree remove` and `git branch -d`: never `-D`, npm, or any code from the repo.
- It removes a merged slice's worktree only when the branch is merged into HEAD and nothing would be lost: the files match the branch, and nothing untracked is there but the sandbox's empty placeholders. Ignored files (`node_modules`, `dist`) go with it, as with git's own check. The hook makes that check itself, from the main repository, because git's own check runs git with the worktree's git files, which its builder can write. Only then does it pass `--force`, which by then can drop nothing but placeholders. Otherwise it leaves the worktree, and the branch, for the owner.
- git runs as `/usr/bin/git` (the `GIT` line at the top of the hook, for a machine that keeps it elsewhere) in a fixed environment, with no system or global config, `core.hooksPath=/dev/null` and `core.fsmonitor=false`. It runs only when the repo's own `.git/config` holds plain settings (`SAFE_CONFIG` in the hook), since a key such as `core.fsmonitor`, a filter or an include could make git run a program.

**Installing it.** What runs is an installed copy, out of every session's reach, so no session can change the code that runs outside the sandbox; installing a new version is the owner's review step. It needs only the system Python and git.

1. Run its tests: `npm run slice:test` (throwaway repos, standard library only).
2. Install it: `install -m 755 scripts/slice-worktrees.py ~/.local/bin/slice-worktrees`.
3. Register it, once, in `~/.claude/settings.json`; sessions started afterwards pick it up:

   ```json
   {"hooks": {"PostToolUse": [{"matcher": "Bash", "hooks": [{"type": "command", "command": "$HOME/.local/bin/slice-worktrees", "timeout": 60}]}]}}
   ```

   Add `--open` to the command to have it also open each new worktree in a VS Code window (`code --new-window`). Tried on 2026-12-16 on Linux: the hook's own `open_window`, run with the exact environment Claude Code's VS Code extension gives its hooks, opened the window in the running VS Code in about a second. Not tried from Claude Code in a plain terminal. When it fails, the hook's note says so and names the folder anyway.

Without the hook, a sandboxed `slice:start` or `slice:merge` says what it left undone, and the same command in a terminal finishes it.
