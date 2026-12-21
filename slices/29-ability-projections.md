---
status: merged
branch: slice/29-ability-projections
worktree: .worktrees/29-ability-projections
port: 5202
started: 2026-12-21
merged: 2026-12-21
---
# Pointing at Thrust, Brace, Redraw or Disengage shows what it would do, as a card does

**From:** slice 21's For main (abilities have no hover projection; the how-to-play panel now says "Hover over cards to see effects").

## Goal
Cards show their effect on the viewport when pointed at or focused, in the action language. The four abilities don't, so the panel's promise covers only cards. Give each ability its picture too.

## Done when
- Pointing at or focusing an ability's button projects its effect on the viewport, from the forecast as cards do:
  - Thrust: the band it would move to and the shots its move would dodge;
  - Brace: the shield on the shots landing now;
  - Redraw: the cost, and that your hand goes;
  - Disengage: the toll, and the shots in flight it escapes.
- A refused ability (no energy, held by Tackle, a toll it can't pay) says why, as a refused card does.
- The details panel docks for an ability too: its name, cost and what it does (the help panel's words where they fit; new ones as `[write: …]`).
- The how-to-play panel's line can say actions again (`TEXT.help`): list the change for the owner.

## Pointers
- src/client/projection.ts (`Play`: the forecast with and without), src/rules/cards.ts (`cardEffects`, the action language), src/rules/forecast.ts, src/client/cardPanel.ts.

## Hand-back

**What changed.** Each ability's button now shows its details as a card does, when you point at it or focus it by key: the panel docks in the log column, and the projection draws on the viewport.

- **Thrust (IN, OUT):** a ghost of their ship at the band your Thrust would leave, with an arrow from where the rest of your draft leaves the range ("range 1 band closer this round · Close"). Each kinetic shot landing now that the move would dodge is ringed with the move's glyph, with "stops the hardest kinetic shot this round". A shot that Tackle keeps you from dodging is ringed in violet, with "your moves won't dodge kinetic shots". At the edge it says "already at Long".
- **Brace:** the shield arc over your canopy, with "blocks 2 this round · 4 lands on you" (the block verb a shield card uses).
- **Disengage:** every shot in flight at you is ringed with the disengage glyph, with tags for the toll and the escaped count.
- **Redraw:** a dashed outline round your hand, and the cost.
- **Refused:** a refused ability says why at your ship, as a refused card does. Thrust, Brace and Disengage use the rules' reasons (`TEXT.rejects`): "not enough energy", "scrambled: no Thrust or maneuvers", "not enough hull to pay the disengage toll". Redraw uses its own warning: "You can redraw once a round." or "A redraw costs 2 energy."
- **Panel:** YOUR ABILITY, the name, the cost in pips (Thrust under a Web shows the extra cost), what it does, its verb rows, and for Disengage the toll at each band with yours boxed.

**Move cards too** (asked after the first hand-back): Afterburner and Hard Reverse, yours or theirs, now use Thrust's picture. The range moves from where the rest of the commit leaves it, and the kinetic shots landing now that the move would dodge get a ring; so do the ones Tackle keeps it from dodging, in the holder's color. A move the rest of your draft already makes says "already at Close". A Station Keep in your draft says "nobody moves this round", and a maneuver of theirs under your Scrambler says "scrambled: no Thrust or maneuvers". The Tractor's pull lands next round, so it keeps its own picture. For this, the forecast reports two more facts: `held` (a Station Keep held the range) and `theirsRefused` (why the rules would refuse their card). tests/forecast.test.ts holds `held` to `resolveTurn` at every prompt of its AI fights, which reach it.

How it works: Thrust, Brace and Disengage compare the forecast with the ability against the one without it (`abilityPlay`), with your draft as the button would leave it (`withAbility`, `withoutAbility`). Unlike a card's projection, energy counts here, since the Done-when asks that "no energy" be a refusal. Redraw happens at once, outside the forecast, so its picture is drawn from the view. The action language gains two verbs, `redraw` and `escape`, each with a glyph and a label. `Spot` gains `ability`. A button that is off (a spent Redraw, a blocked Disengage) still shows its details on hover, and the arrows and Tab now reach it to read; Enter does nothing there.

**Words for the owner.** You asked me to draft the placeholders. Old → new, all in src/data/text.ts:
- `effects.redraw`: '[write: a short label, as for the other verbs: your hand goes and you draw a new one, at once]' → 'draws a new hand at once'
- `effects.escape`: '[write: a short label, as for the other verbs: you leave the fight before anything else resolves, escaping every shot in flight]' → 'leaves the fight, escaping every shot in flight'
- `abilities.about.in` and `abilities.about.out` (one shared `thrust` sentence before your note): '[write: what Thrust does: the range moves {bands} band{s:bands}, in or out, this round]{dodge}' → 'Move {bands} range band{s:bands} in.{dodge}' and 'Move {bands} range band{s:bands} out.{dodge}'
- `abilities.about.dodge`: ' [write: moving dodges the {count} hardest kinetic shot{s:count} landing on you, unless Tackle holds you]' → ' Moving dodges the {count} hardest kinetic shot{s:count} landing on you, unless Tackle holds you.' (shown only while moves dodge kinetic shots)
- `abilities.about.brace`: '[write: what Brace does: a shield of {shield} on your ship against what lands this round]' → 'Block {shield} damage this round.' (as Deflector's card text says it)
- `abilities.about.redraw`: '[write: what Redraw does: once a round, for {cost} energy, your hand goes at once and you draw {hand} new cards; the actions you picked go with it]' → 'Once a round, discard your hand and draw {hand} new cards. Pick your actions again.'
- `projection.leave`: '[write: you pay {toll} hull and leave the fight]' → 'you leave the fight for {toll} hull'
- `projection.escape`: '[write: you escape these {count} shot{s:count} in flight]' → 'you escape {count} shot{s:count} in flight'
- `projection.redraw`: '[write: for {cost} energy your hand goes, and the actions you picked with it]' → 'you draw a new hand for {cost} energy'

Disengage's description is the how-to-play panel's `help.escape`, reused. Also drafted from glossary words: `details.yourAbility` 'YOUR ABILITY'; `abilities.names` 'Thrust out', 'Thrust in', 'Brace', 'Redraw', 'Disengage'.

Reworded, in its own commit so you can keep or drop it alone: `help.danger`, old 'Hover over cards to see effects.', new 'Hover over actions to see effects.' (your wording from before slice 21).

**How to see it.** In this worktree, `npm run dev` (port 5202). Start a run and point at each ability's button, or arrow down from your hand onto the buttons. For shots in flight, open `?ghost=2` (a frigate with Autocannons) or `?ghost=3` (a Monitor with missiles). The pictures below come from:
- `npm run shots -- --seed 7 --query ghost=2 --turns 3 --point 83,678`: Thrust out at Medium, an Autocannon slug landing now. Ghost of their ship at Long, the slug ringed, "stops the hardest kinetic shot this round". Points 207 (IN), 331 (BRACE), 477 (REDRAW) and 648 (DISENGAGE) in the same fight show the others.
- `npm run shots -- --seed 7 --query ghost=4 --turns 3 --keys e --point 83,678`: under a Web. OUT costs 3 pips, and the Autocannon landing now is ringed in violet, "your moves won't dodge kinetic shots".
- `npm run shots -- --seed 7 --query ghost=3 --turns 3 --keys-at 3:ArrowDown,ArrowRight,ArrowRight,ArrowRight,ArrowRight`: keyboard focus on DISENGAGE, three missiles ringed, the toll and "escape these 3 shots".
- `npm run shots -- --seed 7 --query ghost=2 --turns 3 --keys-at 3:r,ArrowDown,ArrowRight,ArrowRight,ArrowRight`: focus on the spent REDRAW, "You can redraw once a round."
- `npm run shots -- --seed 7 --query ghost=2 --turns 3 --keys-at 3:1,2,3,4,5 --point 331,678`: Brace with every pip drafted, "not enough energy".
- `npm run shots -- --seed 7 --query ghost=2 --turns 3 --point 620,560`: your Afterburner at Medium, Close and the slug ringed. Add `--keys-at 3:e` for Thrust in drafted: "Close if they hold still", then "already at Close".
- `npm run shots -- --seed 7 --turns 3 --keys-at 2:3,q --point 90,96`: their Afterburner in their deck list, in violet, Medium to Close, your Autocannon slug landing now ringed as their move would dodge it.

**Evidence.** I looked at each of those pictures. `npm run typecheck`, `npm test` (438 tests; new ones in tests/cardSpots.test.ts, tests/draft.test.ts and tests/forecast.test.ts) and `npm run build` pass. `npm run shots:set -- --compare HEAD`, run before the first commits, found 3 of 373 pictures differing (help-7, screen-first, screen-title). Each is the how-to-play panel's one changed line. So the card panel's refactor into shared parts moved no pixel. Run again before the move cards' commit, it found all 373 the same. The set holds no hover of a move card or an ability.

## For main

- **SPEC, Screen, Card details:** add the abilities. Their buttons show details on hover and focus, projected from the forecast with and without them (energy counted). The action language's verbs gain `redraw` and `escape`. An off button is focusable to read. A move this round, a card's or Thrust's, projects from the forecast and rings the kinetic shots it dodges.
- **A move that undoes your draft's dodge shows nothing.** With Afterburner drafted, Hard Reverse nets the moves to nothing, so the slug the Afterburner dodged would land. The projection rings only the shots a move adds, not those it gives back.
- **Disengage loses your shots in flight too** (`disengagePhase` clears every shot). The projection shows only what you escape, as this slice asked. Worth asking whether it should also show the shots of yours that vanish.
- **Redraw while disengaging:** the REDRAW button is off while a disengage is drafted, but R still redraws, since `Draft.refusesRedraw` doesn't check for one. This was there before this slice.
- **Not seen on screen:** a Scrambler refusing Thrust ("scrambled: no Thrust or maneuvers"). tests/cardSpots.test.ts covers it, and it draws the same way as the "not enough energy" refusal above.
