---
status: building
branch: slice/12-projection-danger
worktree: .worktrees/12-projection-danger
port: 5185
started: 2026-12-17
---
# The shots a card would aim at you are drawn in danger red, and a drafted Target Lock shows in the damage

**From:** the owner, 2026-12-17, answering slice 04's For main ("the owner pictured the Torpedo's arrow red"): yes to danger red for shots at you. The Target Lock gap is from the same hand-back.

## Goal
When you hover or focus an enemy weapon card, its projected shot on the viewport should read as a threat to you at a glance, not just as a missile, slug or bolt. And when your draft holds a Target Lock, your weapons' projected damage should be the damage they would really deal.

## Done when
- The projection draws the shot of an enemy card (their hand, their deck list, enemy cards named in the log) in `P.danger`: its line, its arrowhead and its glow. Your own cards' shots keep their kind's color.
- The kind still reads on an enemy shot: its kind icon stays on the projection's label, as SPEC asks wherever a kind's color is dropped.
- With a Target Lock picked in your draft, hovering or focusing one of your weapons projects its damage with the lock added, as the rules would fix it at launch. Without one, nothing changes.
- The greybox palette still reads (its `danger` is white).
- Screenshots from `npm run shots` show both: an enemy weapon's red shot (their hand at Close, or their deck list at Medium), and one of your weapons with and without a Target Lock in the draft. Typecheck, tests and the build pass.

## Out of scope
- The color of shots in flight, the combat effects (fx.ts) and the cards themselves: only the projection changes.
- Other projection verbs (move, hold, block, stop, see, jam, lock, free).

## Pointers
- src/client/projection.ts:125 picks a shot's color: `const color = P.kind[e.kind];`. Line 105 already knows whose card it is (`mine`).
- Target Lock: `lock` on the card in tuning.ts; the rules add it after the band factor (CLAUDE.md, Decisions: "Target Lock adds after"). `damageAt` in src/rules/cards.ts gives a card's damage at a band. The draft lives in EncounterScene.ts.
- SPEC, Art direction: danger red marks your hull gone and "may suit other 'you are about to die' cues later". SPEC records this decision on main.
- Slice 06 (card motion) and 11 (run screens) are building in EncounterScene.ts; keep changes there small.

## Hand-back
<Builder: what changed, how to see it (port, seed, what to look at), the evidence, the critic's findings.>

## For main
<Builder: SPEC changes you want, follow-up slices, anything you noticed outside this slice.>
