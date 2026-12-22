# scripts/

The project's tools. An npm script in `package.json` runs each one; none of them ships with the game.

| Command | Files | What it's for |
|---|---|---|
| `npm run package` | `package-itch.mjs` | Zip the built game for itch.io, as the next version (Packaging) |
| `npm run server`, `build:server` | `src/server/server.ts` | Build and run the ghost server |
| `npm run economy` | `economy.mjs` → `economy-sim.ts` | Player archetypes through the run loop |
| `npm run weapons` | `weapons.mjs` → `weapons-sim.ts` | Compare weapon band layouts |
| `npm run roster` | `roster.mjs` → `roster-sim.ts` | Score each hull class and NPC persona |
| `npm run runs` | `runs.mjs` → `runs-sim.ts` | How many encounters a run survives |
| `npm run progression` | `progression-mc.mjs` | Monte Carlo of the redesigned run progression |
| `npm run wiki` | `wiki.mjs` → `wiki-page.ts` | Write WIKI.md from tuning.ts |
| `npm run same-code` | `same-code.mjs` → `same-code-tree.ts` | Prove a change touched only comments |
| `npm run shots` | `shots.mjs`, `shots-options.mjs`, `shots-in-page.mjs`, `firefox.mjs` | Screenshots of a seeded encounter at chosen turns |
| `npm run shots:set` | `shots-set.mjs`, `shots-set-commands.mjs` | Prove a change moved no pixel: a fixed set of screenshots, compared with a commit's |
| `npm run sound-lab` | `sound-lab.mjs` → `sound-lab-game.ts`, `sound-lab.html` | Build the sound lab, a page for designing the sound effects |
| `npm run slice:list`, `slice:start`, `slice:merge` | `slice.mjs` | The slice protocol's git steps |
| none (a Claude Code hook) | `slice-worktrees.py` | Make and remove slice worktrees for sandboxed sessions |
| `npm run slice:test` | `slice_worktrees_test.py` | Test that hook |

Give options after `--`: `npm run weapons -- --fights 1000`.

## How they run

A script that uses the game's code comes as a pair: a short `.mjs` runner and a `.ts` file that does the work. The game's TypeScript leaves file extensions off its imports, so Node can't load it by itself. The runner reads the command line, loads the `.ts` file through Vite's `runnerImport` (as the dev server loads it) and calls its `main`. These scripts therefore run the real rules and AI code on the numbers in `src/data/tuning.ts`.

The rest stand alone:

- `package-itch.mjs`, `slice.mjs` and `progression-mc.mjs` are plain Node. `progression-mc.mjs` uses nothing from `src/`.
- `shots.mjs` is plain Node too. It starts Vite's dev server, which serves the game, and drives Firefox. Its command line is `shots-options.mjs`, and what it runs inside the page is `shots-in-page.mjs`. `shots-set.mjs` runs it many times over, as child processes.
- `sound-lab.mjs` bundles game code into a page with Vite's `build`, not `runnerImport`: the page runs in a browser, not in Node.
- The ghost server isn't a script but a program of its own, in `src/server/`: Vite builds it into one file (`vite build --ssr`), and Node runs that ([The ghost server](#the-ghost-server)).
- `slice-worktrees.py` and its test need only the system Python and its standard library.

## Simulations

economy, weapons, roster, runs and progression have these in common:

- **Seeded.** The same command prints the same numbers. A comparison runs every config on the same seeds, so a difference comes from the numbers, not the dice.
- **Game numbers come from tuning.ts.** A number that describes a simulated person (economy's `PACE` and `ARCHETYPES`, progression's `PLAYER`) or a design candidate (weapons' `LAYOUTS`, progression's `BASE` and `CAND`) stays in its script, with a comment saying so. It isn't a game number, so CLAUDE.md rule 1 doesn't move it; a candidate moves to tuning.ts once it is chosen.
- **Changes are put back.** weapons, roster and runs change the config in memory for a run and restore it in a `finally`. They never write tuning.ts.

Rerun them after changing tuning.ts.

### economy

`npm run economy -- --minutes 10 --sessions 200 --show 1`

Four player archetypes each play `--sessions` sessions of `--minutes` of simulated time, through the game's run loop (`playRun` in `src/ai/sim.ts`, on `src/rules/run.ts`): a new run's random build at the run's hull, each encounter's contact from `RUN.tiers`, the haul, the loot offer, extraction and the stash as the game has them. When a run is destroyed or extracts, the next starts from what it banked (the best score and the stash card), as a new run does in the game.

The AI flies your ship. Every archetype gets the same run seeds, in order, on a session's seed, takes the loot card worth most (its cost plus half its damage), and stashes the card in its deck worth most when it extracts. Each is the control but for one thing, `ARCHETYPES` in `economy-sim.ts`, so its column shows what that one thing does:

- **Control:** the personas fly in turn, session by session; it extracts at streak 5, or below 25% of the run's hull once it has a haul to bank.
- **Defense first:** Ilse Quorne (the Cagey captain) flies every fight.
- **Trades damage:** Kesh Marrow (the Reckless captain) flies every fight.
- **Pushes luck:** extracts only below 10% hull with a haul to bank, never for its streak alone.

