---
status: merged
branch: slice/21-one-vocabulary
worktree: .worktrees/21-one-vocabulary
port: 5194
started: 2026-12-18
merged: 2026-12-18
---
# The game calls each mechanic by one name, the owner's, and a test keeps it that way

**From:** the owner, 2026-12-18, while writing the how-to-play panel: "there's verbiage that you authored and verbiage I used for the same game mechanics, most noticeably, cards, base actions, commits, I use action to describe both cards and abilities (base actions). Check for drift in prose vs rules, this is an architectural ask."

## Goal
Every place the player reads should use one name for each mechanic: the how-to-play panel, the screens, the log, card text, card details, the projection and the tutorial.

The owner's hand-written how-to-play panel (`TEXT.help`) sets the vocabulary:
- **Action:** anything you spend energy on and commit, either a card or an **ability**. The abilities are Thrust, Brace, Redraw and Disengage, which the code and older text call base actions.
- **Round:** one cycle of draw, commit and resolve. The code calls it `turn`, and so does most other text.
- **COMMIT:** resolves the round.

The rest of the game's words were written sentence by sentence by builders and Claude, and they drifted. A first look (the coordinator, 2026-12-18) found:
- "turn" about 70 times in text.ts, and in card text;
- "card" where any action is meant;
- "base action";
- "hull" beside the panel's "HP".

Some sentences also drifted from the rules themselves.

The ask is architectural. Once the owner settles the vocabulary, it is written down once, and a test fails when a sentence uses a retired word.

## Done when
- **The owner chooses the glossary first, before any sentence changes.**
  - List each mechanic's names in use, with counts and where each appears. Player-facing text:
    - src/data/text.ts;
    - card names and text, hull `about` lines and persona blurbs in src/data/tuning.ts;
    - the labels src/client/screenText.ts builds.
  - Also list the docs' terms: SPEC.md, and the prose in scripts/wiki-page.ts.
  - Propose one term per mechanic, using the owner's term from `TEXT.help` wherever there is one, and have the owner pick (AskUserQuestion).
  - At least these: action / card / ability (base action); round / turn; commit (the verb and the button) / play; hull / HP; range / band; fire / launch / shot; move / maneuver; shield / guard / defend; Tackle; energy.
- **Drift is fixed according to who wrote the sentence.**
  - In a sentence Claude or a builder wrote, swap the retired term for the chosen one where a swap is all it takes.
  - A sentence that needs more than a swap becomes a `'[write: …]'` placeholder saying what it must convey (CLAUDE.md rule 2).
  - The owner's own sentences are listed with their drift, not edited. That means `TEXT.help` and the title's pitch, at least; `git log -p src/data/text.ts` shows what else they rewrote.
  - Code identifiers (`turn`, `Commit`, `Played`, `thrust`) stay as they are; the glossary maps them.
- **Prose that disagrees with the rules is listed.**
  - Hand-back names each sentence whose claim disagrees with the rules, with the rule it breaks. The rules are encounter.ts's order of operations (`resolveTurn`'s doc comment), cards.ts and tuning.ts.
  - Known so far, in the owner's sentences (propose fixes; the owner makes them):
    - `TEXT.help.spendAll` writes the energy cap as "6" inside the sentence. Rule 2 says numbers come in through slots, here from `TUNING.energyMax`.
    - `TEXT.help.shieldsNote` says Point Defense cancels "the next attack". The rule is that it destroys the hardest missile landing on you that round (`intercept`).
  - Card text also says "Next turn…" where the panel says round.
- **A test guards the vocabulary.**
  - The chosen vocabulary is written down once: a glossary in text.ts, or beside it, giving each term and the words it retires.
  - A test fails on a retired word, naming the path and the word. It goes in tests/text.test.ts, which already walks every sentence (`sentences()`), or in a new tests/terms.test.ts.
  - It scans every player-facing string: `TEXT`, card names and text through `cardText` (src/rules/describe.ts), hull `about` lines, persona blurbs, and `cheatSheet()`'s labels.
  - Words that must stay as they are, such as a card's name, are allowed explicitly.
  - The owner's not-yet-rewritten sentences sit in a known-exceptions list that the Hand-back names, so the test passes today and tightens as they rewrite.
- **The docs follow.**
  - SPEC gains a Glossary: each player-facing term, what it means in the rules, and its name in the code. CLAUDE.md rule 2 points to it.
  - `npm run wiki` writes WIKI.md in the chosen terms (scripts/wiki-page.ts holds its prose).
