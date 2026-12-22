---
status: building
branch: slice/38-mobile
worktree: .worktrees/38-mobile
port: 5211
started: 2026-12-22
---
# The game plays fully on a phone

**From:** the owner, 2026-12-21: "The game needs proper mobile support, I actually enjoy playing it on my phone the most, however some things don't work like Esc or inspecting cards in decklist."

## Goal
The owner plays on a phone more than anywhere. Everything a key or the pointer does must have a touch way to do it, and reading any card must work by tapping.

## Done when
- **An audit first**, in Hand-back: every key the game reads (Esc, H, I, M, the arrows, the number keys, the letters on buttons) and every hover-only state, on every screen, with its touch way today or none. The screens: title, credits, tutorial, ship, hyperspace, fight, how-to-play, inspector, loot, jump, extract, destroyed.
- **Every key-only action gets a touch control**, shown only where it's needed or shown to everyone if that reads better: the builder's call, listed. Esc first: leaving the tutorial, backing out of a screen, closing an overlay.
- **Tapping a card shows its details**, everywhere a card is listed but can't be picked: their deck list, their hand, a card named in the log, the ship screen's and the jump's deck lists, the inspector. A tapped card's details stay until another tap. A card you can pick (your hand, the loot) keeps picking on tap; how its details show by touch (a long press, or a second tap) is the builder's call, asked of the owner with a sketch if unclear.
- **Pointer-only projections** (a card's effect on the viewport) show for the tapped card too.
- Desktop play is unchanged: `npm run shots:set -- --compare main` shows no picture differing that the change didn't mean to change.
- New words are drafted in the owner's voice and listed (CLAUDE.md rule 2).
- **Seen on a phone:** the shots tool can't tap, so Hand-back lists what the owner should try on their phone, screen by screen.

## Pointers
- src/client/fightKeys.ts (the fight's keys), ui.ts (the screens' keys, `clickable`), focus.ts, cardDetails.ts and cardSpots.ts (what shows a card's details), picker.ts, ShipScene.ts and HyperspaceScene.ts (deck lists), TutorialOverlay.ts ("Esc leaves"), HelpScene.ts and CreditsScene.ts (overlays), callsignField.ts and textEntry.ts (slice 26's touch typing, a pattern for phones).
