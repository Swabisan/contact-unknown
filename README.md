# Contact: Unknown

A card duel between two warships, in the browser. Each round you and the enemy pick cards face-down, then both sides reveal and resolve together. Missiles take two rounds to land, kinetic shots one, and energy weapons hit at once, so you watch the danger build as the ships close in.

![A fight at Close range](promo/screenshots/01-close-their-laser.png)

Made solo in a 5-day game jam with Phaser 4, TypeScript and Vite.

## Run it

You need Node 24.

```sh
npm install
npm run dev
```

Open http://localhost:5173. New to the game? Press **T** on the title for the tutorial.

- Add `?watch` to the URL to watch two AI ships fight.
- Press `` ` `` (backtick) to open the dev panel: change any number or any sentence live, and save it back to its file.

## How to play

A run is a string of fights in one ship. Damage carries over between fights.

1. Each round your hand refills to 5 cards and you gain energy.
2. Pick cards and actions face-down: weapons, shields, Thrust in or out, Brace, or Disengage to escape.
3. Both sides reveal, and the round resolves in this order: disengage, movement, sensors, shields, weapons.

Range matters. Each weapon type hits hardest at one range: missiles at Long, kinetic at Medium, energy at Close. The closer you get, the more of the enemy your sensors reveal.

Win and you loot a card from the wreck. Between fights you can fight on for a bigger haul, or extract to bank it as your score.

### Controls

Mouse, touch and keyboard all work.

| Key | Action |
|---|---|
| 1–5 | Pick a card |
| Q / E | Thrust out / in |
| B | Brace |
| D | Disengage |
| R | Redraw your hand (once a round) |
| Space | Commit |
| I | Deck inspector |
| H | How to play |
| M | Sound on/off |
| Tab, arrows, Enter | Move focus and press |

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Build the game into `dist/` |
| `npm run preview` | Serve the build from `dist/` |
| `npm test` | Rules tests and an AI-vs-AI simulation |
| `npm run typecheck` | Typecheck only |
| `npm run server` | Run the ghost server (see below) |
| `npm run package` | Zip the build for itch.io into `release/` |
| `npm run wiki` | Regenerate [WIKI.md](WIKI.md) after changing tuning |

There are also balance and art tools: `roster`, `runs`, `weapons`, `economy`, `shots` and `sound-lab`, `same-code`, which proves a change touched only comments, and `shots:set`, which proves a change moved no pixel. [scripts/README.md](scripts/README.md) covers each one.

## Ghost server (optional)

Runs that end can be saved to a small server, and later runs meet them as "ghosts": another player's ship, flown by the AI.

```sh
npm run server   # terminal 1, port 8787
npm run dev      # terminal 2, finds the server on its own
```

To give a release build ghosts, host the server over HTTPS and build with its address:

```sh
VITE_GHOSTS_URL=https://your-host npm run package
```

A build without an address makes no network calls. [scripts/README.md](scripts/README.md) has the deploy steps.

## Project layout

| Path | What's there |
|---|---|
| `src/rules/` | The game rules, in plain TypeScript with no Phaser, so the server can reuse them |
| `src/data/tuning.ts` | Every number: card stats, hulls, AI, timings |
| `src/data/text.ts` | Every sentence the player reads |
| `src/ai/` | The AI and the simulation |
| `src/client/` | The Phaser screens |
| `src/server/` | The ghost server |
| `tests/` | Vitest tests |

If you change the code, keep numbers in `tuning.ts`, words in `text.ts`, and Phaser out of `src/rules/`. The tests check all three.

## Publish to itch.io

1. Run `npm run package`. It writes `release/contact-unknown-<version>.zip` and bumps the version in `package.json`.
2. On itch.io, create an **HTML** project, upload the zip, and tick **This file will be played in the browser**.
3. Set the viewport to **1280 × 720** and turn on the fullscreen button.

## More docs

- [SPEC.md](SPEC.md): the full game design
- [WIKI.md](WIKI.md): every ship, card and weapon with its numbers
- [scripts/README.md](scripts/README.md): every script in detail
- [CLAUDE.md](CLAUDE.md): detailed notes on the code, kept for AI coding assistants

## License

The code is [MIT](LICENSE), © 2026 Michael Swanson.

The battle music, *Sandevistan Shuffle* by [Carver Frazier](https://soundcloud.com/carver_frazier), is not covered by the license and is not in this repo. Without it, fights play the theme music. If you have a copy, put it at `src/assets/battle-music.mp3`.
