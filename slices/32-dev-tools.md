---
status: building
branch: slice/32-dev-tools
worktree: .worktrees/32-dev-tools
port: 5205
started: 2026-12-20
---
# The shots tool reaches every screen state, and the dev panel edits the game's words

**From:** follow-ups noted at the merges of slices 14, 17, 19 and 20, and slice 13's For main.

## Done when
- **Shots tool** (scripts/shots.mjs and scripts/README.md, Screenshots):
  - `--keys-at T:keys` presses keys at one round only, so a hand-back can show a moment with and without a draft;
  - keys on `--screen` shots (point at or focus a card, H over the loot, jump or destroyed screens);
  - `--query` takes several values, and a screen's file name carries `?seed=`, so two seeds don't overwrite each other;
  - a dev-only `?ghost` that hands the first fight a seed build, so a fight against a ghost can be shot without editing tuning.ts.
- **Proof of a comments-only change:** `npm run same-code -- <base>` compares the syntax trees of every changed .ts and .mjs file against a base commit, ignoring comments, and names any file whose code differs (slice 25 built this check by hand with rolldown's `parseSync`, since TypeScript 7 has no JS API).
- **Words in the dev panel:** the tuning panel gets a tab that finds any sentence in text.ts, edits it live, and saves it back, as numbers are saved to tuning.ts (beside tuningSource.ts). Slots stay intact: a save that drops one is refused.

## Pointers
- scripts/shots.mjs and scripts/firefox.mjs, whose Firefox code `npm run promo` (promo/build.mjs) shares: keep the promo build working. src/client/sampleScreens.ts, src/dev/ (DevPanel.ts, tuningSource.ts, the save-tuning plugin in vite.config.ts).
