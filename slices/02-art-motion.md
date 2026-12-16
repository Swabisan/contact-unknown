---
status: merged
branch: slice/02-art-motion
worktree: .worktrees/02-art-motion
port: 5175
started: 2026-12-16
merged: 2026-12-16
---
# The encounter screen comes alive: a hostile enemy color, motion, effects, icons and shaded ships

**From:** the art direction interview (2026-12-15) and HANDOFF's next list, item 0. Refined 2026-12-16 by the art session with the owner: the palette correction below, and card motion split off into slice 06 as a problem of its own.

## Goal
The owner wants "color and life" in the game, all drawn in code in the Dusk palette. The palette is in. This slice gives the screen its motion, combat effects, weapon-kind icons and shaded ships.

It starts with the owner's correction to the palette: "the enemy is always hostile". The first build showed the enemy cream until its pilot was identified, then pink. The owner meant pink for a third role. The enemy is now violet from the first turn, and pink marks sensors and intel.

## Done when
- **Palette:** the enemy is violet (about `#9b7bff`) from the first turn, and nothing changes color when its pilot is identified. Pink (`#ff4f8f`) marks sensors and intel: the sensors line, PILOT IDENTIFIED, and their deck list and hand once revealed. Energy weapons get a color clear of violet and pink, replacing lavender: show the owner a first try (a cold cyan, say) and let them pick at the playtest. The greybox palette gets the same roles.
- **Ambient motion,** inside the viewport: the stars drift, the enemy ship bobs, the active band's line pulses, and sensor static crawls.
- **Combat effects,** each played from its event: missile trails that arc in, kinetic tracers, energy beams, shield shimmer, hit sparks, and a real explosion. They run both ways: your shots going out and theirs coming in.
- **Kind icons:** each weapon kind has an icon (missile chevron, kinetic slug, energy bolt) wherever its color appears: hand cards, their hand and deck list, the deck inspector, the band labels and the shots in flight.
- **Ships:** all five hull classes are shaded vector art, with panel lines, palette-tinted shading, blinking running lights and engine glow. Each still reads at Long's small scale.
- In the greybox palette (P under `npm run dev`, or `?palette=greybox`) everything still makes sense: the kinds stay apart by icon, the sides by position and words.
- A turn resolves about as fast as before: effects overlap instead of queueing up.
- Every new timing and speed is a plain literal in tuning.ts (CLAUDE.md rule 1). Typecheck, tests (devTuning included) and the build pass.

## Out of scope
- Card motion (dealt, hover lift, flying to the commit, flipping at the reveal): slice 06. Cards keep their current drawing apart from the icons.
- Image files, the font, sound effects, and the other screens (title, loot, jump, destroyed).
- Text size and layout (slice 03), card tooltips (slice 04).
- Rules changes. Every effect comes from an event that already exists. If one seems to need a new event, write it under For main.

## Pointers
- SPEC, Screen, Art direction: the palette roles, the icons and the full Life list, with the reasons. Card motion in that list belongs to slice 06.
- One feature per commit (CLAUDE.md rule 2): the palette fix, ambient motion, combat effects, icons, then ships, or a similar order.
- **Palette:** `palette.ts` names every color by role in `P`, and the scene writes none of its own. `enemyColor(v)` in EncounterScene.ts picks `P.unknown` or `P.enemy` by `v.enemy.pilot`; it becomes `P.enemy` always. The `unknown` role either goes or becomes the intel pink, whichever reads cleaner. The comment over the HUD in `drawViewport` still says "Unknown-yellow until the pilot is identified".
- **Layers in EncounterScene.ts:**
  - `backdrop`, depth −1: space and the stars. It is drawn once per palette.
  - `layer`: rebuilt on every `render()`, so a tween on anything in it dies at the next render. The band lines (`drawViewport`) and the sensor static (`staticBlock`) live here today. To animate them, move them to something that persists, or redraw them from `update()`.
  - `ship`: persistent. `placeShip` tweens it between bands, a hit flashes its alpha, and `shipLeaves` and `shipExplodes` call `killTweensOf(this.ship)`. Put the bob, the lights and the glow on its children, so they and those tweens leave each other alone.
  - `shotLayer` (shot marks kept by key), `fx` (one-shot effects that remove themselves), and `overlay` on top.
