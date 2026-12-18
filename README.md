# Contact: Unknown

A browser card duel. Two warships make contact in uncharted space. Each turn both ships commit cards face-down, then both commits resolve together. Missiles fired from long range land two turns later, kinetic shots one turn later, and energy weapons at once, so you watch danger build up as the ships close. The closer the ships get, the more your sensors reveal about the enemy, and the more it costs to run.

Made in a 5-day solo game jam that started on 2026-12-14. The name is a working title. Built with Phaser 4, TypeScript and Vite.

## Status

- **Playable:** runs against the AI, from a title screen with a how-to-play panel: hull carries from fight to fight, kills loot a card and grow your streak and haul, each contact is tougher, and extracting from the jump screen banks your haul as your best score and stashes a card for your next run (both saved in the browser). Being destroyed shows what did it and your next run's build.
- **Ghosts:** with a ghost server (`npm run server`), each run that ends sends its build under the player's generated callsign, and from encounter 3 on some contacts are those builds, flown by the AI. The itch.io build has no server address yet, so it plays against NPCs only.
- **Not built yet:** live multiplayer.
- **Balance:** in the AI-vs-AI simulation, fights last 6.6 turns on average and 37% end in a disengage; the target is 4–6 turns and about 1 in 4.

## Requirements

Node 24 and npm.

## Getting started

```sh
npm install
npm run dev
```

Open the local URL that Vite prints. To watch two AI captains play each other, add `?watch` to the URL. Press `` ` `` (backtick) to open the [tuning panel](#tuning-panel).

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Starts a dev server with hot reload. |
| `npm run build` | Typechecks, then builds the game into `dist/`. |
| `npm run preview` | Serves the built game from `dist/`. Run `npm run preview -- --open` to open it in a browser. |
| `npm run server` | Builds the ghost server into one file, `dist-server/server.mjs`, and runs it on port 8787, where `npm run dev` looks for it. Run the two in two terminals to meet ghosts. [scripts/README.md](scripts/README.md) says how to deploy it. |
| `npm run package` | Builds, then zips the game for itch.io into `release/`, as the next version. |
| `npm test` | Runs the rules tests and a 500-game AI-vs-AI simulation. |
| `npm run typecheck` | Typechecks without building. |
| `npm run economy` | Lists the economy's sources and sinks, then simulates a good and a bad player for 10 minutes each, 200 times. Add `-- --minutes 20 --sessions 400 --show 3` to change the length, the count, or whose timeline it prints. |
| `npm run progression` | Runs a Monte Carlo of the redesigned run progression: hull, escalation, disengage tolls, loot and extraction. Add `-- clock` (or `calibrate`, `length`, `escalation`, `rewards`) to run one study. |
| `npm run wiki` | Rewrites [WIKI.md](WIKI.md), the reference page of every ship, persona, card and weapon, from `src/data/tuning.ts`. Run it after changing tuning.ts; a test fails until you do. |
| `npm run roster` | Plays 2000 seeded AI-vs-AI fights and scores each hull class and NPC persona (wins plus half the fights nobody won, so 50% is even), with the hull-vs-hull matchups and each persona's habits. Add config changes to compare them with tuning.ts: `-- HULLS.corvette.hull=14 HULLS.corvette.pool.scrambler=2`, or `HULLS.corvette.core=laser,lance,...` for a hull's core cards. |
| `npm run shots` | Takes screenshots of a seeded encounter at chosen turns into `shots/`: it starts its own dev server and headless Firefox, then stops both. `-- --seed 7 --turns 1,3,end` picks the encounter and the turns; `--watch` shows AI against AI. The same command gives the same pictures. |
| `npm run sound-lab` | Builds the sound lab into `lab/index.html`: every sound effect as the game plays it next to a draft you change, with sliders, a juice knob, waveforms and timed sequences. Open the file in a browser; it copies out the lines to paste into tuning.ts. |
| `npm run runs` | Plays 1000 seeded runs through the real run loop, the AI flying your ship and never extracting, and reports how many encounters a run survives (median, 10th and 90th percentiles), by who flies it and by hull class, and how fights go at each encounter number. Add config changes to compare them with tuning.ts: `-- RUN.hullScale=4`. |
| `npm run weapons` | Compares weapon band layouts (the damage each weapon kind deals at Long, Medium and Close) over the same 500 seeded AI-vs-AI fights: fight length, how fights end, wins by hull class, and where each kind fires. Add `-- two-band falloff` to run some layouts, `-- missile=1,0.5,0` to try a change to tuning.ts, or `--fights 1000`. |

[scripts/README.md](scripts/README.md) has more on each script: its options, what it prints, and how to add one. It also covers the slice commands (`npm run slice:*`).

To see the simulation's balance summary, run:

```sh
npx vitest run tests/sim.test.ts --silent=false
```

It prints one line: how many fights ended by hull damage, by one ship disengaging, or by both ships disengaging, and how many each side won.

## Tuning panel

Under `npm run dev`, press `` ` `` (backtick) to open a panel beside the game. It lists every number in `src/data/tuning.ts`: rules, card stats, hulls and deck pools, AI captains and screen timing.

