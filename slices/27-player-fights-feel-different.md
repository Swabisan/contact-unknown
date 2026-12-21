---
status: merged
branch: slice/27-player-fights-feel-different
worktree: .worktrees/27-player-fights-feel-different
port: 5200
started: 2026-12-21
merged: 2026-12-21
---
# A fight against another player can feel like a boss fight, and a playtest says whether it should

**From:** slice 24's For main (the owner: "something ominous like 'Something feels off about this ship', perhaps that's achieved by the existing tells, so it's a potential candidate for AB testing").


**As merged:** the owner dropped the A/B test in review (2026-12-21: "treat this slice as a normal feature, ominous always"). The cue always plays in a fight against another player; the title and Done-when below are the slice as first drafted.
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

### Review round 4 (2026-12-21)
You dropped the A/B test ("that was bad instructions, treat this slice as a normal feature, ominous always") and asked for more lines. This round replaces the Done-when's two variants, the switch and query of the first round, and its Running the playtest section, which no longer apply.

#### What changed
- **The cue always plays in a fight against another player**, and never in any other: NPCs and ghosts arrive at the ETA and never get it. `PVP.ominous`, the `?ominous` query and `ominousOn` are gone; nothing in src/, tests/ or CLAUDE.md mentions a variant now.
- **Eight more lines**, drafted in your voice for you to review, making sixteen. The new ones:
  - This sector is mine.
  - Last jump you'll ever make.
  - Lost, little ship?
  - Nothing personal.
  - Don't bother calling for help.
  - Hold still. This won't take long.
  - Pray your hull holds.
  - Smile for my targeting computer.

  The longest of all sixteen is still 33 characters, so each shows whole beside an unidentified Corvette. tests/terms.test.ts passes them.

#### How to see it
Two terminals in this worktree: `npm run server`, then `npm run dev` (port 5200). Open `http://localhost:5200` and `http://127.0.0.1:5200` (separate saves and callsigns), start a run in each and let both jump. After the interdiction, 2 s into the fight, the sting plays and the enemy's line types in beside the contact. `?live` (an NPC fought as a live fight, no server needed) and `?ghost` (a ghost in the first fight) show neither.

#### Evidence
- `npm run typecheck` and `npm test` (43 files, 436 tests: the variant test is gone) pass.
- `npm run shots -- --seats 2 --seed 9 --turns 1 --settle 9000 --out shots/always`, with no query (I looked at both): seat 1 shows "This is as far as you go.", seat 2 one of the new lines, "Nothing personal.", each beside "UNKNOWN · CORVETTE".
- `npm run shots:set -- --compare HEAD` against 95f3227: "All 373 pictures match the base's." The set holds no fight against another player, so nothing in it moved.

### Review round 3 (2026-12-21)
You saw the line fill its window "with generous room to spare ... another 30% before filling its space". The fixed 20 was the room in the worst case only. This round replaces round 1's call 1 (a fixed window of 20).

#### What changed
- **The window is the room the line has**, from where it starts to 12 px short of their hull's block (`ominousRoom` in fightLayout.ts), counted in characters each time the screen draws. Their side measures a character's width from the font itself, with a row of digits, then empties the line for the cue to type into. Beside "UNKNOWN · CORVETTE" that's 34 characters, beside "UNKNOWN · INTERDICTOR" 30, and beside the longest contact line a player can show, 18 (a 15-character callsign with UNKNOWN HULL).
- **So most lines no longer scroll** before Close names the pilot: all eight are 33 characters or fewer. Beside an Interdictor, "Nice ship. Shame about the pilot." scrolls three steps. When Close names a callsign mid-line, the contact line grows, and the line shows the end of what it has typed that fits.
- `OMINOUS.chars` is gone; `ominousRoom` replaces it.

#### Evidence
- `npm run typecheck` and `npm test` (43 files, 437 tests) pass.
- tests/fightLayout.test.ts: the room holds as many characters as end a gap short of their hull, and one more would cross that; it is at least 33 beside an unidentified Corvette and at least 18 beside the longest contact line. tests/ominous.test.ts: a render with less room shows the end that fits.
- `npm run shots -- --seats 2 --seed 7 --turns 1 --query ominous --settle 9000 --out shots/room-9000` (I looked at both): "This is as far as you go." and "I've been waiting for you." whole beside "UNKNOWN · CORVETTE", ending well clear of the HULL label; in round 2's pictures the second was scrolled to "een waiting for you.".
- `npm run shots:set -- --compare HEAD` against 5cda90e: "All 373 pictures match the base's." Variant A still moves no pixel.

