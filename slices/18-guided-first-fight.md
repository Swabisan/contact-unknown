---
status: building
branch: slice/18-guided-first-fight
worktree: .worktrees/18-guided-first-fight
port: 5191
started: 2026-12-18
---
# A new player learns by playing one guided fight

**From:** the owner, 2026-12-17: "the game tutorial also needs a rework, it's out of date and I want to present it differently", then "two prong approach, a guided first fight, and a visual cheat sheet on the home page outlining the core principles." This is the first prong; slice 19 is the cheat sheet. The interactive tutorial moved from LATER.md into the jam at the owner's call (SPEC, Screen, Tutorial).

## Goal
Players learn this game by doing it, and the screen now carries a lot: range lines, shots in flight, the face-off, card details, the projection and its dashed mark, Tackle pins. One scripted opening fight walks a new player through a turn at a time, pointing at each thing as it first matters. Afterwards they start a real run, and the cheat sheet (slice 19) is there to look back at.

## Done when
- **Offered, never forced:** the title offers the tutorial with a button and a key, and a first launch (nothing saved yet) offers it before the first run. It can be left at any step (Esc, back to the title). It touches no run, streak, haul or best score; finishing it is saved, with the best score, so it isn't offered again (still on the title).
- **The same fight every time:** your build and the enemy's are fixed data, and the enemy plays a script: a scripted `Controller`, so the rules never know (SPEC, Architecture). Deck order is fixed too, so the right cards come at the right turn. If that needs a rules option (a deck that isn't shuffled), add it as plain data, with `tests/state.test.ts` passing.
- **Steps:** each step points at one part of the screen (the rest dims), shows one sentence beside it, and waits for its trigger: a click or Space to go on, or the action it asks for (pick a card, Thrust, commit, hover a card, open the inspector). In a step that asks for an action, other actions are blocked with a nudge, not silently ignored.
- **What it teaches:** the builder proposes the step list and the scripted fight in Hand-back, and the owner approves it. First pass, from the core rules:
  - your hand and energy, and spending all of it in one turn;
  - committing face-down, and the face-off reveal;
  - the range lines and where each weapon kind hits hardest;
  - a shot in flight and its turns until impact;
  - card details on hover, the projection, and the dashed mark ("if they hold still");
  - a missile, and Point Defense stopping it;
  - a kinetic shot, and a move dodging it;
  - Tackle pinning a target for your kinetic shot (Web plus Railgun at Medium);
  - the threat number;
  - disengaging and its toll;
  - the run: hull never repairs, loot, extract. It ends by sending the player to start a run.
- **The words are the owner's** (CLAUDE.md rule 2): every step's sentence is a `'[write: …]'` placeholder in src/data/text.ts (`TEXT.tutorial`), saying what it must convey. Hand-back lists them all.
- Progress lives in the client; the encounter is plain data as ever (rule 6). Steps react to the driver's events (rule 7), never to differences between views. Every timing number is in tuning.ts (rule 1).
- Tests walk the whole script with the scripted enemy and simulated input, and check each scripted commit is one the rules accept.
- Screenshots of at least three steps: a dev-only `?screen=tutorial&step=N` (beside the other `?screen=` samples) lets `npm run shots -- --screen …` reach them. Typecheck, tests and the build pass. The greybox still reads; no text under 12px.

## Out of scope
- The cheat sheet: slice 19.
- Writing the words.
- Hints in later, real fights.
- Rules changes beyond a fixed deck order.

## Pointers
- `Controller` is in src/rules/driver.ts:18; `runEncounter` runs a fight with two of them. `LocalController.ts` is yours, `npcCaptain` (src/ai/captain.ts) the AI. tests/fixtures.ts builds encounters by hand for the rules tests, a model for the fixed opening. `newShip` shuffles the deck with the encounter's rng (src/rules/encounter.ts).
- The fight screen is src/client/EncounterScene.ts. The tutorial needs a way to dim all but one area, show a sentence there, and hold input to one action. Keep the scene's changes to hooks it calls; put the tutorial in its own files. src/client/ui.ts is the screens' kit.
- flow.ts writes where scenes go (title → fight → …): add title → tutorial → title (or straight into a first run). bankedStore.ts saves what outlasts a run; the "done" flag can join it.
- The `?screen=` samples are src/client/sampleScreens.ts; `npm run shots -- --screen NAME` opens one.
- Slice 19 builds the cheat sheet beside this, on the title and the H overlay. Both put a button on the title: whichever merges second rebases there.
- The owner has an uncommitted rewrite of the title's pitch stashed on main. Not yours; the title's layout just needs to fit their words when they land.

## Hand-back
<Builder: what changed, how to see it (port, seed, what to look at), the evidence, the critic's findings.>

## For main
<Builder: SPEC changes you want, follow-up slices, anything you noticed outside this slice.>
