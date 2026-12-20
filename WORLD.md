# Contact: Unknown: world notes

The setting under the rules: what uncharted space is, how jump drives work there, who flies in it and why they fight. Started 2026-12-19. [SPEC.md](SPEC.md) stays the source of truth for every rule: this file explains the rules inside the fiction, and never changes one.

- **Not player text.** The owner writes every word the player reads (CLAUDE.md rule 2). Nothing here goes on screen as written. Its names are working names that say what a thing is ("the dark", "the beacon network", "charge") until the owner names it. On 2026-12-19 the owner and Claude found that the game's existing names lean on genre defaults (What it borrows, below), so new proper names should come from the owner.
- **Status.** Each idea is marked **Chosen** (the owner decided, with a date), **Proposed** (worth exploring, not decided) or **Open** (a question, with candidate answers).
- **The test for a rule:** it explains a mechanic the game already has, or lets a player guess a mechanic before reading it. Playtesters wanted to sense what will happen (light is instant, slugs go where you were, missiles chase), so a rule that teaches beats one that decorates. A rule that explains nothing on screen is lore, and belongs under Open questions until something needs it.

## The premise

A war ended, and its warships were sold off cheap at the frontier. Their pilots took them past the last beacon, into space no one can map, where every jump ends beside another ship. Each pilot hunts the others, jump after jump, until they head home with their hold full or don't come back.

## The beacon rule

**Chosen as the direction to explore** (the owner, 2026-12-19: "the reasoning behind jump beacons is compelling").

- A jump drive can't aim by itself. It locks onto a beacon, and the jump ends beside it.
- Charted space is space with beacons. A chart is a list of beacons. A place with no beacon can't be reached on purpose, so it can't be mapped.
- With no beacon to lock onto, a drive can only fall toward the nearest other drive. That is a **blind jump**.
- Uncharted space, "the dark", is everywhere past the last beacon.

What it explains:

| Mechanic | In the fiction |
|---|---|
| Every encounter is a fight | Every jump in the dark is blind, and a blind jump ends beside another drive: out there, the only things to land near are other ships. |
| Fights are one on one | A drive locks onto one other drive. (Proposed.) |
| An encounter starts at Long | A blind jump ends near the other drive, at the edge of sensor range, not on top of it. |
| No map between fights | There is nowhere to show: a blind jump goes to a ship, not a place. A galaxy map (LATER.md) would need a new reason to exist. |
| Nothing repairs hull | There are no stations or yards past the last beacon. |
| Extracting happens only between fights, and ends the run | Extracting is locking onto a beacon at home. From the dark the beacon is faint, and only a quiet drive, with no other drive close by, can hear it. The jump home ends the trip. (Proposed.) |
| A disengage doesn't take you home | Under fire, the enemy's drive drowns out the beacon, so all you can make is a blind jump. It falls to the next drive: the next encounter. (Proposed.) |
| A disengage escapes the shots in flight | You are gone before they land. |
| A disengage resolves before anything else | A ship that disengages was already spooling when the round began. |
| A disengage costs more hull the closer you are | Drives pull on each other, and tearing free of one close by strains the hull. (Proposed.) |
| Tackle | Each is interference with the drive: a Web drags on it (Thrust costs more), a Tractor pulls through it (one band closer), a Scrambler stops the spool (no Thrust, maneuvers or disengage). A Jammer breaks the hold. (Proposed.) |

## Why beacons can't be carried into the dark

**Open.** This is the first hole a player will poke: if beacons make space charted, why not bring one along?

- **The sublight edge (recommended).** A beacon is only useful if the network knows where it is, and the only way to know is to haul it out from a known beacon at sublight speed. A beacon dropped after a blind jump doesn't know where it is, so no drive can be told how to reach it. The chart grows at sublight speed, its edge creeping out over years, while drives cross the dark in moments. This also gives the frontier a shape: the dark nearest the edge is the oldest hunting ground.
- **Scarcity.** Beacons are rare and costly, and whoever builds them decides where the chart grows. Simpler, but it invites the question of who that is.
- **A beacon in the dark is a trap.** A lone beacon gives every pilot a place to wait. It works alongside either of the others.

## Depth: a count, not a distance

**Proposed.** If a blind jump goes to a ship and not a place, "deeper" can't mean farther along a map.

