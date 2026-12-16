---
status: building
branch: slice/04-card-details
worktree: .worktrees/04-card-details
port: 5177
started: 2026-12-16
---
# Every card on screen can be read in full

**From:** HANDOFF's next list, item 3.

## Goal
Card details on hover and on keyboard focus, for every card shown.

## Done when
- Hovering or focusing any card shows its details: your hand, their hand, their deck list, the deck inspector, and cards named in the log.
- The details come from `cardText`, so they carry no numbers of their own.
- Cards the player's view hides stay hidden.

## Out of scope
- Readability of the rest of the screen (slice 03).

## Pointers
- `cardText` in src/rules/describe.ts fills numbers in from card stats.
- Screens draw only from a `PlayerView`.
- Since slice 07 (2026-12-16), hand cards no longer print a weapon's prose: damage, timing and range are icons, and the deck inspector's icon key is the only place to read what they mean. The details here are where a card's full text comes back.
- **Slice 06 (card motion) is building at the same time** (started 2026-12-16), and it turns the hand's cards into objects that live between redraws, with a lift on hover and focus. Keep the details in their own file, hooked to the cards by a small call, so the rebase onto 06 stays small; when 06 merges, rebase and hang the details on its card objects. The lift and the details must not fight.
- Slice 11 (run screens) shows full card text in its loot and stash pickers; if both reach for one helper that draws a card's details, whichever merges second reuses the other's.
- Open for the owner: a tooltip or a detail panel. Whether cards can take keyboard focus today needs checking.