- **Change a number** and the game uses it at once. Hull and deck changes apply from the next encounter, and run numbers from the next run (**New encounter** starts a new run). A changed box turns yellow; press Esc in it to put the file's value back.
- **Run sim** plays 500 AI-vs-AI encounters with the numbers you have now, next to the numbers in the file: how fights end, average length, and win rates by hull and by captain. Every run uses the same seeds, so any difference comes from the numbers.
- **Save to tuning.ts** writes your changes into the file, keeping its comments and layout, and the page reloads with them. Until you save, changes are kept in the browser, so a reload does not lose them. Then run `npm run wiki` to bring WIKI.md up to date.

Card text fills in its numbers from the card's stats (`'{damage} damage.'`), so it stays true as you tune. The panel is only in the dev server; `npm run build` and `npm run package` leave it out.

## How to play

1. **Draw and charge.** Your hand refills to 5, and you gain energy. Unspent energy carries over, up to a cap.
2. **Commit** face-down: as many cards as your energy covers, Thrust (in or out) and Brace, or Disengage, which costs hull instead: 1 at Long, 2 at Medium, 3 at Close. Before committing you can redraw once: pay energy to swap your whole hand for a new one.
3. **Resolve.** Both commits are revealed. A disengage resolves first: that ship leaves, the shots in flight toward it are lost, and the other ship wins. Otherwise everything resolves in order: maneuvers, sensors, shields, weapons.

Each weapon hits hardest at one range and lands after a delay: missiles (Long) land 2 turns later, kinetic shots (Medium) next turn, and energy weapons (Close) at once. A weapon fires at every range: one band from its own it deals half its damage, two bands off a quarter. Cards show their damage at each range. Shots in flight toward you show on the viewport's grid, stepping one band nearer each turn. Shields block anything landing the turn you play them, Point Defense destroys a missile, and Evasive Roll dodges a kinetic shot. Tackle cards (Web, Tractor, Scrambler) fire at Medium and Close and hold the enemy the next turn: Thrust costs more, they are pulled closer, or they cannot move or disengage. A Jammer breaks the Tackle on you.

Range also decides what your sensors reveal: the enemy's hull class at Long, its deck list at Medium, and its hand and pilot at Close. An Active Scan at Close also shows the enemy's stored energy. Once their hand shows, the THREAT number is the most damage it could launch this turn.

Most enemies are NPCs: one of a few personas, each with a name and habits of its own, flying any of five hull classes (Corvette, Frigate, Monitor, Interdictor, Ironclad; [WIKI.md](WIKI.md) describes each). Its name shows once you identify the pilot, and the log says how it tends to fight. With a ghost server, some are ghosts: another player's build from a run that ended, flown by the AI and named by that player's callsign, as a person would be.

### Controls

Everything works with a mouse, touch or the keyboard.

