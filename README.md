# Contact: Unknown

A browser card duel. Two warships make contact in uncharted space. Each turn both ships commit cards face-down, see only each other's energy signature, and then choose at the same time to engage or disengage. The closer the ships get, the more your sensors reveal about the enemy, and the more it costs to run.

Made in a 5-day solo game jam that started on 2026-12-14. The name is a working title. Built with Phaser 4, TypeScript and Vite.

## Status

- **Playable:** single encounters against the AI.
- **Not built yet:** the run loop (streak, haul, extraction), the loot, jump and destroyed screens, and multiplayer.
- **Known issue:** the action cards need a balance overhaul. In the AI-vs-AI simulation, most fights end with a ship disengaging, and few end by hull damage.

## Requirements

Node 24 and npm.

## Getting started

```sh
npm install
npm run dev
```

Open the local URL that Vite prints. To watch two AI captains play each other, add `?watch` to the URL.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Starts a dev server with hot reload. |
| `npm run build` | Typechecks, then builds the game into `dist/`. |
| `npm run preview` | Serves the built game from `dist/`. Run `npm run preview -- --open` to open it in a browser. |
| `npm test` | Runs the rules tests and a 500-game AI-vs-AI simulation. |
| `npm run typecheck` | Typechecks without building. |

To see the simulation's balance summary, run:

```sh
npx vitest run tests/sim.test.ts --silent=false
```

It prints one line: how many fights ended by hull damage, by one ship disengaging, or by both ships disengaging, and how many each side won.

## How to play

1. **Draw and charge.** Your hand refills, and you gain energy. Unspent energy carries over, up to a cap.
2. **Commit.** Choose cards and base actions (Thrust in or out, Brace) face-down. Each one costs energy. Each ship sees only the total energy the other committed: its signature. Decoys make a signature look bigger; they are the bluff.
3. **Engage or disengage,** both ships at the same time. Disengaging ends the encounter. The ship that disengages pays a cost that rises as the range closes: in cards from its hand, which the enemy loots, or in max HP.
4. **Resolve.** If both ships engage, the cards resolve in order: maneuvers, sensors, shields, weapons.

Range (Long, Medium, Close) decides which weapons can fire and what your sensors reveal: the enemy's hull class at Long, its deck list at Medium, and its hand and pilot at Close. An Active Scan at Close also shows the enemy's face-down cards.

### Controls

Everything works with a mouse, touch or the keyboard.

| Key | Action |
|---|---|
| 1–5 | Pick or unpick a card |
| Q / E | Thrust out / Thrust in |
| B | Brace |
| Space | Commit, engage, confirm a disengage payment, or start a new encounter |
| D | Disengage (once both signatures are shown) |
| Tab, arrow keys | Move focus |
| Enter | Press the focused button |

## Project layout

| Path | Contents |
|---|---|
| `src/data/tuning.ts` | Every card stat and tuning number. |
| `src/rules/` | The game rules in plain TypeScript, with no Phaser or DOM code, so a future server can reuse them. |
| `src/ai/captain.ts` | The AI controller. |
| `src/client/` | The Phaser screens, and the controller that turns player input into moves. |
| `tests/` | Rules tests and the AI-vs-AI simulation. |

Moves come from a controller: the local player, the AI, or later a remote player. The rules never know which kind it is. The screens draw only from what one side is allowed to see, never from the full game state.

## Working on the code

- Every tunable number lives in `src/data/tuning.ts`: card stats, costs, timers and AI values.
- Keep `src/rules/` free of Phaser and DOM code.
- One feature per commit.

## Publishing to itch.io

1. Run `npm run build`.
2. Zip the contents of `dist/`, so that `index.html` is at the root of the zip.
3. Upload the zip to itch.io as an HTML5 project.

The build uses relative asset paths, so it runs from the subfolder that itch.io serves it from.

## Design documents

- [SPEC.md](SPEC.md): the game design, and the source of truth.
- [LATER.md](LATER.md): features cut from the jam, with estimates.
