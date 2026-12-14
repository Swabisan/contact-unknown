/**
 * What one ship is allowed to see (SPEC, architecture rule 4). The server will send
 * exactly this. Range sets the base level: hull class at Long, deck list at Medium,
 * hand at Close. Scans can push one level further: the enemy's face-down cards.
 */
import { TUNING } from '../data/tuning';
import { betOf, buildList, foldCost, played, revealLevel } from './encounter';
import { other, type Encounter, type PlayerView, type Side } from './types';

export function viewFor(e: Encounter, side: Side): PlayerView {
  const me = e.ships[side];
  const foe = other(side);
  const them = e.ships[foe];
  const level = revealLevel(e, side);
  const R = TUNING.reveal;
  const betsVisible = e.phase !== 'commit';
  const theirCommit = e.commits[foe];
  const myCommit = e.commits[side];
  return {
    side,
    turn: e.turn,
    phase: e.phase,
    range: e.range,
    foldCost: foldCost(e),
    revealLevel: level,
    me: {
      hullClass: me.hullClass,
      hp: me.hp,
      maxHp: me.maxHp,
      energy: me.energy,
      hand: [...me.hand],
      build: buildList(me),
      deckCount: me.deck.length,
      discardCount: me.discard.length,
      commit: myCommit ? { ...myCommit, cards: [...myCommit.cards] } : null,
      bet: betOf(e, side),
      decision: e.decisions[side],
    },
    enemy: {
      hullClass: level >= R.hullClass ? them.hullClass : null,
      pilot: e.identified[side] ? e.pilots[foe] : null,
      hp: them.hp,
      maxHp: them.maxHp,
      handCount: them.hand.length,
      deckList: level >= R.deckList ? buildList(them) : null,
      hand: level >= R.hand ? [...them.hand] : null,
      committed: level >= R.committed && e.phase === 'decide' && theirCommit ? played(them, theirCommit) : null,
      bet: betsVisible ? betOf(e, foe) : null,
      decision: e.phase === 'pay' || e.phase === 'over' ? e.decisions[foe] : null,
    },
    lastReveal: e.lastReveal ? { mine: e.lastReveal[side], theirs: e.lastReveal[foe] } : null,
    log: e.log.slice(-40),
    result: e.result,
  };
}