| Key | Action |
|---|---|
| 1–5 | Pick or unpick a card |
| Q / E | Thrust out / Thrust in |
| B | Brace |
| Space | Commit; after a fight, continue. On the title, start a run |
| C | On the title, roll another callsign (with a ghost server) |
| D | Put Disengage in your commit, or take it back out |
| R | Redraw: pay energy to discard your hand and draw a new one, once a turn |
| I | Open or close the deck inspector: your deck, hand, draw pile and discard, grouped by card |
| H | Open or close the how-to-play panel |
| M | Sound on or off |
| 1–9, Space, Esc | Loot and stash: pick a card, take it; on loot, Esc leaves it |
| F / X | Jump: fight on, or extract (bank your haul and stash a card) |
| Tab, arrow keys | Move focus |
| Enter | Press the focused button |

## Project layout

| Path | Contents |
|---|---|
| `src/data/tuning.ts` | Every card stat and tuning number. |
| `src/rules/` | The game rules in plain TypeScript, with no Phaser or DOM code, so a future server can reuse them. |
| `src/ai/captain.ts` | The AI controller. Each NPC persona flies by one of its captains. |
| `src/ai/sim.ts` | The AI-vs-AI simulation, used by the tests and the tuning panel. |
| `src/client/` | The Phaser screens, and the controller that turns player input into moves. |
| `src/dev/` | The tuning panel. Dev server only. |
| `src/server/` | The ghost server: stores the builds of finished runs and hands a few back. Plain Node, built to one file. |
| `scripts/package-itch.mjs` | Zips the build for itch.io. |
| `tests/` | Rules tests, the AI-vs-AI simulation, and checks that the tuning panel can save every number and that WIKI.md is current. |
| `WIKI.md` | Every ship, persona, card and weapon, with its numbers. Generated by `npm run wiki`. |

Moves come from a controller: the local player, the AI, or later a remote player. The rules never know which kind it is. The screens draw only from what one side is allowed to see, never from the full game state.

## Working on the code

- Every tunable number lives in `src/data/tuning.ts`: card stats, costs, timers and AI values. Write them as plain numbers (`damage: 3`, not `damage: 1 + 2`), so the tuning panel can save them.
- Keep `src/rules/` free of Phaser and DOM code.
- One feature per commit.

## Publishing to itch.io

1. Run `npm run package`. It builds the game, checks that the page loads its files by relative paths (itch.io serves the game from a subfolder), and writes `release/contact-unknown-<version>.zip` with `index.html` at its root. Each run takes the next patch version past both `package.json`'s and the newest zip's in `release/` (after `0.1.11.zip`, `0.1.12`), so no package overwrites another, and writes it to `package.json` and `package-lock.json`: commit those two (it prints the command). `npm run package -- --again` repackages the version `package.json` holds, over its zip.
2. On itch.io, create a project with **Kind of project: HTML**, upload the zip, and tick **This file will be played in the browser**.
3. Under **Embed options**, set the viewport to **1280 × 720** (the game scales to fit, keeping 16:9) and turn on the **Fullscreen button**. For tablets, tick **Mobile friendly** with **Landscape** orientation.

To give the itch.io build ghosts, host the ghost server over HTTPS first, then package with its address: `VITE_GHOSTS_URL=https://ghosts.example.com npm run package`. Without one, the build makes no network call. [scripts/README.md](scripts/README.md), The ghost server, has the steps.

## Design documents

- [SPEC.md](SPEC.md): the game design, and the source of truth.
- [LATER.md](LATER.md): features cut from the jam, with estimates.

## License

The code is under the [MIT License](LICENSE), © 2026 Michael Swanson.

The battle music is not: Sandevistan Shuffle is Carver Frazier's ([soundcloud.com/carver_frazier](https://soundcloud.com/carver_frazier)), in the game courtesy of him, and it is not in this repository. To build with it, put a copy at `src/assets/battle-music.mp3`; git ignores it. Without one, the game builds as before and fights play the theme.