- **Stars** must stay inside the viewport (`VIEW`). Wrapping them by hand avoids masks. Phaser 4 does masks as filters (`FilterList#addMask`); Phaser 3's `GeometryMask` examples don't apply under WebGL. Phaser 4's API differs from Phaser 3's in other places too, and most examples online are Phaser 3.
- **Effects:** `effect(ev)` switches on each event, and `playEffects` runs them with `UI_TIMING.effectGapMs` between them. Useful events:
  - `launched`: side, target, card, damage, and `lands` (the turn the shot lands).
  - `hit`: card, damage, blocked.
  - `shotDown`, `dodged`, `shieldsUp`, `destroyed`.

  Today only your launches draw anything (a straight `streak`); theirs show up as shot marks flying out of the ship in `placeShots`. `CARDS[id].kind` and `kindColor(id)` give the kind. Missiles launch at Long and land 2 turns later, kinetic shots land next turn, and energy hits at once; the effects can show that.
- **Timing:** timing numbers go in `UI_TIMING` in `src/data/tuning.ts` (moveMs, flashMs, floatMs, bannerMs, shakeMs, effectGapMs). Sizes that are only visual (star count, pixel offsets) stay in the client, as `STARS` does.
- **Ships:** `silhouette(scene, hull, color)` draws the five hulls (corvette, frigate, monitor, interdictor, ironclad), plus a diamond when the hull is still unknown. At scale 1 a ship is about 200 wide; `SHIP_AT` scales it to 0.42 at Long, 0.75 at Medium and 1.25 at Close. It is redrawn when the hull or the color changes (`shipLook`).
- **Icons:** `drawShotMark` draws the same triangle for every kind today. `card()`, `miniCard()`, the deck list (`countLines`) and `drawInspector` carry kind colors. Draw the icons as Graphics, not font characters.
- **Seeing it:** `?watch` plays AI against AI with random hull classes, so every effect turns up without playing by hand. The shared screenshot script isn't built yet (slice 01). Hand back with what the owner should look at, and with the dev-server command for them to run (README, Handing back).
- Sounds already play from the same events (`sfx.ts`). Leave them as they are.

## Hand-back
**Built 2026-12-16, in five feature commits and two small ones.** Nobody has looked at it on screen yet: there is no screenshot tool (slice 01), so the owner's playtest is the first look. What could be checked without a screen is under Evidence.

**What changed**
- **Palette** (`palette.ts`): the enemy is violet `#9b7bff` from the first turn, and nothing changes color when its pilot is identified; only the contact line's words change. The `unknown` role is now `intel`, pink `#ff4f8f`, on the sensors line, PILOT IDENTIFIED, and, once revealed, the deck list's frame and title, the HAND and ENERGY labels, and the frames of their hand's cards. Energy is a cold cyan `#5fdcff`, the owner's pick over mint at the playtest. The greybox palette has the `intel` role too.
- **Ambient motion** (`update()` in EncounterScene.ts): the stars drift sideways, nearer ones faster, wrapping inside the viewport, and the bright ones twinkle. The enemy ship bobs and rolls slightly. The active band's line breathes, and a ping runs out from the middle to the rails. Sensor static crawls sideways row by row, with a brighter scan line rolling down it.
- **Combat effects** (new `fx.ts`), both ways:
  - **Launch.** Your missiles climb away to the side and fade into the distance, since they land later; their missiles fly out of the ship trailing smoke. Your kinetic tracers fade halfway; theirs leave a tracer line. Energy weapons on both sides gather a charge.
  - **Landing.** Their marks come in from the grid when the hit, intercept or dodge arrives. Your missiles arc down onto them from high on one side, and your kinetic tracers come in from halfway. Energy beams fire on the hit.
  - **Defense.** Shields shimmer: an arc across your canopy, a shell round their ship. A shot stopped on a shield sends a ripple. Point defense tracers meet a missile and pop it, and a dodge jinks their ship aside or sends a tracer whipping past you.
  - **Endings.** A destroyed enemy goes in a flash, a flat shockwave, fireballs, sparks, tumbling hull debris, smoke and late blasts. Your own destruction is blasts and smoke along the canopy's bottom edge. An enemy that disengages streaks off to the horizon.
  - **Salvos.** A weapon dealing under 6 shows as a salvo of 3 (Swarm Missile, Autocannon); a heavier one as one big shot (Torpedo, Railgun).
