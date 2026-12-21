---
status: review
branch: slice/27-player-fights-feel-different
worktree: .worktrees/27-player-fights-feel-different
port: 5200
started: 2026-12-21
---
# A fight against another player can feel like a boss fight, and a playtest says whether it should

**From:** slice 24's For main (the owner: "something ominous like 'Something feels off about this ship', perhaps that's achieved by the existing tells, so it's a potential candidate for AB testing").

## Goal
Live players arrive with their run's hull and a human's play, so they are often the hardest fights. The owner wants to try saying so, and to compare that with saying nothing, in a playtest.

## Done when
- **Decided** (the owner, 2026-12-20): the interdiction stays a tell, "a subtle tell to subconsciously get the player thinking different, we're directing their attention" (SPEC, Hidden pilot). Variant B builds on it, so keep it subtle: B adds to the interdiction's cue rather than announcing a player outright.
- Two variants, picked by a dev query and by a tuning switch for a playtest build:
  - A, today: nothing more is said.
  - B, ominous: once a live player is identified, or interdicts you, a line on the sensors row or the contact line (a `[write: …]` placeholder; the owner's example: "Something feels off about this ship") and a distinct sting in the music or sound.
- Ghosts arrive at the ETA, as NPCs do, and B says nothing for them: only a live player interdicts.
- Hand-back says how to run each variant in a playtest, and what to watch for.

## Pointers
- src/client/HyperspaceScene.ts (the interdiction), src/rules/view.ts and types.ts (`seenPilot`), src/client/EncounterScene.ts (the contact line), src/client/music.ts and fightMusic.ts.

## Hand-back

### What changed
- **The switch:** `PVP.ominous` in tuning.ts, `false` by default, so variant A, today's game, is what ships unless you flip it. `true` is variant B. Under `npm run dev`, `?ominous` turns B on and `?ominous=0` turns it off, whatever the switch says; a release build reads only the switch.
- **Variant B, in a fight against another player only:** 2 s after the fight first shows (`UI_TIMING.ominousMs`), a sting plays and a line appears beside the contact line, after a gap, in 12 px violet, on its baseline. The line stays for the rest of the fight.
  - **The line** is `TEXT.fight.ominous`, a placeholder for you to write: `'[write: a hunch about this ship]'`. Its comment holds the brief: a hunch that something is off about this ship, without saying who flies it.
  - **Its room is short.** About 30 characters fit until Close names the pilot, and about 20 after, beside the longest contact line (a 15-letter callsign on an Interdictor). Measured from the shots at 7.2 px a character. Your example, "Something feels off about this ship", is 35 and would run under the HULL bar; "Something feels off." is 20.
  - **The sting** is a new sound, `SOUNDS.ominous`: a low sawtooth groan sinking about two semitones over 2.9 s, with a sub an octave down, a little grit and echo. It ducks the music to 15% and lets it back about 1.7 s in, so the music seems to fall away around it. I couldn't listen to it. Tune it in the sound lab (`npm run sound-lab`, then open `lab/index.html`; it lists `ominous` with the rest).
- **Variant A** changes nothing: with the switch off, the code path never starts the cue. The screenshot set shows no pixel moved (Evidence).
- **New module:** `src/client/ominous.ts`, no Phaser: `ominousOn(search)` picks the variant; `Ominous` holds one fight's cue. EncounterScene resets it as each fight opens, starts it when a fight the server runs sends its first message, and checks it each frame; theirSide.ts draws the line. CLAUDE.md says so, and lists `?ominous`.

### Calls I made (each easy to reverse)
1. **The trigger is a fight the server runs**, which is exactly "another player interdicted you". Every live player interdicts, and the interdiction always comes before Close, so identification adds nothing. The alternative, a second beat at identification, would also need a rule to keep ghosts out, since a ghost is identified the same way.
2. **The cue comes 2 s into the fight, not at the interdiction.** In hyperspace the wrench (`jumpInterdict`) and the drop-out's thump already sound; 2 s in, the sting plays alone, after the deal, and lands with the line it belongs to. Change `UI_TIMING.ominousMs` to move it (0 is the fight's first frame).
3. **The line sits on the contact line, not the sensors row.** The sensors row fills at Close (it ends near x 521 at level 3) and runs under "On them" when Tackle holds them, so a line after it would collide in some rounds whatever its length. The contact line's room is fixed by the HULL label, and you control it by what you write. The cost is the 20-character limit above.
4. **The line stays all fight**, rather than flashing and going.
5. **The sting is one sound with a music duck**, not a change of track. Starting the battle song at once was the other choice; I left the music's heat rule alone.

