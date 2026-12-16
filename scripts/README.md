# scripts/

The project's tools. An npm script in `package.json` runs each one; none of them ships with the game.

| Command | Files | What it's for |
|---|---|---|
| `npm run package` | `package-itch.mjs` | Zip the built game for itch.io |
| `npm run economy` | `economy.mjs` → `economy-sim.ts` | A good and a bad player through the run loop |
| `npm run weapons` | `weapons.mjs` → `weapons-sim.ts` | Compare weapon band layouts |
| `npm run roster` | `roster.mjs` → `roster-sim.ts` | Score each hull class and NPC persona |
| `npm run progression` | `progression-mc.mjs` | Monte Carlo of the redesigned run progression |
| `npm run wiki` | `wiki.mjs` → `wiki-page.ts` | Write WIKI.md from tuning.ts |
| `npm run slice:list`, `slice:start`, `slice:merge` | `slice.mjs` | The slice protocol's git steps |
| none (a Claude Code hook) | `slice-worktrees.py` | Make and remove slice worktrees for sandboxed sessions |
| `npm run slice:test` | `slice_worktrees_test.py` | Test that hook |

Give options after `--`: `npm run weapons -- --fights 1000`.

## How they run

A script that uses the game's code comes as a pair: a short `.mjs` runner and a `.ts` file that does the work. The game's TypeScript leaves file extensions off its imports, so Node can't load it by itself. The runner reads the command line, loads the `.ts` file through Vite's `runnerImport` (as the dev server loads it) and calls its `main`. These scripts therefore run the real rules and AI code on the numbers in `src/data/tuning.ts`.

The rest stand alone:

- `package-itch.mjs`, `slice.mjs` and `progression-mc.mjs` are plain Node. `progression-mc.mjs` uses nothing from `src/`.
- `slice-worktrees.py` and its test need only the system Python and its standard library.

## Simulations

economy, weapons, roster and progression have these in common:

- **Seeded.** The same command prints the same numbers. A comparison runs every config on the same seeds, so a difference comes from the numbers, not the dice.
- **Game numbers come from tuning.ts.** A number that describes a simulated person (economy's `PACE` and `PLAYERS`, progression's `PLAYER`) or a design candidate (weapons' `LAYOUTS`, progression's `BASE` and `CAND`) stays in its script, with a comment saying so. It isn't a game number, so CLAUDE.md rule 1 doesn't move it; a candidate moves to tuning.ts once it is chosen.
- **Changes are put back.** weapons and roster change the config in memory for a run and restore it in a `finally`. They never write tuning.ts.

Rerun them after changing tuning.ts.

### economy

`npm run economy -- --minutes 10 --sessions 200 --show 1`

A good player and a bad player each play the run loop for `--minutes` of simulated time, `--sessions` times, against the AI captains. The game has no run loop yet, so `playSession` models it from SPEC:

- Hull damage and disengage tolls carry from fight to fight.
- A win by hull damage loots one card from the enemy's deck and adds 1 to the haul.
- A win by the enemy disengaging adds to the streak and nothing else.
- Extracting banks the haul and stashes one card for the next run.

The two players:

- **Good:** tries every legal commit and keeps the best score. It disengages only when this turn's hits would kill it, and extracts at streak 5, or below 60% hull once it has a haul to bank.
- **Bad:** plays its costliest cards every turn, never moves or braces, panics at big salvos and never extracts.

Time passes by `PACE` (seconds to commit, between fights, per new run), so its times read as minutes of play.

It prints the economy's sources and sinks (built from tuning.ts), outcomes per session, when each milestone first happens, signs of running out of things to do, the cards most often left in hand, and the timeline of session `--show` for each player.

Its two range measures count only bands set to 0, where a weapon kind can't fire. When every kind fires at every range, "no weapon fires here or one band away" counts hands with no weapon at all, and "weapons played out of range" reads 0.

### weapons

`npm run weapons -- [layout ...] [kind=L,M,C ...] [--fights 500]`

Plays the AI-vs-AI sim under layouts of `TUNING.weapons[kind].bands`, the share of a card's damage each weapon kind deals at Long, Medium and Close (0: it can't fire there). The candidates are `LAYOUTS` at the top of `weapons-sim.ts`.

- No arguments: tuning.ts, then every candidate. A candidate equal to tuning.ts is folded into tuning.ts's row.
- Layout names (`two-band falloff`): tuning.ts and those layouts only.
- `kind=L,M,C` (`missile=1,0.5,0`): tuning.ts with that kind's bands changed, as the row `custom`.

It prints two tables:

- **How fights go:** turns, the share lasting 4–6 turns, kills, both ships destroyed, disengages, wins by hull class, and where fights end.
- **Each weapon kind:** where it is fired, launches per fight, and its share of all hull damage.

`misread` and `dumped` count weapons played where their kind can't fire, so they read 0 for a layout with no 0 in it.

### roster

`npm run roster -- [change ...] [--fights 2000]`

Plays AI-vs-AI fights with a random hull class and persona on each side and reports:

- each hull class's score, kills and runs, and the hull-vs-hull matchups;
- each persona's score, overall and on each hull class;
- each persona's habits, read from the events: moves in and out, guards, weapons fired, the share fired off-band, energy spent, big volleys, runs.

Score is wins plus half the fights nobody won, as a share of fights, so 50% is even. Mirror fights (a class against itself, a persona against itself) are left out, since they say nothing. The header says how many points are noise (one standard error).

Give changes to compare them with tuning.ts on the same seeds:

- `PATH=NUMBER`: any number in tuning.ts, by the path the dev panel uses (`CARDS.laser.damage=4`, `HULLS.corvette.hull=14`).
- `HULLS.<id>.pool.<card>=N`: a deck pool weight, for any card. 0 takes the card out.
- `HULLS.<id>.core=card,card,...`: a hull class's core cards.

### progression

`npm run progression -- [calibrate | clock | length | escalation | rewards]`

A Monte Carlo of the redesigned run (SPEC, Open items: progression numbers), which the game doesn't play yet. It models a fight as net damage per turn by range band, with landing delays and random spikes. Each ship runs when it reads the race as lost beyond its nerve. Enemies follow four approach patterns (`PATTERNS`), each blunted by a counter the player may carry; the later patterns appear deeper into a run. For each design variant, `bestPolicy` finds the extraction rule that banks the most, so a variant is judged as a smart player would play it.

| Mode | Question |
|---|---|
| `calibrate` | How do encounter-1 fights go across enemy hull and strength, and how do fights go at encounters 1–8? |
| `clock` | What ends a run: tolls, hull lost per jump, no disengaging at Close, or free running? |
| `length` | How long does a run last, by player hull, enemy hull and escalation rate? |
| `escalation` | New enemy patterns, or plain stat growth? |
| `rewards` | How strong should loot be? Rare loot, bought upgrades, half pay for a forced disengage? |

`calibrate` runs on `BASE`, the spec draft (hull 20, tolls 0/1/3). The other modes start from `BASE` and override it per variant; `escalation` and `rewards` use `CAND`, the current best guess (hull 40, enemy hull 10, +8% enemy strength per encounter, tolls 1/2/3). With no mode it runs all five, in about a minute. SPEC's Open items record the results.

## Wiki

`npm run wiki`

Writes [WIKI.md](../WIKI.md), the reference page of every ship, persona, card and weapon. `wiki-page.ts` builds it from tuning.ts and the rules code that reads it (damage at each range, card text). The captain numbers are described by their comments in tuning.ts's `CaptainDef` interface, so editing one of those comments changes the page.

`tests/wiki.test.ts` imports `wiki()` and fails when WIKI.md doesn't match. After changing tuning.ts, run `npm run wiki` and commit WIKI.md with it. Don't edit WIKI.md by hand.

## Slices

[slices/README.md](../slices/README.md) has the protocol: what a slice is, and how one is built, handed back and approved. These files do its mechanical steps.

### slice.mjs

- `npm run slice:list`: every slice and its status. For a slice in progress it also shows the worktree and port, and reads the status from the slice's branch, where the builder changes it.
- `npm run slice:start -- NN [--no-install]`: commits `slices/NN-*.md` on main as `building` (that file alone), makes branch `slice/NN-slug` in `.worktrees/NN-slug/` and runs `npm ci` there. Slice NN's dev server uses port 5173 + NN.
- `npm run slice:merge -- NN`: only after the owner approves. It checks that the branch is handed back (`review`), clean and on top of main; runs the typecheck and tests in the worktree; fast-forwards main; commits the slice as `merged`; and removes the worktree and branch. Pushing stays with the owner.

start and merge run from the main checkout, on main. In a Claude Code sandbox the git folder's `worktrees/` is read-only. Both commands check for that before changing anything, do every other step, and leave making or removing the worktree to the hook below. Either command, run again in a terminal, finishes a start or merge that stopped halfway.

The `PROJECT` block at the top holds what is specific to this repo: the main branch, the base port, and the install and check commands. The rest is meant to work in other repos too.

### slice-worktrees.py

A Claude Code `PostToolUse` hook. After a Bash call runs `slice:start` or `slice:merge` on a main checkout, the hook runs outside the sandbox and brings each slice committed on HEAD in line with its status:

- **`building`:** the hook makes the slice's worktree.
- **`merged`:** the hook removes the slice's worktree and branch, unless that would lose something.

It ignores every other Bash call, builder sessions (linked worktrees) and repos without `slices/`.

A session's command triggers it, and it runs unsandboxed, so it trusts little:

- Names come from filenames only.
- It refuses symlinked or out-of-repo folders.
- It changes things only with `git worktree add`, `git worktree remove` and `git branch -d`.
- git runs from `/usr/bin` with no system or global config and no hooks, and only in a repo whose own config holds plain settings (`SAFE_CONFIG`).
- It never runs npm or code from the repo.

The file's docstring and slices/README.md have the full list.

It logs each action and refusal to `~/.local/state/slice-worktrees.log`. Claude sees what it did in a note beside the command's result. A refusal comes back as an error and leaves things as they were.

**What runs is an installed copy**, `~/.local/bin/slice-worktrees`, so no session can change the code that runs outside the sandbox. Editing this file changes nothing until the owner reviews and reinstalls it (slices/README.md, The worktree hook, has the steps). `--open` also opens each new worktree in a VS Code window.

### slice_worktrees_test.py

`npm run slice:test`. It builds throwaway repos (with spaces in their paths), runs the hook the way Claude Code does (event JSON on stdin), and checks what the hook did:

- worktrees made and removed;
- refusals for bad filenames, symlinks, unmerged branches, untracked files and unsafe config;
- silence on unrelated commands.

Standard library only. Run it before installing a new version of the hook.

## Adding a script

1. Add an npm script to `package.json`.
2. If it uses `src/`, copy a runner such as `weapons.mjs` and put the work in a `.ts` file that exports `main`.
3. Read game numbers from tuning.ts. Keep a number in the script only if it describes a simulated person or a design candidate, and say so in a comment.
4. Seed every random draw, so the same command prints the same numbers.
5. If it changes the config in memory, put it back in a `finally`.
6. List it here, in CLAUDE.md (layout and Run locally), and in the root README's Scripts table.
