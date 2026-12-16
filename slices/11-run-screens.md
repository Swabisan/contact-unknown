---
status: building
branch: slice/11-run-screens
worktree: .worktrees/11-run-screens
port: 5184
started: 2026-12-16
---
# A run has its screens: title with how to play, loot, jump and destroyed

**From:** slice 05, split by the coordinator on main on 2026-12-16. Slice 10 is the run's state and flow; this is what the player sees between fights.

## Goal
SPEC, Screen: "Five screens: title and queue, encounter, loot (pick 1 of the enemy's cards), jump (fight on or extract), and destroyed (see your new build)." The run's choices (which card to loot, whether to push on, what to stash) are the game's push-your-luck, and they need room to be read. The title screen carries the one how-to-play panel SPEC allows instead of a tutorial, for the day-5 playtest with people who have never seen the game.

## Done when
- **Title:** the game opens on it. The name, your best score and stash card, a how-to-play panel, and a key and a button to start a run. Its first click or key also unlocks audio.
- **How to play:** one panel, reachable from the title and with a key during a fight. It covers the turn (draw, commit face-down, reveal), that you may spend all your energy in one turn, range and weapon kinds, disengaging and its toll, and the run (hull never repairs, extract to bank the haul). Its numbers come from tuning.ts, as `cardText` does for cards.
- **Loot:** after a kill, pick one card from the enemy's deck, each shown with its full text. It joins your deck.
- **Jump:** after a fight you survive: your hull, streak, haul and best score, and the next encounter number. FIGHT ON or EXTRACT. Extracting asks which card of your deck to stash, then banks the haul.
- **Destroyed:** what destroyed you, the haul you lost, your best score, and the new build you roll, then on to the next run.
- Every screen works by mouse and by keyboard (SPEC, Controls), reads in the greybox palette, and has no text under 12px.
- Every timing number is in tuning.ts (CLAUDE.md rule 1). Typecheck, tests and the build pass.

## Out of scope
- The queue (multiplayer), pilot usernames, ghosts.
- Run rules and numbers: slice 10. If a screen needs a rules change, write it under For main.
- Card details on hover across the encounter screen: slice 04. The loot and stash pickers show full card text on their own.
- A "next fight costs about X hull" estimate on the jump screen (SPEC, Progression numbers, suggests it): propose it under For main if it fits.

## Pointers
- **Depends on slice 10** for the run: `Run`, its loot, extract and new-run functions, and the flow in `startEncounter()`. Start after 10 merges, or alongside it: build each screen as its own Phaser scene in its own file, fed by a plain data object, and wire it to the run when you rebase onto 10. Until then a dev-only URL flag can open a screen with sample data.
- Today the whole client is one scene, src/client/EncounterScene.ts (about 2000 lines), registered in src/client/main.ts. Separate files keep this slice out of slices 06 and 10's way.
- Draw with the scene's vocabulary: colors from `P` (src/client/palette.ts) and no color of your own, icons from src/client/icons.ts, the hull classes from src/client/ships.ts. The destroyed screen's title is danger red (SPEC, Art direction).
- Card text: `cardText` in src/rules/describe.ts fills in the numbers. `describePilot` names the pilot.
- `drawResult()` in EncounterScene.ts says how the fight ended; the loot, jump and destroyed screens follow it.
- Audio: sfx.ts unlocks the audio context on the first pointerdown, and music.ts starts the loop.
- The art mood board (https://claude.ai/artifact/CfPbLyr8vcwjwMoM76Zuwe, private to the owner, 2026-12-16) has a "jump" rule among six proposals the owner hasn't picked from. Ask before leaning on it.

## Hand-back
<Builder: what changed, how to see it (port, seed, what to look at), the evidence, the critic's findings.>

## For main
<Builder: SPEC changes you want, follow-up slices, anything you noticed outside this slice.>
