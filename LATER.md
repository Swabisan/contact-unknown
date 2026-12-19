# Later: features cut from the jam

These estimates use the same unit as SPEC.md: millions of tokens Claude Code processes, which could be off by 2–3× in either direction. After the day-1 measurement, convert each one to a share of your weekly limit. Anything cut during the jam (see the cut order in SPEC.md) gets added here.

## Multiplayer

| Feature | Est. | Note |
|---|---|---|
| Reconnecting after a disconnect | 1.5M | For the jam, a dropped player's ship disengages (slice 24). |
| Matchmaking by streak or skill | 1M | "Match players near their level." |
| Fairer matching in a thin queue | 0.5M | The owner, 2026-12-19: when several players wait, downweight those who just fought a live fight, so playing at off hours, when the queue is thin, gives no high-score advantage. Goes in `partnerFor` (src/server/match.ts); the server needs a short memory of who just fought, by callsign or a token the client keeps. |
| Global leaderboard | 1M | Cheap once the server exists. |
| Accounts | 3M | Needed for leaderboards to persist across devices. |
| Chat | 1M | Also needs moderation. |
| Spectating | 2M | |
| P2P over WebRTC | 4M | Replaced by the server. Only worth it if hosting costs become a problem. |

## Progression and content

| Feature | Est. | Note |
|---|---|---|
| Meta-progression: currency, shop, unlock tree, card collection | 4M | Balance risk. The stash card is the jam's version. |
| Ship fitting and modules (EVE-style) | 5M | For the jam, your deck is your build. |
| Galaxy map, travel between systems | 4M | |
| Story or campaign | 2M | Most of the writing can be done by hand at no token cost. |
| Saving a run in progress | 1M | Easier with the server. |

## Presentation and reach

| Feature | Est. | Note |
|---|---|---|
| Phone portrait layout | 3M | Fitting a readable hand of cards on a phone is its own project. |
| Screen-reader support | 4M | Needs a hidden HTML copy of the game state, because canvas is invisible to screen readers. |
| Settings beyond mute | 1M | |
| Card illustrations | 0 | Art time, not tokens. |

## Considered and rejected

- **Hotseat on one screen:** both players would see each other's hands, which breaks the hidden information.
- **Godot:** too much new learning for a 5-day solo jam. It's a candidate for the next jam.
