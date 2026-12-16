# Contact: Unknown (leading name)

5-day solo game jam, started 2026-12-14. [SPEC.md](SPEC.md) is the source of truth; [LATER.md](LATER.md) lists features cut from the jam; [WIKI.md](WIKI.md) lists every ship, persona, card and weapon with its numbers, generated from tuning.ts. Work is built in slices, each in its own git worktree: [slices/README.md](slices/README.md) is the protocol.

## Spec summary

A browser card duel. Two warships meet in uncharted space. Each turn both draw back to 5 cards and gain energy, then **commit** cards and base actions (Thrust, Brace, Redraw, Disengage) face-down in one prompt; both commits reveal and resolve together, in order: disengage, maneuvers, sensors, shields, weapons. A disengage escapes the shots in flight but gives up the win, and costs hull: 1 at Long, 2 at Medium, 3 at Close. A weapon's type sets where it hits hardest and when it lands: missiles at Long land 2 turns later, kinetic at Medium next turn, energy at Close at once. Every weapon fires at every range: half damage one band off, a quarter two off. Tackle (Web, Tractor, Scrambler) hinders movement; a Jammer breaks it. Range (Long, Medium, Close) also sets what your sensors reveal. Fights should be short and lethal: 4–6 turns, about 1 in 4 ending in a disengage.

A run is a string of encounters with one random build. Hull damage is permanent for the run, and every encounter, won or run, makes the next enemy tougher. A win adds a loot card, streak and haul; extract to bank the haul, die to start a new run. Later: a Node + WebSocket server for PvP and ghosts.

The code plays the redesign's encounter (2026-12-15). The run loop (streak, haul, extraction, permanent hull, escalation) and the other screens are not built yet; the draft slices in [slices/](slices/) have what comes next.

## Engine and layout

Phaser 4 + TypeScript + Vite; Vitest for tests. Node 24.

- `src/data/tuning.ts`: the config file. Every card stat and tuning number.
- `src/rules/`: game rules in plain TypeScript. **No Phaser imports**; the server will reuse this code.
  - `encounter.ts`: the state steps; `resolveTurn` runs one function per phase. `view.ts`: what one side may see. `driver.ts`: runs a turn by asking two controllers. `cards.ts`: where a card fires, the damage it deals there (`damageAt`), and when its shot lands. `threat.ts`: the most damage a hand can launch (the threat number, and the AI).
  - `types.ts`: `Encounter`, the whole state of an encounter as one plain object (its random stream included), and `GameEvent`, one typed event per gameplay moment (hit, dodge, destroyed, looted, identified...). The rules record events in `Encounter.events`; `describe.ts` writes the log from them; the driver's `onEvent` hook hands each step's new events to the screen for sound and animation.
