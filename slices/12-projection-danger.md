---
status: merged
branch: slice/12-projection-danger
worktree: .worktrees/12-projection-danger
port: 5185
started: 2026-12-17
merged: 2026-12-17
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

**What changed** (two commits, rebased onto main at 60a4fdd, so it sits on slices 06, 08 and 11)

- `603ec63` A Target Lock in your draft shows in your weapons' projected damage. `launchDamage` and `lockOf` in src/rules/cards.ts work out a shot's damage at launch. The rules now launch shots with them and the projection shows the same number, so the two can't drift apart. The scene passes the draft's lock through `Stage.lock`. Two Target Locks add up, as in the rules.
- `0e0d29b` The shots an enemy card would aim at you are projected in danger red: line, glow and arrowhead. Your own shots keep their kind's color.

**A choice to check when you play:** the mark on the red line (kind icon, damage, turns until it lands) keeps its kind's color. The slice names the line, arrowhead and glow, and this way the mark looks like the shot that would then sit on the grid. Turning the mark red as well is a small change if you want it louder.

**How to see it:** `npm run dev` in this worktree, port 5185.

- Red: once you are at Medium, hover a weapon in their deck list; at Close, one in their hand. At any range, hover an enemy weapon named in the log.
- Target Lock: hover one of your weapons, pick a Target Lock, hover the weapon again. Its number on the viewport goes up by 1.
- Greybox: P.

**Evidence**

- Typecheck, build and all 142 tests pass. Two tests are new (tests/details.test.ts): for every weapon, at every band, with no Target Lock, one and two, the projected damage is what the rules launch; and a weapon that can't fire stays at 0 with a lock.
- Screenshots, each looked at. Run from this worktree; the PNGs land in the `--out` folder.

| What it shows | Command |
|---|---|
| Your Swarm Missile, no lock: 4 | `npm run shots -- --seed 2 --turns 1 --keys ArrowRight,ArrowRight,ArrowRight,ArrowRight --out shots/nolock` |
| The same, Target Lock picked: 5 | `npm run shots -- --seed 2 --turns 1 --keys 4,ArrowRight,ArrowRight,ArrowRight,ArrowRight --out shots/lock` |
| Railgun in their hand at Close: red | `npm run shots -- --seed 2 --turns 3 --keys e,ArrowUp,ArrowRight --out shots/close-hand` |
| Railgun in their deck list at Medium: red | `npm run shots -- --seed 2 --turns 2 --keys e,ArrowUp --out shots/medium-deck` |
| Siege Lance in their deck list at Close: a red beam | `npm run shots -- --seed 7 --turns 3 --keys ArrowUp,ArrowUp,ArrowUp,ArrowUp,ArrowUp --out shots/close-deck` |
| The same in greybox: reads by its arrow and icon | the line above with `--query palette=greybox --out shots/close-deck-greybox` |
| Swarm Missile named in the log at Long: a red arc | `npm run shots -- --seed 2 --turns 2 --keys ArrowRight,ArrowRight,ArrowRight,ArrowRight,ArrowRight --out shots/log-missile` |

**The critic's findings**

The local critic (qwen3.5:9b) read the diff of both commits and reported two findings. Both are rejected; nothing changed.

- [high] "`damageAt` forces minimum 1 damage even at invalid ranges": rejected, it misread the function. The line above the one it quotes returns 0 when the weapon can't fire at that range, so the minimum of 1 applies only where it fires. The new test "stays 0 where a weapon cannot fire, Target Lock or not" passes.
- [medium] "EncounterScene passes CardIds as array indices into hand": rejected. `picked` is a `Set<number>` of hand indices, as its declaration says, and the typecheck holds it to that. The screenshots show the result: 4 without the lock, 5 with it.

## For main

- **SPEC, Card details:** "theirs from their ship in violet, shots in their kind's color" is now out of date. Suggested: "theirs from their ship in violet; your shots in their kind's color, theirs in danger red with the kind's icon on the mark. A Target Lock in your draft counts in your weapons' projected damage."
- **The card faces and the detail panel don't count a drafted Target Lock.** With one picked, the projection says 5 while the Swarm Missile's own band row and its panel say 4. Only the projection was in scope. Possible follow-up: the boxed band shows the locked number too.
- **A drafted Thrust or maneuver doesn't move the projection.** It shows the band you are in now, as slice 04 built it, but the rules fire after the maneuvers. With Thrust In and a weapon both picked, the shot launches at the new band's damage, not the projected one. Worth a decision if players read the number as a promise.
