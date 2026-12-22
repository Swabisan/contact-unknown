# Contact: Unknown (leading name): game spec

5-day game jam, solo (all roles). Claude is the main code generator, on the Pro ($20) plan. Written 2026-12-14.

**Name: leaning "Contact: Unknown"** (2026-12-14), not final. One web search found no game with that exact title, only several called "Contact". Avoid "Neutral Zone" (Star Trek) and "Knife Range" (too much of a reference).

**Terms** (chosen 2026-12-14, revised 2026-12-15): in-fiction words replace the poker working terms. **Disengage** replaces fold. Engage (hold) and the **signature** (bet) were cut on 2026-12-15 with the one-prompt turn. Poker remains an inspiration, but not the vocabulary.

## Pitch

Two warships make contact in uncharted space. In this browser card duel, the more you commit, the more you learn about your enemy. Winners loot, and losers start a new run.

- **Feeling:** competition, and the banditry itch.
- **Inspirations:** EVE Online, FTL, Star Traders: Frontiers, Slay the Spire, Death Roads Tournament, poker.

## Glossary

The words the player reads, one per mechanic, are the owner's (slice 21, 2026-12-18). `src/data/glossary.ts` lists each term, what it means in the rules, its name in the code, and the words it retires; WIKI.md prints it, and `tests/terms.test.ts` fails on a retired word anywhere the player reads. In short: a **round** is one draw, commit and resolve (the code's `turn`, which this spec's older prose also says); an **action** is a card or an **ability** (Thrust, Brace, Redraw, Disengage); **commit** is the verb and the button; **hull**, not HP; **range**, one step of it a **band**; weapons **fire** **shots**; Point Defense **shoots down**, and a dodge or a shoot-down **stops** a shot; Tackle **holds**; the other ship is the **enemy**, a **contact** on sensors.

## Core loop

**Every step closer buys information and raises the price of running.** The loop works at three scales.

### Turn (every few seconds)

One prompt per turn. (2026-12-15: the first playtest found that engaging was nearly always the answer and that two prompts a turn dragged, so the engage step and the signature were cut.)

1. **Draw and charge.** Your hand refills to 5. You gain 3 energy, which carries over between turns up to a cap of 6.
2. **Commit.** Both ships choose face-down: cards, Thrust (in or out), Brace, or Disengage. Against a human, you see the moment they lock in.
3. **Reveal and resolve.** Both commits are revealed at once.
   - **Disengage resolves first,** before anything else. The ship escapes, and the shots in flight toward it are left behind. Running gives up the reward, and the next encounter is tougher either way. It also costs more as range closes (decided 2026-12-15): a toll in hull, 1 at Long, 2 at Medium, 3 at Close, allowed at every range. A toll that would take your last hull is refused.
   - **Both disengage:** both ships leave, and nobody wins.
   - **Otherwise** everything resolves in one order of operations (slice 17, `resolveTurn`). Every effect belongs to one step, a step reads only what the steps before it settled, and ties go to the older shot:
     1. **Maneuvers:** a Jammer breaks the Tackle on its own ship. Station Keep holds the range; otherwise both ships' moves and the Tractor pulls on held ships add up and move the range once.
     2. **Sensors:** a Jammer cancels the other ship's Active Scan and Target Lock; Target Locks add to this turn's weapons.
     3. **Shields,** set before any shot lands: Brace and shield cards add up; Point Defense and Evasive Roll count the shots they stop; a ship whose own move goes somewhere dodges `moveDodge` kinetic shots unless Tackle holds it.
     4. **Weapons:** everything fires at the band the maneuvers left. Then every shot due lands: Point Defense takes the hardest missiles, Evasive Roll the hardest kinetic shots and a move the next hardest, and shields soak the rest, oldest shot first.
     5. **Hull:** both ships take damage at once.

     The screen's projected numbers come from running this same resolution (Screen, Projected numbers).
4. **Update the picture.** The new range, sensor results and shots in flight set what you'll see next turn.

Every turn you decide three things: how to spend your energy, whether to close in, and whether to stay or run.

### Weapons: time to impact

A weapon's type sets where it hits hardest and when it lands (2026-12-15). Every weapon fires at every range: full damage in its own band, half one band off, a quarter two bands off, rounded, at least 1 (steep falloff, decided 2026-12-15).

| Type | Hits hardest at | Lands | Counter |
|---|---|---|---|
| Missile | Long | 2 turns later | Point Defense destroys it |
| Kinetic | Medium | 2 turns later from Long, the next turn from Medium, at once from Close | Evasive Roll dodges it; so does a move of your own that goes somewhere (Thrust, Afterburner, Hard Reverse) |
| Energy | Close | the turn it fires | none; a shield, if you guess the turn |
| Tackle | Medium and Close only | the turn it fires; its effect applies next turn | a Jammer breaks it |

- A missile always gives two turns' warning and an energy shot none, wherever they fire; a kinetic shot's warning is set by the distance it fires from (2026-12-16, the owner, in slice 08). As range closes, the hardest-hitting shots are the ones you can't see coming. Shots fired on the way in can land together: a missile fired at Long, a kinetic shot at Medium and an energy shot at Close all land on the same turn. Danger builds up: each turn you handle what is already coming at you as well as what fires now.
- Range is checked at launch. A shot fired in range will land, whatever the range is when it arrives. A kinetic shot misses a ship that moves the turn it lands, if the move takes it somewhere: its own commit would move it from where the turn started, and the range changes (`TUNING.moveDodge` shots, stacking with Evasive Roll; 0 turns the rule off). A move the enemy's cancels, or that Station Keep holds, dodges nothing, so a dodge always costs your band, and keeping pace with a fleeing ship denies it (the owner, 2026-12-18, from a playtest). Missiles and energy shots aren't dodged by moving. A Tractor's pull isn't a move, and Thrust in at Close or out at Long goes nowhere, so it doesn't dodge (the owner's "option 2", 2026-12-17). A ship held by any Tackle (Web, Tractor or Scrambler) doesn't dodge by moving, so kinetic builds hunt with Tackle; Evasive Roll still dodges under a Web or Tractor, and a Jammer that breaks the Tackle frees the move again (the owner, 2026-12-17; slice 15).
- Slower weapons hit harder per point of energy, because the target sees them coming. Shields block any type, for the turn they're played.
- **Tackle** hinders the enemy's movement. A disengage resolves before anything else, so a Tackle can't stop one the turn it lands; its effect applies the next turn. **Web** raises the energy cost of the enemy's Thrust. **Tractor** forces the enemy to move a range band (it pulls them closer). **Scrambler** stops the enemy's Thrust and maneuver cards, and its disengage (decided 2026-12-15). A Jammer breaks the Tackle on its own ship the turn it is played, but not together with a disengage, which drops the rest of the commit.
- **Avoiding damage is a dilemma, not a problem.** Energy should not cover both dodging and attacking in the same turn. Moving out of a band costs energy, and weakens your own weapons for that band too. Dodging a kinetic shot by moving costs Thrust's energy and your band.
- Shots in flight toward you are always fully visible: their damage and the turns until impact.
- When either ship disengages, the encounter ends and every shot in flight is lost.

### Encounter (a minute or two)

