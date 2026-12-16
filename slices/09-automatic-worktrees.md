---
status: merged
branch: slice/09-automatic-worktrees
worktree: .worktrees/09-automatic-worktrees
port: 5182
started: 2026-12-16
merged: 2026-12-16
---
# Starting and merging a slice needs no command from the owner

**From:** the owner, 2026-12-16, on being handed `npm run slice:start -- 02` to run by hand: "couldn't this be made deterministic and automatic?" Designed in the worktree-protocol session the same day.

## Goal
A session on main starts and merges slices from start to finish. The owner's part shrinks to what only they can do: open the builder's window, say go, play the branch and approve it.

Today that can't happen. In a session on the main checkout the sandbox mounts `.git/worktrees` read-only (the ART session's probe, 2026-12-16: `touch .git/worktrees/.probe` fails with "Read-only file system"). So `git worktree add` and `git worktree remove` fail there, and `slice:start` and `slice:merge` stop halfway: they commit the new status, then fail on the worktree. Claude Code's hooks run outside the sandbox (sandbox reference: "Programs configured in Claude Code can run with the same access you have on your computer, for example: … Command hooks"), so a hook can do the two git steps a session can't.

## Done when
- In any sandboxed session on main, `npm run slice:start -- NN` on a draft commits the slice as `building`. By the time the call's result reaches Claude, `.worktrees/NN-slug` exists on branch `slice/NN-slug`, and a note from the hook in Claude's context says so. No command is handed to the owner.
- After the owner approves, `npm run slice:merge -- NN` in such a session ends with main fast-forwarded and the slice marked `merged`, and the worktree and branch gone.
- `slice.mjs` checks whether it can write to the git folder's `worktrees/` before changing anything. In a terminal it does every step itself, as now. In the sandbox it does only the steps it can and says the hook does the rest. Running the same command again in a terminal finishes a start or merge that stopped halfway, which covers a machine without the hook.
- The hook acts only when the Bash call ran `slice:start` or `slice:merge` (or `scripts/slice.mjs start|merge`), in the main checkout of a repo that has `slices/`. Each time it fires, it brings every slice in line with its status as committed on main: a `building` slice gets its worktree, and a `merged` slice loses its worktree and branch. A `dropped` slice is left to the owner.
- The hook trusts nothing a session can write beyond a slice number and a filename:
  - names come only from filenames matching `^\d{2}-[a-z0-9-]+\.md$` in `git ls-tree HEAD slices/`, never from a slice's header;
  - it refuses if `.worktrees`, or the folder it would create or remove, is a symlink or resolves outside the repo root;
  - it runs only `git worktree add`, `git worktree remove` and `git branch -d`, never `-D`, `--force` on anything but empty placeholders, npm or any code from the repo;
  - git runs with `-c core.hooksPath=/dev/null` and a fixed environment.
- It exits fast and silently on every other Bash call, in builder sessions (linked worktrees) and in repos without `slices/`.
- Every action it takes, or refuses, is appended to `~/.local/state/slice-worktrees.log` with the time, repo, slice, command and result. Errors also reach Claude (exit 2, stderr).
- The hook's tests pass: temporary git repos covering create on `building`, nothing on `draft`, remove on `merged`, a merged branch kept when its worktree holds real untracked files, and refusals for a symlinked `.worktrees`, a bad filename and a slug that escapes the repo.
- `npm run dev` in `.worktrees/NN-slug` listens on 5173 + NN, with no flags and `strictPort`; in the main checkout it keeps 5173. The README, CLAUDE.md and `slice:start`'s message say "run `npm run dev` in the worktree".
- A builder's first step is `npm ci` in its worktree (README, Building; CLAUDE.md rule 7), since a sandboxed `slice:start` can't install into a worktree that doesn't exist yet.
- The README describes the hook, what it may and may not do, and how to install it, in a form that carries over after the jam.

## Out of scope
- Dropping a slice. It stays the owner's call, by hand.
- Running npm, tests or anything else from the hook.
- Starting the dev server automatically when a worktree window opens (a VS Code task). That's for the owner to decide later; see Pointers.
- Claude Code's built-in worktrees (`claude -w`, the chat panel's worktree banner). Considered and passed over on 2026-12-16: they branch from the remote's default branch unless `worktree.baseRef` is `"head"`, use their own layout (`.claude/worktrees/<name>`, branch `worktree-<name>`), and the docs describe no way to start one from the VS Code panel.

## Pointers
- **What the docs say about hooks** (code.claude.com/docs/en, hooks reference, read 2026-12-16; parts were read only through a summary):
  - A PostToolUse hook gets JSON on stdin with `cwd`, `tool_input.command` and `tool_response`. For a failed call, `tool_response` is the error text as a string. No exit code is documented.
  - `hookSpecificOutput.additionalContext` reaches Claude; stderr from an exit-0 hook never does, and exit 2 shows stderr to Claude.
  - The default timeout is 600 s, set per hook with `timeout`.
  - Hooks from user, project and local settings merge.
