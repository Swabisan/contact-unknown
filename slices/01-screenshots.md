---
status: building
branch: slice/01-screenshots
worktree: .worktrees/01-screenshots
port: 5174
started: 2026-12-16
---
# Screenshots of the running game, on demand

**From:** the worktree protocol session, 2026-12-16. The owner: tooling is for main to figure out, so builders don't each rediscover it ("a recipe for side effects").

## Goal
Any session, a builder showing its slice working or a session on main, gets screenshots of the game in a known state from one npm script. Until now each session wrote its own browser driver in its scratchpad, and it was lost with it.

## Done when
- One npm script takes screenshots of a seeded game at chosen turns and writes the PNGs to a folder git ignores, then stops everything it started.
- It works from a slice worktree on that slice's port, and from main.
- Two runs with the same seed give the same pictures.
- CLAUDE.md's Run locally lists it, and slices/README.md's Handing back points builders to it.

## Out of scope
- Comparing images, visual tests, sound.

## Pointers
- The recipe that worked (HANDOFF, Verify): headless Firefox over WebDriver BiDi, driven with Node's built-in WebSocket (`firefox --headless --remote-debugging-port`); a throwaway HOME and profile; `MOZ_DISABLE_CONTENT_SANDBOX=1`; a seeded `Math.random`; Vite and Firefox started in the same sandboxed command. It needed no new npm dependency.
- `?watch` runs AI against AI and picks hull classes at random; a seed pins them.
- No image tools are installed. To look at several shots together, lay them out in an HTML page and screenshot that.
- Settled by the sandbox (slices/README.md, Building): each sandboxed command has its own network, so a dev server the owner runs is out of reach. The script starts its own Vite and Firefox in the one command and stops both. Firefox 162 is at /usr/bin/firefox.
- Builders of slices 04, 06, 10 and 11 are building at the same time and will want it: keep it small and land it early.