Time passes by `PACE` (seconds to commit, between fights, per new run) and the hyperspace jump into each fight (`UI_TIMING.jump.offlineEtaMs` plus `dropMs`), the same for every archetype, so its times read as minutes of play. A fight that would end past the time limit doesn't count; a fight still going after 60 turns is a stalemate, and its run ends there.

It prints the economy's sources and sinks (built from tuning.ts, by `economy-report.ts`), outcomes per session, when each milestone first happens, signs of running out of things to do (your ship as the AI flies it), the cards most often left in hand, and the timeline of session `--show` for each archetype.

Its two range measures count only bands set to 0, where a weapon kind can't fire. When every kind fires at every range, "no weapon fires here or one band away" counts hands with no weapon at all, and "weapons played out of range" reads 0.

### weapons

`npm run weapons -- [layout ...] [kind=L,M,C ...] [--fights 500]`

Plays the AI-vs-AI sim under layouts of `TUNING.weapons[kind].bands`, the share of a card's damage each weapon kind deals at Long, Medium and Close (0: it can't fire there). The candidates are `LAYOUTS` at the top of `weapons-sim.ts`.

- No arguments: tuning.ts, then every candidate. A candidate equal to tuning.ts is folded into tuning.ts's row.
- Layout names (`two-band falloff`): tuning.ts and those layouts only.
- `kind=L,M,C` (`missile=1,0.5,0`): tuning.ts with that kind's bands changed, as the row `custom`.

It prints two tables:

- **How fights go:** turns, the share lasting 4–6 turns, kills, both ships destroyed, disengages, wins by hull class, and where fights end.
- **Each weapon kind:** where it is fired, launches per fight, and its share of all hull damage.

`misread` and `dumped` count weapons played where their kind can't fire, so they read 0 for a layout with no 0 in it.

### roster

`npm run roster -- [change ...] [--fights 2000]`

Plays AI-vs-AI fights with a random hull class and persona on each side and reports:

- how fights go: turns per fight, the share lasting 4–6 turns, kills, both destroyed, disengages;
- what becomes of the kinetic shots that land: hit (and the share that hit a ship that moved but was held by Tackle), dodged by a move (`TUNING.moveDodge`), or dodged by Evasive Roll;
- each hull class's score, kills and runs, and the hull-vs-hull matchups;
- each persona's score, overall and on each hull class;
- each persona's habits, read from the events: moves in and out, guards, weapons fired, the share fired off-band, energy spent, big volleys, runs.

Score is wins plus half the fights nobody won, as a share of fights, so 50% is even. Mirror fights (a class against itself, a persona against itself) are left out, since they say nothing. The header says how many points are noise (one standard error).

Give changes to compare them with tuning.ts on the same seeds:

- `PATH=NUMBER`: any number in tuning.ts, by the path the dev panel uses (`CARDS.laser.damage=4`, `HULLS.corvette.hull=14`).
- `HULLS.<id>.pool.<card>=N`: a deck pool weight, for any card. 0 takes the card out.
- `HULLS.<id>.core=card,card,...`: a hull class's core cards.

### runs

`npm run runs -- [PATH=NUMBER ...] [--runs 1000] [--pilot marrow|quorne|rook] [--no-loot]`

Plays runs through the real run loop (`src/rules/run.ts`, `simulateRuns` in `src/ai/sim.ts`): a new run's random build at the run's hull, against each encounter's contact from `RUN.tiers`, until its hull is gone. It never extracts. The AI flies your ship: `--pilot` picks the persona whose captain flies it, otherwise the personas take turns run by run. Each kill loots a random card from the enemy's deck, unless `--no-loot`. Runs use seeds 1 to `--runs`.

It prints:

- **Encounters survived**, a run's count of encounters it came through alive (destroyed in its first fight: 0): the median, the 10th and 90th percentiles (nearest-rank) and the share that lived to fight encounter 5; the streak at the end and the haul lost.
- The same **by who flies your ship** and **by your hull class**.
- **By encounter number:** how that encounter's fights end (kill, they ran, you ran, both ran, destroyed), turns, your hull going in as a share of max, and the hull the fight cost. Encounters past 10 share the last row.

Give `PATH=NUMBER` changes, any number the dev panel reaches (`RUN.hullScale=4`, `RUN.contact.arriveMax=0.3`, `RUN.tiers.1.from=4`), to compare them with tuning.ts on the same seeds.

### progression

`npm run progression -- [calibrate | clock | length | escalation | rewards]`

A Monte Carlo of the redesigned run (SPEC, Open items: progression numbers), which the game doesn't play yet. It models a fight as net damage per turn by range band, with landing delays and random spikes. Each ship runs when it reads the race as lost beyond its nerve. Enemies follow four approach patterns (`PATTERNS`), each blunted by a counter the player may carry; the later patterns appear deeper into a run. For each design variant, `bestPolicy` finds the extraction rule that banks the most, so a variant is judged as a smart player would play it.