- **Shot marks** now wait unseen at the enemy ship until their own launch effect sends them out, and a landed mark waits on the grid for its hit, intercept or dodge, then flies in from there. Anything no event claims (a shot escaped by a disengage) falls away after the turn, as before.
- **Kind icons** (new `icons.ts`): a chevron for missiles, a slug for kinetic, a bolt for energy, drawn as Graphics. They appear on hand cards, their hand and deck list, the deck inspector, the band names, the incoming shot marks (pointing down) and the YOUR SHOTS lines.
- **Ships** (new `ships.ts`): all five hulls redrawn as shaded vector art. Each plate shades from a lit top to a dark underside in violet over space, with a bevel and panel grooves, glowing windows and dark ports or launch tubes. Engine glow shows round the hull's edges and through the frigate's intakes and the interdictor's emitter. Running lights blink left then right, and a strobe double-flashes. Shields and Tackle nets fit each hull.
- **After the first playtest (2026-12-16), at the owner's request:**
  - The range lines no longer take the weapon kinds' colors. All three share a new palette role, `range` (a warm grey cream, `#cfc4ad`). The band you're in is drawn bright and pulses in it, with its name in white, so "you are here" is neutral. The icon by each band's name still shows, in its kind's color, the kind that hits hardest there.
  - YOUR HULL IS GONE is in a new `danger` red (`#ff3b3b`) instead of the enemy's violet. The other results keep their colors: yours, theirs, or white for none.
  - The `dusk-mint` candidate is gone.
- **Timing** in `UI_TIMING.ambient` and `UI_TIMING.fx` in tuning.ts, all in the dev panel's Screen timing section. `effectGapMs` and `resolvePauseMs` are unchanged, and effects overlap, so a turn takes as long as before. The one exception is a destroyed ship: the next step waits `fx.explodeHoldMs` (700) instead of one 140 ms beat, so the result box comes about half a second later and the explosion shows before the box covers it.

**How to see it.** In a terminal in this worktree, run `npm run dev -- --port 5175 --strictPort`, then open http://localhost:5175/?watch to watch AI against AI with random hulls, so every effect turns up. Play at http://localhost:5175/. P switches between dusk and greybox. Things to look at:
- At Long, whether each hull still reads, and whether the lights and glow are too much.
- An enemy missile: its mark should fly out of the ship as its launch sound plays, step down the grid, then dive at you on the turn it lands.
- An explosion, and whether `explodeHoldMs` is long enough before the result box, or too long.
- Greybox: kinds apart by icon, sides by position and words.
- Whether the static crawl or the band ping draws the eye too much. Speeds are in the dev panel (`ambient · staticCrawl`, `ambient · pulseMs`).

