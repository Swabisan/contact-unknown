---
status: merged
branch: slice/18-guided-first-fight
worktree: .worktrees/18-guided-first-fight
port: 5191
started: 2026-12-18
merged: 2026-12-18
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

**How to see it.** `npm run dev` in this worktree, http://localhost:5191. Press T or click TUTORIAL on the title. To see the first-launch offer, clear the site's localStorage (or open `?screen=first`), then press Space or START RUN. Esc leaves at any step. Under `npm run dev`, `?screen=tutorial&step=N` opens step N (from 0; the box's counter shows N+1/42), with the steps before it played for you.

**What changed.**
- `TUTORIAL` in tuning.ts holds the fight as data: both builds, each deck in the order it's dealt, and the enemy's five commits. `UI_TIMING.tutorial` holds the overlay's three timings.
- `src/client/tutorialFight.ts` (no Phaser) is the fight and its 42 steps.
  - It lays each deck in the draw pile in its listed order, so the deck order is fixed without a rules option. Each deck holds just the 12 cards the fight draws, so neither deck reshuffles, and the test checks the random stream is never drawn from.
  - The enemy is a scripted `Controller`.
- `src/client/tutorialGuide.ts` (no Phaser) walks the steps.
  - Each step belongs to one moment of one turn (the prompt, the face-off, the resolution, the fight's end), and may wait for a driver event (`launched`, `dodged` by a move, `tackled`, a pinned `hit`, `identified`).
  - A step then waits for Space or a click, or for the action it asks for. Any other action is refused, and the box shakes with the nudge sentence in place of the hint.
- `src/client/TutorialOverlay.ts` dims everything but the step's spot (a breathing frame), with the step's box beside it: counter, Esc link, sentence, hint.
- `EncounterScene` only gained hooks:
  - Each input asks the guide first.
  - The fight waits on the guide at the face-off, after each resolution and at the end.
  - A pinned card's details stay up.
  - It plays with no run, so the result's CONTINUE does nothing and the last step's START A RUN goes on.
  - Brace, Redraw, Disengage and Thrust out are never asked for, so they always nudge. H, M and P still work.
- Title: a TUTORIAL button beside START RUN, and T. On a first launch, Space or START RUN first shows an offer box: TUTORIAL (T), START RUN (Space), Esc back.
  - A first launch: the tutorial was never offered, and no run has left a record (a best score, a stash, a class launched in). The callsign doesn't count, since main's title saves one the first time it opens.
  - `bankedStore` saves `tutorial: 'offered'` when START RUN is pressed or the tutorial opens, and `'done'` when it is finished. Done stays done.
  - The tutorial never touches the run, streak, haul or best score.
  - Finishing goes to the ship screen (slice 20), where the first run starts. Esc goes back to the title (flow.ts, `tutorialScreen`).
- `scripts/shots.mjs`: `--screen tutorial --query step=N`, and screen file names carry their query.

**The fight, proposed for your approval.** You: frigate, hull 16. Enemy: frigate, Kesh Marrow (the reckless captain; the script flies it, not the AI), hull 30. Its hull is above the run's range, so the fight lasts five turns. The rules' log:
- **T1, Long.** You: Swarm Missile and Torpedo (all 6 energy). They: Swarm Missile and Railgun, all landing T3.
- **T2, Long.** You: one Swarm Missile, keeping 5 energy. They: Autocannon, landing T4.
- **T3.** You: Point Defense, Thrust in, Web, Railgun. They: Deflector.
  - Range goes Long to Medium.
  - Your Swarm (3 blocked) and Torpedo deal 10.
  - Point Defense downs their Swarm, and your move dodges their Railgun.
  - The Web lands, and your Railgun launches (7, lands T4).
- **T4.** You: Thrust in, Siege Lance. They: Thrust in, Pulse Laser.
  - Range goes Medium to Close.
  - Your move dodges their Autocannon.
  - Your Railgun hits for 7, pinned: they moved, but the Web held them.
  - Your Swarm hits for 4 and your Lance for 6. Their Laser hits you for 3.
  - Both pilots are identified.
- **T5, Close.** You: Pulse Laser, Autocannon, Deflector. They: Siege Lance.
  - Their 3 hull goes.
  - Their Lance hits you for 3 (3 blocked).
  - You win at 10/16.

**The steps, proposed for your approval.** Each step's sentence is in `TEXT.tutorial.steps`; the table gives its gist. Slots any step may use: {card}, {band}, {to}, {hand}, {energy}, {max}, {toll}, {hp}.

| # | Turn, moment | Points at | Waits for | Sentence (`steps.…`) |
|---|---|---|---|---|
| 0 | T1 prompt | viewport | next | `contact`: a contact at {band}; sensors show only its hull class, more as you close |
| 1 | T1 prompt | range lines | next | `bands`: Long, Medium, Close; each weapon kind hits hardest in its own band |
| 2 | T1 prompt | your hand | next | `hand`: {hand} cards, refilled every turn |
| 3 | T1 prompt | energy | next | `energy`: {energy} a turn, kept up to {max}; a card costs its pips |
| 4 | T1 prompt | Swarm Missile | hover it | `hover`: point at the {card} to read it |
| 5 | T1 prompt | its details | next | `details`: damage at each band, your band boxed, when it lands |
| 6 | T1 prompt | viewport | next | `projection`: the viewport shows the shot, its damage and turns to land |
| 7 | T1 prompt | Swarm Missile | pick it | `pick`: pick the {card}: its number or a click |
| 8 | T1 prompt | Torpedo | pick it | `spendAll`: a turn plays all your energy covers; pick the {card} too |
| 9 | T1 prompt | COMMIT | commit | `commit`: cards go face-down, theirs too |
| 10 | T1 face-off | viewport | next | `faceOff`: both commits turn over and resolve together |
| 11 | T1 resolved, on your launch | shots in flight | next | `inFlight`: theirs fall, yours climb; damage, and the ring is turns to land |
| 12 | T2 prompt | shots landing on you | next | `incoming`: a missile and a slug land next turn; each wears its counter's icon |
| 13 | T2 prompt | deck button | open the inspector | `inspect`: press I or click your deck |
| 14 | T2 prompt | the inspector | close it | `inspector`: deck, draw pile, discard; draw order hidden |
| 15 | T2 prompt | Swarm Missile | pick it | `keepEnergy`: fire one more from {band}, keep the rest: energy carries over |
| 16 | T2 prompt | COMMIT | commit | `commitAgain` |
| 17 | T3 prompt | shots landing on you | next | `bothLand`: both their shots land now, and your missiles on them |
| 18 | T3 prompt | Point Defense | pick it | `pointDefense`: it shoots down the hardest missile landing on you |
| 19 | T3 prompt | IN | Thrust in | `dodge`: your own move dodges the hardest kinetic shot landing on you |
| 20 | T3 prompt | the Railgun's dashed box | next | `dashed`: your move takes the fight to {to} if they hold still: a forecast |
| 21 | T3 prompt | Web | pick it | `web`: their moves dodge your kinetic shots too; a Web holds them next turn |
| 22 | T3 prompt | Railgun | pick it | `railgun`: hardest at Medium, lands next turn, while the Web holds |
| 23 | T3 prompt | COMMIT | commit | `commitAll`: all your energy is spent |
| 24 | T3 resolved, on your move's dodge | viewport | next | `stopped`: Point Defense downed the missile, your move dodged the slug |
| 25 | T3 resolved, on your Tackle | the "On them" line | next | `webbed`: their Thrust costs more next turn, and their moves won't dodge |
| 26 | T4 prompt | their deck list | next | `deckList`: at {band} sensors show their deck |
| 27 | T4 prompt | IN | Thrust in | `closeIn`: their slug lands now: Thrust in to dodge it and close |
| 28 | T4 prompt | Siege Lance | pick it | `lance`: energy hits hardest at Close and lands at once |
| 29 | T4 prompt | COMMIT | commit | `commitAgain` |
| 30 | T4 resolved, on your pinned hit | viewport | next | `pinned`: they moved, but the Web held them |
| 31 | T4 resolved, on identifying | their hand | next | `identified`: at {band} sensors identify the pilot and show their hand |
| 32 | T5 prompt | threat number | next | `threat`: the most their hand could launch at this band |
| 33 | T5 prompt | DISENGAGE | next | `disengage`: escapes every shot in flight, gives up the win, toll {toll} here |
| 34 | T5 prompt | Pulse Laser | pick it | `finish`: they have {hp} hull left |
| 35 | T5 prompt | Autocannon | pick it | `finishToo`: from Close a kinetic shot lands at once |
| 36 | T5 prompt | Deflector | pick it | `shield`: raise it against what they fire back |
| 37 | T5 prompt | COMMIT | commit | `commitAgain` |
| 38 | end | result box | next | `won`: destroyed; both ships took their damage at once |
| 39 | end | your hull | next | `hull`: in a run your hull never repairs |
| 40 | end | (centered) | next | `loot`: a kill gives a card and grows the haul; fight on, or extract to bank it |
| 41 | end | (centered) | START A RUN | `start`: that's the game: start your first run |

It covers the slice's whole first-pass list. Two choices are worth your look:
- The disengage step only points at the button. Disengaging in the tutorial would end it without the win, so the step teaches it without asking for it.
- The run's loot and jump screens aren't walked. The last steps say what they do, and the first real fight shows them.

**The words.** The slice left every sentence as a `[write: …]` placeholder. On 2026-12-18 the owner asked Claude to write them, so none are left (`grep -n '\[write:' src/data/text.ts` finds nothing). They are Claude's drafts in the game's voice, so reword any of them; no test reads their words. Where they are:
- `TEXT.title`:
  - `tutorial`: the TUTORIAL  T button.
  - `footerTutorial`: "T plays the tutorial".
  - `offer`: the first-launch box (FIRST TIME?, a two-line pitch, TUTORIAL  T and START RUN  Space, its footer).
- `TEXT.tutorial`:
  - `steps`: 40 sentences; `commitAgain` ("Commit.") serves four steps.
  - `hints`: the line under each sentence that says what goes on.
  - `nudge`: "Not yet." before the hint.
  - `leave`: "Esc leaves".
  - `startRun`: the last step's button.
- Screenshots of the longest ones (steps 12, 33, 40, the offer) show they fit their boxes. The offer's shot needed its state flipped for one run, since `--screen` can't press a key.

**Evidence.**
- `npm run typecheck`: clean.
- `npm test`: 19 files, 252 tests (after the rebase on main).
- `npm run build`: passes.
- `npm run wiki`: WIKI.md unchanged.
- `tests/tutorial.test.ts` (8 tests) walks all 42 steps with the scripted enemy and a simulated player, and checks:
  - each step shows once, in order, and the guide finishes;
  - each step refuses a stray action with a nudge;
  - every commit validates, with no `commitRejected`, and you win by hull on T5;
  - the taught events happen: the missile shot down, the dodge by a move, the Tackle, the pinned Railgun hit, the identification, the kill;
  - no shuffle happens;
  - `tutorialAt(N)` survives a JSON round-trip and matches a replay for every step;
  - every step has a sentence.
- `tests/flow.test.ts` adds four tests: the first-launch offer (a saved callsign alone still offers it), no offer once a class was launched, the tutorial touching no run and Esc going back to the title, and finishing saving done and opening the ship screen, whose run keeps the best score.
- `tests/state.test.ts` is untouched and passes.
- Screenshots, all text 12px or more:
  - `npm run shots -- --screen tutorial --query step=0`: the contact.
  - `--query step=5`: the details, pinned.
  - `--query step=20`: the Railgun's dashed box.
  - `--query step=25`: the Web's "On them" line.
  - `--query step=32`: the threat.
  - `--query "step=18&palette=greybox"`: the greybox reads.
  - `--screen first`: the title with the TUTORIAL button.

**Critic.** None run: main's slices/README.md says builders run no critic now.

**Known limits.**
- Tuning a card or hull TUTORIAL uses can break the script. `tests/tutorial.test.ts` says which step or turn fails. TUTORIAL stays out of the dev panel's roots, since its numbers are a script, not balance.
- A returning player who never extracted and never launched since slice 20 (so nothing of a run is saved) gets the offer once.
- `--screen first` shoots the title before the offer opens. The offer needs a key press, and `--screen` refuses `--keys`.

## For main

- **SPEC, Screen, Tutorial:** add the offer semantics. A first launch, with no record of a run, offers it before the first run. Pressing START RUN or opening the tutorial marks it offered, and finishing marks it done. The title's TUTORIAL (T) opens it any time, and it touches no run. It ends at the ship screen.
- **SPEC, Controls:** T opens the tutorial from the title. Esc leaves it.
- **scripts/shots.mjs** is main's tooling, and a builder changed it: `--screen tutorial` waits on the fight scene's `tutorialReady`, and screen file names now carry `--query` (`screen-tutorial-step-20-seed-1.png`). Worth a look.
- **Rebased on main** (2026-12-18, at the owner's request, after slices 19, 20 and 14 merged):
  - The tutorial ends at the ship screen.
  - TUTORIAL moved beside START RUN, because under it the title had no room for the callsign.
  - The first-launch test no longer counts the callsign.
  - The tutorial's script still plays on main's tuning.
  - The old branch is kept as `slice/18-pre-rebase`; delete it once you're happy.
- **Follow-ups, if you want them:**
  - Let `--screen` open the title's offer (a `?offer` sample, or `--keys` with `--screen`).
  - Have the loot screen's first visit point at the loot pick, after the tutorial.