| Mode | Question |
|---|---|
| `calibrate` | How do encounter-1 fights go across enemy hull and strength, and how do fights go at encounters 1–8? |
| `clock` | What ends a run: tolls, hull lost per jump, no disengaging at Close, or free running? |
| `length` | How long does a run last, by player hull, enemy hull and escalation rate? |
| `escalation` | New enemy patterns, or plain stat growth? |
| `rewards` | How strong should loot be? Rare loot, bought upgrades, half pay for a forced disengage? |

`calibrate` runs on `BASE`, the spec draft (hull 20, tolls 0/1/3). The other modes start from `BASE` and override it per variant; `escalation` and `rewards` use `CAND`, the current best guess (hull 40, enemy hull 10, +8% enemy strength per encounter, tolls 1/2/3). With no mode it runs all five, in about a minute. SPEC's Open items record the results.

## Packaging

`npm run package` builds the game, checks that `dist/index.html` loads its files by relative paths, and zips `dist/` into `release/contact-unknown-<version>.zip` with `index.html` at the root, for an itch.io HTML upload.

- **Version:** each run takes the next patch version past both `package.json`'s and the newest zip's in `release/`, so a zip renamed by hand counts too, and no package overwrites another. It writes that version to `package.json` and `package-lock.json` (the root's two `version` fields, layout kept) after the zip is written, and prints the commit to make: `git commit -m "Version 0.1.12" package.json package-lock.json`. A failed build bumps nothing.
- **`npm run package -- --again`** repackages the version `package.json` holds, over its zip, and changes no version. Any other option is refused.
- **Ghosts:** `VITE_GHOSTS_URL=https://… npm run package` builds with a ghost server (The ghost server, below).
- The version shows nowhere in the game; only the zip's name and the npm files carry it.

## Wiki

`npm run wiki`

Writes [WIKI.md](../WIKI.md), the reference page of every ship, persona, card and weapon. `wiki-page.ts` builds it from tuning.ts and the rules code that reads it (damage at each range, card text). The captain numbers are described by their comments in tuning.ts's `CaptainDef` interface, so editing one of those comments changes the page.

`tests/wiki.test.ts` imports `wiki()` and fails when WIKI.md doesn't match. After changing tuning.ts, run `npm run wiki` and commit WIKI.md with it. Don't edit WIKI.md by hand.

## Same code

`npm run same-code -- <base> [<head>]`

Proves a change touched only comments. Each code file (.ts, .mjs, .js and their kin) that differs between the base commit and the working tree is parsed at both, by the parser Vite ships (`parseAst`), and their syntax trees are compared with every position left out. Comments aren't in the tree, and blank lines and indentation only move positions, so a file whose comments alone changed compares the same. Any other change names the file: a string, a name, a type, an operator, even a quote mark. A new or deleted file is named too, and so is one that doesn't parse. It exits 1 when it names any.

- With no head, it compares the working tree, untracked files included: `npm run same-code -- HEAD` before committing, or `-- main` for a whole branch.
- With a head, it compares two commits, so main can check a slice's branch before merging it: `npm run same-code -- main slice/25-comments-describe-code`.

`same-code-tree.ts` holds the comparison (`sameCode`), which `tests/sameCode.test.ts` holds to a comment edit and to small code edits; `same-code.mjs` asks git what changed. Slice 25's seven comment commits pass it: `npm run same-code -- 9e4b24c 66219d5` reads 100 files, comments and layout only.

## The ghost server

`npm run server`

Builds `src/server/server.ts` into one file, `dist-server/server.mjs` (`npm run build:server`), and runs it. It stores the build of every run that ends, under the player's callsign, and hands a few back, so later runs meet them as ghosts (slice 14; SPEC, Multiplayer). A fight against a ghost runs in the browser: there the server is no referee.

It also runs live PvP (slices 22 and 24), on a WebSocket at `/pvp`. With a server, each jump to a fight joins its queue while the hyperspace jump plays; any two players in it meet, wherever their runs are, and the server starts their fight at once and runs it with the rules, sending each player only their own view. A player nobody meets within `PVP.waitMs` fights the contact their run would have met anyway. The queue and the fights live in the server's memory: a restart ends the fights under way (each player's run takes it as a lost connection, a free disengage) and empties the queue.

To play against it, run `npm run server` in one terminal and `npm run dev` in another: the dev build looks for it at `http://localhost:8787` (`LOCAL_SERVER` in `src/client/ghosts.ts`) unless `VITE_GHOSTS_URL` says otherwise, and `VITE_GHOSTS_URL= npm run dev` turns ghosts and live PvP off; `VITE_PVP=off npm run dev` turns off live PvP alone. To meet yourself live, open the game in two browsers (or one at `localhost:5173` and one at `127.0.0.1:5173`, which keep separate saves) and start a run in each within `PVP.waitMs` of the other. Ghosts come from encounter `GHOSTS.from` on (tuning.ts; set `from` to 1 and `share` to 1 in the tuning panel to meet one in your first fight). To see a fight against a ghost with no server at all, open the dev build with `?ghost`: a new run's first fight meets one of the seed builds (`src/server/seeds.ts`; `?ghost=3` the third). With the server stopped, the game plays on against NPCs and shows no error.