- **Where it lives:**
  - The hook's source and tests go in this repo, beside `slice.mjs` (for example `scripts/slice-worktrees.py`), because the hook is part of the protocol and travels with it.
  - What runs is an installed copy at `~/.local/bin/slice-worktrees`, mirrored in `~/dev/machine/home/.local/bin/`, which `bootstrap.sh` copies into place. Agents can't edit `~/.local/bin` (auto-mode rules, and outside every sandbox's writes), so a session can't change the copy that runs unsandboxed. Installing a new version is the owner's review step.
  - The registration goes in `~/.claude/settings.json`, which only the owner edits, mirrored in `machine/home/.claude/settings.json`:
    `{"hooks": {"PostToolUse": [{"matcher": "Bash", "hooks": [{"type": "command", "command": "/home/swabisan/.local/bin/slice-worktrees", "timeout": 60}]}]}}`
- **Language:** the system Python at `/usr/bin/python3` (3.12), standard library only. Node comes through mise and may not be on a hook's PATH. The worktree logic in `slice.mjs` and in the hook will repeat each other; that's the price of keeping the code that runs unsandboxed out of reach of sessions.
- **Opening the builder window:** the hook could run `code <worktree>`. Whether `code` can reach VS Code from a hook's environment is untested. Try it behind an opt-in flag; if it can't, the hook's note names the folder.
- **Starting the dev server on its own:** a tracked `.vscode/tasks.json` task with `"runOptions": {"runOn": "folderOpen"}` would start `npm run dev` when a worktree window opens. `.vscode` is one of the names the sandbox protects, so the owner writes it. It would also start one in the main checkout.
- **Precedent:** `~/dev/machine/TODO.md` sketches a PostToolUse hook on Bash for global dependencies, in the same shape.
- **slice.mjs today:** `PROJECT` holds the base port, install command and checks. `start` commits `building` and then runs `git worktree add` and `npm ci`. `merge` fast-forwards, commits `merged`, then removes the worktree (falling back to `--force` when only empty placeholders remain) and runs `git branch -d`. The writability probe can create and delete a file in `git rev-parse --git-common-dir`/worktrees and treat EROFS or EACCES as "sandboxed".
- **vite.config.ts:** the port can come from `basename(root)` when the parent folder is `.worktrees` and the name starts with two digits. Port numbers here are tooling, not gameplay, so CLAUDE.md rule 1 doesn't apply.
- **This slice starts by hand:** until it's merged, the owner runs `npm run slice:start -- 09` in a terminal.

## Hand-back

**What changed** (one commit each):
- `npm run dev` takes its port from its folder (`vite.config.ts`): 5173 + NN in `.worktrees/NN-slug`, strict; 5173 in the main checkout. README, CLAUDE.md and `slice:start`'s message now say "run `npm run dev` in the worktree".
- **Outside the slice's letter, flagged:** in every worktree, Vite's file watcher watched nothing, because `**/.worktrees/**` matched the worktree's own path. No reload after an edit or a dev-panel save, in slice 02's worktree too. It now ignores only the checkout's own `.worktrees/`. It's one line in the config this slice was changing anyway, and it matters as soon as `npm run dev` in a worktree is the way to play.
- `scripts/slice-worktrees.py`, the hook, with `scripts/slice_worktrees_test.py` (`npm run slice:test`). It does what the Done-when lists, plus three things:
  - **Config check.** It refuses a repo whose `.git/config` holds anything but plain settings (`SAFE_CONFIG`), since one `core.fsmonitor` or `filter.*.smudge` key would run a session's code outside the sandbox. This sandbox already makes `.git/config` and `.git/hooks` read-only, but a session started above the repo (in `~/dev`, say) may not get that protection.
  - **Its own cleanliness check.** It never runs git with a worktree's own git files: a builder can write its `.git/worktrees/NN/` folder, and git's own check before removal runs `git status` through it. So it checks the worktree from the main repository with a fresh index read from the branch, then removes it with `--force` only when nothing but empty placeholders would go.
  - **No removal of unmerged work.** A slice marked `merged` whose branch isn't merged into HEAD keeps its worktree and branch.
- `slice.mjs` probes the git folder's `worktrees/` before changing anything. In a terminal it does every step, as before. In the sandbox it commits what it can, says the hook does the rest, and names the terminal command for when no note from the hook follows. Run again in a terminal, `start` finishes a `building` slice whose worktree is missing, and `merge` finishes a `merged` slice whose worktree or branch remains. Branch, worktree and port now come from the filename, as in the hook.
- README: Starting, Building (the builder installs first), Merging, a new section "The worktree hook" (what it does, what it may do, its log, installing it), and This project (the mirror in `~/dev/machine`). CLAUDE.md: layout, run lines and rule 7.

**How to see it:**
- `npm run dev` in this worktree serves on http://localhost:5182/ with no flags. Edit a file and the page reloads.
- The hook can only run once you've installed it (README, The worktree hook: test, install, register, then mirror into `~/dev/machine/home/`). Sessions can't write `~/.local/bin` or `~/.claude/settings.json`, so I haven't seen it run under Claude Code. Merging this slice is a good first run; see For main.

