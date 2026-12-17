---
status: merged
branch: slice/06-card-motion
worktree: .worktrees/06-card-motion
port: 5179
started: 2026-12-16
merged: 2026-12-17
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
**Decided with the owner (2026-12-16), before building:**
- Identity: ids in the rules, over a draw event or matching on the client.
- Where the commit goes: a face-off in the middle of the viewport, at full card size, over a strip at the viewport's bottom edge or each side's cards by its own ship.
- Direction, from playtests: better intuition through visual language, and dramatic animations that express danger.

**Decided with the owner (2026-12-17), after slice 04 merged:** its details hang on this slice's card objects, and a hand card's hover area is its resting position plus the lift.

**What changed:**
- **Rules:** `Ship.handIds` and `Ship.drawn`; the view passes on `me.handIds`. A card's id is the ship's draw count when it was drawn, so a new id is a card just drawn. No new event.
- **Your hand:** cards are objects kept by id. New ones fly from the deck button and turn face-up on the way; held ones stay put, having closed up when the others left. A Redraw's old hand flies to the discard first.
- **Lift:** the card whose details show lifts 8px. A picked card already stands 12px up and goes no higher, so nothing covers the status line. Pointer and keyboard never hold two cards up at once.
- **Hover area** (`src/client/handLayout.ts`): one rect per card, its resting place plus the lift (or the raise, once picked), for the pointer, the click and the details. It doesn't move with the card.
- **Face-off:** on Space your cards fly up into the lower row and the viewport dims. At the reveal theirs drop face-down out of their ship into the upper row and turn face-up one by one. Thrust, Brace, Redraw and Disengage are plates beside the cards, NOTHING for an empty commit. The rows are stacked, not side by side as in the option the owner picked: five full-size cards a side don't fit next to each other at 12px text.
- **Danger:** each weapon wears the mark of the shot it launched, read from the `launched` event, so it shows the true damage after both ships moved, with its counter lit if you hold it. Their weapons turn with a burst and a thud; one that lands this turn also shakes the card and the view, and its mark pulses.
- **Details in the face-off:** its cards show slice 04's panel too, theirs only once face-up. Nothing is projected on the viewport while the face-off covers it.
- **The Redraw bug:** the enemy's Redraw now shows, as a plate in their row. The face-off replaces the old text banner for their whole commit.
- The turn's results (hull, range, shots, log) now appear after the face-off, not before it.
- Timings are in `UI_TIMING.cards`, with three new sounds in `SOUNDS` (`deal`, `flip`, `threat`).

**How to see it:** in a terminal in this worktree, `npm run dev` (port 5179), then http://localhost:5179. Look at:
- **mouse hover, which no screenshot has shown:** rest the pointer on a card's very top and bottom edges; it should lift and stay up, with its details, and settle when you leave;
- the deal at the start of a turn, and R for a Redraw;
- Space: the face-off, and whether its length suits you. It adds about 2 to 2.5 seconds a turn, more than the "about a second" the option promised. `holdMs` (800) is the biggest part; the dev panel changes it live;
- the enemy firing an energy weapon, for the shake;
- **a second fight in the same run** (CONTINUE, then FIGHT ON): the screenshot tool stops at the first fight's end, so the hand starting clean there was checked only in the code;
- P for the greybox.

**Evidence** (2026-12-17, rebased on a8bc9f6): typecheck, 120 tests and the build pass, and each commit typechecks on its own. New tests: ids follow a card through a commit, a draw and a Redraw (tests/rules.test.ts), and the hover area covers the card at every height (tests/handLayout.test.ts). WIKI.md is unchanged. Screenshots, all looked at:
- focus, lift, details and projection: `npm run shots -- --seed 7 --turns 1,2 --keys 1,ArrowRight,ArrowRight`; greybox: `--seed 7 --turns 2 --keys 1,ArrowRight --query palette=greybox`
- the face-off with details on one of your cards: `--seed 7 --turns 1 --settle 1700 --keys 1,ArrowDown,ArrowRight,ArrowRight,ArrowRight,ArrowRight,ArrowRight,Enter,ArrowUp,ArrowUp`
- the face-off in watch mode: `--seed 5 --turns 3,4 --watch --settle 3300`
- the inspector: `--seed 7 --turns 1 --keys i,ArrowUp`; whole fights: `--seed 3 --turns 2,end --keys 1,2`, `--seed 9 --turns end --watch`
- seen only before the rebase: the deal and the Redraw partway, and the shake on a Siege Lance landing at once.

**Not seen:** mouse hover, a second fight, and details on one of their cards in the face-off.

**Critic.** Stopped at the owner's request on 2026-12-16 before it reported; not run since. No findings recorded.

**Rebase onto main (2026-12-17)**, over slices 01, 04, 10 and 11. Conflicts in EncounterScene.ts, CLAUDE.md and tuning.ts, all resolved keeping both sides. The lines the branch removes from main's scene were read one by one: only the old hand loop, the two reveal banners, and lines this slice rewrote.

## For main
- **SPEC, Screen:** card motion is built. Record the face-off (their row above yours, full size, dimmed viewport, plates for base actions, each weapon wearing the shot it launched), that it replaces the reveal banner, and that a turn's results show after it.
- **SPEC, Art direction:** the owner's direction from playtests: intuition through visual language, and animations that express danger. The face-off is a first step.
- **Shots tool:** slice 04 asked for `--hover x,y`; this slice needs it too. So would shooting between a commit and the next prompt, and playing on into a second fight.
- **Pace:** with run hull, the one fight played to its end took 11 turns, so the face-off's 2 to 2.5 seconds add up to about 25 a fight. If the owner finds it long, shorten `holdMs`, or let a key skip it (a small slice).
- **Slice 12** (building): it changes the projection's colors and passes the draft in. This slice touches `drawDetails` in EncounterScene.ts by one condition.
- **Slice 13** (text in one place): new strings here are the plates (`plateTexts`), the row labels, and the face-off tags (`tagUnder`).
- **Rules:** a reshuffle (the discard going back into the deck) has no event, so the screen can't show it.
