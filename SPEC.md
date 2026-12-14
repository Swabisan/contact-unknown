# Cold Contact (working title): game spec

5-day game jam, solo (all roles). Claude is the main code generator, on the Pro ($20) plan. Written 2026-12-14.

**Name: open.** Direction: uncharted, dangerous space, or an unidentified contact that may be a threat. "Cold Contact" is a placeholder. Avoid "Neutral Zone" (Star Trek) and "Knife Range" (too much of a reference).

## Pitch

Two warships make contact in uncharted space. In this browser card duel, the more you commit, the more you learn about your enemy. Winners loot, and losers reroll.

- **Feeling:** competition, and the banditry itch.
- **Inspirations:** EVE Online, FTL, Star Traders: Frontiers, Slay the Spire, Death Roads Tournament, poker.

## Core loop: one turn

1. Each ship draws cards and gains energy. Start with 5 cards and 3 energy.
2. **Commit.** Both ships place cards and base actions face-down, paying energy. Each side sees how much energy the other committed (the bet), but not which cards. Against a human, you also see the moment the opponent locks in.
3. **Hold or fold.** Both sides choose at the same time.
   - **Fold** means retreat, and the encounter ends. The folding ship pays with **cards**, which the enemy loots, or with **max HP**, which gives the enemy nothing. The cost is 1 at Long range and rises as the range closes. Lost max HP stays lost for the run. A ship with no cards left must pay in HP.
   - **Both fold** *(default)*: both pay, and nobody loots.
   - **Both hold:** cards are revealed and resolve in a fixed order: maneuvers, then sensors, then shields, then weapons.
4. Repeat until a hull reaches 0 or a ship folds.

**Range:** Long, Medium or Close. Each band reveals more of the enemy: their hull class at Long, their deck list at Medium, their hand at Close. Each weapon fires only at certain ranges.

**Cards** (about 15 unique): Maneuver, Sensor, Weapon, Shield, and Decoy. A Decoy is cheap and makes your visible bet look bigger; it's the bluff.

**Base actions** need no card. They cost energy and deal no damage:
- **Thrust:** move one range band.
- **Brace:** gain a small shield.
- **Fold.**

## Goal

A run is a string of encounters played with one randomly rolled build.

- **Win** by reducing the enemy hull to 0 (you pick 1 card from their deck) or by making them fold (you take any cards they paid with). Your streak goes up by 1 and your **haul** grows. Your streak is your rank.
- **Escalation:** each win gives later enemies more cards, more hull and a bigger haul. There are no stronger card tiers; progression is horizontal.
- **Extract** from the jump screen between fights. Your haul is banked as score, you carry **one card** (the stash) into your next run, and the run ends. The stash holds one card, and the next extraction replaces it. The stash is a single on/off switch in the data file.
- Your best score is saved in the browser.

## How you lose

- Your hull reaches 0, or folding wears your max HP down to 0. Your build and haul are destroyed, your streak resets, and you roll a new random build.
- Folding does not count as losing.
- PvP uses the same rules: the winner loots and the loser rerolls.

## Controls

Mouse or touch (Phaser pointer events), plus full keyboard control: **1–5** pick cards, **arrow keys/Tab** move focus, **Space** commits, **F** folds. Every action works with both. Accessibility here means reaching players through the browser, not screen-reader support.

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
- **Turn timer** against humans, about 30 seconds. When it runs out, that ship commits nothing and holds.
- **Disconnect:** the AI takes over the absent ship.
- **Hosting:** a small VPS or hosting platform, not a home machine. The server needs TLS (wss://) because itch serves pages over HTTPS.

## AI

One AI with adjustable values, giving two captains: **reckless** and **cagey**. It has to bluff some of the time (with Decoys) and play honestly some of the time, so its bet works as a tell you can learn to read.

## Screen

**Tactical-console look:** clean lines on dark space, one accent color per side, ship silhouettes, cards drawn as frames with an icon and text, and hidden information shown as sensor static. This is a starting point and may change.

```
┌──────────────────────────────────────────────┐
│ ENEMY  [hull class] HP ████░░   bet: ●●●○    │
│ revealed: [static][static][card][static]     │
│──────────────────────────────────────────────│
│   LONG ──────── MEDIUM ──────── CLOSE        │
│        ▲you                ▲enemy            │
│        fold cost here: 2 (card or max HP)    │
│──────────────────────────────────────────────│
│ YOU  HP ██████░  max -1   energy ●●●         │
│ [card][card][card][card][card]               │
│ [THRUST] [BRACE] [FOLD]          [COMMIT]    │
│ streak 3 · haul 450 · stash [card]           │
└──────────────────────────────────────────────┘
```

**Five screens:** title and queue, encounter, loot (pick 1 of the enemy's cards), jump (fight on or extract), and destroyed (see your new build).

**Assets:** Kenney icon packs (CC0), game-icons.net (CC BY, needs a credit line), sound effects made in jsfxr, one free font, and either no music or one free loop.

## Token budget

**Unit:** millions of tokens Claude Code processes per feature, input (including re-read context) plus output. The absolute numbers could be off by 2–3× in either direction; the relative sizes are more reliable.

| Single-player foundation | Est. |
|---|---|
| Project setup + first itch upload | 0.5M |
| Rules code: turns, range, energy, fold/hold, base actions, tests | 3M |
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
| Hosting + wss + itch embed | 1.5M |
| Buffer | 1.5M |
| **Subtotal** | **~10M** |

**Total: about 27M.**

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

- The name.
- Starting numbers for energy, hand size, the fold cost curve and hull values. They live in the data file and get tuned on day 5.