**Endpoints**, both at `/ghosts` (`src/server/ghostServer.ts`):

- `POST /ghosts` with a JSON body `{ "callsign", "hullClass", "cards", "reached" }` stores a build: `201 {"stored":true}`. It refuses anything that doesn't fit the game: a callsign `checkCallsign` refuses (src/rules/callsign.ts: more than `GHOSTS.callsignMax` characters, any but letters, digits and spaces, or a word in src/data/blockedWords.ts), an unknown hull class or card, a deck missing its hull class's core cards or longer than a run reaching `reached` could hold, a run that didn't reach `GHOSTS.uploadFrom` (`tooSoon`), a body over `GHOSTS.server.maxBody` bytes. A refusal is `400` or `413` with a code, such as `{"error":"callsign"}`. Past `GHOSTS.server.uploads.max` posts from one address in `windowMs`, refused ones included, it answers `429 {"error":"tooMany"}` without reading the body.
- `GET /ghosts?near=N` hands out `GHOSTS.server.handOut` builds, those whose run reached nearest encounter N first.

- `/pvp` takes a WebSocket (`src/server/pvpSocket.ts`): JSON messages each way, `ToServer` and `ToClient` in `src/rules/pvp.ts`. A player joins with their run's entry, which `checkEntry` holds to the rules, and is told how the queue ended and then each step of the fight.

It keeps the newest `GHOSTS.server.cap` builds in one JSON file, the oldest going first, and starts from the hand-made builds in `src/server/seeds.ts`; loading the file drops builds the rules no longer allow, and those from runs shorter than `GHOSTS.uploadFrom`. A build keeps only those four fields: the server stores no personal data, and logs one line when it starts and nothing per request. It reads the caller's address only to count its uploads (an IPv4 address as itself, an IPv6 one by its first 64 bits, the block one home is given), holds it in memory while it counts, and forgets it once its last upload is `windowMs` old. Browsers may call it, and connect to `/pvp`, from the itch.io embed (`https://*.itch.zone`) and any local port; any other page gets `403`.

**Settings**, by environment variable:

| Variable | Default | What it sets |
|---|---|---|
| `PORT` | `8787` | The port it listens on. |
| `GHOSTS_FILE` | `ghosts.json` (in the folder it runs from) | The file it keeps the builds in. It writes the file whole and moves it into place, so a crash never leaves half a file. Until the first build is stored it serves the seeds and writes nothing. It won't start over a file it can't read. |
| `GHOSTS_ORIGINS` | none | More pages that may call it, as comma-separated origins: `https://example.com,https://www.example.com`. |
| `GHOSTS_ADDRESS_HEADER` | none: the connection's own address | Behind a proxy, the header it writes the caller's address in, which the upload limit counts by, such as `x-forwarded-for`. It reads the header's last entry, the one the nearest proxy wrote. Which header a host writes is in its own docs (untested here: Caddy and most hosts are said to write X-Forwarded-For, Fly.io Fly-Client-IP, Cloudflare CF-Connecting-IP); check one request on the host before relying on it. Without it, behind a proxy every upload comes from the proxy's address and all players share one limit. Set it only behind a proxy that writes the header: otherwise a caller could write it themselves. |

### Deploying it