### Review round 2 (2026-12-21)
You set the pace to 0.2 s a character ("around the sweet spot"), asked for the line to come from a list of the enemy's challenges and insults, and then for full text rather than placeholders. This round replaces round 1's 0.5 s pace and its single line.

#### What changed
- **The pace:** `UI_TIMING.ominous.charMs` is 200.
- **The list:** `TEXT.fight.ominous` is now a list, and each fight against another player draws one at random, with `Math.random` rather than the fight's or the run's random stream, so the draw changes nothing else in the fight or the run. The dev panel's WORDS tab edits each line (`TEXT.fight.ominous.0` and on); an edit shows from the line's next frame.
- **The lines**, drafted in your voice for you to review, the enemy speaking to you:
  - Going somewhere?
  - Wrong jump, pilot.
  - I've been waiting for you.
  - This is as far as you go.
  - You should have stayed docked.
  - Nice ship. Shame about the pilot.
  - I'll make this quick.
  - Nobody's coming for you.
  
  Three play on the interdiction (the first two, and "This is as far as you go."). None uses the glossary's retired words; tests/terms.test.ts checks. I took out your "I have a bad feeling...", since it's the player's voice rather than the enemy's: add it back to the list if you want it in the draw.
- **How long it stays:** the longest, "Nice ship. Shame about the pilot." (33 characters), types in over 6.4 s, scrolls 13 steps of those, holds 10 s and scrolls out in 3.8 s: gone about 22 s into the fight. The shortest, "Going somewhere?", is gone about 18 s in.
- Their side now draws the line empty, a line high, and the cue writes in what shows, since there is no one sentence to measure.

#### Evidence
- `npm run typecheck` and `npm test` (43 files, 436 tests) pass.
- `tests/ominous.test.ts` draws every line in the list in turn and checks each one types in whole, scrolled to its last 20 characters where it is longer.
- `npm run shots -- --seats 2 --seed 7 --turns 1 --query ominous --settle S --out shots/taunt-S`, for S = 4500 and 9000 (I looked at each): the two seats drew different lines, seat 1 typing "This is as far as y", seat 2 scrolled to "een waiting for you." and holding; each on the contact line's baseline, clear of the HULL label.
- `npm run shots:set -- --compare HEAD` against b2cc783: "All 373 pictures match the base's." Variant A still moves no pixel.

### Review round (2026-12-21)
You wrote the line, "I have a bad feeling..." (4a5d025), and asked for it to type in like dialogue: a character every 0.5 s, scrolling on once it reaches its most characters, holding 10 s, then scrolling out of view. This round replaces the first round's call 4 (the line stays all fight) and its room limit. The first round's record follows under its own heading.

#### What changed
- **The line types in, scrolls, holds and scrolls out.** A character every `UI_TIMING.ominous.charMs` (500); once it fills its window it scrolls on a character at a time, dropping one from the front for each new one; the last window holds `holdMs` (10000); then it loses a character from the front every 500 ms until nothing is left, and stays gone for the rest of the fight. Yours, 23 characters, takes 11 s to type in (three of those steps scroll), holds 10 s, and takes 10 s to leave: about 31 s in all, starting 2 s into the fight (`startMs`, was `ominousMs`). The sting still plays as the first character appears.
- **The window is 20 characters** (`OMINOUS.chars` in fightLayout.ts), the room beside the longest contact line a player can show, so the line never runs under the HULL label, whatever its length or the contact's. A test holds it there: tests/fightLayout.test.ts measures every callsign the word lists make on every hull, at the 0.6 em the monospace font draws. Your example, "I have a bad feeling about this...", would scroll exactly as you sketched it, ending on "eeling about this..." (the window's 20; your sketch has 21).
- **How it draws:** a render draws the line whole, to measure it, and hands it to the cue, which writes the visible words into it that frame and every frame after (`Ominous.place`, `update`), so the typing needs no redraw of the screen. `typedLine(text, chars, ms)` is the typing as a pure function of time. The contact line's place moved into fightLayout.ts as `CONTACT`, the same numbers.

#### Calls I made
1. **The window is fixed at 20, not the room that's free.** Before Close names the pilot there is room for about 35 beside "UNKNOWN · CORVETTE", so a line sized to the free room would rarely scroll, unlike your sketch. 20 is your sketch's width and fits every case. Say if you'd rather it use the room it has.
2. **It scrolls out at the typing pace**, 0.5 s a character, as I read "unshift out of view".
3. **0.5 s a character, as you said**, though that's slow for dialogue: games usually type at 30–60 ms. It is one number, `UI_TIMING.ominous.charMs`, which the dev panel's NUMBERS tab changes live.