- `src/ai/captain.ts`: the AI controller. It scores every commit it can afford; each `CaptainDef` number is what something is worth to it, in damage dealt. `npcCaptain` gives an NPC persona its captain. `src/ai/sim.ts`: the AI-vs-AI simulation, shared by the tests and the dev panel; `simulate`'s `combatants` option sets the two ships and pilots, `onEncounter` sees each fight's events.
- `src/client/`: Phaser screens. `EncounterScene.ts`: the cockpit viewport, your ship, the log and the deck inspector; it animates and plays sound from the driver's events, and runs the ambient motion (stars, bob, band pulse, static) from `update()`. `fx.ts`: the combat effects (trails, tracers, beams, shields, sparks, explosions), each a function of its progress redrawn every frame; the scene picks which one an event plays and passes its timing from `UI_TIMING.fx`. `ships.ts`: the hull classes as shaded vector art, with running lights and engine glow. `icons.ts`: the icon set, one glyph per idea wherever it appears: the weapon kinds (missile chevron, kinetic slug, energy bolt, wherever a kind's color is), the range bands, Tackle, the disengage toll, and the cards that stop a shot (Point Defense, Evasive Roll). Turns until impact is a number in a ring (`timeBadge` in the scene). `sfx.ts`: sounds synthesized with Web Audio from `SOUNDS`; it owns the audio context and the M mute (saved between visits), and starts the music. `music.ts`: loops `src/assets/theme-music.wav` with no gap at the seam, fading by `MUSIC`. `LocalController.ts` turns player input into controller answers. `palette.ts`: the screen's colors by role (Dusk, SPEC's Art direction: you orange, the enemy violet, intel pink); the scene reads them from `P` and writes no color of its own. Under `npm run dev`, P cycles the palettes, the greybox among them.
- `src/assets/`: files the client imports. `theme-music.wav` is the one music loop SPEC allows: 8 bars of a Strudel pattern at 140 BPM, cut from bars 9–16 of a 16-bar export so the echoes carry across the seam. Re-export it the same way.
- `src/dev/`: the dev tuning panel (DOM, not Phaser). `main.ts` loads it only when `import.meta.env.DEV`, so the release build leaves it out. `tunables.ts` addresses config numbers by path (`CARDS.laser.damage`); `tuningSource.ts` rewrites those literals in tuning.ts, and the `save-tuning` plugin in `vite.config.ts` calls it from the dev server.
- `scripts/README.md`: each script's options, output and quirks, and how to add a script. Update it with any script you add or change.
- `scripts/package-itch.mjs`: zips `dist/` for itch.io.
- `scripts/shots.mjs`: screenshots of a seeded encounter at chosen turns. It starts its own dev server and headless Firefox (WebDriver BiDi over Node's WebSocket, no npm dependency) and runs the page on a seeded game clock it drives, so the same command gives the same pictures. It reads the encounter screen through `window.__game`, which `src/client/main.ts` sets under `npm run dev` only.
- `scripts/slice.mjs`: the mechanical steps of the slice protocol (list, start, merge) in plain Node and git. `scripts/slice-worktrees.py`: the Claude Code hook that makes and removes slice worktrees for sandboxed sessions, which can't (system Python, standard library only; what runs is the owner's installed copy, the README's The worktree hook says how). `scripts/slice_worktrees_test.py` tests it in throwaway repos. `slices/`: one file per slice, and the protocol in its README. Slice worktrees live in `.worktrees/`, which git ignores and vite.config.ts keeps the dev server and Vitest out of.
- `scripts/economy-sim.ts`: the economy simulation (a good and a bad player through a run loop modeled from the spec). `scripts/economy.mjs` runs it through Vite's module runner. Its player-model numbers (pace, extract streak) describe the simulated person, not the game, so they stay in the script.
- `scripts/progression-mc.mjs`: a Monte Carlo of the redesign's run progression (hull, escalation, tolls, loot, extraction), in plain Node with none of `src/`. Its numbers are design hypotheses and a player model, so they stay in the script; the chosen ones move to tuning.ts when the redesign is built. SPEC's Open items record its results.
- `scripts/weapons-sim.ts`: weapon band experiments. It runs the AI-vs-AI sim (`simulate`'s `onEncounter` hook) under candidate layouts of `TUNING.weapons[kind].bands` and compares fight length, endings, wins by hull class, and where each kind fires and how much hull damage it deals. `scripts/weapons.mjs` runs it. The layouts are design candidates, so they stay in the script; the chosen one moves to tuning.ts.
- `scripts/roster-sim.ts`: the roster report behind `npm run roster` (`scripts/roster.mjs` runs it). It counts the AI-vs-AI sim by hull class and persona, and reads each persona's habits (moves, guards, weapons fired off-band, energy spent, runs) from the events. Config changes given on the command line are undone after the run.
- `scripts/runs-sim.ts`: the run report behind `npm run runs` (`scripts/runs.mjs` runs it). It plays `simulateRuns` (the AI flying your ship through the real run loop, never extracting) and reports how many encounters a run survives, and how fights go at each encounter number. Config changes given on the command line are undone after the run.
- `scripts/wiki-page.ts`: writes WIKI.md from tuning.ts (`scripts/wiki.mjs` runs it): the rules at a glance, weapon kinds, every card with where it is found, hull classes, personas and captains. Descriptions come from the data (`HullDef.about`, persona blurbs, card text) and the captain numbers' comments in tuning.ts, so the page repeats nothing by hand.
- `tests/`: rules tests, event tests, a save-and-reload test for the encounter state, a 500-game AI-vs-AI simulation that prints balance stats, and a check that the panel can find and save every number in tuning.ts. `fixtures.ts` builds encounters by hand for the rules tests. The tests read card numbers from `CARDS`, so tuning does not break them.

Moves come from a `Controller` (local player, AI, later remote). The rules never know which kind it is. Screens draw only from a `PlayerView`, never from the full state.

## Run locally

- `npm install`: install dependencies.
- `npm run dev`: dev server with hot reload, on port 5173 (5173 + NN in slice NN's worktree). Add `?watch` to the URL to watch AI vs AI. Press `` ` `` for the tuning panel: edit any number live, run the sim against the file's numbers, save back to tuning.ts.
- `npm run build`, then `npm run preview -- --open`: build the game and open the built version in the browser.
- `npm test`: rules tests and the simulation. `npx vitest run tests/sim.test.ts --silent=false` shows the balance line.
- `npm run typecheck`
- `npm run economy`: economy sources and sinks, and a 10-minute good-vs-bad player simulation. Rerun after changing tuning.ts.
- `npm run progression -- <mode>`: the redesign's progression Monte Carlo (`calibrate`, `clock`, `length`, `escalation`, `rewards`; no mode runs all, about a minute).
- `npm run wiki`: rewrite WIKI.md from tuning.ts.
- `npm run shots -- --seed 7 --turns 1,3,end`: PNGs of a seeded encounter at those turns, in `shots/` (git ignores it), from main or a slice's worktree, on its port. `--watch` for AI vs AI, `--keys 1,2` to play your first two cards each turn. The same command gives the same pictures. scripts/README.md, Screenshots, has the rest.
- `npm run roster`: each hull class's and persona's score (wins plus half the fights nobody won; 50% is even), the hull-vs-hull matchups, each persona's habits and each persona on each hull, over 2000 seeded AI fights. Give config changes to compare them with tuning.ts: `-- HULLS.corvette.hull=14 HULLS.corvette.pool.scrambler=2 HULLS.corvette.core=laser,lance --fights 4000`.
- `npm run runs`: how many encounters a run survives (median, 10th and 90th percentiles), by who flies your ship and by hull class, and how fights go at each encounter number, over 1000 seeded runs with the AI flying your ship and never extracting. Give config changes to compare them with tuning.ts: `-- RUN.hullScale=4 --runs 2000`.
- `npm run weapons`: compare tuning.ts's weapon bands with each candidate layout over the same seeded AI fights. Name layouts to run only those, or give `kind=L,M,C` (`-- missile=1,0.5,0 --fights 1000`) to try a change.
- `npm run package`: build, then write `release/contact-unknown-<version>.zip` for itch.io.
- `npm run slice:list`, `npm run slice:start -- NN`, `npm run slice:merge -- NN`: see [slices/README.md](slices/README.md). Merge only after the owner approves. `npm run slice:test`: the worktree hook's tests.

## Rules for working here

1. **Every tunable number lives in `src/data/tuning.ts`**: speeds, costs, timers, spawn rates, card stats, AI values. No other file holds a gameplay or timing number. Write them as plain literals (`damage: 3`), so the dev panel can save them; `tests/devTuning.test.ts` fails otherwise. After changing tuning.ts, run `npm run wiki` and commit WIKI.md with it; `tests/wiki.test.ts` fails until they match.
2. **One feature per commit.**
3. **Never add a feature listed in LATER.md without asking first.**
4. Keep `src/rules/` free of Phaser and DOM code.
5. **All encounter state lives in the `Encounter` object, as plain data**: no closures, class instances, Maps or module variables. `tests/state.test.ts` saves one as JSON mid-fight and fails if the reloaded copy plays differently.
6. **Every new gameplay moment gets an event**: a member of `EventBody` in `types.ts`, an `emit` where it happens, and its log text (or none) in `describeEvent`. Never write log text in the rules, and never make a screen guess what happened by comparing views.
7. **Game code is built in a slice worktree, never on main** ([slices/README.md](slices/README.md)). If your working folder is under `.worktrees/`, you are a builder: your job is the slice file named like your folder, your first step is `npm ci` there, and the README's Building and Handing back sections are your rules.
8. **Commit messages carry no Claude co-author trailer or other attribution line**: the owner's preference, over any default. Stage files by name: the empty dotfiles in a checkout's root (.bashrc, .vscode and so on) are sandbox placeholders, never committed.
9. New build and run steps are npm scripts, not shell wrapper scripts.

## Decisions made beyond the spec

- Thrust is two actions, in and out. Range is one shared distance, and both ships' moves add up.
- Energy carries over: +3 per turn, capped at 6. The hand refills to 5 each turn.
- Reveal levels: 1 hull class (Long), 2 deck list (Medium), 3 hand (Close), 4 the enemy's stored energy (Close plus Active Scan). Jammers lower the enemy's level.
- Disengaging drops the rest of the commit and spends no energy. A toll that would take a ship's last hull is refused. `TUNING.disengage.closest` (2: anywhere) is the closest band where it is allowed, so the "no disengaging up close" rule is one number away.
- Tackle lands during one resolution and holds the target the next turn (`Ship.tackle`, replaced each resolution, like `revealMod`). A Jammer breaks the Tackle on its own ship the turn it is played, so it can Thrust or play maneuvers that turn, but not disengage: a disengage drops the Jammer with the rest of the commit.
- Point Defense and Evasive Roll each stop a count of shots (`intercept`, `dodge`): the hardest missiles or kinetic shots landing on their ship that turn.
- A redraw happens at once, not at resolution: the controller answers the commit prompt with `{ redraw: true }`, the driver applies it and asks again with the new hand. It draws before discarding, so the old hand cannot come straight back. Once a turn; its use is public, its cards are not.
- Each weapon kind's band rules are data: `TUNING.weapons[kind].bands` scales the card's damage at Long, Medium and Close (rounded, at least 1; 0: it can't fire there), and Target Lock adds after. tuning.ts holds steep falloff (SPEC, Weapons). The rules and event tests pin one band per kind at full damage (`pinBands` in `tests/fixtures.ts`), so band experiments don't break them; the sim test runs whatever tuning.ts holds.
- A shot's damage is fixed at launch, Target Lock included. The view numbers shots by turns until they land (`landsIn`, 0 = this turn).
- The AI runs only when the shots landing this turn would destroy it, or when it is near death and losing the race, judged from the damage each side has dealt so far: a disengage escapes whatever is still in flight, so it waits for the last moment.
- A win by hull damage does not yet pick a loot card; that waits for the loot screen.
- Card text holds no numbers: `{stat}` fills in the card's stat, `{s:stat}` pluralizes and `{best}` names the range where a weapon hits hardest (`cardText` in `src/rules/describe.ts`), so text stays true when the numbers change.
- An encounter is two `Combatant`s, each a build and a `Pilot` (human, or an NPC persona). `rollNpc` pairs a hull class with a persona, either chosen or random, so the ship and the behavior compose freely. A persona (`PERSONAS` in tuning.ts) is a name, a one-line blurb, and the captain (`CAPTAINS`, the playstyle) it flies by; several personas may share a captain.
- A captain that waits for a big turn banks cards, not energy: energy carried past `energyMax − energyPerTurn` is lost to the cap next turn, so `bankWorth` only counts that much. `holdWorth` values a weapon kept in hand at a share of its best damage, so the Patient captain holds weapons off-band and shields with the energy instead.
- The pilot is identified once your reveal level reaches `TUNING.reveal.pilot` (3, the hand level), so a scan at Medium also identifies it. Once identified, it stays known for the rest of the encounter (`Encounter.identified`).

## Spec changes not yet applied

- **Permanent hull and escalation** (SPEC, Run and Progression): they belong with the run loop, which has no state yet.
- **Pilot names** (SPEC, Multiplayer): NPCs show their persona's name. A human's username waits for multiplayer, and so does the ghost pilot (the AI flying a real player's saved build under their name); local AI enemies are NPCs.
- **Ghost lock-in timing** (SPEC, Multiplayer): ghosts imitate a human's commit timing. Do it with the "enemy has committed" indicator in the multiplayer work; local play has no lock-in tell yet.
