# Contact: Unknown wiki

Every ship, persona, card and weapon in the game, with its numbers from `src/data/tuning.ts`. This page is generated: run `npm run wiki` after changing tuning.ts, and don't edit it by hand (`tests/wiki.test.ts` fails when it falls behind). SPEC.md has the design and the reasons behind it.

- [Rules at a glance](#rules-at-a-glance)
- [Weapon kinds](#weapon-kinds)
- [Cards](#cards)
- [Hull classes](#hull-classes)
- [NPC personas](#npc-personas)
- [Captains](#captains)
- [Runs](#runs)

## Rules at a glance

- **Turn:** both ships draw back to 5 cards and gain 3 energy (unspent energy carries over, up to 6), then commit face-down; both commits resolve together: disengage, maneuvers, sensors, shields, weapons.
- **Decks:** 12 cards, no more than 3 of one card: the hull class's core, the rest drawn from its pool.
- **Range:** Long, Medium, Close. Encounters start at Long. Both ships' moves add up.
- **Moving dodges kinetic shots:** a ship whose own commit would move it from where the turn started (Thrust, or a maneuver card that moves) dodges the hardest kinetic shot landing on it that turn, after any Evasive Roll's. A move that can't go anywhere (in at Close, out at Long) dodges nothing, nor does one the enemy's move cancels or Station Keep holds: the range must change. A Tractor pull is not a move, and a ship held by any Tackle dodges nothing by moving, unless a Jammer breaks the Tackle. Moving never dodges missiles or energy shots.

### Base actions

Always available, whatever the hand holds.

| Action | Cost | Effect |
| --- | --- | --- |
| **Thrust** | 1 energy | Move 1 range band in or out. |
| **Brace** | 1 energy | Block 2 damage this turn. |
| **Redraw** | 2 energy | Draw a whole new hand, then discard the old one. Once a turn, while committing. |
| **Disengage** | 1 hull at Long, 2 hull at Medium, 3 hull at Close | Leave before anything else resolves, escaping the shots in flight; the enemy wins. Allowed from Long to Close; refused if the toll would take the last hull or a Scrambler holds the ship. |

### Sensors

Range sets how deep your sensors see; an Active Scan sees one level deeper next turn, and an enemy Jammer one level less.

| Level | Reached at | Shows |
| --- | --- | --- |
| 1 | Long | their hull class |
| 2 | Medium | their deck list |
| 3 | Close | their hand, who the pilot is |
| 4 | Close, with an Active Scan | their stored energy |

## Weapon kinds

A weapon's kind sets its damage at each range (a share of the card's damage, rounded, at least 1; Target Lock adds after) and when its shot lands. Shots in flight are seen by both ships.

| Kind | Hits hardest at | Long | Medium | Close | Lands | Stopped by |
| --- | --- | --- | --- | --- | --- | --- |
| **missile** | Long | 100% | 50% | 25% | 2 turns later | Point Defense, shields |
| **kinetic** | Medium | 50% | 100% | 50% | 2 turns later from Long, 1 turn later from Medium, at once from Close | Evasive Roll, your own move, shields |
| **energy** | Close | 25% | 50% | 100% | at once | shields |

## Cards

Card text fills in each card's numbers. Found in: the hull classes that always carry the card (core) or may draw it (pool, with its weight).

### Weapons

Damage at each range, before Target Lock; the bold number is the range where it hits hardest. Per energy: its best damage for each point of energy it costs.

| Card | Kind | Cost | Long | Medium | Close | Lands | Per energy | Found in |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Swarm Missile** | missile | 1 | **4** | 2 | 1 | 2 turns later | 4.0 | Frigate (core ×1, pool 1), Monitor (core ×2, pool 1) |
| **Torpedo** | missile | 2 | **9** | 5 | 2 | 2 turns later | 4.5 | Frigate (pool 1), Monitor (core ×2, pool 1), Ironclad (core ×1, pool 1) |
| **Autocannon** | kinetic | 1 | 2 | **4** | 2 | 2 turns later from Long, 1 turn later from Medium, at once from Close | 4.0 | Corvette (pool 1), Frigate (core ×1, pool 2), Interdictor (core ×1, pool 1) |
| **Railgun** | kinetic | 2 | 4 | **7** | 4 | 2 turns later from Long, 1 turn later from Medium, at once from Close | 3.5 | Frigate (core ×2, pool 1), Monitor (pool 1), Interdictor (core ×2, pool 1), Ironclad (core ×1, pool 1) |
| **Pulse Laser** | energy | 1 | 1 | 2 | **3** | at once | 3.0 | Corvette (core ×2, pool 2), Frigate (core ×1, pool 2), Interdictor (core ×1, pool 2) |
| **Siege Lance** | energy | 2 | 2 | 3 | **6** | at once | 3.0 | Corvette (core ×1, pool 2), Interdictor (pool 1), Ironclad (core ×1, pool 1) |

### Maneuvers

Resolve first, so they set the range the weapons fire at.

| Card | Cost | Text | Found in |
| --- | --- | --- | --- |
| **Afterburner** | 1 | Close 2 range bands. | Corvette (core ×1, pool 1) |
| **Hard Reverse** | 1 | Open 2 range bands. | Monitor (pool 1) |
| **Evasive Roll** | 1 | Dodge the 1 hardest kinetic shot landing on you this turn. | Corvette (core ×1, pool 1), Frigate (pool 1), Interdictor (pool 1), Ironclad (pool 1) |
| **Station Keep** | 1 | Nobody changes range this turn, even by Tractor. | Monitor (pool 1), Interdictor (pool 1), Ironclad (pool 1) |

### Sensors

Resolve second.

| Card | Cost | Text | Found in |
| --- | --- | --- | --- |
| **Active Scan** | 1 | Next turn, see 1 reveal level deeper. | Frigate (pool 1), Monitor (pool 1), Ironclad (pool 1) |
| **Target Lock** | 1 | Each weapon you fire this turn deals +1 damage. | Corvette (pool 2), Frigate (pool 1), Interdictor (pool 1), Ironclad (pool 2) |
| **Jammer** | 1 | Breaks the Tackle on you. Enemy sensors fail this turn and see 1 level less next turn. | Corvette (pool 1), Frigate (pool 1), Monitor (pool 1), Interdictor (pool 1), Ironclad (pool 1) |

### Shields

Resolve third, against the shots that land this turn.

| Card | Cost | Text | Found in |
| --- | --- | --- | --- |
| **Deflector** | 1 | Block 3 damage this turn. | Corvette (pool 1), Frigate (pool 2), Monitor (core ×1, pool 1), Interdictor (pool 2), Ironclad (core ×1, pool 2) |
| **Aegis Screen** | 2 | Block 6 damage this turn. | Monitor (pool 2), Ironclad (core ×1, pool 1) |
| **Point Defense** | 1 | Destroy the 1 hardest missile landing on you this turn. | Corvette (pool 1), Frigate (pool 3), Monitor (core ×1, pool 1), Interdictor (pool 3), Ironclad (core ×1, pool 1) |

### Tackle

Fire with the weapons, at Medium and Close, and land at once; the effect holds the enemy next turn. While any of them holds a ship, its own moves don't dodge kinetic shots. A Jammer breaks it.

| Card | Cost | Text | Found in |
| --- | --- | --- | --- |
| **Web** | 1 | Next turn the enemy's Thrust costs 2 more energy. Its moves won't dodge kinetic shots. | Corvette (pool 1), Frigate (core ×1), Interdictor (core ×1, pool 1) |
| **Tractor** | 1 | Next turn the enemy is pulled 1 range band closer. Its moves won't dodge kinetic shots. | Corvette (core ×1), Interdictor (pool 1) |
| **Scrambler** | 2 | Next turn: no enemy Thrust, maneuvers or disengage. | Corvette (pool 1), Frigate (pool 1), Interdictor (core ×1, pool 1) |

## Hull classes

Each contact's hull class is drawn at random from its encounter's tier ([Runs](#runs)). [Corvette](#corvette), [Frigate](#frigate), [Monitor](#monitor), [Interdictor](#interdictor), [Ironclad](#ironclad).

### Corvette

A brawler: rushes to Close, pins the enemy there, and burns it.

- **Hull:** 12
- **Core** (always in the deck): Afterburner, Evasive Roll, Pulse Laser ×2, Siege Lance, Tractor
- **Pool:** the other 6 cards of its 12-card deck are drawn from these, by weight (no more than 3 of a card in all): Afterburner 1 (7%), Evasive Roll 1 (7%), Target Lock 2 (14%), Jammer 1 (7%), Deflector 1 (7%), Point Defense 1 (7%), Autocannon 1 (7%), Pulse Laser 2 (14%), Siege Lance 2 (14%), Web 1 (7%), Scrambler 1 (7%)
- **Core weapons together deal:** 4 at Long, 7 at Medium, 12 at Close

### Frigate

Mixed: kinetic guns at Medium, with Tackle, a missile, and lasers for a brawler that gets past.

- **Hull:** 16
- **Core** (always in the deck): Swarm Missile, Autocannon, Railgun ×2, Pulse Laser, Web
- **Pool:** the other 6 cards of its 12-card deck are drawn from these, by weight (no more than 3 of a card in all): Evasive Roll 1 (6%), Active Scan 1 (6%), Target Lock 1 (6%), Jammer 1 (6%), Deflector 2 (12%), Point Defense 3 (18%), Swarm Missile 1 (6%), Torpedo 1 (6%), Autocannon 2 (12%), Railgun 1 (6%), Pulse Laser 2 (12%), Scrambler 1 (6%)
- **Core weapons together deal:** 15 at Long, 22 at Medium, 14 at Close

### Monitor

A missile boat: stays at Long and lands its volleys two turns out. It holds Long with Thrust, so a brawler with an Afterburner can still reach it.

- **Hull:** 12
- **Core** (always in the deck): Deflector, Point Defense, Swarm Missile ×2, Torpedo ×2
- **Pool:** the other 6 cards of its 12-card deck are drawn from these, by weight (no more than 3 of a card in all): Hard Reverse 1 (9%), Station Keep 1 (9%), Active Scan 1 (9%), Jammer 1 (9%), Deflector 1 (9%), Aegis Screen 2 (18%), Point Defense 1 (9%), Swarm Missile 1 (9%), Torpedo 1 (9%), Railgun 1 (9%)
- **Core weapons together deal:** 26 at Long, 14 at Medium, 6 at Close

### Interdictor

A tackle ship: Webs and Scramblers keep the enemy from running, and kinetic guns grind it down at Medium.

- **Hull:** 18
- **Core** (always in the deck): Autocannon, Railgun ×2, Pulse Laser, Web, Scrambler
- **Pool:** the other 6 cards of its 12-card deck are drawn from these, by weight (no more than 3 of a card in all): Evasive Roll 1 (6%), Station Keep 1 (6%), Target Lock 1 (6%), Jammer 1 (6%), Deflector 2 (12%), Point Defense 3 (18%), Autocannon 1 (6%), Railgun 1 (6%), Pulse Laser 2 (12%), Siege Lance 1 (6%), Web 1 (6%), Tractor 1 (6%), Scrambler 1 (6%)
- **Core weapons together deal:** 11 at Long, 20 at Medium, 13 at Close

### Ironclad

A shield ship: Aegis Screen, Deflector and Point Defense stop what lands, and one big gun of each kind lets it fight at any range.

- **Hull:** 13
- **Core** (always in the deck): Deflector, Aegis Screen, Point Defense, Torpedo, Railgun, Siege Lance
- **Pool:** the other 6 cards of its 12-card deck are drawn from these, by weight (no more than 3 of a card in all): Evasive Roll 1 (8%), Station Keep 1 (8%), Active Scan 1 (8%), Target Lock 2 (15%), Jammer 1 (8%), Deflector 2 (15%), Aegis Screen 1 (8%), Point Defense 1 (8%), Torpedo 1 (8%), Railgun 1 (8%), Siege Lance 1 (8%)
- **Core weapons together deal:** 15 at Long, 15 at Medium, 12 at Close

## NPC personas

Each NPC pilot is a persona: a name the sensors reveal at Close, a line on its habits (shown in the log then), and the captain it flies by. Any persona flies any hull class; each encounter draws both at random from its tier ([Runs](#runs)).

| Persona | Captain | Habits |
| --- | --- | --- |
| **Kesh Marrow** | [Reckless](#captains) | Pushes in, fires everything, and seldom shields or runs. |
| **Ilse Quorne** | [Cagey](#captains) | Rarely moves, fires from any range, and runs early when hurt. |
| **Tamsin Rook** | [Patient](#captains) | Saves weapons for the range where they hit hardest, and shields until then. |

## Captains

A captain is a playstyle: the numbers the AI decides by. It scores every commit it can afford, and most numbers are what something is worth to it, in points of damage dealt.

| Number | Reckless | Cagey | Patient | What it means |
| --- | --- | --- | --- | --- |
| `closeBias` | 0.6 | 0.1 | 0.3 | damage it would give up to fight one range band closer; picks the range it heads for |
| `planAhead` | 0.3 | 0.6 | 0.8 | weight on what its whole deck fires at a range, against what its hand can fire there now |
| `rangeWorth` | 1 | 0.8 | 1 | per band it ends the turn away from the range it heads for |
| `readMoves` | 0.4 | 0.7 | 0.6 | how sure it is the enemy will thrust toward the range its cards favor, when it plans where the turn ends |
| `yieldRate` | 0.4 | 0.7 | 0.5 | chance to hold still and fight where it is, after a turn when both ships moved (pulling apart or overshooting together), unless a move would dodge a kinetic shot landing now |
| `guardWorth` | 0.6 | 0.9 | 0.7 | per point of damage its shields, Point Defense and dodges (a move's too) stop |
| `hurtBelow` | 0.4 | 0.6 | 0.5 | counts as hurt below this share of max HP |
| `hurtGuardBonus` | 0.3 | 0.4 | 0.3 | added to guardWorth while hurt |
| `closeFear` | 0.5 | 0.8 | 0.7 | share of the enemy's volley that lands at once (energy weapons) it expects where it ends, when it cannot see their hand |
| `bankWorth` | 0.3 | 0.6 | 0.6 | per point of energy it carries into next turn (energy the cap would waste is worth nothing) |
| `finishWorth` | 20 | 20 | 20 | for a commit whose shots landing this turn would destroy the enemy |
| `expectDodge` | 0.4 | 0.7 | 0.6 | chance it expects the enemy to move out of the way of a kinetic shot in flight; none on a turn Tackle holds the enemy, so this is what Tackle is worth to its kinetic shots |
| `tackleWorth` | 3 | 2 | 2 | for landing a Scrambler, for the movement it stops; a Web counts half, a Tractor half when it wants them closer |
| `scanWorth` | 0.5 | 1 | 0.8 | for seeing one reveal level deeper next turn |
| `jamWorth` | 0.3 | 0.6 | 0.5 | for jamming the enemy's sensors |
| `cycleWorth` | 0.1 | 0.1 | 0 | per card played, so a hand it cannot use turns over |
| `holdWorth` | 0 | 0 | 0.5 | share of a weapon's best damage it counts for keeping the card in hand, rather than firing it where it hits softer |
| `redrawBelow` | 2 | 1 | 2 | uses the Redraw when its hand can fire less damage than this where it is or where it heads |
| `runHorizon` | 1 | 1.5 | 1.2 | thinks of running only with fewer turns than this of hull left, at the damage it is taking |
| `courage` | 3 | 2 | 2.5 | runs when the enemy would destroy it this many times faster than it destroys them |
| `priorTurns` | 1 | 1 | 1 | turns' worth of weight its read of a deck gets, against the damage it has seen dealt |
| `threatNoiseMin` | 0.75 | 0.75 | 0.75 | it misjudges the enemy's damage by a factor from threatNoiseMin |
| `threatNoiseSpread` | 0.5 | 0.5 | 0.5 | up to threatNoiseMin + threatNoiseSpread |

## Runs

A run strings encounters together with one random build. Hull lost in a fight stays lost: nothing repairs it, so your hull is the run's clock.

- **Your hull:** 3× your hull class's: Corvette 36, Frigate 48, Monitor 36, Interdictor 54, Ironclad 39.
- **Contacts:** their max hull is 3× their class's, and they arrive with 15%–25% of it, as if mid-run.
- **Ghosts:** when the game has a ghost server, from encounter 2 on, 50% of contacts are a real player's build from a run that ended, flown by the AI with a captain drawn as an NPC's is, on the same hull scale. Close names the pilot by callsign, as it would a person.
- **A kill:** your streak goes up by 1, your haul grows by what the encounter pays, and you may take one of 4 different cards drawn at random from their deck into yours. A pick not taken lapses at the next jump.
- **They disengage:** your streak goes up by 1. No haul, no loot.
- **You disengage, or both do:** nothing changes but your hull.
- **Your hull hits 0** (both ships at once included): the run is over, and its haul is lost.
- **Extracting** between fights banks your haul as score (your best score is the highest you have banked) and stashes one card of your deck, added to every new run until the next extraction replaces it.

### Escalation

Every encounter, won or run, counts toward the next tier: contacts get tougher by pattern, not by hull.

| Encounters | Hull classes | Personas |
| --- | --- | --- |
| 1–2 | Monitor, Corvette | Kesh Marrow, Ilse Quorne |
| 3–4 | Monitor, Corvette, Frigate, Interdictor | Kesh Marrow, Ilse Quorne |
| 5 and on | Monitor, Corvette, Frigate, Interdictor, Ironclad | Kesh Marrow, Ilse Quorne, Tamsin Rook |

### Haul

What a kill pays: 100 at encounter 1, ×1.3 for each encounter after, rounded.

| Encounter | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A kill pays | 100 | 130 | 169 | 220 | 286 | 371 | 483 | 627 |