- **Opening hook:** every encounter starts at Long range with the console reading **CONTACT: UNKNOWN**. The identification fills in as the range closes.
- Range is one shared distance, and both ships' Thrusts add together.
- Each reveal level shows more of the enemy:

| Level | Reached at | You see |
|---|---|---|
| 1 | Long | hull class |
| 2 | Medium | deck list, and their hull |
| 3 | Close | their hand, and **the pilot's name**: a player's callsign, or an NPC persona |
| 4 | Close + Active Scan | their stored energy: how much they can spend this turn |

  A scan raises your level by one for the next turn. Jammers lower the enemy's level. The enemy's hull is sensor information (2026-12-19, slice 24): at Long its bar is static, so a healthy ship tells you nothing about who flies it until Medium, or an Active Scan at Long. (The owner first chose Close, then moved it to Medium in review.) Once you've identified the pilot, you keep knowing who it is, even if your level drops later. Weapons fire only at certain ranges.
- **Reading danger:** the enemy's silhouette shows its hull class. A **threat number** shows the most damage the enemy's known cards could launch this turn at the current range. It needs their hand (level 3), and at level 4 their energy caps it. Shots in flight are shown on their own (see Weapons).
- **Target feel: short and lethal.** An encounter lasts 4–6 turns; most end by hull damage, and about 1 in 4 ends in a disengage. Tune the AI-vs-AI simulation toward this. (The 2026-12-15 sim before the redesign: about 10 turns, 88% ended in a disengage, 7% by hull damage. After it: 6.6 turns on average, median 6, 63% by hull damage, 37% in a disengage.)
- **The encounter ends** in one of three ways:
  - A hull reaches 0. The winner picks 1 card from the loser's deck.
  - One ship disengages. The other ship wins (what it gets is still open).
  - Both ships disengage.

### Run (a session)

1. Choose your hull class on the ship screen; its deck is rolled from the class's core and pool, and the screen shows each class's deck before you choose (the owner, 2026-12-17, slice 20; all five classes are open from the start, with no unlocks). Your stash card joins the deck if you have one. The stash card rides into every new run, after a death too, until an extraction replaces it.
2. Fight an encounter.
   - **Kill:** your streak goes up by 1, your haul grows, and you may pick 1 of four cards drawn at random from the enemy's deck (`RUN.lootChoices`; the owner's call, 2026-12-17, so the offer fits one row) to add to yours, or leave it and keep a lean deck. A pick you don't take lapses at the jump. Loot ignores the copy limit for now, so a deck can hold a fourth copy of a card (owner, 2026-12-17).
   - **The enemy disengages:** a win with nothing attached. Your streak goes up by 1, with no loot and no haul.
   - **You disengage, or both disengage:** no loot. Your streak and haul stay the same, and you have paid the toll in hull.
   - Either way, the next enemy is tougher.
   - **Destroyed** (mutual destruction included): your build, haul and streak are gone. Go back to step 1.
3. **Jump screen:** fight on (back to step 2), or extract. Extracting banks your haul as score and stashes 1 card of your deck for your next run (naming none keeps the stash you had), then you go back to step 1.

**Attrition** (2026-12-15): hull damage is permanent for the run, and nothing repairs it. Your hull is the run's clock, so the question is how far, not whether. A player should know whether their build works by encounters 3–5.

**Cards** (about 15 unique): Maneuver, Sensor, Shield, Weapon (missile, kinetic or energy) and Tackle (Web, Tractor, Scrambler). Decoys were cut on 2026-12-15 with the signature; new cards, including a cheap missile, take their place.

