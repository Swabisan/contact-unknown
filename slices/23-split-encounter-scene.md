---
status: building
branch: slice/23-split-encounter-scene
worktree: .worktrees/23-split-encounter-scene
port: 5196
started: 2026-12-18
---
# EncounterScene is split into modules by concern, and the fight looks and plays exactly as before

**From:** the owner, 2026-12-18: "I went to code review src/client/EncounterScene.ts and I think the code base needs a refactor, files are too big, too many things, there are sections that can literally just be moved elsewhere, so I need to run an architectural audit." The coordinator's audit the same day (below) found EncounterScene the one outlier; the owner: "draft and kickoff 23".

## Goal
EncounterScene.ts is 3,181 lines, with 32 imports and about 75 fields. Every other file in `src/` is 600 lines or fewer, and the rules, AI, run, flow and server are already split well. Whole sections of the scene can move out as they stand, and it keeps its own copies of the screen kit that every other screen shares. Make the scene readable: move each concern to its own module and share what is copied. **This is a refactor: nothing a player sees, hears or does changes.**

## Done when
- **EncounterScene.ts is about 1,200 lines or fewer.** What stays: the scene's lifecycle (`create`, `startEncounter`, `update`), the driver wiring (`onPending`, `onEvent`), `render()`, the viewport, your panel, the log, the result box and the card details. The audit's map, by method name (line numbers as of 2026-12-18):

  | Section | About | To |
  |---|---|---|
  | Combat choreography: `playEffects`, `effect`, `launchOut`/`launchIn`, `shotLands`, `closeIn`/`closeOn`, `strikeYou`/`strikeThem`, `intercepted`, `dodge`, `banner`, `float`, `flashRect`, the explosions, `underThreat`/`heatUp` | 450 lines (2343–2790) | a module of its own (`combatEffects.ts`?). fx.ts keeps drawing each effect; this picks which plays and when |
  | Card objects and the face-off: `syncHand`, `syncCommit`, `spotRow`, `faceOff`, `tagUnder`, `burst`, `clearFaceOff`, `makeCard`, `paintFace`/`paintBack`, `plate`, `flip`, `dealIn`, `toDiscard`, `dropCard`, `liftCards` | 440 (1885–2342) | `faceOff.ts`? |
  | The deck inspector: `drawInspector`, `drawKey`, `bandRow`, `miniCard`, `deckLine`, `cardGlyph`, `bandPair` | 240 (1716–1862, 3011–3097) | `inspector.ts`? |
  | The tutorial's wiring: `startGuide`, `guideChanged`, `autoplay`, `allowed`, `guideKey`, `leaveTutorial`, `drawGuide`, `guideArea` | 140 (546–685) | beside tutorialGuide.ts and TutorialOverlay.ts |
  | The draft: `picked`, `thrust`, `brace`, `disengaging`, `draft`, `resetDraft`, `tryDraft`, the toggles' rules | 130 (686–810) | a module with no Phaser, with tests, as flow.ts is |
  | Sentence builders: `statusText`, `wasteText`, `needs`, `tackleText`, `tackleOf`, `plateTexts`, `countLines` | 90 | screenText.ts, where CLAUDE.md puts the screens' sentences, with tests |
  | Sensor static: `staticBlock`, `drawStatic` | 105 (2906–3010) | fx.ts or a module of its own |
  | The layout constants: `VIEW`, `PANEL`, `LOG`, `BAND_Y`, `SHIP_AT`, `SHOT`, `PILE`, `FACEOFF`, `INSPECTOR`... | 65 (85–147) | a layout module the new modules share (no Phaser), as handLayout.ts is |

  The names in the last column are suggestions; the builder names the modules.
- **The kit is shared, not copied.** EncounterScene extends `Phaser.Scene`, not ui.ts's `Screen`, and keeps its own: the starfield (ui.ts's `Starfield` draws the same seed with other numbers: 220 stars over the screen, the fight's 160 in the viewport with a quiet zone and twinkle), `BOB`, `wave`, `Focusable`, `ButtonState`, `clickable`, `bar`, `graphics`, and the focus movement and ring (`moveFocus`, `focusToward`, `drawFocus`). Each lives in one place, used by both. Whether EncounterScene comes to extend `Screen` is the builder's call: `Screen` redraws everything on each change, while the fight keeps card and ship objects between renders.
- **No helper is defined twice** in `src/`:
  - `kindColor`: EncounterScene's is a word-for-word copy of cardList.ts's export.
  - `wave`: ui.ts, TutorialOverlay.ts, EncounterScene.
  - `RANGES = [0, 1, 2]`: rules/cards.ts, ai/captain.ts, client/screenText.ts.
  - `sum` and `clampRange`: rules/encounter.ts and ai/captain.ts.
  - `lerp`, `bend`, `Rect` and `Point`: fx.ts and projection.ts.
  - `rand`: fx.ts and EncounterScene.
  
  A rules helper stays in src/rules (CLAUDE.md rule 5: the client and the AI may import from the rules, never the other way). Two functions that share a name but do different things (describe.ts's `tackleText` and EncounterScene's) only need names that say which is which.
