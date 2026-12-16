---
status: draft
---
# The encounter screen comes alive: motion, effects, icons and shaded ships

**From:** the art direction interview (2026-12-15) and HANDOFF's next list, item 0. Planned as half a day, before the run loop.

## Goal
The greybox is gone; next the screen needs life, all drawn in code in the Dusk palette.

## Done when
- Ambient motion: stars drift, the enemy ship bobs, the active band pulses, sensor static crawls.
- Combat effects: missile trails that arc in, kinetic tracers, energy beams, shield shimmer, hit sparks, a real explosion.
- Card motion: dealt into the hand, lifting on hover, flying to the commit, flipping face-up at the reveal.
- Each weapon kind shows its icon (missile chevron, kinetic slug, energy bolt) wherever its color appears.
- Ships are shaded vector art: panel lines, palette-tinted shading, blinking running lights, engine glow, for all five hull classes.
- Everything still makes sense in the greybox palette (P under `npm run dev`).
- Every timing number is in tuning.ts (CLAUDE.md rule 1).

## Out of scope
- Image files, the font, sound effects, and the other screens (title, loot, jump, destroyed).

## Pointers
- SPEC, Screen, Art direction: the full list and the reasons behind it.
- Card motion needs the cards to become objects that persist between redraws (SPEC says so).
- Effects play from the driver's events (`onEvent`), as the sounds do; a screen never guesses what happened from views (CLAUDE.md rule 6).
- Colors come from `P` in palette.ts; the scene writes none of its own.
- The Interdictor and Ironclad got silhouettes on 2026-12-16, so there are five ships to shade.
- This is a lot for half a day. A main session may split it before it starts (ambient and effects; card motion; ships and icons).
