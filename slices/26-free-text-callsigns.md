---
status: review
branch: slice/26-free-text-callsigns
worktree: .worktrees/26-free-text-callsigns
port: 5199
started: 2026-12-21
---
# Players write their own callsign, and the server keeps the ghost pool clean

**From:** slice 24's For main (the owner: "players would wanna write their own callsigns"), and slice 14's open items on the ghost pool (2026-12-17).

## Goal
Today a callsign is two words rolled from text.ts's lists, so there is nothing to moderate. Players want to name themselves. Other players see a callsign on a ghost or in a live fight, so free text needs moderation on the server.

## Done when
- The title lets you type a callsign, or keep rolling one (C). The kit has no text field: a DOM input over the canvas, or a field typed into in Phaser, is the builder's call. The rolled words stay as the default.
- A callsign is checked the same way on both ends (`checkGhost`, `checkEntry`): a length cap, a character set (letters, digits, spaces), and a word filter on the server. A refused one says why, in a `[write: …]` placeholder.
- Stored builds whose callsign fails the new check are skipped when fetched, as today.
- **Ghost pool hygiene:**
  - a minimum encounter before a run uploads (`GHOSTS.uploadFrom`), so a run destroyed at encounter 1 doesn't upload a fresh random deck;
  - a per-address rate limit on uploads.
- Tests cover the check at both ends, the filter, the rate limit and the upload minimum. The numbers are in tuning.ts.

## Out of scope
- Accounts, and tying a callsign to a person. Callsigns stay unclaimed: two players may share one.

## Pointers
- src/rules/ghost.ts (`checkGhost`, `callsigns`), src/rules/pvp.ts (`checkEntry`), src/server/ghostServer.ts, src/client/TitleScene.ts, src/client/bankedStore.ts (the saved callsign).
- SPEC, Multiplayer, Hidden pilot ("no free text, so nothing needs moderating") changes with this: say how under For main.

## Hand-back
**What changed** (commit 208353c):
- **The title's callsign is a field.** E, or a click on it, starts typing: the callsign you had shows selected, so the first letter replaces it and Backspace clears it. Enter keeps it, Esc puts the old one back, C still rolls one. START RUN or TUTORIAL while typing keeps what you typed, or stays on the title and shows why it can't be kept. A refused key (a character outside the set, one past the cap) or Enter on a refused callsign says why under the field, in red. The typing logic is `src/client/callsignField.ts` (no Phaser); the kit gained `takeKey`, so a screen with a field open takes every key before M, H, Tab and Enter.
- **One check at both ends**, `checkCallsign` (`src/rules/callsign.ts`), which `checkGhost`, and through it `checkEntry`, the title, the client's fetch and the server's store all run: 1 to `GHOSTS.callsignMax` (16) letters, digits and spaces, spaces tidied (none at the ends, one between words), no blocked word. Stored builds whose callsign fails it are skipped when fetched (`asGhost`, as before) and dropped when the server loads its file.
- **The word filter** (`src/data/blockedWords.ts`, run by `hasBlockedWord`) has two lists. `anywhere` words are refused wherever their letters appear in a row, across spaces too ("Fu Ck", "Big Shit"). `whole` words are short words that hide inside innocent ones (ass, cock, rape, sex), refused only when whole words spell them ("Cock Pit", "A S S"), so "Cockpit", "Grape Shot", "Compass" and "Sextant" pass. Both match in any case, with a letter repeated ("Shiiit") and with a digit for a letter ("Sh1t", "N4z1"; v for u).
- **Ghost pool hygiene.** `GHOSTS.uploadFrom` (2): a run sends its build only once it reached encounter 2, and the server refuses a shorter one (`400 tooSoon`) and drops those already in its file. `GHOSTS.server.uploads` (10 in 10 minutes): past that, an address gets `429 tooMany` before its body is read. Refused posts count too, so junk is no way round it. The limit counts an IPv4 address as itself and an IPv6 one by its /64, keeps addresses in memory only, and forgets one once its last upload is out of the window. `GHOSTS_ADDRESS_HEADER` names the header a proxy writes the caller's address in (scripts/README.md, The ghost server).

**How to see it.** In this worktree, `npm run dev` (port 5199). The title shows your callsign because the dev build has a ghost server address, even with none running. Press E and type. Try a `-`, a 17th character, or a blocked word and Enter. Then Enter on a good one, and reload: it's kept. For the server side, `npm run server` in a second terminal, then play a run past encounter 1. Destroyed at encounter 1, nothing is sent.