- **Checks:**
  - typecheck, tests and the build pass;
  - `npm run shots` of the title, a fight (`--seed 7 --turns 1,3`) and a screen between fights shows the new words fit their room;
  - a hand card's text still fits its face (tests/handLayout.test.ts).

## Out of scope
- Renaming code identifiers. A rename touches every test, slice and doc; do it only if the owner asks.
- Rewording beyond the term swap: no changes to style, tone or length, and no rewrites of the owner's sentences.
- Changing a rule to match a sentence. Fix the sentence, unless the owner says the rule is wrong; then the fix belongs to main.

## Pointers
- **The words rule:** CLAUDE.md rule 2. The owner writes the words, and builders leave `[write: …]` placeholders. The owner may ask the builder to draft words instead, as they did for slices 14, 18 and 20, and they kept those drafts.
- **Sources of player-facing text:**
  - src/data/text.ts: `TEXT.help` is the owner's how-to panel, `TEXT.tutorial` was drafted by Claude and kept by the owner, and there are also `TEXT.log`, `TEXT.rejects`, the screens' sections and `TEXT.tackle`.
  - Card text lives in tuning.ts (`CARDS[id].text`) and is filled in by `cardText`.
  - The cheat sheet is drawn by src/client/cheatSheet.ts, and its labels come from `cheatSheet()` in src/client/screenText.ts as plain data, so a test can read them.
- **Tests that read wording:** tests take their sentences from `TEXT`, so swapping a term breaks none of them. A few may still check a word directly; grep the tests for any term you retire.
- **What's building:** this builds on main after the dodge rule change of 2026-12-18 (9ea01ba, 418bf0d). No other slice is building.

## Hand-back

**The glossary, as the owner chose it (2026-12-18, three rounds of questions).** It lives in `src/data/glossary.ts`: each term, what it means in the rules, its name in the code, and the words it retires. WIKI.md prints it (Glossary, at the end).

| Mechanic | The word | Retires | Notes |
|---|---|---|---|
| One draw–commit–resolve cycle | **round** | turn, exchange, T3 in the log | "turn over" (a card flipping) stays |
| What you spend energy on | **action**: a card or an **ability** | base action | abilities: Thrust, Brace, Redraw, Disengage; "card" only for the card itself |
| Locking in | **commit**: verb and button only | "your commit", "both commits", "commit rejected" | what you commit is your actions |
| Health | **hull** | HP | "HP / HULL" kept as the panel's head, which introduces hull |
| Distance | **range**; one step of it a **band** | nothing | |
| What weapons send | **shot**; the verb **fire** | attack, launch | ATTACK stays as the weapons step's name; LAUNCH stays on the ship screen |
| Resolve steps | DISENGAGE, **THRUST**, **SENSORS**, DEFEND, ATTACK, END ROUND | SCAN (as the step) | the owner kept THRUST ("the base action; moving range bands is the effect"); **move** stays the word for the effect |
| Point Defense | **shoot down**; **stop** covers shoot down and dodge | intercept, cancel | "destroy" only for ships |
| Leaving a fight | **disengage**; **escape** says what it does | runs, ran, running | "run" only means the run |
| The other ship | **enemy**; **contact** on sensors | opponent | |
| Tackle | **Tackle**; its verb **hold** | pin | |
| Defending | **defend** (the step); **shield**, **block** | guard | |

