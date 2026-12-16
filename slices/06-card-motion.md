---
status: building
branch: slice/06-card-motion
worktree: .worktrees/06-card-motion
port: 5179
started: 2026-12-16
---
# Cards move: dealt into the hand, lifting on hover, flying to the commit, flipping face-up at the reveal

**From:** the art direction interview (2026-12-15). On 2026-12-16 the owner split it off from slice 02 as "a novel problem".

## Goal
Card motion is the third part of the owner's "life" list (SPEC, Screen, Art direction). When cards move like cards, the duel feels physical and shows what happened: what you drew, what you played, and what they played.

## Done when
- At the start of a turn, new cards fly from your deck into the hand. Cards you already held stay put.
- A card lifts when hovered or keyboard-focused, and settles back after.
- On commit, the chosen cards fly to the commit (the builder proposes where). A Redraw sends the old hand to the discard and deals the new one.
- At the reveal, the enemy's played cards appear face-down and flip face-up.
- Picking cards, keyboard play (1–5, arrows, Space) and the deck inspector work as before.
- Every timing number is in tuning.ts (CLAUDE.md rule 1). The greybox palette still reads. Typecheck, tests and the build pass.

## Out of scope
- Card details on hover (slice 04), effects and ships (slice 02).
- Rules changes beyond what card identity needs (see Pointers).

## Pointers
- **The novel part:** `render()` rebuilds every card from scratch on every change, so there is nothing to animate. Cards must become objects that live between redraws, keyed by an identity that survives from turn to turn.
- **The view gives cards no identity.** `PlayerView.me.hand` is a `CardId[]`, so two Lasers are the same string, and a card's index shifts when cards before it are played. There is no draw event.
- **Settle identity first.** Either match cards on the client by id and position, or give cards an identity in the rules (an event per draw, or ids in the view). A rules change follows CLAUDE.md rules 5 and 6 (plain data in `Encounter`, an event for every gameplay moment), and `tests/state.test.ts` must still pass. Raise this choice with the owner before building on it.
- **Today's code:**
  - `drawPlayer` lays out the hand: cards 160×146, a picked card raised 12px.
  - `card()` draws one card. Since slice 07: key and COMMIT top left, cost pips, name, the type line at y+52, the band row from y+72.
  - `clickable()` and `focusables` handle clicks and keyboard focus, and are rebuilt on every render.
  - The `revealed` event carries `played` (the enemy's commit), shown today as a banner.
- **A Redraw bug to fix here.** The enemy's Redraw banner ("ENEMY · Redraw: a new hand") never shows. The driver sends the `redraw` event with the `committed` step, and the scene plays effects only for `resolved`. Handle `redraw` in the `committed` branch of `onEvent`, as `commitRejected` is. The same event deals your new hand after a Redraw. (Found by slice 02's builder.)
- **Ready to start.** Slices 02 and 07 have merged: the card faces carry icons for kind, damage, timing and range (`src/client/icons.ts`), and the effects live in `fx.ts`.
- **Slice 04** (card details on hover and focus) will share the hover. Keep the lift and the details from fighting.

## Hand-back
<Builder: what changed, how to see it (port, seed, what to look at), the evidence, the critic's findings.>

## For main
<Builder: SPEC changes you want, follow-up slices, anything you noticed outside this slice.>
