# Contact: Unknown (leading name): game spec

5-day game jam, solo (all roles). Claude is the main code generator, on the Pro ($20) plan. Written 2026-12-14.

**Name: leaning "Contact: Unknown"** (2026-12-14), not final. One web search found no game with that exact title, only several called "Contact". Avoid "Neutral Zone" (Star Trek) and "Knife Range" (too much of a reference).

**Terms** (chosen 2026-12-14): in-fiction words replace the poker working terms. **Engage** replaces hold, **disengage** replaces fold, and a ship's **signature** (the energy it committed, as the enemy's sensors read it) replaces its bet. Stake is not needed. Poker remains an inspiration, but not the vocabulary.

## Pitch

Two warships make contact in uncharted space. In this browser card duel, the more you commit, the more you learn about your enemy. Winners loot, and losers reroll.

- **Feeling:** competition, and the banditry itch.
- **Inspirations:** EVE Online, FTL, Star Traders: Frontiers, Slay the Spire, Death Roads Tournament, poker.

## Core loop

**Every step closer buys information and raises the price of running.** The loop works at three scales.

### Turn (every few seconds)

1. **Draw and charge.** Your hand refills to 5. You gain 3 energy, which carries over between turns up to a cap of 6.
2. **Commit.** Both ships choose face-down: cards, Thrust (in or out) and Brace. Each one costs energy.
3. **Read the signatures.** Each ship's signature is shown: the energy it committed, plus any Decoy padding, but not the cards. Against a human, you also see the moment they lock in.
4. **Engage or disengage,** chosen by both ships at the same time.
   - **Disengage:** the encounter ends, and the ship that disengages pays a cost that rises as the range closes. It chooses cards from its hand to pay with, and the enemy loots those cards. The rest of the cost comes off max HP, which gives the enemy nothing. Lost max HP stays lost for the run.
   - **Both disengage:** both ships pay, and nobody loots.
   - **Both engage:** the cards are revealed and resolve in order: maneuvers, then sensors, then shields, then weapons.
5. **Update the picture.** The new range and sensor results set what you'll see next turn.

Every turn you decide three things: how much to commit, whether to close in, and whether the enemy's signature is real.

### Encounter (a minute or two)

- **Opening hook:** every encounter starts at Long range with the console reading **CONTACT: UNKNOWN**. The identification fills in as the range closes.
- Range is one shared distance, and both ships' Thrusts add together.
- Each reveal level shows more of the enemy:

| Level | Reached at | You see |
|---|---|---|
| 1 | Long | hull class |
| 2 | Medium | deck list |
| 3 | Close | their hand, and **the pilot's name**: a player's username, or an NPC persona |
| 4 | Close + Active Scan | their face-down cards, before you engage or disengage |

  A scan raises your level by one for the next turn. Jammers lower the enemy's level. Once you've identified the pilot, you keep knowing who it is, even if your level drops later. Weapons fire only at certain ranges.
- **The encounter ends** in one of three ways:
  - A hull reaches 0. The winner picks 1 card from the loser's deck.
  - One ship disengages. The other ship wins and takes the cards paid.
  - Both ships disengage.

### Run (a session)

1. Roll a random build, plus your stash card if you have one.
2. Fight an encounter.
   - **Win:** take your loot. Your streak goes up by 1, your haul grows, and later enemies get tougher.
   - **Disengage, or both disengage:** pay the cost. Your streak and haul stay the same.
   - **Destroyed:** your build, haul and streak are gone. Go back to step 1.
3. **Jump screen:** fight on (back to step 2), or extract. Extracting banks your haul as score and stashes 1 card for your next run, then you go back to step 1.

**Cards** (about 15 unique): Maneuver, Sensor, Weapon, Shield, and Decoy. A Decoy is cheap and makes your signature look bigger; it's the bluff.

**Base actions** need no card. They cost energy and deal no damage:
- **Thrust:** move one range band in or out.
- **Brace:** gain a small shield.
- **Disengage.**

## Goal

A run is a string of encounters played with one randomly rolled build.

- **Win** by reducing the enemy hull to 0 (you pick 1 card from their deck) or by making them disengage (you take any cards they paid with). Your streak goes up by 1 and your **haul** grows. Your streak is your rank.
- **Escalation:** each win gives later enemies more cards, more hull and a bigger haul. There are no stronger card tiers; progression is horizontal.
- **Extract** from the jump screen between fights. Your haul is banked as score, you carry **one card** (the stash) into your next run, and the run ends. The stash holds one card, and the next extraction replaces it. The stash is a single on/off switch in the data file.
- Your best score is saved in the browser.

## How you lose