1. `npm run build:server`. `dist-server/server.mjs` is the whole server, with tuning.ts, the rules and the callsign word lists built in. It needs only Node, no `npm install`: tried on Node 24, the project's version.
2. Copy that one file to the host and run it: `PORT=8080 GHOSTS_FILE=/data/ghosts.json node server.mjs`. Put `GHOSTS_FILE` on storage that outlasts a restart or a redeploy: a volume on Fly.io or Railway, a disk on Render, any folder on a VPS. Have the host restart it if it stops (a systemd unit, or the platform's own).
3. Serve it over HTTPS, and pass WebSocket upgrades at `/pvp`. itch.io serves the game over HTTPS, so the browser blocks a plain-HTTP server as mixed content, and a plain `ws://` socket too: the game turns the server's `https://` address into `wss://` for live PvP, so whatever gives HTTPS must carry WebSockets. On a VPS, put Caddy in front, which gets the certificate itself and passes upgrades as it is; its whole Caddyfile is `ghosts.example.com { reverse_proxy localhost:8080 }`. Behind nginx, the `/pvp` location needs `proxy_http_version 1.1`, `proxy_set_header Upgrade $http_upgrade` and `proxy_set_header Connection "upgrade"`, and a `proxy_read_timeout` past `PVP.server.pingMs` (the server pings each connection that often, which keeps it open). Fly.io, Render and Railway give HTTPS on their own address and pass WebSockets.
4. Check it: `curl https://ghosts.example.com/ghosts?near=3` lists builds. For live PvP, start a run in two browsers within `PVP.waitMs` of each other: both should meet. In the browser's console, the game opens a socket to `wss://ghosts.example.com/pvp` at the title and at each jump.
5. Build the game with its address: `VITE_GHOSTS_URL=https://ghosts.example.com npm run package`. A release build without it makes no network call.
6. Play the uploaded game on itch.io with the browser's console open: no CORS errors, and a request to `/ghosts` at the title. If itch.io serves the game from an origin other than `*.itch.zone`, the console names it: add it to `GHOSTS_ORIGINS`.

**Where to host it, for live PvP.** Run one copy: the queue is in its memory, so two copies would split the players between them.

- **A VPS, or Railway**: stays up, and keeps the queue and the fights under way. The choice for a game people play live.
- **Render's free tier** sleeps after a while with no requests, and takes up to a minute to wake. The game gives up on a server that hasn't answered in `PVP.connectMs` and plays as if it had none until it answers again (it asks at the title and after each fight), so the first players after a quiet spell meet only NPCs. Fine for ghosts, poor for live PvP.
- **A Cloudflare Quick Tunnel**, to play from the owner's machine for an evening: `npm run server` in one terminal, `cloudflared tunnel --url http://localhost:8787` in another. It gives an HTTPS address under `trycloudflare.com` that carries WebSockets, and a new address each time it starts, so build the game with that address (`VITE_GHOSTS_URL=https://….trycloudflare.com npm run package`) for each session. The ghosts file stays on the machine. Every caller reaches the server through the tunnel, from the machine itself, so without `GHOSTS_ADDRESS_HEADER` (Settings, above) all players share one upload limit.

The server checks builds against the cards, hull classes and word lists built into it. After changing any of those, rebuild and redeploy it along with the game: a build the game sends under new words would be refused by an old server, and a new server drops the stored builds the new rules refuse when it starts.

## Screenshots

`npm run shots -- [--seed N] [--turns 1,3,end] [--watch] [--keys 1,2] [--keys-at 3:1,2 ...] [--point 449,550] [--ship 3] [--clean] [--screen loot] [--query palette=greybox ...] [--settle MS] [--during 300,1500] [--out DIR] [--port N] [--seats 2]`

Takes PNGs of a seeded encounter at chosen turns, from main or from a slice's worktree. It starts the checkout's dev server on the checkout's port (5173 on main, 5173 + NN in slice NN's worktree) and a headless Firefox, takes the shots, and stops both. It all happens in one command, so it works in a sandboxed session, where a server the owner runs is out of reach. About 4 seconds for a few turns.

The pictures go to `shots/`, which git ignores: `seed-7-turn-3.png`, `watch-seed-7-end.png`, `screen-loot-seed-1.png`. It prints each path. Claude Code's Read tool shows a PNG. A name says which page the picture shows and when: the seat, watch mode, the screen, every `--query` parameter, `--seed`, then the turn and the time after its commit. So `--screen tutorial --query step=20` writes `screen-tutorial-step-20-seed-1.png`, `--screen ship --query seed=3` writes `screen-ship-seed-3-seed-1.png` (the sample decks' seed, then the page's), and `--seed 7 --query live=1` writes `live-1-seed-7-turn-1.png`. Options that change only how you play (`--keys`, `--ship`) don't show in it: give a second run its own `--out` to keep both runs' pictures.

