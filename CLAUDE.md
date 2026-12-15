# Contact: Unknown (leading name)

5-day solo game jam, started 2026-12-14. [SPEC.md](SPEC.md) is the source of truth; [LATER.md](LATER.md) lists features cut from the jam.

## Spec summary

A browser card duel. Two warships meet in uncharted space. Each turn: both draw cards and gain energy, **commit** cards and base actions face-down (each side sees only the other's **signature**: the energy it committed), then **engage or disengage** at the same time. Disengaging ends the encounter: the ship that disengages pays cards (the enemy loots them) or max HP, and the cost rises as range closes. If both engage, cards resolve in order: maneuvers, sensors, shields, weapons. Range (Long, Medium, Close) sets what your sensors reveal and which weapons can fire. Decoys inflate the signature; they are the bluff.

A run is a string of encounters with one random build: win to raise your streak and haul, extract to bank it, die to reroll. Later: a Node + WebSocket server for PvP and ghosts.

## Engine and layout

Phaser 4 + TypeScript + Vite; Vitest for tests. Node 24.

- `src/data/tuning.ts`: the config file. Every card stat and tuning number.
- `src/rules/`: game rules in plain TypeScript. **No Phaser imports**; the server will reuse this code.
  - `encounter.ts`: the state steps. `view.ts`: what one side may see. `driver.ts`: runs a turn by asking two controllers.
  - `types.ts`: `Encounter`, the whole state of an encounter as one plain object (its random stream included), and `GameEvent`, one typed event per gameplay moment (hit, dodge, destroyed, looted, identified...). The rules record events in `Encounter.events`; `describe.ts` writes the log from them; the driver's `onEvent` hook hands each step's new events to the screen for sound and animation.
- `src/ai/captain.ts`: the AI controller. `src/ai/sim.ts`: the AI-vs-AI simulation, shared by the tests and the dev panel.
- `src/client/`: Phaser screens. `LocalController.ts` turns player input into controller answers.
- `src/dev/`: the dev tuning panel (DOM, not Phaser). `main.ts` loads it only when `import.meta.env.DEV`, so the release build leaves it out. `tunables.ts` addresses config numbers by path (`CARDS.laser.damage`); `tuningSource.ts` rewrites those literals in tuning.ts, and the `save-tuning` plugin in `vite.config.ts` calls it from the dev server.
- `scripts/package-itch.mjs`: zips `dist/` for itch.io.
- `tests/`: rules tests, event tests, a save-and-reload test for the encounter state, a 500-game AI-vs-AI simulation that prints balance stats, and a check that the panel can find and save every number in tuning.ts.

Moves come from a `Controller` (local player, AI, later remote). The rules never know which kind it is. Screens draw only from a `PlayerView`, never from the full state.

## Run locally

- `npm install`: install dependencies.
- `npm run dev`: dev server with hot reload. Add `?watch` to the URL to watch AI vs AI. Press `` ` `` for the tuning panel: edit any number live, run the sim against the file's numbers, save back to tuning.ts.
- `npm run build`, then `npm run preview -- --open`: build the game and open the built version in the browser.
- `npm test`: rules tests and the simulation. `npx vitest run tests/sim.test.ts --silent=false` shows the balance line.
- `npm run typecheck`
- `npm run package`: build, then write `release/contact-unknown-<version>.zip` for itch.io.

## Rules for working here

1. **Every tunable number lives in `src/data/tuning.ts`**: speeds, costs, timers, spawn rates, card stats, AI values. No other file holds a gameplay or timing number. Write them as plain literals (`damage: 3`), so the dev panel can save them; `tests/devTuning.test.ts` fails otherwise.
2. **One feature per commit.**
3. **Never add a feature listed in LATER.md without asking first.**
4. Keep `src/rules/` free of Phaser and DOM code.
5. **All encounter state lives in the `Encounter` object, as plain data**: no closures, class instances, Maps or module variables. `tests/state.test.ts` saves one as JSON mid-fight and fails if the reloaded copy plays differently.
6. **Every new gameplay moment gets an event**: a member of `EventBody` in `types.ts`, an `emit` where it happens, and its log text (or none) in `describeEvent`. Never write log text in the rules, and never make a screen guess what happened by comparing views.

## Decisions made beyond the spec

- Thrust is two actions, in and out. Range is one shared distance, and both ships' moves add up.
- Energy carries over: +3 per turn, capped at 6. The hand refills to 5 each turn.
- You engage or disengage only after both signatures are shown. The cards that pay the disengage cost come from your hand, picked by the ship that disengages; the rest of the cost comes off max HP.
- Reveal levels: 1 hull class (Long), 2 deck list (Medium), 3 hand (Close), 4 the enemy's face-down cards (Close plus Active Scan). Jammers lower the enemy's level.
- A win by hull damage does not yet pick a loot card; that waits for the loot screen.
- Card text holds no numbers: `{stat}` fills in the card's stat and `{s:stat}` pluralizes (`cardText` in `src/rules/describe.ts`), so text stays true when the numbers change.
- The pilot is identified once your reveal level reaches `TUNING.reveal.pilot` (3, the hand level), so a scan at Medium also identifies it. Once identified, it stays known for the rest of the encounter (`Encounter.identified`).

## Spec changes not yet applied

- **Pilot names** (SPEC, Multiplayer): the reveal shows the pilot's name (a player's username, or an NPC persona's name) instead of HUMAN or GHOST.
- **PICO-8-style look** (SPEC, Screen): art on a 320×180 grid scaled up by whole numbers, a 16-color palette, 8×8 icons; text at full resolution. Do it as its own commit. Which palette to use (PICO-8's 16 colors or another set) is still open.
- **Ghost lock-in timing** (SPEC, Multiplayer): ghosts imitate a human's commit timing. Do it with the "enemy has committed" indicator in the multiplayer work; local play has no lock-in tell yet.
