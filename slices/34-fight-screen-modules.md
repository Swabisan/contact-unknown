---
status: merged
branch: slice/34-fight-screen-modules
worktree: .worktrees/34-fight-screen-modules
port: 5207
started: 2026-12-20
merged: 2026-12-20
---
# The fight screen's round timer and band labels live in modules of their own, and nothing is defined twice

**From:** slice 25's For main, read against the owner's code preferences (files and modules under about 300 lines, logic in pure functions, framework classes thin).

## Goal
EncounterScene.ts is back up to 1,334 lines since live PvP added its round timer. Slice 23 moved its other concerns out; two are left, and two small helpers are written twice.

## Done when
- **The round timer** (`drawTimer`, `timeUp`, the round fields, and the timer's drawing) is a module of its own beside cardTable.ts and choreography.ts. What it decides (time left, warning, when to commit) is a pure function, tested; the module only draws.
- **The band labels** (`bandLabel`, `revealBands`: each band's name, kind meters, Tackle and toll, fading in under the pointer) are a module of their own.
- **`css`** (a color number as '#rrggbb'), written in both HyperspaceScene.ts and ShipScene.ts, lives once in palette.ts beside `hex`.
- **One star recipe:** FIGHT_SKY (fightLayout.ts) and SCREEN_SKY (ui.ts) repeat the bright share, radius and alpha ranges and seed. One function builds both from what differs.
- **The pictures are byte-identical**, as in slice 23: its screenshot set, plus `?live` shots of the timer (`--query live=1 --during …`), hashed before the first change and after each move. One move per commit.
- Typecheck, tests and `npm run build` pass. CLAUDE.md names the new modules.

## Out of scope
- Any change to how the fight looks, sounds or plays.

## Hand-back
**What changed.** EncounterScene.ts went from 1,334 lines to 1,198. Each move is its own commit, and the screenshot hashes matched the baseline before each one.

| Moved | To | Lines |
|---|---|---|
| The round timer: `drawTimer`'s drawing, and the eight fields it kept (`roundEnds`, `roundTurn`, `timedOut`, `asLive`, `timerBar`, `timerCount`, `timerAt`, `commitFill`) | `roundTimer.ts`. Its clock is plain data (`RoundClock`), moved by pure functions at each event (`promptOpened`, `serverTimer`, `bothCommitted`, `ranOut`), which also decide when the fight's own timer commits (`roundIsUp`) and what is left, the warning and the countdown (`roundTime`), with tests. `RoundTimer` only draws. | 165 |
| The band labels: `bandLabel`, `revealBands`, `bandRows`, `bandShown` | `bandLabels.ts` (`BandLabels`) | 83 |
| `css`, in HyperspaceScene.ts and ShipScene.ts | `palette.ts`, beside `hex`, with a test | |
| FIGHT_SKY's and SCREEN_SKY's star rolls | `starrySky` in `starfield.ts`, which builds each sky from what sets it apart, with tests | |

What the scene keeps of the timer: one `clock` field, which it moves with the pure functions where each thing happens (a prompt opens, the server says how long is left, both ships commit), `timeUp` (committing your draft is the scene's), and the check in `update()`. CLAUDE.md names the new modules and says what each does; the scene's entry shrank to match.

**Judgment calls.**
- The `asLive` field is gone. Whether the fight keeps its own timer is now `RoundClock.own`, set as the fight starts. `thinking` is chosen from the same local.
- The COMMIT fill is now forgotten at the start of every render, beside the sensor static and the band labels. Before, a render with no view kept a reference to a destroyed object. Nothing on screen changes.
- **The star recipe keeps each sky's order of rolls.** The fight rolls a faint star's depth before its place; the screens roll it after its color (`depthFirst`). One order would move every star (slice 23 said the same). `Sky` keeps `star(rng)` because promo/render/viewport.ts rolls the fight's stars into other areas. `seed` left `Sky`, since every sky shares it. The fight's depth spread was written `0.7 - 0.25`, a hair off 0.45 in floating point. It is now 0.45, like the screens', and the pictures don't change.
- **One extra unification, its own commit:** `approach` (motion.ts), a value stepping toward a target. The hand cards' lift (`cardTable.lift`) and the band labels' fade each wrote it out. The arithmetic is unchanged.
- promo/starfield.mjs mirrors the screens' sky in plain Node. Only its comments changed, to point at `starrySky`.

**Evidence.**
- `npm run typecheck`, `npm test` (364 pass, up from 352: the round timer's clock, `approach`, `css` and the star recipe), `npm run build` and `npm run build:server` all pass.
- **Screenshots:** 340 PNGs from 41 commands, byte-identical to a baseline taken on the untouched code. I took the baseline twice and it matched itself. I reran the set after every commit. To check the set would notice the stars moving, I flipped the fight sky's roll order: seed 7's round 1 changed.
- I looked at the timer's pictures: the red countdown at 5, with COMMIT's fill draining red and the edge glowing; and the timer running out on an empty draft, which commits NOTHING into the face-off.
- **Live PvP through the server** (not hashed, since its pictures vary from run to run): `npm run shots -- --seats 2 --seed 7 --keys 1,2,3 --turns 1,2,end`. The server's timer drains COMMIT and the gutter in round 2. The fight runs 15 rounds to its end, and both seats go on to the next screen.
- **The set.** Run in this worktree. Each command needs its own `--out` folder, because fight pictures from different commands share file names. Six at a time, each with its own `--port`, the set takes about 70 s. With `D=200,700,1300,2200,2900,3200,3500,4000`, run each as `npm run shots -- --out shots/set/NN <args>`, then hash with `sha256sum`:
  - slice 23's set, all of it (its Hand-back lists the commands);
  - `--seed 7 --keys 1,2 --turns 1,2,3 --query live=1 --during $D` (the timer at the prompt, then draining while the contact thinks)
  - `--seed 7 --keys 1 --turns 1 --query live=1 --settle 21000` (the red countdown)
  - `--seed 7 --keys 1,2 --turns 1 --query live=1 --settle 25500` (a beat partway through a second)
  - `--seed 7 --turns 1,2 --query live=1 --settle 30500` (the timer runs out and commits your draft)
  - `--seed 3 --keys 1,2,3 --turns 1,2,3,end --query live=1 --during $D`
  - `--screen hyperspace --settle 3000`, `--settle 10750`, and `--query interdict=1` at `--settle 4300`, `5150` and `5500` (these draw with `css`; `--screen ship` does too)

**What the pictures can't show, so please play it.** Run `npm run dev` in a terminal in this worktree (port 5207) and check:
- the band labels: point at each, and its details fade in, then back out when the pointer leaves; not while the inspector (I) is open;
- the hand cards rising when picked and lifting under the pointer;
- `?live`: COMMIT's background and the gutter bar drain, and the screen's edge glows. At 10 s it all turns red, the edge beats and the seconds count down. A Redraw leaves the timer running. At 0 your draft commits by itself;
- a live fight: `npm run server` in a second terminal, and runs in two browsers (localhost and 127.0.0.1). The server's timer, and letting it run out;
- P under `npm run dev`: the greybox's starless sky, and the stars back on Dusk; the title's and the ship screen's skies.

The shots tool can't move a pointer, so hover is unchecked beyond the code reading the same.

## For main
- **EncounterScene.ts is 1,198 lines,** four times the 300-line ceiling. Candidates for a next slice like this one: the card details (`cardSpot`, `coverSpot`, `detailSpot`, `showDetails`, `drawDetails`, `play`, `stage`, about 120 lines); their side of the viewport (`drawViewport`'s HUD, deck list, hand and energy, and `threat`, about 100); the log (`drawLog`, `logNames`, about 60); the keys and focus movement (`onKey`, `moveFocus`, `focusToward`, about 70); and your panel (`drawPlayer`, about 85).
- **The shot set** lives only in the hand-backs of slices 23 and 34, as it did after slice 23. This slice ran it eight times. An npm script on main that runs the set in parallel, with an `--out` folder per command, and compares the hashes would let any refactor use it. Slice 23 suggested the same.
- **The shots tool can't point.** Hover (band labels, card lift, card details by pointer) shows in no picture. A `--point x,y` option, or pointer moves in `--keys`, would let a set catch those.
- **promo/starfield.mjs** copies the screens' star recipe by hand. Now that one function holds the recipe, the promo build could import it through Vite, as promo/render does.
- **Point-in-rect is written out twice,** in `BandLabels.update` and `EncounterScene.detailSpot`. A `contains(rect, point)` in geometry.ts would serve both. I left it, since it touches the card details, the next split's subject.