**Evidence**
- `npm run typecheck`, `npm test` (67 tests: devTuning finds and saves every new timing, wiki unchanged) and `npm run build` pass, rebased on main at bf69444.
- A throwaway harness in my scratchpad, not committed, loaded fx.ts, ships.ts and icons.ts through Vite's module runner, with `phaser` stubbed and every Graphics call recorded. It played every effect at Close and at Long scale, in a corner and at the edges, plus all five hulls and the unknown diamond for 6 seconds of animation, and all three icons upright and pointing down. Over 112,000 draw calls it found no NaN or infinite coordinate and no alpha out of range. `onEnd` fired exactly once per effect, nothing drew after it ended, and `clear()` dropped pending effects without calling them. All of it together makes 62 distinct gradients, against Phaser's cache of 256, so fading glows don't churn it.
- Not checked: how it looks, its frame rate, and the event-to-effect mapping in the scene. Those need the screen.

**Critic**
Run on 2026-12-16 (qwen3.5:9b through Ollama, 687 s, on a diff of about 39,000 prompt tokens). It returned no findings, so there is nothing to mark fixed or rejected. The model spent its whole output budget thinking (`done_reason: length`, 26,570 tokens), and its answer came back empty. In its thinking it raised one candidate after another and cleared nearly all of them itself. The one it kept coming back to without settling was the shot-mark lifecycle in `placeShots` (`unlaunched`, `landing`), and it misread two things there. It took `want` as built from your outgoing shots, and `placeShots` as running every frame. In fact `want` is built from `incoming`, and `placeShots` runs on each render. I traced the lifecycle again and found no defect: each mark is claimed by its launch or landing event or flushed at the end of `playEffects`, and `resetViewport` destroys whatever is left. I did not rerun it with other settings, nor after the owner's three revisions (range lines, danger red, dropping mint), which are small. The run is saved at /home/swabisan/dev/notes/critic-test/runs/20261216-025830-.critic-qwen3.5_9b.json. A diff this size may be more than this model can review within its output budget, which is worth knowing for the protocol.

## For main
- **SPEC, Art direction, the owner's playtest decisions (2026-12-16):**
  - Energy is cyan: replace "The energy color is picked at the playtest of the slice that builds this" with that.
  - The range lines are one neutral color, not the kinds' colors: "the range lines taking the weapon colors is a bit awkward". The band you're in shows by brightness and a pulse in that color. Two lines need rewording: the weapon kinds' colors no longer go on "the grid line of the band they fire at", and in the Encounter screen, a grid line is no longer "colored by the weapon type that hits hardest there". Its label's kind icon now carries that.
  - Danger red is a fourth accent, for your hull gone (YOUR HULL IS GONE). It may suit other "you are about to die" cues later.
- **SPEC, Art direction, a wording question:** "Everything a side does takes that side's color: … shots …" sits beside "the weapon kinds take … their shots in flight". The build follows the code that was here: projectiles (trails, tracers, beams, marks) are in their kind's color, and what a side does round them (shields, point defense, Tackle nets, blocked hits) is in the side's color. An explosion's fire is in the color of whoever caused it: orange when you destroy them, violet when they destroy you. The SPEC line could say so.
- **Slice 07:** the icons are `kindIcon(g, kind, x, y, size, color, alpha, down)` in `src/client/icons.ts`, and the scene's `icon()` helper wraps it. Its pointer to `shotList` is out of date: the YOUR SHOTS text list became one line per shot (`shotLine`) with a kind icon. Incoming marks now have a lifecycle (`unlaunched` → `launchMark`, `landing` → `takeLanding`) that ties them to the launch and landing effects; a redesign of `drawShotMark` can keep it, and only how a mark looks needs to change.
- **A bug from before this slice:** the enemy's Redraw banner ("ENEMY · Redraw: a new hand") never shows. The driver sends the `redraw` event with the `committed` step, and the scene plays effects only for `resolved`. A small fix for whichever slice touches the encounter flow next: handle `redraw` in the `committed` branch of `onEvent`, as `commitRejected` is.
- **Possible follow-up:** your shots in flight are still the YOUR SHOTS list, not marks on the grid. Slice 07 already covers where they go.
