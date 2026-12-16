---
status: building
branch: slice/02-art-motion
worktree: .worktrees/02-art-motion
port: 5175
started: 2026-12-16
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
<Builder: what changed, how to see it (port, seed, what to look at), the evidence, the critic's findings.>

## For main
<Builder: SPEC changes you want, follow-up slices, anything you noticed outside this slice.>
