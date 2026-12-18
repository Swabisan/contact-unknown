---
status: merged
branch: slice/14-async-ghosts
worktree: .worktrees/14-async-ghosts
port: 5187
started: 2026-12-18
merged: 2026-12-18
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

**What changed**

- **Server** (`src/server/`, plain Node, no new dependency): `ghostServer.ts` does the work as plain functions; `server.ts` is the Node shell; `seeds.ts` holds 8 hand-made builds, every hull class. `POST /ghosts` stores a build, `GET /ghosts?near=N` hands out `GHOSTS.server.handOut` (4) builds, those whose run reached nearest N first, ties at random. It refuses, with a code: an unknown hull class or card, a deck missing its hull class's core cards or longer than a run reaching `reached` could hold (first deck + stash + one loot an encounter, capped at `maxCards`), a bad `reached`, a callsign the word lists don't make, a body over `maxBody` bytes, a browser on a page other than `https://*.itch.zone` or a local port (`GHOSTS_ORIGINS` adds more). It keeps the newest `cap` (500) builds in one JSON file, written whole and moved into place, and starts from the seeds. A build keeps only its four fields: the handler never sees the caller's address, and the server logs one line at start and nothing per request. `npm run server` builds it to one file, `dist-server/server.mjs` (46 kB), and runs it on port 8787; `PORT`, `GHOSTS_FILE` and `GHOSTS_ORIGINS` set it. scripts/README.md, The ghost server, says how to deploy it.
- **Rules**: `src/rules/ghost.ts` has `GhostBuild`, `checkGhost` (the server runs it on what it receives, the client on what it fetches, and the server again on its file at start) and the callsigns. A ghost is a new `Pilot` kind, `{ kind: 'ghost', callsign, captain }`, saved in the Encounter. Sensors show it as `{ kind: 'human', callsign }` (`seenPilot`, in the view and the `identified` event), so the screens can't tell it from a person and its captain never leaves the Encounter. `Run.ghost` holds the build the client hands over (`withGhost`, which drops any build checkGhost refuses). From `GHOSTS.from` (3), `nextEncounter` meets it with chance `GHOSTS.share` (0.33), with a captain drawn from the tier's personas and hull on an NPC's scale, and meeting it uses it up. The roll draws from the run's stream only when a ghost could come, so a run without one plays exactly as before. `captainFor` in captain.ts flies any AI pilot.
- **Client**: `src/client/ghosts.ts` fetches builds at the title and after each fight (`flow.ts`), offers one to the run as each fight starts (EncounterScene), doesn't offer a build met this visit again, and sends the run's build when it ends (extract or destroyed): the deck with loot and stash card, and the encounter reached. A request that fails or passes `GHOSTS.timeoutMs` (3 s) is dropped, by a race as well as an abort, so even a server that ignores the abort can't hold anything up. The callsign is saved under the same localStorage key as the best score and stash (`bankedStore.ts`). The title shows it above BEST SCORE, with a button and C to roll another, only when there is a server.
- **Off by default**: the address is `VITE_GHOSTS_URL`. A release build without one never calls out. I checked the bundle: the client is built with `void 0` and no address is in it, so the itch.io build is unchanged. Under `npm run dev` with no address, the client looks for `npm run server` at `http://localhost:8787`, and `VITE_GHOSTS_URL=` turns it off. I meant to commit this as `.env.development`, but the owner's global gitignore excludes `.env.*`, so it is a dev-mode default in `ghosts.ts` (`LOCAL_SERVER`) instead.
- **Numbers**: `GHOSTS` in tuning.ts (from, share, timeoutMs, and the server's cap, handOut, maxBody, maxCards, maxReached), in a Ghosts section of the dev panel. WIKI.md gains one line in its run section.
- **Docs**: CLAUDE.md (layout, Run locally, a decision on ghosts, Pilot names), README.md (status, scripts, controls, layout, publishing) and scripts/README.md (the server, its settings, deploying it).

**Words** (written by Claude at the owner's request, 2026-12-17, in place of the placeholders; each is the owner's to rewrite in `src/data/text.ts`):

- `TEXT.title.callsign`: `CALLSIGN`, the label.
- `TEXT.title.callsignNote`: `When a run ends, your ship and deck fly on under this name, and other players may meet them.`
- `TEXT.title.reroll`: `NEW CALLSIGN  C` (about 20 characters fit the button).
- `TEXT.callsign.first`: Ashen, Amber, Bitter, Cobalt, Crimson, Distant, Frost, Grey, Hollow, Iron, Pale, Quiet, Silent, Solar, Static, Storm. `TEXT.callsign.second`: Altair, Anvil, Compass, Falcon, Heron, Hound, Kestrel, Lantern, Moth, Needle, Pike, Polaris, Raven, Rigel, Sextant, Vega. That makes 256 callsigns, the longest 15 characters (the contact line fits about 30). Wolf stayed out, so no "Grey Wolf". Changing a word retires the stored builds that use it, since both ends refuse callsigns the lists don't make. The seed builds take their words by position, spread over the lists (Ashen Pike, Cobalt Heron, Solar Lantern, Iron Needle, Quiet Anvil, Crimson Falcon, Frost Rigel, Storm Raven), so they always pass.
- `TEXT.pilot.callsign`: `{callsign}, a player`, beside the NPC's `{name}, an NPC`. It ends "identifies the pilot: …" in the log, "The pilot was …" in the result box, and the loot and destroyed screens' pilot lines. "A player" rather than "a human": it is a player's build, but the AI flies it, and nothing says "ghost".

**How to see it** (port 5187). In two terminals in the worktree: `npm run server`, then `npm run dev`.

- The title shows your callsign above BEST SCORE. C or NEW CALLSIGN rolls another, and a reload keeps it.
- To meet a ghost in your first fight: open the tuning panel (`` ` ``), Ghosts, set `from` to 1 and `share` to 1, start a run, and Thrust in (E) to Close. The contact line and the banner show the callsign in capitals; the log says "YOU identifies the pilot: …" with `TEXT.pilot.callsign`; the deck list is a seed build's. Without those settings, ghosts come from encounter 3, one fight in three.
- End a run, by dying or extracting: `ghosts.json` appears in the worktree root (git ignores it) with your build as its last entry.
- Stop the server and play on: no error anywhere, and every contact is an NPC.

**Evidence**

- `npm run typecheck`, `npm test` (18 files, 223 tests) and `npm run build` pass. New tests: `tests/ghost.test.ts` (the callsigns; checkGhost passing real run decks and refusing each bad field; a ghost contact from GHOSTS.from, its hull scale and captain; none before GHOSTS.from or at share 0, the run then playing exactly as without a ghost; the share met over 600 seeds; Close naming it as a human by callsign, with no "captain" or "ghost" in the view or the events; a run holding a ghost saved as JSON and played on the same), `tests/server.test.ts` (calling the handler: storing, every refusal, bytes not characters, the cap with the oldest going first, nearest-first hand-out, CORS and preflight, 404 and 405, an unparseable target, loading and saving the store), `tests/ghostClient.test.ts` (no address: no call; a refused connection, a server that never answers and ignores the abort, error statuses, bad JSON and refused builds: all shrugged off; met builds not offered again; the flow fetching at the title and after a fight, and uploading on extract and on destruction), and a test in `tests/flow.test.ts` that with no server the title shows no callsign.
- The built `dist-server/server.mjs`, run with Node 24 and called with Node's fetch: GET near=6 gave builds that reached 6, 7, 5 and 8; a valid POST from the itch.io origin got 201 and the stored entry kept only its four fields (an `ip` field sent along was dropped); a free-text callsign got 400 `callsign`, an unknown card 400 `unknownCard`, a 10 kB body 413; OPTIONS from `https://html.itch.zone` 204 with CORS headers; Origin `https://evil.example` 403; `/` 404. A raw `GET http://[` got 404 and the server served the next request; before commit 19a1cf5 that request would have thrown in the handler and stopped the process.
- Screenshots: `npm run shots -- --screen title` and `-- --screen first` show the title's callsign block. A fight against a ghost (`shots/ghost/`) needs `GHOSTS.from` and `share` at 1 in tuning.ts for the run, and the server in the same command: `(PORT=8787 GHOSTS_FILE=$TMPDIR/g.json node dist-server/server.mjs &); npm run shots -- --seed 3 --keys e --turns 1,2,3,end --out shots/ghost`. Turn 3 shows a seed build, Solar Lantern's Monitor, on the contact line, and the log naming it "Solar Lantern, a player"; the end screen's result box names it too. I put tuning.ts back after.

**Critic**: skipped at the owner's request (2026-12-17). It had run for over 10 minutes on the 1,400-line diff without reporting and was stopped. My own pass over the diff found one bug, fixed in 19a1cf5: a request target `new URL` can't parse (`http://[`) would have stopped the server.

**Tests under load**: while the critic's model was running (load average 23–31), `tests/forecast.test.ts`'s 150-fight test hit its 5-second timeout. Main's code, run from `git archive main` under the same load, timed out on it too. At normal load the slice passes it in about 4 seconds, and the full suite passes.

## For main

**SPEC changes** (Multiplayer):

- Hidden pilot: "For a human, that's their username" becomes their callsign, a name generated from word lists the owner writes, with no free text (`TEXT.callsign`). A ghost shows exactly as a human would, by the callsign of the player whose build it is.
- Queue and ghosts: the ghost half is built without the queue. A small HTTP server stores the build of every run that ends and hands a few back; from encounter `GHOSTS.from`, a share of contacts are those builds, flown by a captain drawn from the tier. The live-PvP queue, the "enemy has committed" tell and ghost lock-in timing still wait.
- Build order: "server and ghosts" is done as far as async ghosts go; the WebSocket server is the live-PvP step.

**When merging**

- Slices 18 and 19 change TitleScene. The callsign block sits just above BEST SCORE and takes its height from the room above, so it should combine with a title laid out differently; check `--screen title` after the merge.
- Slice 18's guided first fight is not a run: it must not call `ghosts.offer()` or `sendBuild`. Both live on the run path (EncounterScene's `startEncounter` run branch, and flow.ts's extract and destroyed steps), so a guided fight that doesn't use those paths stays clear.

**Follow-ups**

- Vandalism: anyone can POST valid builds and push real ones out of the cap. The checks bound what a build can be, but not how many arrive. A per-address rate limit kept in memory only (never written or logged) would stop a script; storing no addresses at all, as now, can't. The owner's call, against "stores no IP address".
- The screenshot tool can't open a fight against a ghost without editing tuning.ts and starting the server in the same command. A dev-only `?ghost` parameter that hands the first fight a seed build would let `npm run shots` show one. Main's tooling.
- Every ended run uploads, even one destroyed at encounter 1, whose deck is a fresh random build. A minimum encounter before uploading (`GHOSTS.uploadFrom`) would keep the pool to runs that got somewhere. Open for the owner, with the share and the first encounter.
- "Near" is in: the client asks for builds near the next encounter (GHOSTS.from at the title), and the server sorts by the distance to the encounter each run reached. Whether it should is open for the owner, as the slice said.
- Hosting is the owner's step: scripts/README.md, Deploying it, has a VPS-with-Caddy path and notes for Fly.io, Render and Railway. Rebuild and redeploy the server whenever the cards, hull classes or callsign words change.
