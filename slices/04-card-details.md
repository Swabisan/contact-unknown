---
status: draft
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
- Open for the owner: a tooltip or a detail panel. Whether cards can take keyboard focus today needs checking.
