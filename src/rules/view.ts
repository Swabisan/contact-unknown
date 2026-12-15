/**
 * What one ship is allowed to see (SPEC, architecture rule 4). The server will send
 * exactly this. Range sets the base level: hull class at Long, deck list at Medium,
 * hand at Close. Scans can push one level further: the enemy's face-down cards.
 */
import { TUNING } from '../data/tuning';
import { logLines } from './describe';
import { buildList, disengageCost, played, revealLevel, signatureOf } from './encounter';
import { other, type Encounter, type GameEvent, type PlayerView, type Side } from './types';

export function viewFor(e: Encounter, side: Side): PlayerView {
  const me = e.ships[side];
  const foe = other(side);
  const them = e.ships[foe];
  const level = revealLevel(e, side);
  const R = TUNING.reveal;
  const signaturesVisible = e.phase !== 'commit';
  const theirCommit = e.commits[foe];
  const myCommit = e.commits[side];
  return {
    side,
    turn: e.turn,
    phase: e.phase,
    range: e.range,
    disengageCost: disengageCost(e),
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
      signature: signatureOf(e, side),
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
      signature: signaturesVisible ? signatureOf(e, foe) : null,
      decision: e.phase === 'pay' || e.phase === 'over' ? e.decisions[foe] : null,
    },
    lastReveal: e.lastReveal ? { mine: e.lastReveal[side], theirs: e.lastReveal[foe] } : null,
    log: logLines(e.events).slice(-40),
    result: e.result,
  };
}

/**
 * The events one ship may see, from index `from` of Encounter.events on. Every event
 * is public today; a private one (the cards a ship draws) gets filtered here, so the
 * server can send this list as it is.
 */
export function eventsFor(e: Encounter, _side: Side, from = 0): GameEvent[] {
  return e.events.slice(from);
}