#### Evidence
- `npm run typecheck`, `npm test` (43 files, 435 tests) and `npm run build` pass.
- `tests/ominous.test.ts` steps through your example sentence: "I", "I ", "I h", "I ha", "I hav", "I have" … "I have a bad feeling", then " have a bad feeling ", the hold, and the scroll out to nothing; a short line types in and leaves without scrolling; the cue writes the words into the line a render hands it, and each frame after.
- `npm run shots -- --seats 2 --seed 7 --turns 1 --query ominous --settle S --out shots/typed-S`, for S = 4000, 11000, 14500 and 26000 (seat 1 shown; I looked at each): "I have", typing; "I have a bad feelin", filling the window; "ave a bad feeling...", scrolled three and holding; "ad feeling...", scrolling out. Each ends clear of the HULL label. Live fights aren't the same picture twice.
- `npm run shots:set -- --compare HEAD` against 4a5d025: "All 373 pictures match the base's." Variant A still moves no pixel.

#### How to see it
As in the first round below (two browsers on `?ominous` with `npm run server` running): 2 s into the interdicted fight the sting plays and your line starts typing beside the contact. It is gone about 32 s into the fight.

### First round (2026-12-21)

#### What changed
- **The switch:** `PVP.ominous` in tuning.ts, `false` by default, so variant A, today's game, is what ships unless you flip it. `true` is variant B. Under `npm run dev`, `?ominous` turns B on and `?ominous=0` turns it off, whatever the switch says; a release build reads only the switch.
- **Variant B, in a fight against another player only:** 2 s after the fight first shows (`UI_TIMING.ominousMs`), a sting plays and a line appears beside the contact line, after a gap, in 12 px violet, on its baseline. The line stays for the rest of the fight.
  - **The line** is `TEXT.fight.ominous`, a placeholder for you to write: `'[write: a hunch about this ship]'`. Its comment holds the brief: a hunch that something is off about this ship, without saying who flies it.
  - **Its room is short.** About 30 characters fit until Close names the pilot, and about 20 after, beside the longest contact line (a 15-letter callsign on an Interdictor). Measured from the shots at 7.2 px a character. Your example, "Something feels off about this ship", is 35 and would run under the HULL bar; "Something feels off." is 20.
  - **The sting** is a new sound, `SOUNDS.ominous`: a low sawtooth groan sinking about two semitones over 2.9 s, with a sub an octave down, a little grit and echo. It ducks the music to 15% and lets it back about 1.7 s in, so the music seems to fall away around it. I couldn't listen to it. Tune it in the sound lab (`npm run sound-lab`, then open `lab/index.html`; it lists `ominous` with the rest).
- **Variant A** changes nothing: with the switch off, the code path never starts the cue. The screenshot set shows no pixel moved (Evidence).
- **New module:** `src/client/ominous.ts`, no Phaser: `ominousOn(search)` picks the variant; `Ominous` holds one fight's cue. EncounterScene resets it as each fight opens, starts it when a fight the server runs sends its first message, and checks it each frame; theirSide.ts draws the line. CLAUDE.md says so, and lists `?ominous`.

#### Calls I made (each easy to reverse)
1. **The trigger is a fight the server runs**, which is exactly "another player interdicted you". Every live player interdicts, and the interdiction always comes before Close, so identification adds nothing. The alternative, a second beat at identification, would also need a rule to keep ghosts out, since a ghost is identified the same way.
2. **The cue comes 2 s into the fight, not at the interdiction.** In hyperspace the wrench (`jumpInterdict`) and the drop-out's thump already sound; 2 s in, the sting plays alone, after the deal, and lands with the line it belongs to. Change `UI_TIMING.ominousMs` to move it (0 is the fight's first frame).
3. **The line sits on the contact line, not the sensors row.** The sensors row fills at Close (it ends near x 521 at level 3) and runs under "On them" when Tackle holds them, so a line after it would collide in some rounds whatever its length. The contact line's room is fixed by the HULL label, and you control it by what you write. The cost is the 20-character limit above.
4. **The line stays all fight**, rather than flashing and going.
5. **The sting is one sound with a music duck**, not a change of track. Starting the battle song at once was the other choice; I left the music's heat rule alone.