- **The pictures are byte-identical.** Before the first change, run this set of shots in the worktree and keep their hashes (`sha256sum shots/*.png`). Run it again after each move and at hand-back. Every PNG must match:
  - `--seed 7 --turns 1,2,3,end` (commits nothing: their shots land);
  - `--seed 7 --keys 1,2 --turns 1,2,3,end` (your cards fire, the hand deals and discards);
  - `--seed 7 --keys i --turns 1` (the inspector);
  - `--watch --seed 3 --turns 1,3,end`;
  - `--seed 7 --turns 1 --query palette=greybox`;
  - `--screen` title, first, ship, loot, jump, extract and destroyed (they share the kit);
  - `--screen tutorial` at every fifth step of `TUTORIAL_STEPS` and the last.
  
  The shots fire at commit prompts, so they miss the face-off and the resolution, which are most of what moves. If the set can't catch them, add an option to scripts/shots.mjs that also shoots partway through a round's resolution (game-clock milliseconds after the commit, say), add those shots to the set, and document the option in scripts/README.md. The game clock makes them repeatable too.
- **It plays the same by hand.** On the worktree's dev server (port 5196), check:
  - a fight from the title through loot and jump to a second fight;
  - card details by hover and by keyboard focus, and arrows and Tab across the hand, their deck list, the inspector and the log;
  - redraw, Brace, Thrust both ways, and disengage;
  - M, H and, under `npm run dev`, P and the tuning panel;
  - the music heating up to the battle song;
  - the tutorial from step 0 to the ship screen, and Esc out of it;
  - `?watch`.
- **One move per commit** (CLAUDE.md rule 3), with the hashes checked before each commit, so a slip bisects to one move.
- Typecheck, tests and `npm run build` pass. The new modules with no Phaser (the draft, the sentences) have tests.
- CLAUDE.md's layout section names each new module in a line or two, and EncounterScene's entry shrinks to what stays.

## Out of scope
- Any change to how the game looks, sounds, plays or reads: rules, tuning.ts, text.ts's sentences, timings, layout. Moving a sentence builder moves code; the sentences it fills stay as they are in text.ts.
- Slice 22's client half, now slice 24 (live PvP: the scene playing a fight the server runs, the queue, the round timer). It waits for this slice and starts from it. Leave the driver wiring in the scene in one place (`startEncounter`, `onPending`, `onEvent`): that's where it will plug in. Build nothing for it.
- Splitting the other large files (encounter.ts's one function per phase, text.ts, tuning.ts, fx.ts, cheatSheet.ts, projection.ts) beyond removing the duplicates above.
- Moving the visual constants (the stars, `BOB`, `SALVO`, `LAUNCHER`) into tuning.ts. CLAUDE.md rule 1 covers gameplay and timing numbers; these move as they are.

## Pointers
- **The kit:** src/client/ui.ts (`Screen`, `Starfield`, focus, `clickable`, `button`, `bar`), which every other screen extends.
- **Patterns to copy:** handLayout.ts, a layout module with no Phaser that tests read; flow.ts and screenText.ts, logic with no Phaser that tests walk.
- **What scripts/shots.mjs reads:** its `probe` reads the encounter scene's `view`, `pending` and `resultReady`, and the tutorial's `tutorialReady`. Keep those on the scene, or change `probe` with them (scripts/README.md, Screenshots, How it reads the screen). `window.__game` is set in src/client/main.ts under `npm run dev` only.
- **The state rule:** encounter state lives in the Encounter (CLAUDE.md rule 6), not in the scene; the scene's fields are screen state (objects, animation, the draft), free to move into the modules that use them.
- **The fight's order of drawing:** `render()` redraws `layer` on every change, and cards, the ship and shot marks live between renders (`syncHand`, `placeShip`, `placeShots`). Keep each object's layer and depth, or pictures change.
- **Slice 22's part 1** (the server's matching, fights and lobby) merged before this started (2dd732f) and touched no client file. Its parts 2–4 are slice 24, after this.

## Hand-back
<Builder: what changed, how to see it (port, seed, what to look at), and the evidence.>

## For main
<Builder: SPEC changes you want, follow-up slices, anything you noticed outside this slice.>
