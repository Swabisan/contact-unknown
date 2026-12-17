---
status: merged
branch: slice/01-screenshots
worktree: .worktrees/01-screenshots
port: 5174
started: 2026-12-16
merged: 2026-12-17
---
# Screenshots of the running game, on demand

**From:** the worktree protocol session, 2026-12-16. The owner: tooling is for main to figure out, so builders don't each rediscover it ("a recipe for side effects").

## Goal
Any session, a builder showing its slice working or a session on main, gets screenshots of the game in a known state from one npm script. Until now each session wrote its own browser driver in its scratchpad, and it was lost with it.

## Done when
- One npm script takes screenshots of a seeded game at chosen turns and writes the PNGs to a folder git ignores, then stops everything it started.
- It works from a slice worktree on that slice's port, and from main.
- Two runs with the same seed give the same pictures.
- CLAUDE.md's Run locally lists it, and slices/README.md's Handing back points builders to it.

## Out of scope
- Comparing images, visual tests, sound.

## Pointers
- The recipe that worked (HANDOFF, Verify): headless Firefox over WebDriver BiDi, driven with Node's built-in WebSocket (`firefox --headless --remote-debugging-port`); a throwaway HOME and profile; `MOZ_DISABLE_CONTENT_SANDBOX=1`; a seeded `Math.random`; Vite and Firefox started in the same sandboxed command. It needed no new npm dependency.
- `?watch` runs AI against AI and picks hull classes at random; a seed pins them.
- No image tools are installed. To look at several shots together, lay them out in an HTML page and screenshot that.
- Settled by the sandbox (slices/README.md, Building): each sandboxed command has its own network, so a dev server the owner runs is out of reach. The script starts its own Vite and Firefox in the one command and stops both. Firefox 162 is at /usr/bin/firefox.
- Builders of slices 04, 06, 10 and 11 are building at the same time and will want it: keep it small and land it early.

## Hand-back

**Built 2026-12-16, in two commits:** the tool with its docs, then the protocol's pointers to it.

**What changed:**
- `npm run shots` ([scripts/shots.mjs](../scripts/shots.mjs)), plain Node with no new dependency. It starts this checkout's Vite dev server on its port and a headless Firefox, which it drives over WebDriver BiDi with Node's WebSocket. It plays a seeded encounter, writes a PNG at each chosen turn into `shots/` (git ignores it), and stops both. `--turns 1,3,end` picks turns, and `end` is the result screen. `--watch` is AI against AI. In play mode the script plays your side: at each prompt it presses `--keys` (none by default), then Space. `--query palette=greybox` adds URL parameters.
- **The same pictures:** a preload script seeds `Math.random` and puts the page on a game clock the script drives: `performance.now`, `Date.now`, `requestAnimationFrame` and the timers. The clock moves one 1/60 s frame at a time, as fast as the page can draw. It stands still while the script presses keys or takes a shot, and while the game boots or loads files. Every turn gets the same keys and the same settle, shot or not, so a turn's picture doesn't depend on which other turns you shoot.
- [src/client/main.ts](../src/client/main.ts): under `npm run dev` only, the game is on `window.__game`. The script reads the encounter scene's `view`, `pending` and `resultReady` through it. The release build has no `__game` (checked in `dist/`).
- Docs: CLAUDE.md (layout, Run locally), README.md (Scripts), [scripts/README.md](../scripts/README.md) (a Screenshots section with every option), slices/README.md (Building, Handing back step 3 and This project point builders to it). `.gitignore` has `shots/`.

**How to see it:** in a terminal in this worktree, `npm run shots -- --seed 3 --turns 1,2,end`, then `npm run shots -- --watch --seed 11 --turns 1,3,end`, and open the PNGs in `shots/`. Both sets are there now from my last run. If `npm run dev` is holding port 5174, stop it or add `--port 5274`. **I ran it only inside Claude Code's sandbox**, never from a plain terminal. Look at: turn 1's prompt; turn 2 with the enemy's two missiles on the grid and the log filled in; the end screen; watch turn 3 at Close against a Corvette, its deck list revealed.

**Evidence:**
- **Same seed, same pictures.** `--seed 3 --turns 1,2,4`, run three times: byte-identical PNGs (sha256), and again after the last code change. `--watch --seed 11 --turns 1,3,end`, run twice: identical. Turn 3 from `--turns 3 --keys 1,2` matched turn 3 from `--turns 1,2,3 --keys 1,2` byte for byte (7b8f3d…), and so did a run on a cold Vite cache (`node_modules/.vite` removed).
- **From main and from a worktree.** A copy of this checkout outside `.worktrees/`, as main is laid out, served on 5173, and this worktree on 5174. The same command gave the same PNG (7b8f3d…).
- **Stops everything.** After each run no Firefox or Vite process was left, and its temp profile was gone. Ctrl-C mid-run exits 130 with nothing left. A taken port exits 1: "Port 5174 is already in use. Is npm run dev running here? Stop it, or pass --port with a free port." A page that never boots fails after 30 s: "the game has not booted (no window.__game)".
- I looked at every shot named above with the Read tool: each is the screen the turn should show.
- `npm run typecheck` passed, `npm test` passed (6 files, 67 tests), and `npm run build` passed with the usual chunk-size warning. Main had not moved: this branch sits on 0128d17.
- A run of a few turns takes about 4 s.

**Critic** (qwen3.5:9b through Ollama, 212 s, on the whole diff; saved at /home/swabisan/dev/notes/critic-test/runs/20261216-163631-.critic-qwen3.5_9b.json). It returned two findings, both rejected:
- "[high] Unsafe output path: `--out` can write outside the repository": rejected. `--out` is the caller's choice of folder, as with any command-line tool's output path. The script runs with the caller's own rights and writes only its PNGs there.
- "[high] `reportError` is undefined in `installClock`": rejected. `installClock` runs in the page, not in Node, and `reportError` is a standard browser global. Checked in this machine's Firefox 162: `typeof reportError` is `"function"`.

## For main

- **HANDOFF, Verify:** its scratchpad recipe can now point to `npm run shots`.
- **Slices 04, 06, 10 and 11** get the tool when they rebase. The only code it touches is `boot` in src/client/main.ts, which slice 11 may change for its scenes. The conflict there would be a line or two.
- **Follow-up, once slice 11 lands:** the script knows only the encounter screen's turns. The title screen will stand in front of it, and the loot, jump and destroyed screens come after it. The script needs a way to get past the title (keys pressed once at the start) and a way to shoot another scene: a scene name, or a game time (`--at 3000`). Slice 10's later encounters need the same, since `--turns` counts within the first encounter. That is a slice for main to write when 10 and 11 are in.
- **Follow-up, maybe for slice 06:** shots come only at the start of a turn. A shot partway through a resolution, such as N ms after the commit, would show animations. `--settle` set short only catches what is moving at the turn's start.
- **The DEV badge** of the tuning panel shows in every shot at the bottom left, over part of the OUT button, because the script needs the dev server. Leave it if the owner reads past it; otherwise a dev-only URL flag could hide it.
- **The probe reads EncounterScene's private fields** (`view`, `pending`, `resultReady`). A slice that renames them breaks the script with a clear timeout. A small public getter on the scene would be sturdier, but it would have touched the file four slices are editing.
