---
status: building
branch: slice/21-one-vocabulary
worktree: .worktrees/21-one-vocabulary
port: 5194
started: 2026-12-18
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
<Builder: what changed, how to see it (port, seed, what to look at), and the evidence.>

## For main
<Builder: SPEC changes you want, follow-up slices, anything you noticed outside this slice.>