- `--seed N` (default 1): seeds the page's `Math.random`, so it picks the hull classes, the pilots and the encounter's own seed.
- `--turns`: each turn is shot at its commit prompt, once the screen has settled. `end` adds the result screen. If the encounter ends before a turn you asked for, the script shoots the end instead and says so.
- **Play mode** (the default): the game opens on its title, so the script starts a run as a player would: Space on the title (and again for the first-launch tutorial offer, since each run is a fresh browser), then Space on the ship screen to launch the class it picks. The hyperspace jump to the fight plays out on its own, about 5 s of game time with no server (`UI_TIMING.jump.offlineEtaMs`, then its drop-out). Then it plays your side. At each prompt it presses `--keys`, then Space. By default you commit nothing, so the enemy's shots land and the fight is short. `--keys 1,2` plays your first two cards each turn, when you can pay for them. A key is one character or one of Enter, Tab, Escape, Backspace, ArrowLeft, ArrowUp, ArrowRight, ArrowDown. Space is the script's. A key that toggles (I, the inspector) flips every turn.
- `--point X,Y`: after the keys, the script moves the mouse pointer to X,Y on the 1280×720 page, so a card it rests on lifts and shows its details, as for a player pointing at it: `--point 449,550` points at the third card in your hand. In a fight it points at every prompt; on a `--screen`, once. It goes by way of the top left corner each time, so it arrives anew on a card just dealt where the last one was. A screen without a hover state (the loot screen's cards, say) shows nothing for it: focus with keys instead.
- `--keys-at T:LIST`: keys pressed at turn T alone, after `--keys`, as `--keys` takes them. Give it once for each turn. `--keys-at 3:1,2` plays your first two cards at turn 3 and nothing at the others, so `--turns 3` with and without it shows the same moment with and without a draft (every turn before 3 plays the same in both), and `--keys-at 2:5 --turns 3` plays the card in slot 5 a turn early to shoot what it did. A turn past the last one shot is refused, since it would change no picture. Not with `--watch` or `--screen`.
- `--watch`: AI against AI (`?watch`), which skips the title. It takes no keys.
- `--ship N`: on the ship screen, the script presses N (1 to 5, the screen's number keys) before Space, so the run launches in that class; without it, in the class the screen picks first. Not with `--watch` or `--screen`.
- `--clean`: hides the dev server's DEV tab (src/dev/DevPanel.ts), for pictures that go on a store page. `npm run promo` shoots with it.
- `--screen NAME`: one shot of a screen between fights instead of a fight: `title`, `first` (the title before any extraction), `ship` (choosing the ship a run starts in), `loot`, `jump`, `extract` (the jump's stash step) or `destroyed`, opened with its sample data (`?screen=NAME`, src/client/sampleScreens.ts; `--query seed=N` rolls other sample decks, and `--screen loot --query point` opens the loot as on its first visit, pointing at its cards). Or `tutorial`: the guided first fight at the step `--query step=N` names, counted from 0 (src/client/tutorialFight.ts, `TUTORIAL_STEPS`); the turns before that step's turn play by the rules alone, and its turn's earlier steps play themselves. Or `hyperspace`: the jump a live server's queue runs behind (src/client/HyperspaceScene.ts). Its sample queue answers 4 s in that nobody came, and the jump arrives at its ETA (`PVP.waitMs`); with `--query interdict=1`, a player is found then and tears the jump open; with `--query offline=1`, it is the short jump with no server, told at once that it arrives (`UI_TIMING.jump.offlineEtaMs`), so its countdown starts at 00:05 and it lands 5 s in (about 300 catches the hologram flickering on, 2600 the stretch, 4200 the flash, 4900 the stars back). `--settle` picks the moment: about 300 catches the hologram flickering on, 800 your ship leaving, 3000 the stretch of hyperspace and its countdown, 10400 the tunnel rushing as the drop-out begins, 10750 its flash, 11200 the stars back; with `interdict=1`, 4300 the tear beginning, 5150 the rift wide open, 5500 the violet drop-out, 6200 the stars back. It waits for the screen to open (for `tutorial`, for the step to show) and settle, then shoots it. It ignores `--turns`, and refuses `--watch` and `--keys-at`. `--keys` and `--point` act on the screen once it has settled, past its input delay; it settles again, then the script shoots it: `--screen loot --keys h` opens the how-to-play panel over the loot, and `--screen ship --keys ArrowDown,ArrowDown` focuses a card in the picked ship's deck. Space is allowed here, since the script presses none of its own.
- `--query`: more URL parameters, such as `palette=greybox`, `live=1` to fight the contact as a live fight with no server (the round timer and its tells: `--turns 1 --settle 21000` shoots the round with 9 s left), or `ghost` to fight one of the ghost server's seed builds, flown as a player would be (`--query ghost=3` the third; `--keys e` closes in until Close names its callsign). Give it as often as you like (`--query seed=3 --query palette=greybox`), or join parameters with `&`; a later value for the same name wins.
- `--settle MS` (default 800): game time from reaching a turn to its shot. By then the reveal banner has faded, and in watch mode the AI has not committed yet. A shorter time catches an animation partway.
- `--during LIST`: the round resolving on screen. After your commit (Space) on each turn in `--turns`, also shoot at each of these milliseconds of game time from the commit: `--during 300,1500` adds `seed-7-turn-2-at-300.png` and `seed-7-turn-2-at-1500.png`. The prompt shots miss the face-off, the effects and the cards flying, which happen between prompts; these catch them. The clock stands still while a shot is taken, so the turns after play the same with or without them. Play mode only: not with `--watch` or `--screen`.
- `--out DIR`: another folder, from the checkout's root.
- `--port N`: in a terminal, `npm run dev` may hold the checkout's port. The script then stops and says so, and `--port` gives it another.
- `--seats 2`: a live fight (slice 24), played from both seats. The script starts a live server in its own process (src/server's lobby and pvpSocket.ts, loaded through Vite, on a port of its own; its HTTP side serves no ghosts), builds the page with that address (`VITE_GHOSTS_URL`), and opens the game in two windows: seat 1 at 127.0.0.1 with `--seed N`, seat 2 at localhost with `N+1`, so each has its own saves and callsign. Both start a run, jump through hyperspace into the queue, and meet. Each seat presses `--keys` and Space at its prompts and is shot at `--turns`, as `seat-1-seed-7-turn-3.png` and `seat-2-seed-7-turn-3.png`; with `end`, it also presses CONTINUE and shoots the screen its run goes on to (`seat-1-seed-7-after.png`: loot, the jump or destroyed), which shows the run took the fight's end. Both seats commit nothing by default, so give `--keys 1,2,3` for a fight that ends. **Its pictures can differ from run to run**: the server and the two seats meet in real time. A fight of 17 rounds takes about 2 minutes. Not with `--watch` or `--screen`.

Its options and their checks are `scripts/shots-options.mjs`, and what it runs inside the page (the game clock, `probe`) is `scripts/shots-in-page.mjs`. Its Firefox code is `scripts/firefox.mjs` (start a throwaway profile, send BiDi commands, close it), which `promo/build.mjs` shares. The profile turns off fingerprinting protection, which adds noise to what a page reads back from its canvas.

**The same options give the same pictures** (but `--seats 2`'s). The page runs on a game clock that the script drives. A preload script seeds `Math.random` (mulberry32, as in the rules) and replaces `performance.now`, `Date.now`, `requestAnimationFrame` and the timers with that clock. The clock advances one 1/60 s frame at a time, as fast as the page can draw. It holds still while the script presses keys or takes a shot, and while the game boots or a scene loads files. No frame therefore depends on how fast the machine is. Every turn gets the same keys and the same settle, shot or not, so a turn's picture doesn't depend on which other turns are shot. Checked by hashing: the same command gives byte-identical PNGs, run after run. Another machine may draw fonts differently.

**No live PvP**, but with `--seats 2`. The script's dev server runs with `VITE_PVP=off`, so the game never joins a live server's queue (src/client/pvp.ts) and a jump goes straight to the fight, whether or not `npm run server` runs on this machine. Ghosts are left as they were.

**How it reads the screen.** Under `npm run dev` only, `src/client/main.ts` puts the Phaser game on `window.__game`. The script's `probe` reads the `encounter` scene's `view` (turn, phase, result), `pending` (your prompt is up) and `resultReady`; with `--screen tutorial` it waits on the scene's `tutorialReady`, set once the step asked for shows. If the scene changes those, change `probe`. The release build has no `__game`.

**Firefox.** It runs `firefox`, or the path in the `FIREFOX` environment variable, with a throwaway HOME and profile in `$TMPDIR`, removed afterwards. `MOZ_DISABLE_CONTENT_SANDBOX=1` is set because Firefox's own sandbox can't start inside Claude Code's. The script drives Firefox over WebDriver BiDi with Node's built-in WebSocket, so it needs no npm dependency. It prints the page's errors. Ctrl-C stops Firefox and the dev server.

## The screenshot set

`npm run shots:set -- [--compare <commit>] [--jobs N] [--list]`

Proves a change moved no pixel. It runs a fixed set of shots commands, about fifty, and hashes every picture they take. With `--compare`, it also runs the set on a commit and names every picture whose hash differs from the commit's, so a refactor proves itself with one command: `npm run shots:set -- --compare main` on a slice's branch, or `--compare HEAD` before committing a move. It exits 1 when a picture differs or a command fails.

- **The set** is `shots-set-commands.mjs`, each command named for the folder its pictures go to (`--list` prints them as `npm run shots` commands). Between them they show fights at the prompts and partway through each round (`--during`), the inspector, watch mode, the greybox palette, keyboard focus, each base action, Enter on the focus, M and H, the pointer on a band label, a hand card, their deck list, their hand, a log name, the inspector and the tutorial, a live fight's round timer, the screens between fights, the tutorial every fifth step, and the hyperspace jump. A picture that comes out differently from run to run (live PvP with `--seats 2`) doesn't belong in it.
- **Running it.** Each command runs `npm run shots` with its own `--out` folder and a free `--port`, `--jobs` at a time: by default a third of the machine's cores, at most 8, which takes about 75 s for the set. The first command runs alone, since it fills Vite's cache of prebundled dependencies, which commands started together would race to write. A command that fails prints the end of its output. Expect page errors about `localhost:8787` in that output when no ghost server runs: the dev build looks for one.
- **The pictures** go to `shots/set/now/<command>/`, emptied first, with `hashes.txt` (`sha256sum`'s format) beside them.
- **The base.** `--compare` takes anything git names a commit by. It exports the commit's files with `git archive` to a temporary folder, with a copy of this checkout's `node_modules` (Vite's cache left out) and the files under `src/` that git ignores (the battle music), and runs the set with the commit's own shots tool. Its pictures and hashes stay in `shots/set/<hash>/`, so the next compare against the same commit only runs the working tree, unless the set has changed since. The working tree's pictures are compared with them: each picture that differs, or that only one run has, is named.
- **What it can't see**: sound, and anything that happens between two of its moments. The pictures don't show a hover's fade, only its end. A slice that changes the screen will see pictures differ: the set proves sameness, nothing more.

**A known fragility:** a fight's pictures hang on how many Phaser text objects the screens before it make. Each new text takes a texture key from Phaser's `UUID()`, which draws on `Math.random`, and the shots tool seeds `Math.random`, so one more text on the title rolls the run differently and nearly every play-mode picture differs (slice 36 saw 348 of 354). When a compare shows that, check whether a screen before the fight gained or lost a text before suspecting the fight. The fix would give Phaser's UUIDs a stream of their own in the shots preload.

## Sound lab

`npm run sound-lab`

Writes `lab/index.html` (git ignores `lab/`), a page for designing the sound effects. It plays every sound in `SOUNDS` as the game has it (Game) next to a copy you change (Draft): sliders for the tone and each layer (click, body, hold, drive, echo, pitch variation, damage weight, duck), a juice knob for the draft, a waveform of the two, and sequences that play a turn's sounds on the game's timings, with a switch for a proposed timing (hit sounds on the strike, hit-stop). It copies out the line of each sound you changed, to paste over that sound's line in tuning.ts. Edits are kept in the browser.

The page needs no server. `sound-lab.mjs` bundles `sound-lab-game.ts` (tuning.ts's `SOUNDS` and `SYNTH`, the timings the sequences use, and `voice` from `src/client/synth.ts`) with Vite into one script inside `sound-lab.html`, so the lab plays exactly what the game plays. Each sound's description is the comment on its line in `SOUND_TABLE`, and the page says which commit it was built from. Rebuild after changing a sound, `SYNTH`, the synth or those timings. Which sound a hit plays in a sequence mirrors `hitSound` in `src/client/choreography.ts`; change both together. The proposed hit-stop numbers are design candidates and stay in the page.

## Slices

[slices/README.md](../slices/README.md) has the protocol: what a slice is, and how one is built, handed back and approved. These files do its mechanical steps.

### slice.mjs

- `npm run slice:list`: every slice and its status. For a slice in progress it also shows the worktree and port, and reads the status from the slice's branch, where the builder changes it.
- `npm run slice:start -- NN [--no-install]`: commits `slices/NN-*.md` on main as `building` (that file alone), makes branch `slice/NN-slug` in `.worktrees/NN-slug/` and runs `npm ci` there. Slice NN's dev server uses port 5173 + NN.
- `npm run slice:merge -- NN`: only after the owner approves. It checks that the branch is handed back (`review`) and clean. If main hasn't moved, it runs the typecheck and tests in the worktree and fast-forwards main. If main has moved, it combines the two with `git merge-tree` in `.worktrees/merge-NN-slug/` through a throwaway index, so main's files are untouched until the end; it runs the checks there, using main's `node_modules` through a link while `package-lock.json` matches (otherwise `npm ci`), and brings the result onto main as a merge commit. Then it commits the slice as `merged` and removes the worktree and branch. Pushing stays with the owner.
- `npm run slice:merge -- NN --continue` / `--abort`: when combining conflicts, merge stops with the conflicted files in `.worktrees/merge-NN-slug/` and a note beside it (`merge-NN-slug.json`). `--continue` refuses while conflict markers remain, stages the tracked files there (never new ones), makes the merge commit, checks and merges it; if main moved again meanwhile, it combines once more. `--abort` drops the folder. `slice:list` shows a merge that is waiting.

start and merge run from the main checkout, on main. In a Claude Code sandbox the git folder's `worktrees/` is read-only. Both commands check for that before changing anything, do every other step, and leave making or removing the worktree to the hook below. Either command, run again in a terminal, finishes a start or merge that stopped halfway.

The `PROJECT` block at the top holds what is specific to this repo: the main branch, the base port, the install and check commands, and the dependency folder and lock file a merge borrows. The rest is meant to work in other repos too.

### slice-worktrees.py

A Claude Code `PostToolUse` hook. After a Bash call runs `slice:start` or `slice:merge` on a main checkout, the hook runs outside the sandbox and brings each slice committed on HEAD in line with its status:

- **`building`:** the hook makes the slice's worktree.
- **`merged`:** the hook removes the slice's worktree and branch, unless that would lose something.

It ignores every other Bash call, builder sessions (linked worktrees) and repos without `slices/`.

A session's command triggers it, and it runs unsandboxed, so it trusts little:

- Names come from filenames only.
- It refuses symlinked or out-of-repo folders.
- It changes things only with `git worktree add`, `git worktree remove` and `git branch -d`.
- git runs from `/usr/bin` with no system or global config and no hooks, and only in a repo whose own config holds plain settings (`SAFE_CONFIG`).
- It never runs npm or code from the repo.

The file's docstring and slices/README.md have the full list.

It logs each action and refusal to `~/.local/state/slice-worktrees.log`. Claude sees what it did in a note beside the command's result. A refusal comes back as an error and leaves things as they were.

**What runs is an installed copy**, `~/.local/bin/slice-worktrees`, so no session can change the code that runs outside the sandbox. Editing this file changes nothing until the owner reviews and reinstalls it (slices/README.md, The worktree hook, has the steps). `--open` also opens each new worktree in a VS Code window.

### slice_worktrees_test.py

`npm run slice:test`. It builds throwaway repos (with spaces in their paths), runs the hook the way Claude Code does (event JSON on stdin), and checks what the hook did:

- worktrees made and removed;
- refusals for bad filenames, symlinks, unmerged branches, untracked files and unsafe config;
- silence on unrelated commands.

Standard library only. Run it before installing a new version of the hook.

## Adding a script

1. Add an npm script to `package.json`.
2. If it uses `src/`, copy a runner such as `weapons.mjs` and put the work in a `.ts` file that exports `main`.
3. Read game numbers from tuning.ts. Keep a number in the script only if it describes a simulated person or a design candidate, and say so in a comment.
4. Seed every random draw, so the same command prints the same numbers.
5. If it changes the config in memory, put it back in a `finally`.
6. List it here, in CLAUDE.md (layout and Run locally), and in the root README's Scripts table.
