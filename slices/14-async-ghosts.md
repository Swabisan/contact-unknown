---
status: building
branch: slice/14-async-ghosts
worktree: .worktrees/14-async-ghosts
port: 5187
started: 2026-12-18
---
# Some contacts are ghosts: a real player's build from an earlier run, flown by the AI under their callsign

**From:** the owner, 2026-12-17: multiplayer is deferred, not cut ("I don't want to axe it without trying"); asked main to draft the smallest step. SPEC's build order is local AI, then server and ghosts, then live PvP.

## Goal
SPEC, Multiplayer: if no human is waiting, you fight a **ghost**, the AI flying a real player's saved build. This slice builds the ghost half on its own, with no queue and no live PvP. When a run ends, its build goes to a small server under the player's callsign. Later runs, anyone's, sometimes meet one of those builds instead of an NPC, and Close range names its pilot. It's the first time players meet each other's decks, and the hidden pilot (SPEC, Multiplayer) gets its first real case: a contact named by callsign, not persona.

The fight still runs in the browser against the local AI. The server only stores and hands out builds, so it needs no referee, no WebSocket and no turn timer.

## Done when
- **Server:** `npm run server` serves two HTTP endpoints, plain Node with no new dependency:
  - store a build: callsign, hull class, cards, and the encounter its run reached;
  - hand out a few stored builds, near a given encounter number.
  - It checks everything it receives against tuning.ts (known hull class and card ids, a sane deck size, the callsign's pattern, a small body), and refuses the rest. It keeps a capped number of builds in one JSON file, the oldest going first, and starts from a seed file of hand-made builds (SPEC: "Seed the ghosts with hand-made builds at launch"). CORS allows the itch.io embed's origin and local dev ports. It stores no IP address or other personal data.
- **Callsign:** the title shows your callsign, generated from word lists, with a key and a button to roll another. It's saved with your best score. No free text, so nothing needs moderating.
- **Upload:** when a run ends (extracted or destroyed), the client sends its build: the deck with its loot. A server that doesn't answer is ignored after a short timeout. The game never waits on it and never shows an error.
- **Ghost contacts:** from a set encounter number on, a share of contacts are ghosts, if one has been fetched (first guesses: from encounter 3, one in three). A ghost flies the stored build, arrives on the same hull scale as an NPC (so its hull bar tells nothing), and is flown by a captain drawn as an NPC's would be. Close range names it by callsign, as SPEC gives a human. With no ghost at hand, the contact is an NPC as today.
- **Rules stay offline:** `src/rules/` makes no network call. The client fetches ghosts ahead of time (at the title and at each jump) and hands one to the run. The ghost is a new `Pilot` kind, saved in the `Encounter` and `Run` as plain data (CLAUDE.md rules 6 and 7: identifying a ghost is an event with its log line).
- **Off by default:** the server's address comes from the build's configuration (a Vite env variable). A build without one plays exactly as today, so the itch.io build is unchanged until the owner hosts a server.
- Every gameplay and timing number (the share, the first encounter, the timeout, the server's cap) is in tuning.ts (CLAUDE.md rule 1). **The owner writes the words** (rule 2): each new sentence (the callsign's label and key hint, the ghost's line when Close range names it) is a `'[write: …]'` placeholder in src/data/text.ts. The callsign word lists are words the player reads too: they live in text.ts, each seeded with a few `'[write: …]'` entries so the generator runs, for the owner to fill. Hand-back lists every placeholder. Tests cover the server's checks and cap (calling its handler, no network), a ghost contact and its identification, a run with a ghost saved as JSON and reloaded, and the client shrugging off a dead server. Typecheck, tests and the build pass. scripts/README.md and CLAUDE.md list the server.
- scripts/README.md says how to deploy the server: one built file, run with Node, with its port and data file set by environment variables.

## Out of scope
- Live PvP, the queue, WebSocket, the turn timer, disconnects, the "enemy has committed" tell and ghost lock-in timing (SPEC, Multiplayer).
- Accounts, a leaderboard, matchmaking by streak or skill (LATER.md).
- Hosting the server. That's the owner's step (Pointers), not the builder's.
- Typed usernames: callsigns are generated.

## Pointers
- `rollContact(n, rng)` and `nextEncounter(run)` in src/rules/run.ts make the contact. `Contact` is `Combatant & { pilot: NpcPilot; hull }`, so the ghost widens it. `RUN.tiers` in tuning.ts picks NPC classes and personas by encounter number. A ghost's build comes from a player, not a tier.
- `Pilot` is `{ kind: 'human' } | NpcPilot` in src/rules/types.ts. `describePilot` in src/rules/describe.ts names it. The screens name the pilot only once identified (`Encounter.identified`). The ghost needs a captain. `npcCaptain(persona, rng)` in src/ai/captain.ts gives one from a persona; a ghost can borrow one.
- The run ends in src/client/flow.ts (`saveBanked(banked(done))` on extraction; the destroyed path too). Upload there. src/client/bankedStore.ts holds the best score and stash under one localStorage key; the callsign joins them.
- The server can reuse tuning.ts and src/rules for its checks (SPEC, Platform and tech: the rules code is shared by the client and the server). The scripts run TypeScript through Vite's module runner (scripts/economy.mjs). Building the server to one file (`vite build --ssr`) makes it easy to deploy.
- **Built alongside 18 and 19:** 18 (guided first fight) and 19 (cheat sheet) are building and both change the title; 18 also adds a path to flow.ts. Build on main as it is; slice:merge brings the branches together. The guided fight is not a run, so it uploads nothing and meets no ghost.
- **Under the sandbox** each command has its own network: start the server and anything that talks to it in the same command. Prefer tests that call the handler.
- **The owner's step, after merge:** pick a host with HTTPS. itch.io serves the game over HTTPS, so a plain-HTTP server is blocked as mixed content (SPEC, Multiplayer: Hosting). A small VPS behind Caddy, or a Node platform such as Fly.io, Render or Railway, all work. Then build the itch version with the server's address set.
- **Open for the owner:** the share of ghost contacts and the first encounter they appear at (first guesses above); whether ghosts should match the encounter their run reached (a ghost that got to encounter 6 meeting you near 6), as the "near" parameter allows.
- **Cost:** SPEC's token budget puts the server at 3M, ghosts at 1M and hosting at 1.5M, for the full multiplayer plan. This is a narrower cut of the first two, likely most of a builder's day.

## Hand-back
<Builder: what changed, how to see it (port, seed, what to look at), the evidence, the critic's findings.>

## For main
<Builder: SPEC changes you want, follow-up slices, anything you noticed outside this slice.>