- Every blind jump changes a drive a little (working name: **charge**). The encounter number is how many blind jumps your drive has made this trip.
- A blind jump falls toward the drive most like yours: that is why ghosts come from runs that reached about your encounter. Live players meet whatever their depth (the owner, 2026-12-19), because a live drive's pull is stronger than likeness: it interdicts (Time past the last beacon).
- Deeper contacts are tougher because their drives have lasted as many jumps (`RUN.tiers`: more hull classes and captains join later).
- Contacts arrive damaged because they're partway through their own trips.
- Why a kill pays more the deeper you are depends on what the haul is (next).

## What the haul is

**Open.** A kill pays 100 × 1.3 per encounter, a ship that disengages pays nothing, and the haul is lost on death and banked on extraction.

1. **Salvage:** their hold and what's worth stripping. Simple. It doesn't explain why kills pay more deeper, or why anyone went into the dark first.
2. **Charge itself:** a kill drains the wreck's drive into your hold, and deeper drives carry more. That explains the deeper premium and the ghosts' matching. It also explains why a ship that disengages leaves nothing: it took its drive with it.
3. **Charge as beacon fuel:** (2), plus the charted side buys charge because beacons run on it. The chart grows on what pilots bring home from the dark. That ties the economy to the beacon rule and gives someone a reason to pay.

Recommended: 3. Not decided.

## Time past the last beacon

**Proposed.**

- Faster-than-light travel can break cause and effect. That's real physics: by special relativity, for any faster-than-light trip, some observer sees the ship arrive before it left. Suppose the beacons also keep the network on one shared clock, and that shared clock keeps jumps in order.
- In the dark there is no shared clock, so a blind jump picks the ship, not the moment.
- **Ghosts:** a contact may be flying right now (live PvP), or it may be a ship whose run has already ended, met before it ended. That covers everything a ghost does: it is that player's real hull, deck and callsign; it arrives damaged, partway through its run; it can come from a run that extracted or one that was destroyed; and sensors show it as that player, since it is that player's ship. The AI flying it is how the game plays it, not part of the fiction.
- **The hidden pilot:** you can't tell who a contact is, nor when it's from, until Close, with one exception: the interdiction (next).
- **The interdiction** (**Chosen**, the owner, 2026-12-20). The jump between fights counts down to an arrival (ARRIVING IN 00:12): the drive's estimate of reaching the nearest drive's pull, not a place on a map. NPCs and ghosts are met at the arrival: you fall to them. A live player interdicts: their drive, in your own moment, pulls yours out early and tears the jump open. Only a drive in your moment can reach into your jump, so the interdiction marks a live player before Close. It stays as a tell: subtle, there to get the player thinking differently about the fight ahead, directing their attention.
- **The cost:** it should never need explaining on screen. Players who never learn it lose nothing. Without it, ghosts need another reason, and the known one is weak: the ship's own computer flying on after its pilot doesn't cover a destroyed run.

## Who flies in the dark

**Proposed.**

- **Ex-navy pilots in surplus warships, flying for themselves.** Neither navy nor plain raiders: veterans of a war that ended, in its leftover ships. The game already points this way. Its hull classes carry wet-navy names (Corvette, Frigate, Monitor, Ironclad), a navy's naming scheme. Callsigns are a military habit. Half the callsign words are navigation tools and stars (Compass, Needle, Sextant, Altair, Polaris, Rigel, Vega), names for people who once steered by charts.
- **Why they fight:** there's no law past the last beacon, because nobody can patrol space they can't reach on purpose. Nobody is out there but other pilots, and what they carry is the only thing to take.
- **A kill:** you strip their hold (the haul) and cut one system loose from the wreck (the loot card). A ship that disengages pays nothing: it jumped away with its hold.
- **Personas and callsigns:** an NPC persona is a known name, with a file on its habits (its blurb, shown when identified). A callsign has no file. That is the tell inside the fiction that SPEC asks for ("whose presentation conveys that the pilot is an NPC"). Open: who keeps the files.

## The ship

**Proposed.** A deck is a ship's loadout, and each round is its systems at work.

| Mechanic | In the fiction |
|---|---|
| The deck | The loadout: every system fitted. |
| A hand of 5 | The systems fire control keeps ready at once. |
| Energy, gained each round up to a cap | The reactor charging capacitors that hold only so much. |
| Redraw | Rerouting power to a fresh set of systems. |
| Brace | Angling armor to take the hit. |
| A loot card | A system cut from the wreck and fitted to yours. |
| The stash | One locker at home. It holds one card, and waits through death. |
| Destroyed: the haul lost, the stash kept, a new ship | **Open.** An escape pod with a homing drive could carry a person but not a hold. Back home, you buy another surplus hull. Why the pod gets out when the ship couldn't: it is too small for a drive's pull to hold, or it locks onto the beacon in its last second. |
| A dropped connection in live PvP (slice 24) | **Proposed.** A dropped player's ship disengages at its first chance, and for that player the fight ends as a free disengage. The ship's computer, losing its pilot, spools the drive and runs. |