**Evidence** (in this sandbox, and throwaway repos under `$TMPDIR`):
- Port: no flags gave `Local: http://localhost:5182/`, and `curl` got 200. With 5182 held by another listener: `Error: Port 5182 is already in use`.
- Watcher: before the fix, 0 folders watched and no event when `src/client/main.ts` changed. After it, 14 folders watched and the change reported. A checkout's own `.worktrees/` still gives 0 events.
- The probe in this real sandbox: writing to `/home/swabisan/dev/contact-unknown/.git/worktrees` fails with `EROFS`.
- Hook tests: 21 pass, all from a temp path with a space in it. They cover:
  - making a worktree on `building`, with the note and the log line; nothing on `draft`; reusing an existing branch; a second run that says nothing;
  - removal on `merged`, with empty placeholders and an ignored `node_modules` present; a worktree folder already gone;
  - kept: real untracked files, uncommitted changes, `merged` on an unmerged branch;
  - refused: a symlinked `.worktrees`, a worktree folder linked outside the repo (to start, and swapped in after a merge), a bad filename, a header naming other paths, config with `core.fsmonitor` and a smudge filter (the planted command never runs);
  - repo hooks never run, with a control showing plain git runs them; `--open` calls a fake `code`;
  - silent on other commands, in a builder's worktree and in a repo without `slices/`.
- Guard checks: I removed each of eight guards in turn (config check, hooks off, untracked check, diff check, merged-branch check, symlink check, filename check, header names), and each time its test failed.
- `slice.mjs` flows in throwaway repos, where `chmod 555 .git/worktrees` stands in for the sandbox:
  - (A) a sandboxed start commits `building` and names the hook; then the hook made `.worktrees/05-thing` on `slice/05-thing`.
  - (B) a sandboxed merge fast-forwards and commits `merged`; then the hook removed the worktree (which held a placeholder `.bashrc`) and the branch.
  - (C, D) without the hook, the same command in a terminal finished the start and the merge; a third run refused with a clear message.
  - (E) a full terminal run, start to merge, works as before.
  - (F) real untracked files keep the worktree until they're moved, then a rerun finishes.
- Cost on Bash calls it ignores: 37 ms each, against 12 ms for bare Python startup.
- This worktree's own untracked entries (`.bashrc`, `.vscode`, `.claude/` and the rest) all count as placeholders to the hook, which sees them as `/dev/null` inside a sandbox and as empty files outside (`c1ac8b7`). So after this slice merges, the hook can remove its worktree.
- `npm run typecheck`, `npm test` (67 tests) and `npm run build` pass, after rebasing onto main (`bf69444`).
- Not observed: the hook under Claude Code itself, and `--open` with real VS Code (`code` from a hook's environment is still untried).

**Critic** (qwen3.5:9b, 4 findings, none fixed as stated):
- [high] Worktree-list parsing breaks on spaces or wants tabs: rejected. With `-z`, each field is `key value`, split at the first space, and git uses no tabs there. To show it, every hook test now runs from a path with a space (`616f0f7`).
- [medium] `/usr/bin/git` is hardcoded: rejected. The slice asks for a fixed git and environment, so PATH can't choose what runs unsandboxed. For portability, the README now says where to change it (`616f0f7`).
- [medium] `registered` could return a malformed entry: rejected. It rests on the parsing claim, and a missing field leads to a refusal, never a removal.
- [medium] `findSlice` picks the first of two files sharing a number: rejected. That code predates this slice and the diff doesn't touch it, and `slice:list` hands out unique numbers.

## For main
- **Install the hook before merging this slice.** This is the owner's step: `npm run slice:test`, then `install -m 755 scripts/slice-worktrees.py ~/.local/bin/slice-worktrees` from this worktree. Register it in `~/.claude/settings.json` with the JSON in the slice's Pointers, mirror both into `~/dev/machine/home/`, and open a new main session, since sessions read their hooks when they start.
- **Merging this slice with main's old `slice.mjs`.** `npm run slice:merge -- 09` runs main's copy, the old one. In the sandbox it fast-forwards, commits `merged`, then stops with an error at `git worktree remove`. With the hook installed, the hook removes the worktree and branch right after; that's the first real run, and `~/.local/state/slice-worktrees.log` shows it. Without the hook, run the same command in a terminal.
- **SPEC:** no changes.
- **HANDOFF:** the coordinator's commands no longer include handing `slice:start` to the owner.
- **Follow-up, if the threat model asks:** the hook checks folders just before each git command, so a session racing it could still swap `.worktrees` for a symlink in between. Closing that needs fd-anchored file operations instead of `git worktree add`/`remove` on a path. It seems more than a jam needs; say if you want a slice.
- **To try:** `--open` on the hook's command, to see whether `code` reaches VS Code from a hook's environment. The `.vscode/tasks.json` dev-server idea is still yours to decide. Note that VS Code's workspace trust is what stands between an opened worktree and its tasks either way.