### How to see it
Two terminals in this worktree: `npm run server`, then `npm run dev` (port 5200). Open `http://localhost:5200/?ominous` and `http://127.0.0.1:5200/?ominous` (the two hosts keep separate saves and callsigns). Start a run in each; both jump, meet and are interdicted. 2 s into the fight, the music dips under a low groan and the placeholder appears beside the contact. Drop `?ominous` from the addresses to see A: the same fight with nothing more.

To check that B stays quiet elsewhere: `http://localhost:5200/?ominous&live` (an NPC fought as a live fight, no server needed) and `http://localhost:5200/?ominous&ghost` (a ghost in the first fight; press E to close in until Close names its callsign). Neither shows the line or plays the sting.

### Running the playtest
- **Builds:** set `PVP.ominous` to `false` for A or `true` for B before building each. Each client decides for itself, so A and B builds can share one server: when an A player meets a B player, only the B player gets the cue.
- **Players** need a live server and someone to meet, so B only shows when two testers jump at about the same time (the queue waits 10 s). Tell them nothing about the variants.
- **What to watch for:**
  - Whether B players notice the line or the sting at all, and when they first mention it.
  - Whether they read it as a hunch or as "this is a player". If they say "player" outright, B announces more than you want.
  - Whether they play the interdicted fight differently in B than in A: open with scans or Brace, hang back at Long, disengage sooner. A says what the interdiction alone does.
  - Whether the sting reads as part of the fight's music or as a glitch or a hit; whether it masks the deal's sounds.
  - After an interdicted fight, ask "did that fight feel different, and why?" in both variants.
  - In B, whether players start to expect the cue in every fight and feel let down by NPC fights. In A, whether anyone links the violet tear to a human opponent at all.

### Evidence
- `npm run typecheck`, `npm test` (43 files, 432 tests) and `npm run build` pass.
- `tests/ominous.test.ts`: the switch and the query pick the variant; B's sting plays and its line shows once, `UI_TIMING.ominousMs` after a fight against another player first shows, and never again that fight; neither comes in a fight that isn't against a player, nor in A; each fight starts over. The existing `tests/pvpFlow.test.ts` holds that only a match interdicts the jump: a queue that met nobody, where the contact may be a ghost, arrives at its ETA.
- Screenshots (`shots/`, which git ignores; I looked at each):
  - `npm run shots -- --seats 2 --seed 7 --turns 1,3 --keys 1,2 --query ominous --settle 2600 --out shots/b`: both seats show the line beside "CONTACT: UNKNOWN · CORVETTE" in rounds 1 and 3. Live fights aren't the same picture twice.
  - `npm run shots -- --seats 2 --seed 7 --turns 1,2 --keys e --query ominous --settle 2600 --out shots/b-close`: at Close beside "COBALT ANVIL · CORVETTE". The 32-character placeholder just reaches the HULL label, which is the room limit above.
  - `npm run shots -- --seed 7 --turns 1 --query "ominous&live=1" --settle 2600` and `--query "ominous&ghost=1"` (and the same with `--turns 3 --keys e`, the ghost named at Close as "a player"): no line.
  - `npm run shots -- --seats 2 --seed 7 --turns 1,3 --keys 1,2 --out shots/base`: the same live fight in A, no line.
- `npm run shots:set -- --compare HEAD`, run on the working tree against this branch's base (f5000de): "All 373 pictures match the base's." Variant A moved no pixel.

## For main
- **SPEC, Hidden pilot:** add that a playtest switch, `PVP.ominous` (off), gives a fight against another player a sting and a line beside the contact 2 s in, building on the interdiction; ghosts and NPCs never get it. Once the playtest settles it, record which variant stays.
- **The sound lab artifact** needs a rebuild and update after merge: a new sound, `ominous`.
- **Noticed, not shot (inference):** at reveal level 4 (Close and an Active Scan), the sensors row reads "Sensors 4/4 at Close: hull class, deck list and hull, hand and pilot, stored energy.", 84 characters, which at 7.2 px each ends near x 629: past `SENSORS.w` (420) and into "On them" (x 556) when Tackle holds them.
- **If the line needs more room** than 20 characters, it needs a row of its own. That means moving the sensors row and the deck list down about 16 px, which moves the tutorial's lit areas and most of the screenshot set: a slice of its own.