**Evidence.**
- `npm run typecheck`, `npm test` (43 files, 447 tests) and `npm run build` pass, and so does `npm run build:server`. New: `tests/callsign.test.ts` (the check, both lists, the innocent words that pass, every rolled callsign passing, typing on the title). `tests/server.test.ts` adds the limit on a fake clock, its window sliding, refused posts counting, the address keys and the proxy header, `tooSoon`, and the file dropping short runs. `tests/ghostClient.test.ts` adds the upload minimum, and a typed callsign kept, tidied and sent with the build. `tests/pvp.test.ts`: the lobby refuses a blocked callsign.
- The built server, run and posted to with curl from one address: a blocked word `400`, `reached: 1` `400`, eight `201`s, then `429` on the 11th and 12th posts. `"  Red   Leader 5 "` was stored as `"Red Leader 5"`, and the saved file held no address.
- Screenshots (`shots/s26/`, looked at): `npm run shots -- --screen title` (the field at rest); `--keys e --settle 1100` (typing, the old callsign selected); `--keys e,R,e,d,Space,L,e,a,d,e,r,Space,5 --settle 1100` (typed, caret after it); `--keys e,R,e,d,-` (a character refused); `--keys e,B,i,g,Space,S,h,i,t,Enter` (a word refused); `--keys e` then 17 W's (the 17th refused, 16 W's shrunk to fit the field); add `,Enter` to the typed one (kept, the note back). Give each its own `--out`, since keys don't show in the file name. A `--settle` under the title's 350 ms input delay drops the keys.

**Placeholders for the owner to write** (`grep -n '\[write:' src/data/text.ts`), all in `TEXT.title`: `callsignEdit` (on CALLSIGN's line, right end: E or a click types your own), `callsignTyping` (under the field while typing), and `callsignRefused.empty`, `.long` (slot `{max}`), `.chars`, `.word`.

**Builder's calls**, for the owner to overrule:
- **A field drawn in Phaser, not a DOM input**: one look, the kit's focus and clicks, and the shots tool sees it. It costs paste, moving the caret, and typing on a touch screen (no on-screen keyboard). A touch player can still roll a callsign.
- **ASCII letters only** (A–Z, not é or ß): the filter's matching depends on it (no look-alike letters from other alphabets), and the font draws them all.
- **A cap of 16**: as many as fit the field at full size (rolled ones run to 15). The words shrink to fit, down to 14 px, if a font draws wider. The fight's contact line has room for 16 in capitals ("CONTACT: " + 16 + " · INTERDICTOR" ends near x 400, the hull bar starts at 556). I worked that out from the layout: the shots tool can't give a ghost a long callsign, so it isn't in a picture.
- **10 uploads an address in 10 minutes**: a flood would take over 8 hours to push 500 real builds out. A class behind one school address, each player finishing a run every 5 minutes or so, may hit it. What they lose is builds not stored, and nothing on their screen.
- **Known false hits**, each costing a retype: "Mass Hit" and "Glass Hit" (shit across the space), "Moby Dick", "Scunthorpe", "Shiitake" (a letter repeated). Known misses: splits into parts of 3 or more letters that aren't across-space matches of a listed word.

## For main
- **SPEC, Multiplayer, Hidden pilot**: replace "For a human, that's their **callsign**, generated from word lists the owner writes (`TEXT.callsign`), with no free text, so nothing needs moderating; the title shows yours, and C rolls another." with: "For a human, that's their **callsign**: typed on the title (E), or rolled from word lists the owner writes (`TEXT.callsign`; C rolls another). Up to `GHOSTS.callsignMax` letters, digits and spaces. One check holds it at both ends (`checkCallsign`, slice 26), refusing the blocked words in src/data/blockedWords.ts, so the title says at once why one is refused and no screen shows one. The owner chose to run the filter at both ends (2026-12-21), so the word list ships in the game. Callsigns are unclaimed: two players may share one."
- **SPEC, Multiplayer, Queue**: "stores the build of every run that ends" → "…of every run that ends from encounter `GHOSTS.uploadFrom` on", and "stores no address" → "stores no address; it counts each address's uploads in memory, `GHOSTS.server.uploads` in ten minutes at most, an IPv6 address by its /64".
- **Deploying**: behind a proxy or a Cloudflare tunnel, start the server with `GHOSTS_ADDRESS_HEADER` set, or every player shares one upload limit. Which header each host writes is untested here (scripts/README.md says so): check one request on the host.
- **The screenshot set**: the title's shots will differ from main's (the field's box, the hint beside CALLSIGN). That's expected. A typing shot (`--screen title --keys e --settle 1100`) could join the set.
- **The shots tool** can't give a ghost a long callsign (seed builds only), so a fight naming a 16-character player can't be shot. A `--query` for the ghost's callsign would let it.
- A follow-up the owner may want: a player whose callsign the server refuses (a newer word list than their game's) gets no word of it. The client never shows the server's errors, by design.
