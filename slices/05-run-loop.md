---
status: draft
---
# Encounters string together into a run

**From:** HANDOFF's next list, item 4; SPEC, Run, Goal, How you lose and Progression.

## Goal
The run loop: streak, haul, stash, permanent hull and escalation.

## Done when
- A run is one plain object like `Encounter`, saved under one localStorage key.
- Wins, disengages, destruction and extraction change streak, haul, stash and hull as SPEC's Run section says, and hull damage carries from one encounter to the next.
- Every encounter makes the next enemy tougher by pattern, not by hull (SPEC, Progression: Difficulty).
- The best score is saved in the browser.

## Out of scope
- Saving a run in progress (LATER.md).

## Pointers
- Not ready to start: the run-level hull numbers are still to tune (about 3× class hull for the player, NPCs arriving partly damaged; HANDOFF, Decided), and the title, loot, jump and destroyed screens are a separate item. A design session should settle the numbers and split this, probably into run state and the screens, before a builder takes it.
- The AI reads `maxHp − hp` as this fight's damage, so give it a per-encounter starting hull.
- A forced disengage is a win with nothing attached: no loot, no haul.
- scripts/progression-mc.mjs holds the hypotheses; the chosen numbers move to tuning.ts.