- Your hull reaches 0, or disengaging wears your max HP down to 0. Your build and haul are destroyed, your streak resets, and you roll a new random build.
- Disengaging does not count as losing.
- PvP uses the same rules: the winner loots and the loser rerolls.

## Controls

Mouse or touch (Phaser pointer events), plus full keyboard control: **1–5** pick cards, **arrow keys/Tab** move focus, **Space** commits, **D** disengages. Every action works with both. Accessibility here means reaching players through the browser, not screen-reader support.

## Platform and tech

- Browser game in landscape, designed for desktop and playable on tablets. The client is hosted on itch.io (HTML5).
- **Client:** Phaser + TypeScript + Vite. **Server:** Node + WebSocket.
- **Architecture rules:**
  1. The rules code is plain TypeScript with no Phaser in it, shared by the client and the server.
  2. Moves come from a **controller** (local player, AI or remote player). The rules code doesn't know which one it is.
  3. Every card stat and tuning number lives in **one data file**.
  4. The server is the referee. It holds both decks and sends each player only what their sensors reveal.

## Multiplayer

- **Queue:** if another human is waiting, it's live PvP. If no human joins within about 10 seconds, you fight a **ghost**: the AI flying a real player's saved build. Seed the ghosts with hand-made builds at launch.
- **Hidden pilot:** nothing tells you whether a contact is a human or an NPC until Close range reveals the pilot's name. For a human, that's their username. For an NPC, it's one of a set of premade personas, whose presentation conveys that the pilot is an NPC. Ghosts imitate human lock-in timing, so the commit tell doesn't give them away. The loot and destroyed screens name the pilot only if the fight reached Close; disengage earlier and you never find out. Both sides are in the same position. The difference between an AI with readable habits and an unpredictable human is part of the risk.
- **Turn timer** against humans, about 30 seconds. When it runs out, that ship commits nothing and engages.
- **Disconnect:** the AI takes over the absent ship.
- **Hosting:** a small VPS or hosting platform, not a home machine. The server needs TLS (wss://) because itch serves pages over HTTPS.

## AI

One AI with adjustable values, giving two captains: **reckless** and **cagey**. It has to bluff some of the time (with Decoys) and play honestly some of the time, so its signature works as a tell you can learn to read.

## Screen

**Tactical-console look with PICO-8-style constraints:** art is drawn on a 320×180 grid and scaled up by whole numbers with no smoothing, using a 16-color palette and 8×8 icons. **Exception:** text is drawn at full screen resolution in a readable font, not on the art grid. Clean lines on dark space, one accent color per side, ship silhouettes, cards drawn as frames with an icon and text, and hidden information shown as sensor static. This is a starting point and may change.

```
┌──────────────────────────────────────────────┐
│ ENEMY  [hull class] HP ████░░   sig: ●●●○    │
│ revealed: [static][static][card][static]     │
│──────────────────────────────────────────────│
│   LONG ──────── MEDIUM ──────── CLOSE        │
│        ▲you                ▲enemy            │
│        disengage cost: 2 (card or max HP)    │
│──────────────────────────────────────────────│
│ YOU  HP ██████░  max -1   energy ●●●         │
│ [card][card][card][card][card]               │
│ [THRUST] [BRACE] [DISENGAGE]     [COMMIT]    │
│ streak 3 · haul 450 · stash [card]           │
└──────────────────────────────────────────────┘
```

**Five screens:** title and queue, encounter, loot (pick 1 of the enemy's cards), jump (fight on or extract), and destroyed (see your new build).

**Assets:** 8×8 icons drawn by hand (no token cost) or taken from a CC0 pixel pack, sound effects made in jsfxr, one free font, and either no music or one free loop.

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

**Build order:** local AI, then server and ghosts, then live PvP. Every step leaves a game you can submit.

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

Reconnecting after a disconnect, skill-based matchmaking, accounts, chat, spectating, a global leaderboard, meta-progression beyond the stash card, ship fitting or modules, a galaxy map, story beyond flavor text, an interactive tutorial (one how-to-play panel instead), saving a run in progress, a phone portrait layout, screen-reader support, card illustrations, music beyond one loop, and settings beyond mute. See LATER.md for the estimate on each.

## Open items

- The name: "Contact: Unknown" is the leading candidate.
- Starting numbers for energy, hand size, the disengage cost curve and hull values. They live in the data file and get tuned on day 5.
- **Card balance overhaul.** In the AI-vs-AI simulation (`tests/sim.test.ts`, 2026-12-14), 439 of 500 fights ended with a ship disengaging, and only 34 by hull damage. The owner's first playtest agrees: the action cards need a major rework.
