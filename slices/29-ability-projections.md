---
status: building
branch: slice/29-ability-projections
worktree: .worktrees/29-ability-projections
port: 5202
started: 2026-12-21
---
# Pointing at Thrust, Brace, Redraw or Disengage shows what it would do, as a card does

**From:** slice 21's For main (abilities have no hover projection; the how-to-play panel now says "Hover over cards to see effects").

## Goal
Cards show their effect on the viewport when pointed at or focused, in the action language. The four abilities don't, so the panel's promise covers only cards. Give each ability its picture too.

## Done when
- Pointing at or focusing an ability's button projects its effect on the viewport, from the forecast as cards do:
  - Thrust: the band it would move to and the shots its move would dodge;
  - Brace: the shield on the shots landing now;
  - Redraw: the cost, and that your hand goes;
  - Disengage: the toll, and the shots in flight it escapes.
- A refused ability (no energy, held by Tackle, a toll it can't pay) says why, as a refused card does.
- The details panel docks for an ability too: its name, cost and what it does (the help panel's words where they fit; new ones as `[write: …]`).
- The how-to-play panel's line can say actions again (`TEXT.help`): list the change for the owner.

## Pointers
- src/client/projection.ts (`Play`: the forecast with and without), src/rules/cards.ts (`cardEffects`, the action language), src/rules/forecast.ts, src/client/cardPanel.ts.
