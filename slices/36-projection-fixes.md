---
status: building
branch: slice/36-projection-fixes
worktree: .worktrees/36-projection-fixes
port: 5209
started: 2026-12-21
---
# Three small fixes: the Jammer's tag, a move that undoes your dodge, and the I hint on the title

**From:** the owner, 2026-12-21: "bundle those two minor bugs", and their playtest ("inspect deck exists on the home screen but does nothing").

## Done when
- **The Jammer's projection tag** (`sensorsTag` in projection.ts) no longer overprints "On them" when Tackle holds them. Since slice 30 widened the sensors line, the tag (about 300 px of words) starts in the "On them" column. Place it clear of both, at any sensors line length (level 4 wraps to two lines).
- **A move that undoes your draft's dodge shows it.** With Afterburner drafted, pointing at Hard Reverse nets the moves to nothing, so the kinetic shot the Afterburner dodged would land. The projection rings only the shots a move adds; it should also mark a shot it gives back (from the forecast with and without the card, as every projection is). Any new words are drafted in the owner's voice and listed (CLAUDE.md rule 2).
- **The how-to-play panel's key line** ("I deck inspector · M sound · H this panel") shows I only where I does something: over a fight, not on the title or the other screens.
- Each fix is its own commit, with a test where the logic allows (the projection's rings come from the forecast). `npm run shots:set -- --compare main`: Hand-back lists the pictures that differ and why.