#### How to see it
Two terminals in this worktree: `npm run server`, then `npm run dev` (port 5200). Open `http://localhost:5200/?ominous` and `http://127.0.0.1:5200/?ominous` (the two hosts keep separate saves and callsigns). Start a run in each; both jump, meet and are interdicted. 2 s into the fight, the music dips under a low groan and the placeholder appears beside the contact. Drop `?ominous` from the addresses to see A: the same fight with nothing more.

To check that B stays quiet elsewhere: `http://localhost:5200/?ominous&live` (an NPC fought as a live fight, no server needed) and `http://localhost:5200/?ominous&ghost` (a ghost in the first fight; press E to close in until Close names its callsign). Neither shows the line or plays the sting.

#### Running the playtest
- **Builds:** set `PVP.ominous` to `false` for A or `true` for B before building each. Each client decides for itself, so A and B builds can share one server: when an A player meets a B player, only the B player gets the cue.
- **Players** need a live server and someone to meet, so B only shows when two testers jump at about the same time (the queue waits 10 s). Tell them nothing about the variants.
- **What to watch for:**
  - Whether B players notice the line or the sting at all, and when they first mention it.
  - Whether they read it as a hunch or as "this is a player". If they say "player" outright, B announces more than you want.
  - Whether they play the interdicted fight differently in B than in A: open with scans or Brace, hang back at Long, disengage sooner. A says what the interdiction alone does.
  - Whether the sting reads as part of the fight's music or as a glitch or a hit; whether it masks the deal's sounds.
  - After an interdicted fight, ask "did that fight feel different, and why?" in both variants.
  - In B, whether players start to expect the cue in every fight and feel let down by NPC fights. In A, whether anyone links the violet tear to a human opponent at all.

#### Evidence
- `npm run typecheck`, `npm test` (43 files, 432 tests) and `npm run build` pass.
- `tests/ominous.test.ts`: the switch and the query pick the variant; B's sting plays and its line shows once, `UI_TIMING.ominousMs` after a fight against another player first shows, and never again that fight; neither comes in a fight that isn't against a player, nor in A; each fight starts over. The existing `tests/pvpFlow.test.ts` holds that only a match interdicts the jump: a queue that met nobody, where the contact may be a ghost, arrives at its ETA.
- Screenshots (`shots/`, which git ignores; I looked at each):
  - `npm run shots -- --seats 2 --seed 7 --turns 1,3 --keys 1,2 --query ominous --settle 2600 --out shots/b`: both seats show the line beside "CONTACT: UNKNOWN · CORVETTE" in rounds 1 and 3. Live fights aren't the same picture twice.
  - `npm run shots -- --seats 2 --seed 7 --turns 1,2 --keys e --query ominous --settle 2600 --out shots/b-close`: at Close beside "COBALT ANVIL · CORVETTE". The 32-character placeholder just reaches the HULL label, which is the room limit above.
  - `npm run shots -- --seed 7 --turns 1 --query "ominous&live=1" --settle 2600` and `--query "ominous&ghost=1"` (and the same with `--turns 3 --keys e`, the ghost named at Close as "a player"): no line.
  - `npm run shots -- --seats 2 --seed 7 --turns 1,3 --keys 1,2 --out shots/base`: the same live fight in A, no line.
- `npm run shots:set -- --compare HEAD`, run on the working tree against this branch's base (f5000de): "All 373 pictures match the base's." Variant A moved no pixel.

## For main
- **SPEC, Hidden pilot:** add that a fight against another player, after the interdiction, plays a sting 2 s in and types one of the enemy's challenges or insults beside the contact (`TEXT.fight.ominous`, one drawn each fight); ghosts and NPCs never get it. The interdiction and this cue are the two tells of a human.
- **The slice's title and Done-when** still speak of a playtest and two variants. The owner dropped the A/B test (2026-12-21); record that when merging, or retitle the slice.
- **The sound lab artifact** needs a rebuild and update after merge: a new sound, `ominous`.
- **Noticed, not shot (inference):** at reveal level 4 (Close and an Active Scan), the sensors row reads "Sensors 4/4 at Close: hull class, deck list and hull, hand and pilot, stored energy.", 84 characters, which at 7.2 px each ends near x 629: past `SENSORS.w` (420) and into "On them" (x 556) when Tackle holds them.
- **If a line ever needs more room** than the contact line leaves (18 characters at worst, 34 beside an unidentified Corvette), scrolling covers it today; a row of its own would mean moving the sensors row and the deck list down about 16 px, which moves the tutorial's lit areas and most of the screenshot set: a slice of its own.
