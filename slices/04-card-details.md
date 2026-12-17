---
status: merged
branch: slice/04-card-details
worktree: .worktrees/04-card-details
port: 5177
started: 2026-12-16
merged: 2026-12-17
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

## Hand-back
**What changed.** Hovering or keyboard-focusing any card shows it in full: your hand, their hand and deck list once your sensors show them, the deck inspector, and every card name in the log (underlined; `LogLine.cards` says which cards a line names and who played each). Cards behind sensor static have no spot, so nothing hidden can show. The owner chose (2026-12-16) a **detail panel sharing the log column** plus an **effect projection on the viewport**, drawn in a shared **action language**: Web, Scrambler and Station Keep all stop movement, and so on.
- `cardEffects` (src/rules/cards.ts) reads each card's verbs from its stats: hit, move, hold, block, stop, see, jam, lock, free. Each verb has one glyph (`effectIcon`, icons.ts) and one picture on the viewport (projection.ts): a shot's arrow through the mark it would leave on the grid, a ghost ship at the band a move reaches, clamps for held movement, a ghost shield, rings on the shots it would stop, outlines on the static a scan clears, a jamming line, lock-on corners. Your cards come from your canopy in orange, theirs from their ship in violet, shots in their kind's color.
- cardPanel.ts draws the panel: name, cost, type, `cardText`, then the icons in words (damage at each band with yours boxed, when it lands, what stops it, where Tackle fires, each verb's label). Every number comes from the card's stats.
- Arrows now move focus to the nearest focusable in their direction, so the keyboard reaches their hand, their deck list, the inspector and the log; along the hand and buttons they step as before. A commit or redraw hides the details until the pointer or focus moves again.

**How to see it.** In the worktree, `npm run dev` (port 5177). Hover any card, or press an arrow and move focus. ↑ from your hand reaches their deck list at Medium and their hand at Close; → from the last card reaches the log.

**Evidence.** Typecheck, 100 tests and the build pass. tests/details.test.ts holds every log line's named cards to its text over 40 AI fights, and the detail words and labels to the numbers. Screenshots, each verb seen in Dusk and the greybox: `npm run shots -- --seed 7 --turns 1,2,3 --keys ArrowRight` (Deflector), `--keys ArrowRight,ArrowLeft` (Torpedo), `--seed 7 --turns 2 --keys ArrowUp,ArrowUp` (their Tractor; 6 ups: Target Lock, 8: Afterburner), `--seed 4 --turns 4 --keys ArrowRight,ArrowRight,ArrowRight` (Point Defense ringing a landing Torpedo), `--seed 2 --turns 1 --keys ArrowRight` (Active Scan), `--seed 5 --turns 1,2 --keys ArrowRight` (Scrambler out of reach, then clamping at Close), `--seed 6 --turns 1 --keys ArrowRight,ArrowLeft` (Jammer), `--seed 4 --turns 2` with 8 ArrowUps (their Station Keep), `--seed 7 --turns 1 --keys I,ArrowUp,ArrowRight` (inspector).
- **Not seen: mouse hover.** The shots tool only presses keys. Hover runs through the same spots as focus, but look at it in play.

**Critic.** Stopped at the owner's request on 2026-12-17 before it reported; no findings recorded.

**Rebase onto slice 10 (2026-12-17).** The branch's tip commit "resolve merge conflicts" had replaced EncounterScene.ts with main's copy, which dropped this slice's wiring and didn't typecheck on the branch. The rebase re-merged the scene from its three sources: slice 10's run loop and result box, plus the details. The result box registers as a cover so cards under it show no details. rerere had recorded a broken resolution for EncounterScene.ts (a doubled `box`, an undefined `o2`); it was forgotten.

## For main
- **SPEC, Screen and Controls:** card details are built: the panel in the log column, the projection and its action language (the verbs above). Arrows move focus by direction. Open items' "Card details on screen: planned" can close.
- **Shots tool:** an option to move the pointer (`--hover x,y`), so hover can be checked like focus.
- **Slice 11:** its screenText.ts has `counterCard`, `landsText` and `cardDetails`, overlapping `counterCard` in src/rules/cards.ts and `landsText`/`stopText` in describe.ts. If 04 merges first, 11 reuses these, and its loot and stash pickers can draw `drawCardPanel`.
- **Slice 06:** hang the details on its card objects. Give a hand card's spot its resting rect plus the lift, so a lifting card never slides out from under the pointer.
- **Color:** the owner pictured the Torpedo's arrow red. Shots are drawn in their kind's color, as SPEC gives projectiles; danger red for shots at you is a one-line change in projection.ts.
- Target Lock in the draft doesn't add to a weapon's projected damage yet.
- Touch: a tap shows the card's details (a touch pointerdown arms hover); not tried on a tablet.