**The guard.** `tests/terms.test.ts` reads every string the player sees (the whole text file, card names and filled-in card text, hull `about` lines, persona blurbs, and the cheat sheet's filled-in words) and fails on a retired word, naming the sentence: `fight.status.turn: "turn" (the glossary says "round")`. It strips slots and names (cards, hulls, personas, ranges, callsigns) first, and skips each term's allowed phrases. `KEEP` lists a retired word that is right where it stands (4 entries, each with its reason). `NOT_YET` lists the owner's sentences still to rewrite (empty now, since the flagged sentences are fixed; keep it for the next time a word is retired before its sentence is rewritten); the test also fails when an entry goes stale, so once you rewrite a sentence it tells you to take its entry out. The test's own cases check the matcher: case, slots, "turn over", "T plays the tutorial", "the enemy commits nothing".

**What changed in the text.** About 60 term swaps in sentences Claude or builders wrote: every "turn" to "round" (status line `ROUND 3`, the log's `R3` and `lands R5`, card text "this round", "in 2 rounds"); "card" to "action" where any action was meant (the status line, two tutorial steps); `INTERCEPTED` to `SHOT DOWN` and Point Defense's "Destroy" to "Shoot down"; "launched" to "fired" in the log; "runs" to "disengages" in two persona blurbs; "pins" to "holds" (Corvette); "exchange" to "round"; `COMMIT REJECTED` to `ACTIONS REJECTED`. Your SENSORS replaced SCAN on the step and the row. The resolving status line now reads its words from the panel's step names (`help.steps`), so the two can't drift: "Resolving: disengage, thrust, sensors, defend, attack…".

**Drafts for your review** (you asked for drafts rather than placeholders; old → new):
- `fight.inCommit`, the tag on a card you've picked: `COMMIT` → `PLAYING`.
- `jump.nextNote`: "Every encounter brings a tougher contact, and pays a bigger haul." → "Kills pay more each encounter. Enemies get tougher at encounters {tiers}." (`{tiers}` is "3 and 5", from `RUN.tiers`). The rule: contacts toughen only at each tier's first encounter; a kill's pay grows every encounter. From encounter 6 on, it names encounters already past; a note that changes with the encounter would need code.
- `log.redraw`: "Redraw: discards the hand and draws {drawn} new cards" → "Redraw: draws {drawn} new cards, then discards the old hand". The rule draws first, so the old cards can't come straight back.
- `HULLS.interdictor.about`: "A tackle ship: Webs and Scramblers keep the enemy from running, …" → "A Tackle ship: Webs and Scramblers hold the enemy, …". A Web doesn't stop a disengage; only a Scrambler does.

**Your sentences: drift, and the fixes you asked for (2026-12-18).** I first listed these without editing them; you asked me to apply the fixes, after your own edits to the disengage outcome and the loot line. `NOT_YET` is empty now. Old → new:
1. `help.incoming`: "Take 4 damage in 2 turns." wrote both numbers in (rule 2) and said turns. → "Take {damage} damage in {turns} round{s:turns}." The sheet fills both from Torpedo at Long.
2. `help.shieldsNote`: "Certain actions (Point Defense) cancel the next attack." Point Defense shoots down the hardest *missile* landing on you that round, not the next attack of any kind (encounter.ts, step 4). → "Point Defense shoots down a missile as it lands. These effects are stackable." (Shorter than my first draft, which wrapped to three lines on the sheet.)
3. `help.noRepair`: "When your HP reaches 0…" → "When your hull reaches 0, your run is finished."
4. `help.loot`: "Defeat opponents to loot cards." Only a kill loots. → "Destroy enemies to loot cards."
5. `help.fightOn`: "Opponents get stronger each encounter." Enemies toughen only at encounters 3 and 5 (`RUN.tiers`); what grows every encounter is a kill's pay. → "Enemies get stronger, and kills pay more."
6. `tutorial.steps.disengage`: "…you escape every incoming attack." → "…you escape every shot in flight."
7. `tutorial.steps.won`: "Both attacks resolve together…" → "Both ships fire at once, so their last shot still hit you."
8. `help.spendAll`: wrote the cap "6" in (rule 2), with a stray space before the line break. → "You may store a maximum of {max} energy to play actions."
9. `help.draw`: "Draw {hand} cards". The hand refills *to* {hand}. → "Draw up to {hand}"
10. `help.danger`: "Hover over actions to see effects." Only cards show effects; the ability buttons show nothing. → "Hover over cards to see effects." (Or give the abilities a projection: For main.)
11. `help.dashed`: "Different actions may change range." A dashed box marks any number your actions (or a Tractor pull) would change if the enemy holds still. → "Dashed: what your actions change, if they hold still."
12. `help.hold`: "Some actions restrict movement." Only Tackle cards do. → "Tackle cards hinder movement next round."
13. `help.destroyed`: "Forfeit loot, start a new run." You lose the haul. → "Lose your haul, start a new run."
14. `ship.intro`: "Stashed cards will be added to your deck." The stash holds one card. → "Your stashed card joins your deck."
15. `help.extract`: "End your run, stash a card reward." → "End your run, bank your haul, stash a card."
16. `help.escape`: "Escaping skips the fight but damages your hull." The enemy gets the win. → "Escaping forfeits the fight and damages your hull."
17. `title.pitch` left as it is: it is SPEC's pitch, and its drift (only a kill loots, only a destroyed ship starts a new run) is small.

**Your hand edits, two mechanical fixes.** `fight.result.theyPaid` ends in its own period, so `noHaul` lost its trailing one (it read "…nothing left to loot.."). `jump.lootTaken` said "A {card}", which gives "A Autocannon"; it is now " {card} is added to your deck.", filled with `capital(aCard(card))` in flow.ts: "An Autocannon is added to your deck." One drift left as you wrote it: "You may have won" hedges, but in the rules a disengaging enemy hands you the win (`enemyRan`: streak +1, run.ts).

**Also fixed (developer text, a separate commit):** the `moveDodge` comment in tuning.ts still said a move the enemy cancels, or Station Keep holds, dodges; tuning.ts's `RunDef` and run.ts said every encounter draws from a later tier, "won or run"; the dev sample jump screen hard-coded an old outcome sentence and now reads `outcomeText`. The wiki's runs section no longer says the build is random; you choose the hull class now.

**Evidence.**
- `npm run typecheck`, `npm test` (20 files, 257 tests, `tests/terms.test.ts` among them, and `tests/handLayout.test.ts`: every card's text still fits its face) and `npm run build` pass.
- Screenshots, all looked at (in `shots/`):
  - `npm run shots -- --screen title`: the panel with SENSORS in the step strip and its row, "in 2 rounds", and the stash card's "Lands in 2 rounds from Long, next round from Medium…".
  - `npm run shots -- --screen tutorial --query step=9`: `ROUND 1 · Play every action your energy covers`, the `PLAYING` tags, Point Defense's "Shoot down the 1 hardest missile landing on you this round."
  - `--query step=11` and `step=25`: the log's `R1 … fired: 4 damage, lands R3`, `Web lands: Thrust costs +2 next round`, `shot down by Point Defense`, the ring step's "rounds until it lands", and the resolving line.
  - `npm run shots -- --watch --seed 7 --turns 1,3`: `WATCH MODE · AI vs AI · round 3`, the log and the card texts.
  - `npm run shots -- --screen jump`: the drafted next note.
  - After the fixes to your sentences: `--screen title` (the panel; the Point Defense note on two lines), `--screen ship` (the intro), `--screen tutorial --query step=33` and `step=38` (the disengage and won steps).
- Everything fits its room.
- `npm run shots -- --seed 7 --turns 1,3` (play mode) fails on main too: it stops at the title's first-launch tutorial offer (For main).

**To play it:** `npm run dev` in this worktree (port 5194). Look at the title's panel, the tutorial (T), a fight's status line and log, the face-off's tags under a Tackle card ("ON THEM next round"), and the jump screen's NEXT note.

## For main
- **SPEC.**
  - Add a Glossary section pointing to `src/data/glossary.ts` and WIKI.md's Glossary (generated, so it is written down once), with one line per term if main wants it inline.
  - Rename "Base actions" to "Abilities".
  - Whether SPEC's prose moves from "turn" to "round" (95 uses, many in dated decisions) is main's call. The glossary maps the code's `turn`, so SPEC can keep it as the code's word.
  - SPEC says "every encounter, won or run, makes the next enemy tougher" (Run, Goal); the code toughens contacts at the tiers' first encounters (3 and 5).
  - SPEC's Screen, Your ship: "the status line says to play every card your energy covers" now says action.
- **CLAUDE.md rule 2, the owner's words policy:** on 2026-12-18 the owner asked for drafts, not placeholders, when an existing sentence needs rewording ("the [write:] is difficult sometimes for lack of context"), in their direct voice: short, to the player, no abstract-subject statements like "Every encounter brings a tougher contact." Placeholders still suit new sentences. Rule 2 still says placeholders only; amend it if the owner agrees.
- **Shots tool:** play mode stops at the title's first-launch tutorial offer, which came after its last update (b820761): "Space on the title did not start a run". Fix: answer the offer (a second Space), or preload the banked store as offered. Until then, `--watch` and `--screen tutorial` work.
- **Abilities have no hover projection.** The owner's panel says "Hover over actions to see effects"; only cards project. Either reword (above) or give Thrust, Brace and Disengage a projection: a follow-up slice.
- **The jump's NEXT note** could say only what the next encounter brings (a new tier or not), instead of listing every tier.
- The test can't tell "card" meant as any action from "card" meant as the card itself; a reviewer reads for it (the glossary's `card` entry says so).
- Developer text keeps the code's words: code comments, tuning.ts's captain notes (WIKI's Captains table says "turn"), and text.ts's comments.