## Combat physics

**Proposed.** Each weapon kind's rules follow from one physical fact, so a player can guess them.

| Rule | Physical fact |
|---|---|
| Energy hits hardest at Close, lands at once, gives no warning | Light arrives instantly but spreads with distance. |
| Kinetic hits hardest at Medium, takes time to land from farther off, and a move that goes somewhere dodges it | A slug flies to where you *were*. |
| A move the enemy matches doesn't dodge, and Tackle stops the dodge | Their aim is relative to your ship. Match their burn, or be held, and you're still where they aimed. |
| A missile always gives warning, moving doesn't escape it, Point Defense shoots it down | A missile steers after you. |
| A missile hits softest at Close | It has no room to get up to speed. |
| Shields block any kind, for the round they're raised | A shield is power poured into one round. |
| Sensors show the hull class at Long, the deck and the hull at Medium, the hand and pilot at Close | Passive sensors read a drive's size from far off, then the hull's fittings and its damage, then its power routing and transponder up close. |
| Active Scan sees one level deeper; a Jammer blinds | Active sensors pay for depth by being loud; jamming floods them. |

## Where the fiction can show

Mostly without new sentences. The owner writes any that are needed.

- **The hyperspace jump** (slice 24): the drive falling through a blind jump toward the nearest drive, and torn open when a live drive interdicts it.
- **The jump screen:** the home beacon as a faint, steady signal. Extracting means locking onto it.
- **The contact line:** "CONTACT: UNKNOWN" is already the fiction: something fell toward your drive, and you don't yet know what or when.
- **The destroyed screen:** the pod going home without the hold.
- **Names and descriptions in tuning.ts** (cards, hull classes, the hull `about` lines, persona blurbs) are the owner's to rename to fit.

## What it borrows

Likely ancestors, and what this setting adds to each. Check one before relying on it.

| Idea | Ancestors | What's ours |
|---|---|---|
| FTL that needs a beacon, and is blind beyond it | Warhammer 40k's Astronomican, Babylon 5's hyperspace beacons; FTL that depends on navigation, as with Dune's Navigators | Blind jumps fall toward other drives, so the dark makes the encounters. The chart grows only at sublight speed. |
| Drives that drag ships out of FTL | Star Wars' Interdictors (gravity wells), EVE Online's warp disruption | Every drive pulls on every other, which is why running costs more up close, and why a live drive can pull you out of a jump. |
| Lawless space past the edge, where pilots hunt each other | EVE Online's null-sec, Firefly's Rim | Depth as a count of jumps, not a place. |
| Veterans flying surplus ships after a war | Firefly | |
| FTL breaks cause and effect | Real physics (special relativity) | Ghosts as contacts from another moment. |
| Light-lag weapon physics, dodging slugs by moving | The Expanse, hard SF broadly | |
| Tackle, Web, Scrambler, Afterburner, Interdictor | EVE Online, its mechanic and its words together | |

## Open questions

1. Why can't beacons be carried into the dark? (Above: the sublight edge, scarcity, or traps.)
2. What is the haul, and who buys it? (Above: salvage, charge, or beacon fuel.)
3. Do contacts come from other moments? (Time past the last beacon.)
4. What happens to the pilot when a ship is destroyed? (The ship: the escape pod.)
5. The war: who fought it, how long ago, whether any of it was fought in the dark, and whether its wrecks still lie there.
6. Who builds and runs the beacons: one authority, rival companies, the old navy?
7. Does a dead drive still pull? If wrecks pull faintly, a jump could arrive beside a wreck, or a wreck could interdict, which would break "every jump ends in a fight" unless a live drive always pulls harder.
8. Who are the known names, and who keeps their files?
9. The names themselves: the dark, the beacon network, charge, the war, the frontier. All are working names, and all are the owner's to choose.

## Decisions

- 2026-12-19: the owner finds the beacon rule compelling. This file starts from it.
- 2026-12-19 (slice 24): any two live players meet, whatever their depth; the enemy's hull shows at Medium; a dropped player's ship disengages.
- 2026-12-20: the interdiction stays a tell. A live player's drive tears your jump open, a subtle cue that directs the player's attention to the fight ahead.