**Abilities** (the code's base actions) need no card and deal no damage:
- **Thrust** (costs energy): move one range band in or out.
- **Brace** (costs energy): gain a small shield.
- **Redraw** (costs energy, 2 to start; added 2026-12-15 as the Ready Room, renamed the same day): while committing, draw a whole new hand and discard the old one, then commit from the new hand. Once a turn. A clogged hand is an obstacle to play around, and this is how.
- **Disengage** (no energy): leave the encounter and give up its reward. Its toll in hull rises as range closes: 1, 2, 3. The button shows the toll at the current range.

## Goal

A run is a string of encounters played with one build: the hull class you choose, with a deck rolled from it.

- **Win** by reducing the enemy hull to 0 (you pick 1 of four cards drawn from their deck) or by making them disengage (a win with nothing attached: your streak goes up, with no loot and no haul). Your streak goes up by 1 and your **haul** grows. Your streak is your rank.
- **Escalation:** every encounter, won or disengaged, makes the next kill pay more, and enemies get tougher at each tier's first encounter (`RUN.tiers`: 3 and 5), with new enemy patterns rather than more hull (see Progression). Progression is horizontal for now; card upgrades or rarity are being considered.
- **Extract** from the jump screen between fights. Your haul is banked as score, you carry **one card** (the stash) into your next run, and the run ends. The stash holds one card, and the next extraction replaces it. The stash is a single on/off switch in the data file.
- Your best score is saved in the browser.

## How you lose

- Your hull reaches 0. Your build and haul are destroyed, your streak resets, and you choose a ship for a new run. Hull damage carries through the run, and nothing repairs it.
- Disengaging does not count as losing.
- PvP uses the same rules: the winner loots and the loser starts a new run.

## Progression

From the owner's progression worksheet (2026-12-15).

- **Design rule:** problems have a solution; dilemmas are dramatic. Every way to avoid damage should cost something you also want.
- **What getting further feels like:** *composition* (building a deck that works together, and timing launches so shots land together), *power* (big hits, and banked energy spent on one big turn) and *accumulation* (haul and streak rising while hull falls).
- **What grows:**
  - *Options* (horizontal): loot widens your deck. No card tiers yet.
  - *Difficulty:* every encounter brings new enemy patterns rather than more hull, which would make every hit count for less. First pass: encounters 1–2 face single-type decks (a missile boat that stays at Long, a brawler that rushes to Close); 3–4 mixed decks and Tackle; 5 and on, combo decks, captains that bank energy for one big turn, and wolves whose silhouette doesn't match their build. Built 2026-12-16 (slice 10) as tiers of hull classes and personas in tuning.ts (`RUN.tiers`): encounters 1–2 the Monitor and the Corvette; from 3 the Frigate and the Interdictor join; from 5 all five classes, and Tamsin Rook, the patient captain, joins the personas. The two early classes aren't strictly single-type (the Corvette's core carries a Tractor, and the Monitor's pool a Railgun): strictly single-type early contacts would need deck variants, which is new data. Wolves are not built.
    - *Hull classes for these patterns* (2026-12-16; WIKI.md has their decks): the **Monitor**, a missile boat at Long, with an Active Scan in its core (2026-12-19, slice 24: a reason to carry one, now that the scan shows the enemy's hull at Long); the **Corvette**, a brawler at Close; the **Frigate**, kinetic guns at Medium with a little of everything; the **Interdictor**, a Tackle ship that keeps you from running; the **Ironclad**, a shield ship with one big gun of each kind. Any persona flies any of them.
  - *The deck:* it only grows, and its size is a strategy. A lean deck is a hard counter; a big one is a sluggish jack of all trades.
- **Tensions:** swap to counter (the right move depends on range and what's in flight); push your luck (each fight pays more and risks everything gathered); attrition (no repair, so how far, not whether); extract or go deeper (the build is lost on death).
- **Strategies:** combo, cards that together do far more than apart, such as Tackle with Close-range energy weapons, or shots timed to land together. The tech strategy (skip fights to get strong first) is cut: running gains nothing, and the next enemy is tougher anyway.
- **Run length** is the rank. No repair caps how long a run can last.

## Controls

Mouse or touch (Phaser pointer events), plus full keyboard control. On a touch screen (a device whose main pointer can't hover), every key-only action has a button (slice 38): HOW TO PLAY and SOUND where the keys are listed, LEAVE in the tutorial, CANCEL while typing a callsign; a tap off the first-launch offer or an overlay goes back, and a tapped card shows its details until the next tap. Keyboard: **1–5** pick cards, **arrow keys/Tab** move focus (an arrow moves to the nearest card or button in its direction, so the keyboard reaches their hand, their deck list, the deck inspector and the log), **Space** commits, **D** toggles Disengage in your commit, **R** redraws your hand, **I** opens the deck inspector, **H** opens the cheat sheet (anywhere), **M** mutes. On the title, **T** opens the tutorial, and **Esc** leaves it at any step. After a fight, **Space** continues; on the loot and stash pickers, **1–9** pick, **Space** takes and **Esc** leaves or goes back; on the jump, **F** fights on and **X** extracts. Every action works with both. Accessibility here means reaching players through the browser, not screen-reader support.

## Platform and tech

- Browser game in landscape, designed for desktop and playable on tablets. The client is hosted on itch.io (HTML5).
- **Client:** Phaser + TypeScript + Vite. **Server:** Node + WebSocket.
- **Architecture rules:**
  1. The rules code is plain TypeScript with no Phaser in it, shared by the client and the server.
  2. Moves come from a **controller** (local player, AI or remote player). The rules code doesn't know which one it is.
  3. Every card stat and tuning number lives in **one data file**.
  4. The server is the referee. It holds both decks and sends each player only what their sensors reveal.
  5. Every sentence the player reads lives in **one text file** (`src/data/text.ts`), as plain text with named slots filled from the data file and the game state; names and card text stay with their numbers in the data file (added 2026-12-17, slice 13).

## Multiplayer

- **Queue:** if another human is waiting, it's live PvP. If no human joins within about 10 seconds, you fight a **ghost**: the AI flying a real player's saved build. Seed the ghosts with hand-made builds at launch. **Ghosts built 2026-12-17 (slice 14), without the queue:** a small HTTP server stores the build of every run that ends from encounter `GHOSTS.uploadFrom` on, extracted or destroyed (callsign, hull class, deck with its loot and stash card, the encounter it reached), and hands a few back, nearest that encounter first; it starts from 8 hand-made seed builds, stores no address; it counts each address's uploads in memory, `GHOSTS.server.uploads` in ten minutes at most, an IPv6 address by its /64, and checks every build against the rules. From encounter `GHOSTS.from`, a share of contacts (`GHOSTS.share`) are such builds (first guesses encounter 3, one in three; raised to encounter 2, one in two, for the owner's live playtest on 2026-12-18, since after the tuning pass a run lasts a median of 4 encounters), flown by a captain drawn from the tier, on an NPC's hull scale. The server's address is a build setting (`VITE_GHOSTS_URL`): a build without one plays as before, so the itch build is unchanged until the owner hosts it. The client never waits on the server or shows its errors.
- **Live PvP: built 2026-12-19 (slice 22, the server; slice 24, the client).** With a server up, every jump to a fight joins the queue. **Any two players** in the queue meet, wherever their runs are, the longest waiting first, and their fight starts at once (the owner, 2026-12-19, replacing slice 22's "within 3 encounters"); an empty queue waits `PVP.waitMs` (10 s) for someone, then you fight the contact you'd have met anyway. **The jump is travel to the next system:** a hyperspace cutscene with a navigation hologram counting down to its ETA (about 11.5 s) and your deck to read on the way. A player found **interdicts** the jump: it tears open early in the enemy's color and drops you into the fight. No skip, since a skip would let the wait tell. The server runs the fight with the rules' own code and sends each side only its own view and events. With no server, or one that is down, every jump is still the hyperspace jump: a short one (`UI_TIMING.jump.offlineEtaMs`, landing about 5 s in) that always arrives, with no queue, no interdiction and no skip (slice 28).
- **Hidden pilot:** nothing tells you whether a contact is a human or an NPC until Close range reveals the pilot's name, with one deliberate exception: a live player interdicts your jump, and the jump tears open in the enemy's color. NPCs and ghosts arrive at the jump's ETA. The owner chose to keep it (2026-12-20): a subtle tell that gets the player thinking differently about the fight ahead, directing their attention. After the interdiction, the fight against a player has a second tell (slice 27, 2026-12-21): 2 s in, a sting plays and one of the enemy's challenges or insults types in beside the contact (`TEXT.fight.ominous`, one drawn each fight). Ghosts and NPCs never get either. For a human, that's their **callsign**: typed on the title (a click, a tap or E), or rolled from word lists the owner writes (`TEXT.callsign`; C rolls another). Up to `GHOSTS.callsignMax` letters, digits and spaces. One check holds it at both ends (`checkCallsign`, slice 26), refusing the blocked words in src/data/blockedWords.ts, so the title says at once why one is refused and no screen shows one. The owner chose to run the filter at both ends (2026-12-21), so the word list ships in the game. Callsigns are unclaimed: two players may share one. A ghost shows exactly as a human would, by the callsign of the player whose build it is (slice 14). For an NPC, it's one of a set of premade personas, whose presentation conveys that the pilot is an NPC. There is no "enemy has committed" indicator (the owner, slice 22). With a server up, a contact fought after a queue that met nobody takes a person's time to commit (`PVP.think`) and fights under the round timer, so it behaves as a player would. The loot and destroyed screens name the pilot only if the fight reached Close; disengage earlier and you never find out. Both sides are in the same position. The difference between an AI with readable habits and an unpredictable human is part of the risk.
- **Round timer** in live fights, 30 seconds (`PVP.turnMs`). When it runs out, that ship commits the actions its player had picked, nothing if none, and stays in the fight (the owner, 2026-12-19). It drains COMMIT's background and a bar between the hands, the screen's edge glows while it runs, and the last 10 seconds count down in the viewport, in red.
- **Disconnect** (the owner, 2026-12-19, replacing "the AI takes over": a player's ship flown by the AI brings a player's hull into the other's fight): a dropped player's ship disengages at its first chance, and commits nothing while a disengage is blocked, so it can still be destroyed. The other player wins as from any disengage. For the player whose connection dropped, the fight ends as a free disengage: no toll, no win, no loss, and the run goes on at the hull they last saw.
- **Hosting:** a small VPS or hosting platform, not a home machine. The server needs TLS (wss://) because itch serves pages over HTTPS.

## AI

One AI with adjustable values, giving three captains: **reckless**, **cagey** and **patient** (keeps its weapons in hand for the range where they hit hardest, and shields meanwhile; added 2026-12-16 for SPEC's "captains that bank energy for one big turn": energy past the cap's headroom is lost, so a captain banks cards, not energy). Each NPC is a **persona**: a name the sensors reveal at Close, a line on its habits, and the captain it flies by. Any persona can fly any hull class, so an encounter is a ship and a behavior picked apart. The AI reads the shots in flight and the threat it can see, and its habits (when it closes, shields and runs) are tells you can learn. Bluffing with Decoys was cut with the signature on 2026-12-15.

## Screen

**Tactical-console look:** clean lines on dark space, one accent color per side, ship silhouettes, cards drawn as frames with an icon and text, and hidden information shown as sensor static. Text must be readable in the itch.io embed without browser zoom. (The PICO-8-style constraints, a 320×180 art grid, 16 colors and 8×8 icons, were dropped on 2026-12-15: in the first outside playtest the screen needed browser magnification on itch.io.)

**Art direction** (decided 2026-12-15, after a palette experiment and an interview with the owner):

- **Palette: Dusk.** Cream whites on a dark starfield, with orange, violet and pink accents. You are orange. The enemy is violet from the first turn to the last: it is always hostile, so its color never changes, and identifying the pilot changes only the words on the contact line. What a side does takes that side's color: its hull bar, energy, shields, point defense, Tackle, blocked hits and log lines, and the fire when it destroys a ship. Pink is the third accent, for sensors and intel: the reveal level, the pilot identified, and their deck list and hand once your sensors show them. Danger red, a fourth, marks your hull gone; it may suit other "you are about to die" cues later. The first: the card-details projection draws the shot an enemy card would fire at you in danger red, its kind shown by its icon (owner, 2026-12-17; slice 12). The weapon kinds take the rest of a sunset: missile gold, kinetic cream, energy cyan, on their cards, their icons and their projectiles (trails, tracers, beams and the shots in flight). The range lines share one neutral warm grey: the band you're in shows by brightness and a pulse, not by a kind's color. (Revised 2026-12-16, with the owner at the art slice's playtest. The first build showed the enemy cream until identified, then pink: the owner meant pink for a third role, and a hostile ship that changes color tells no story. Energy left lavender, too close to the enemy's violet, and cyan beat mint. The range lines first took the kinds' colors, which the owner found awkward.) Candidates tried and passed over: a navy NATO console, neutral steel, an amber CRT and neon synthwave.
- **Weapon kinds by color and icon.** Each kind also gets a small icon (missile chevron, kinetic slug, energy bolt) wherever its color appears, so the kinds stay apart for colorblind players and where kinetic cream looks like plain text. Under `npm run dev`, P switches to a greybox palette with no color at all: anything that stops making sense there needs a shape or a word as well.
- **Icons for the numbers** (2026-12-16): damage, timing and range read from one icon set wherever they appear (hand cards, band labels, shots in flight, their deck list and hand, the deck inspector), not from prose. A range band is its letter, L, M or C, in a key cap. Turns until impact are a number in a ring, a solid disc on the landing turn. A shot carries the icon of the card that can stop it (Point Defense's crosshair on a missile, Evasive Roll's swerve on a kinetic shot): dim, lit in the defender's color when the ship it flies at holds that card. No text on screen is under 12px, since the itch.io embed draws at 1:1.
- **All art drawn in code:** ships, icons and effects are Phaser shapes in the palette's colors, not image files. The silhouettes grow into shaded vector: filled shapes with panel lines, palette-tinted shading, blinking running lights and engine glow.
- **Life,** half a day of it before the run loop: ambient motion (drifting stars, the enemy ship bobbing, a pulse on the active band, crawling static), combat effects (missile trails that arc in, kinetic tracers, energy beams, shield shimmer, hit sparks, a real explosion) and card motion (dealt into the hand, lifting on hover, flying to the commit, flipping face-up at the reveal). Card motion needs the cards to become objects that persist between redraws. Built 2026-12-17 (slice 06): a card in hand keeps an id from draw to play (`Ship.handIds`), and its hover area is its resting place plus the lift, so a lifting card stays under the pointer.
- **Intuition through visual language** (the owner's direction from playtests, 2026-12-16): players want to read what is happening without prose. Make danger to the player loud and readable at a glance (what hits you, how hard, how soon) with dramatic animation, prefer shape and motion over text, and keep one visual language across cards, shots and effects. The face-off (Screen, below), the card-details projection and its action language, and danger red for the shots aimed at you are the first steps.

**Encounter screen** (redesigned 2026-12-15; the first playtest found the screen busy and hard to read, and the enemy panel and range strip went unused):

- **Cockpit viewport** (top): the view out of your cockpit, with the enemy's silhouette as the focal point. A perspective grid recedes to a horizon. At Long the enemy sits small near the horizon; at Close it sits low and large. Each grid line is a range band, labeled with its name and key cap; under the label, a row with each kind's strength there, Tackle's reach and the disengage toll stays faint until the pointer is over it. The band the ships are in is lit and pulses. Shots in flight move one grid line a turn: theirs fall down the right half, growing and brightening as they near and pulsing on the turn they land; yours climb the left half toward the enemy. A HUD shows the contact line (CONTACT: UNKNOWN until identified), hull class, the enemy's hull (from Medium) and the threat number. Revealed enemy information (deck list, hand, energy) sits in the viewport; hidden information shows as sensor static. Behind the grid, a starfield. Silhouettes are drawn in code (Art direction, above).
- **Projected numbers** (decided 2026-12-17 by the owner: "a topic of its own, let's nip it in the bud"; slice 17 builds it): every number or lit icon on the fight screen that predicts this turn's outcome follows the commit you are drafting, and assumes the enemy holds still and plays nothing, since their commit can't be known. That covers your weapons' damage, the threat number, their deck list's and hand's damage, and what your draft does to the shots landing on you. Where your draft or a known effect (a Tractor pull on you) changes a number from the here-and-now, it carries one mark, the same everywhere, and its words say what it rests on. Facts already fixed don't change: a shot's damage and turns until impact, the disengage toll (a disengage resolves first), the band labels, the face-off. Hidden information is never assumed: the threat stays "?" until their hand is revealed. The display reads the rules' own code, so it can't disagree with the resolution. Built 2026-12-17 (slice 17), which also settled: the status line's "N damage lands" follows too ("N damage lands, you take M"); a Target Lock in your draft dashes the weapon's box, as a moved band does; a shot your move would have dodged but for Tackle wears the Tackle glyph; a card the rules would refuse with your draft says why in its projection; a counter lights a landing shot only while it's still in your hand, not in your draft.
- **The face-off** (built 2026-12-17, slice 06; it replaces the old reveal banner): when you commit, your cards fly up into a row in the middle of the dimmed viewport, full size. At the reveal the enemy's cards drop face-down out of their ship into the row above yours and turn face-up one by one. Thrust, Brace, Redraw and Disengage show as plates beside the cards, NOTHING for an empty commit. Each weapon wears the mark of the shot it launched (its true damage after both ships moved, its counter lit if you hold it); the enemy's turn over with a burst and a thud, and one that lands this turn shakes the card and the view. The turn's results (hull, range, shots, log) appear after the face-off. It adds about 2 to 2.5 seconds a turn (`UI_TIMING.cards.holdMs` is most of it).
- **Your ship** (bottom): kept from the first build: HP, energy, hand, and the Thrust, Brace, Disengage and Commit buttons. The Commit button shows the energy the commit leaves, and the status line says to play every action your energy covers (2026-12-16, from the first outside playtest).
- **Log** (right column): kept.
- **Card details** (built 2026-12-16, slice 04; the owner chose a panel plus a projection): hovering or focusing any card shows it in full, wherever it appears: your hand, their hand and deck list once your sensors show them, the deck inspector, and every card the log names (underlined). The **detail panel** shares the log column: name, cost, type, the card's text, then its icons in words (damage at each band with yours marked, when it lands, what stops it, where Tackle fires). The **projection** draws the card's effect on the viewport in a shared **action language**: each effect is a verb (hit, move, hold, block, stop, see, jam, lock, free) with one glyph and one picture, so Web, Scrambler and Station Keep all read as holding movement. Your cards project from your canopy in orange, theirs from their ship in violet; your shots in their kind's color, theirs in danger red with the kind's icon on the mark (slice 12). Your draft counts (slice 16): your weapons' hand cards, panel and projection show what they would launch, Target Locks included, from the band your drafted moves and any Tractor pull would leave if the enemy holds still, and the enemy's cards are projected from there too. Where your own move changes the band, its box is dashed and the words say it rests on the enemy holding still. The Tackle cards, the cheat sheet's Tackle row and both Tackle lines say a held ship's moves won't dodge kinetic shots. Cards behind sensor static have no details. The abilities show details too (slice 29): pointing at or focusing Thrust, Brace, Redraw or Disengage docks its panel and projects it from the forecast with and without it, energy counted, so one you can't afford says why; an off button can still be focused to read. The action language gains two verbs, `redraw` and `escape`. A move this round, a card's or Thrust's, rings the kinetic shots it would dodge.
- **Deck inspector:** an overlay with your full deck, your draw pile and your discard, grouped by card so the draw order stays hidden. Open it from your deck counter or with a key.

```
┌─────────────────────────────────────────────────┬──────────┐
│ CONTACT: UNKNOWN · FRIGATE    HP ████░ 16       │ LOG      │
│ THREAT 7                                        │ T3 ...   │
│ ─────────────── · ────────────── LONG  missile  │ T3 ...   │
│               ╲    ◆    ╱                       │ T2 ...   │
│ ──────────╲──────────────╱───── MEDIUM kinetic  │ T2 ...   │
│      ╲   ▼ missile 5 · 1 turn ╱                 │ T1 ...   │
│ ──╲────────────────────────────╱ CLOSE  energy  │          │
│ their hand  ▒▒  ▒▒  ▒▒  ▒▒  ▒▒                  │          │
├─────────────────────────────────────────────────┤          │
│ YOU  HP ███████░░░ 11/14   energy ●●●○○○        │          │
│ [card][card][card][card][card]    [deck]        │          │
│ [◀OUT][IN▶][BRACE][DISENGAGE]  [COMMIT]         │          │
│ streak 3 · haul 450 · stash [card]              │          │
└─────────────────────────────────────────────────┴──────────┘
```

**Tutorial** (decided 2026-12-17 by the owner, replacing the how-to-play text panel, which had fallen out of date): two prongs. A **guided first fight** walks a new player through a scripted opening encounter, a turn at a time; it moved from LATER.md into the jam at the owner's call. A **visual cheat sheet** on the title screen sets out the core principles, icons first; H opens the same sheet in a fight. **Built** (slices 19 and 18, 2026-12-17 and 18): the guided fight is one fixed five-turn fight (`TUTORIAL` in tuning.ts: both builds, each deck in the order it's dealt, the enemy's scripted commits) in 42 steps, each pointing at one part of the screen and waiting for the player to read it or do what it asks; any other action is refused with a nudge. A first launch, with no record of a run, offers it before the first run; pressing START RUN or opening it marks it offered, and finishing marks it done. The title's TUTORIAL (T) opens it any time. It touches no run, streak, haul or best score, and it ends at the ship screen, where the first run starts. **The owner writes every word** the player reads (2026-12-17); builders leave marked placeholders (CLAUDE.md rule 2).

**Six screens:** title and queue, encounter, loot (pick 1 of the enemy's cards), jump (fight on or extract), destroyed, and the ship screen (choose the hull class a run starts in, seeing the deck it brings; built 2026-12-17, slice 20: after START, and after the destroyed screen). Built 2026-12-17 (slice 11), without the queue: the title shows your best score and stash card, and the cheat sheet (Tutorial, above; built 2026-12-17, slice 19) beside START RUN; **H** opens the same sheet over a fight or any screen between fights. The sheet shows the turn's resolve steps in `resolveTurn`'s order (`RESOLVE_STEPS` in src/client/screenText.ts), so a change to the order changes both (`tests/resolveSteps.test.ts` holds them to it). After a fight, the result box says how it ended, and CONTINUE opens the loot screen (after a kill), then the jump, or the destroyed screen. Extracting asks which card of your deck to stash. The loot screen's cards lift under the pointer as a hand's do, and its first visit ever points at them, as the tutorial points (slice 30). The destroyed screen shows the wreck of the ship you flew, broken in two and drifting (slice 30). A card shown in full anywhere is slice 04's detail panel.

**Assets:** ships, icons and effects drawn in code (Art direction, above), sound effects made in jsfxr, one free font, and two pieces of music: the theme loop on the title, and in fights a song by a friend of the owner's, used with their permission (2026-12-18), whose ambient bridge plays between fights and as a fight opens, until the first hull damage, a shot fired at you, or a revealed hand that threatens a share of your hull (`MUSIC.heat`) turns it to the song itself.

**Credits:** the title's CREDITS button opens them over the title: game developed by Michael Swanson (a link to his GitHub), and music courtesy of Carver Frazier (the track's title, Sandevistan Shuffle, and a link to his SoundCloud). The build ships the bundled libraries' licenses (Phaser's MIT notice) as licenses.md.

## Token budget

**Unit:** millions of tokens Claude Code processes per feature, input (including re-read context) plus output. The absolute numbers could be off by 2–3× in either direction; the relative sizes are more reliable.

| Single-player foundation | Est. |
|---|---|
| Project setup + first itch upload | 0.5M |
| Rules code: turns, range, energy, engage/disengage, base actions, tests | 3M |
| Card data (about 15 cards) | 0 if written by hand |
| AI: 2 captains with bluffing | 1.5M |
| Encounter screen + keyboard navigation | 4M |
| Title, loot, jump and destroyed screens | 2M |
| Run loop: streak, haul, escalation, extraction, stash | 1.5M |
| Game feel: reveal animations, sound effects | 1.5M |
| Buffer (~20%) | 3M |
| **Subtotal** | **~17M** |

| Multiplayer | Est. |
|---|---|
| Server: queue, rooms, referee running the rules code | 3M |
| Client networking + queue screen | 2M |
| Ghost fallback | 1M |
| Turn timer + AI takeover on disconnect | 1M |
| "Enemy has committed" indicator | 0.2M |
| Hidden pilot: human-like ghost timing, identity revealed at Close | 0.6M |
| Hosting + wss + itch embed | 1.5M |
| Buffer | 1.5M |
| **Subtotal** | **~11M** |

**Total: about 28M.**

**Measure on day 1.** The rules code is about 1/9 of the total. Note your weekly usage before and after building it, then multiply the percentage it used by 9. If the result is over about 80%, cut from this list, top first, until it fits:

1. Game feel scaled back to one reveal animation (saves about 1M)
2. Ghosts fly random builds instead of real players' builds (about 0.7M)
3. Extraction banks score only, with no stash card (about 0.5M)
4. Live PvP becomes async ghosts only (about 5M)
5. No server; play against the local AI only (about 10M)

Anything cut moves to LATER.md.

**Build order:** local AI, then server and ghosts, then live PvP. Async ghosts are built (2026-12-17, slice 14); the WebSocket server, the queue, the turn timer, the "enemy has committed" tell and ghost lock-in timing are the live-PvP step. Every step leaves a game you can submit.

**Ways to stretch the budget:**
- Build with Sonnet.
- Run `/clear` between features.
- Do the zero-token work by hand while waiting out a limit: card data, balance tuning, jsfxr sound effects, assets, how-to-play text.
- Check when your weekly reset happens; one may fall inside the jam.

## Day plan

| Day | Work |
|---|---|
| 1 | Project setup and first upload; rules code and tests. **Take the budget measurement.** If the bare loop isn't fun, nothing later will fix it. |
| 2 | Encounter screen, AI captains |
| 3 | Other screens, run loop, server, ghosts |
| 4 | Live PvP, turn timer, disconnect handling, polish |
| 5 | Playtesting and tuning only, no new features. Watch 2 friends play for 5 minutes and note where they stop. Tune in the data file by hand. Final upload. |

**Measures:** whether players choose to replay, and whether the challenge suits them.

## Deliberately out of scope

Reconnecting after a disconnect, skill-based matchmaking, accounts, chat, spectating, a global leaderboard, meta-progression beyond the stash card, ship fitting or modules, a galaxy map, story beyond flavor text, an interactive tutorial (one how-to-play panel instead; changed 2026-12-17, the owner: a guided first fight and a cheat sheet, under Screen), saving a run in progress, a phone portrait layout, screen-reader support, card illustrations, music beyond one loop, and settings beyond mute. See LATER.md for the estimate on each.

## Open items

- The name: "Contact: Unknown" is the leading candidate.
- Starting numbers for energy, hand size and hull values. They live in the data file and get tuned on day 5. Progression numbers, below, proposes hull values for the redesign.
- **Card balance overhaul.** In the AI-vs-AI simulation (`tests/sim.test.ts`, 2026-12-14), 439 of 500 fights ended with a ship disengaging, and only 34 by hull damage. The owner's first playtest agrees: the action cards need a major rework. The 2026-12-15 redesign (weapon timing, no Decoys) replaces the card list; tune it toward the target feel.
- **Redesign from the first playtest (2026-12-15): built 2026-12-15, steps 1–5 below, one commit each.** Permanent hull and the Progression section are not in the code yet; they wait for the run loop.
  1. One-prompt turn: Disengage joins the commit, priced by the rule chosen in the next item; the signature, engage step and Decoys go; level 4 shows energy.
  2. Weapon timing, types by range, counters and Tackle, plus shots in flight in the player's view.
  3. New card list, AI rework, and sim tuning toward short and lethal.
  4. Cockpit viewport.
  5. Deck inspector.

  Permanent hull and escalation on every encounter belong with the run loop.
- **How running gets costlier up close: decided 2026-12-15,** a toll of 1/2/3 hull at Long/Medium/Close, with disengaging allowed at every range (the owner first chose no disengaging at Close, then dropped it because it conflicts with Tackle, which already pins a ship there). `TUNING.disengage.closest` still switches to the other rule. The reasoning before the decision: a toll that rises with range, or ranges where disengaging isn't allowed. Tackle can add to either. Compare them in the tension model. The Monte Carlo (Progression numbers, below) found that a toll needs at least 1 hull at Long, and that no disengaging at Close is the only rule near the 25% target, at the price of many more destroyed runs.
- **Tension model** (2026-12-15): a payoff model of stay-or-run by range, the turn's attack/evade/bank choice and the run's attrition, with presets for each disengage rule: https://claude.ai/artifact/NKiwYu9AzcTq12B51FJp2n (private to the owner). First findings:
  - With evenly matched ships, every band is a game of chicken, and 70–90% of fights end in a disengage under every disengage rule. A fight to the death is a coin flip for the whole run, so fights start mainly when the win is worth a lot, when running is impossible, or when a ship misjudges the enemy (fog of war).
  - A toll that rises with range moves the running earlier (to Long and Medium) without much lowering the total. No disengaging at Close makes Medium the point of no return, and gives more wins and more deaths per run.
  - In the turn, painful hits plus a cheap, reliable evade stall fights (40+ turns). An evade that costs as much as an attack flips the turn to a 3.5-turn slugfest. There is little middle ground, so Web and Scrambler are strong levers.
- **Progression numbers (Monte Carlo, 2026-12-15): candidates, not decided.** `npm run progression` (scripts/progression-mc.mjs) plays the redesign's fights turn by turn and strings them into runs. A fight has shots that land 2, 1 or 0 turns later by range, a toll or a no-disengage zone, enemy patterns (a missile boat and a brawler from encounter 1, a Tackle ship from 3, combo decks from 5), and reads of the enemy's strength that sharpen as range closes. A run has permanent hull, escalation, loot, and the extraction rule that banks the most haul. Its numbers are net damage per turn, not card stats. At today's card damage (2–5 a hit), its player hull is about twice today's hull classes (14–22).
  - **The formula:** a won fight costs about *enemy hull × (enemy strength ÷ yours)²* of your hull. Strength counts twice, because it raises their damage and lengthens the time you need to kill them. In the simulations it held to within about a point.
  - **Candidates:**

    | Setting | Value |
    |---|---|
    | Player hull | 40 |
    | Encounter-1 enemy | 10 hull, at 0.75 of a typical build's strength |
    | Escalation | +8% enemy strength and +5% enemy hull each encounter, with new patterns at encounters 3 and 5 |
    | Net damage a turn between equal ships | Long 1.6, Medium 2.2, Close 3.0 |
    | Toll to run | 1 hull at Long, 2 at Medium, 3 at Close |
    | Haul | 100 for the first win, ×1.3 for each after |

    With these, a first fight lasts about 3 turns and costs about 3 hull (8% of the ship); a fight at encounter 5 lasts about 5 turns and costs about 15, with 25% ending in a disengage. The median run reaches rank 4 (2 to 6 between the 10th and 90th percentiles), and 7% are destroyed. The best extraction is at a streak of 10, or below 35% hull. A build's strength predicts its rank at 0.71 (rank correlation), and hull after encounter 3 at 0.82, so a player can tell whether a build works by encounters 3–5.
  - **Findings:**
    - Running must cost at least 1 hull at Long. If running there is free, an outclassed player can leave every fight, and 86% of runs that never extract reach the 40-encounter cap (in a study with hull 20). One hull of wear per jump also ends runs, but banks less.
    - No disengaging at Close is the only rule that brings disengages near 25% at encounter 1 (20%), but it destroys 27% of runs, disengages fall to 2% by encounter 5, and hull after encounter 3 predicts rank at only 0.38: outcomes turn to luck. It still needs a price at Long, or runs stall. (This study used hull 20 and toll 0/1/3.)
    - Escalation needs strength growth. Without it, the median run reaches rank 6, and the 90th percentile 11. Inflating enemy hull instead of adding patterns shortens runs by about one win. The model's patterns are crude, so what new patterns add needs a playtest.
    - Loot power barely changes how far a run gets: the median rank is 4 with loot worth +0%, +2% or +5% a win, because escalation outpaces it. Rarity (a 25% chance of +15%) barely shows either. Loot works as options, not power.
    - At encounter 1, 76% of fights end in a disengage, mostly weak enemies fleeing when nearly dead (counted as wins). Reaching 25% that early needs more stubborn AI captains, or a reason for them to stay.
    - The formula is cheap to compute, so the jump screen could show "the next fight costs about X hull" beside your hull, to make the extract decision readable.
  - These are model results. How ships decide to run is a rough rule, and it drives the disengage rates. Use them to compare designs, not as predictions.
- **What a forced disengage pays the winner: decided 2026-12-15,** it counts as a win (streak +1) with nothing attached: no loot pick and no haul. Only a kill pays, which gives Tackle its purpose: pin them so they can't run. (Before the decision: the full win, or less than a kill. In the Monte Carlo, paying half cuts banked haul by 23% and doesn't change how far runs get.)
- **Kiting is intended (decided 2026-12-15).** Both ships' moves add up, so a ship at its band can hold it by thrusting against a closer; the closer answers with an Afterburner, Tractor, Web or Scrambler.
- **Weapon ranges: decided 2026-12-15, steep falloff** (Weapons, above): every kind fires everywhere, full damage in its own band, half one band off, a quarter two off. One range per kind left missiles useless at Close and energy weapons useless at Long, and the owner didn't like that. Flight time by kind (missile 2 turns, kinetic 1, energy at once) was not in question. Each kind's band rules are data, a damage factor per band (`TUNING.weapons[kind].bands`; 0 can't fire), and `npm run weapons` compares layouts over the same 1000 seeded AI-vs-AI fights:

  | Layout (factors at Long/Medium/Close) | Turns | 4–6 turns | Disengage | Both destroyed | Corvette / Frigate / Monitor wins | Fights end L/M/C |
  |---|---|---|---|---|---|---|
  | One band per kind (before) | 5.9 | 42% | 37% | 10% | 43 / 50 / 41% | 21/30/49 |
  | Falloff: own 1, ¾ one off, ½ two off | 4.1 | 54% | 31% | 17% | 31 / 53 / 39% | 47/14/39 |
  | Two-band: missile LM, kinetic MC, energy MC | 3.6 | 39% | 26% | 16% | 44 / 56 / 25% | 2/54/44 |
  | Arm and fade: missile LM, energy ½ ¾ 1 | 4.3 | 53% | 33% | 12% | 46 / 48 / 35% | 8/61/30 |
  | Neighbor half: own 1, ½ one off, none two off | 4.6 | 53% | 32% | 15% | 35 / 51 / 41% | 24/34/43 |
  | **Steep falloff: own 1, ½ one off, ¼ two off** | 4.6 | 56% | 33% | 16% | 34 / 48 / 44% | 29/29/41 |

  The first three are this item's options (their fractions were chosen for the experiment); the last two came from the first runs. Steep falloff is the only layout where no weapon is useless anywhere and fights still end across all three bands; with falloff, fights stay at Long, and two-band makes Medium the brawl band and sinks the Monitor. Every layout that lets more of the hand fire shortens fights and raises how often both ships die together. The Corvette's fall to 34% of wins was mostly how this table counts: a fight where both ships die is a loss for both, and the Corvette is in many of those. Scored with them as half a win, it was even overall and lost only to the Frigate (Roster, below). The AI's captains were tuned for one band per kind. These are AI fights; a player may find what the AI misses.
- **Roster: built 2026-12-16,** five hull classes and three personas (WIKI.md lists them), balanced with `npm run roster` over 4000 seeded AI-vs-AI fights. A score is wins plus half the fights nobody won, so 50% is even. Before the retune: Corvette 48%, Frigate 61%, Monitor 39%, with the Corvette at 34% against the Frigate. The retune: Frigate hull 16 to 14, Monitor 12 to 14, and the Corvette's core Deflector became an Evasive Roll, which took its Frigate matchup from 45% to 51% and its Monitor matchup from 62% to 54%. After:

  | Hull class | Hull | Score | Worst matchup | Best matchup |
  |---|---|---|---|---|
  | Corvette | 12 | 50% | 48% v Interdictor | 54% v Monitor |
  | Frigate | 14 | 49% | 43% v Ironclad | 58% v Interdictor |
  | Monitor | 14 | 50% | 46% v Corvette | 54% v Frigate |
  | Interdictor | 15 | 47% | 42% v Frigate, Ironclad | 52% v Corvette, Monitor |
  | Ironclad | 13 | 54% | 49% v Monitor | 58% v Interdictor |

  Fights last 5.5 turns, 51% of them 4–6; 30% end in a disengage (target about 25%) and 11% with both destroyed. Personas: Kesh Marrow (reckless) 46%, Ilse Quorne (cagey) 52%, Tamsin Rook (patient) 52%, and some suit a hull better than others (Rook on the Ironclad 61%, Marrow on it 41%). A hull-18 tank was tried first: it won 77% and made fights last 6–7 turns. These are AI fights at class hull; the run's hull scale is not modeled. The hulls in this table were changed again on 2026-12-17 with kinetic dodge and the Tackle pin (the Kinetic dodge item, below); WIKI.md has today's.
- **Kinetic dodge and flight by distance: built 2026-12-17 (slice 08), kept by the owner at merge, balance open.** Two changes the owner made in the slice's session: kinetic shots fly 2, 1 and 0 turns from Long, Medium and Close (`TUNING.weapons.kinetic.flight`), and a ship whose own move goes somewhere dodges the hardest kinetic shot landing on it (`TUNING.moveDodge` 1). `npm run roster -- --fights 4000`, hull scores:

  | | before | flight by distance, dodge 0 | **flight by distance, dodge 1 (merged)** |
  |---|---|---|---|
  | Corvette | 50% | 40% | **57%** |
  | Frigate | 49% | 54% | **38%** |
  | Monitor | 50% | 51% | **71%** |
  | Interdictor | 47% | 55% | **34%** |
  | Ironclad | 54% | 50% | **50%** |
  | Turns per fight | 5.5 | 5.0 | **6.1** |
  | Ending in a disengage | 30% | 24% | **21%** |
  | Both destroyed | 11% | 20% | **17%** |
  | Kinetic shots that hit | 83% | 89% | **50%** |

  Flight by distance alone is the closest to even; with the dodge on, the kinetic hulls (Frigate, Interdictor) fall to 34–38% and the Monitor rises to 71%. The dodge is strongest at Medium, the kinetic band, where a shot is seen a turn ahead and Thrust costs 1 energy. When slice 08 merged, the AI dodged but never expected a target to move when it fired kinetic; slice 15 taught it both ways. The builder's ways to rein it in, as code changes: only maneuver cards dodge, not Thrust; a move grazes (half damage); or a move dodges only if the range actually changes (so Station Keep, a Tractor and the enemy's opposite Thrust pin the target, and Tackle gets a second job). Tuning numbers alone didn't fix it in the probes.
  - **Answered 2026-12-17 (slice 15): Tackle pins.** A ship held by any Tackle doesn't dodge by moving (Weapons, above), and the AI knows it both ways: a held ship doesn't count on a move's dodge, and a kinetic captain values landing Tackle the turn before its shots land. The pin alone didn't even the roster (Frigate 36%, Interdictor 33%, Monitor 73%), so the owner approved a retune in the slice: Monitor hull 14 → 12, Frigate 14 → 16, Interdictor 15 → 18, and more Point Defense in both kinetic hulls' pools. `npm run roster -- --fights 4000`:

    | | the pin alone | hulls only | **hulls and Point Defense (built)** | Railgun 8, Autocannon 5 only |
    |---|---|---|---|---|
    | Corvette | 51% | 47% | **48%** | 49% |
    | Frigate | 36% | 45% | **46%** | 43% |
    | Monitor | 73% | 59% | **55%** | 69% |
    | Interdictor | 33% | 46% | **53%** | 38% |
    | Ironclad | 56% | 54% | **48%** | 51% |
    | Turns per fight | 5.8 | 6.0 | **6.4** | 5.6 |
    | Fights of 4–6 turns | 53% | 51% | **46%** | 52% |

    Letting Tackle fire at Long too didn't help (Frigate 38%, Interdictor 30%, Monitor 75%, without the retune).
- **A dodge must change the range: 2026-12-18, the owner, from a playtest.** A move the enemy's cancels, or Station Keep holds, no longer dodges (Weapons). Over the same 2000 roster fights it cost the Monitor most, since it holds Long by thrusting back out against a closing brawler: before and after, Corvette 50% / 50%, Frigate 47% / 51%, Monitor 52% / 45%, Interdictor 54% / 58%, Ironclad 46% / 47%; kinetic shots hit 66% / 71% of the time, fights 6.5 / 6.1 turns, runs unchanged (median 4 encounters). The retune, Monitor hull 12 to 13 and Interdictor 18 to 17, brings the classes to 47–52%: Corvette 49%, Frigate 50%, Monitor 52%, Interdictor 51%, Ironclad 47%.
- **Discarding: built 2026-12-15 as the Redraw** (Abilities): a clogged hand is an obstacle to play around, and a redraw trades the whole hand for energy. Its cost (2) is a first guess.
- **Outside playtest (2026-12-15), observed by the owner:** the screen was too small: the player needed browser magnification in the itch.io embed. They didn't realize they could spend all their energy in one turn, and played one card at a time. Both call for a readability and onboarding pass.
- **Card details on screen: planned 2026-12-15, built 2026-12-16** (slice 04; Screen, Card details), from the first playtest by the owner: a player can't tell what an enemy card does (what is a Siege Lance?). Tooltips, or a detail panel, on hover and keyboard focus for every card shown: your hand, their hand, their deck list, the deck inspector, and the cards named in the log.
- **Tackle details: decided 2026-12-15.** A Scrambler also stops a disengage, and Tackle fires at Medium and Close.
- **Expendable cards** (gear you're afraid to use): to investigate. Options: missiles as ammo that leave the deck once fired, overloading a card for a bigger effect that destroys it, or hull hits knocking cards out.
- **Vertical progression:** card upgrades or rarity, so that rewards pay off. Not yet formed. It would replace "no stronger card tiers." In the Monte Carlo, upgrades bought with haul (100 for +10% strength, each 1.4× dearer) raise the median rank from 4 to 5 (90th percentile 6 to 9) but cut banked haul from 669 to 261. That's a dilemma only if banked haul is what players chase; if rank is the high score, upgrades are free power.
- **Run-level hull: decided 2026-12-15, numbers to tune.** The player's hull is about 3× the hull class's (36–48); NPC contacts are on the same scale but arrive partly damaged, as if mid-run, so a contact's hull doesn't tell human from NPC; early encounters are easier, and later ones get tougher through patterns. Open, for playtesting: whether a maximum hull is needed at all, or hull is just a value. Background: the hull classes (12–16) are tuned for even duels. Played through the real rules with hull carried between fights (AI flying both ships, equal-strength enemies, no extraction, no escalation), runs are short: with class hull the median run survives 1 encounter, at ×2 hull 2, at ×3 hull (36–48) 3, and 21% reach encounter 5; at ×3 against enemies at ×0.75 hull, 4, with 37% reaching 5. The Monte Carlo's candidate (player 40, first enemy 10 hull and weaker) agrees. Bigger player hull than NPC hull makes the enemy hull bar a tell for human or NPC, which the hidden pilot needs to hide.
  - **First guesses, built 2026-12-16 (slice 10, `RUN` in tuning.ts):** your hull is 3× your class's; a contact's max hull is 3× its class's, and it arrives with a random 25–40% of it, about one class hull; a kill pays 100 haul at encounter 1, ×1.3 for each encounter after. `npm run runs` (1000 seeded runs, the AI flying your ship, never extracting): a run survives a median of 3 encounters (10th percentile 1, 90th 5), and 40% reach encounter 5. The first fight costs about 14 hull, a third of your ship, over 6.7 turns; the Monte Carlo's candidate expected about 3 hull over 3 turns. A contact at a third of its hull still fires its full deck for every turn it lives, and at encounter 1 a third of contacts run when nearly dead. On screen, seed 1's first fight (Corvette against Corvette) cost 24 of 36 hull in three turns.
  - **Levers for day 5,** on the same seeds: contacts arriving with 15–25% (`RUN.contact.arriveMin=0.15 RUN.contact.arriveMax=0.25`) shorten fights to the 4–6 turns the roster is tuned for (the first fight 4.6 turns, 8.5 hull) and lift the median run to 5 (10th 2, 90th 8; 73% reach encounter 5). Your hull at 4× (`RUN.hullScale=4`) lifts the median to 4 (10th 2, 90th 6) without shortening fights.
  - **Tuned 2026-12-18 (day 5, the owner's approved tuning pass): contacts arrive with 15–25% of their max hull.** On today's code (`npm run runs`, the same 1000 seeds): the first two fights take 4.9 turns each (6.9 and 6.5 before), the first costs about 10 hull (15 before), and about 1 in 4 still ends in a disengage; a run survives a median of 4 encounters (10th 2, 90th 7; 66% reach encounter 5, 30% before). Contacts at 20–30% gave a median of 3 (47% reach 5, first fights 5.9 turns); your hull at 4× a median of 4 with first fights of 7.1 turns, so it was left out. The sims fly your ship with the AI; the playtest says whether a person finds it too easy.
- **Who plays together:** skill-based matching is undecided. The owner likes a wolf in sheep's clothing: a dangerous pilot who looks like any other contact until identified. One option: no skill matching, and the pilot's rank appears with their name at Close.
- **Why nobody disengaged** in the first playtest: nothing carried between fights yet, fights weren't dangerous, and danger was hard to judge. The run loop, weapon timing and the threat number each answer one of these.
