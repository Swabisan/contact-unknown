/**
 * What one ship is allowed to see (SPEC, architecture rule 4). The server sends exactly
 * this. Range sets the base level: hull class at Long, deck list at Medium, hand, pilot and
 * hull at Close. Scans can push one level further: the enemy's stored energy.
 */
import { CARD_ORDER, TUNING, type CardId } from '../data/tuning';
import { logLines } from './describe';
import { buildList, disengageBlock, disengageToll, revealLevel } from './encounter';
import { sum } from './math';
import { threatAt } from './threat';
import { other, seenPilot, type CardCount, type Encounter, type GameEvent, type PlayerView, type Shot, type ShotView, type Side } from './types';

/** A pile as counts per card, in card order: what it holds, but not in what order. */
export function countCards(cards: readonly CardId[]): CardCount[] {
  const counts = new Map<CardId, number>();
  for (const id of cards) counts.set(id, (counts.get(id) ?? 0) + 1);
  return CARD_ORDER.filter((id) => counts.has(id)).map((card) => ({ card, count: counts.get(card)! }));
}

export function viewFor(e: Encounter, side: Side): PlayerView {
  const me = e.ships[side];
  const foe = other(side);
  const them = e.ships[foe];
  const level = revealLevel(e, side);
  const R = TUNING.reveal;
  const myCommit = e.commits[side];
  const shots = (from: Side): ShotView[] =>
    e.shots
      .filter((s) => s.from === from)
      .sort((a, b) => a.lands - b.lands)
      .map((s: Shot) => ({ card: s.card, damage: s.damage, landsIn: s.lands - e.turn }));
  const theirEnergy = level >= R.energy ? them.energy : null;
  const hull = level >= R.hull;
  return {
    side,
    turn: e.turn,
    phase: e.phase,
    range: e.range,
    disengage: { toll: disengageToll(e), blocked: disengageBlock(e, side) },
    revealLevel: level,
    me: {
      hullClass: me.hullClass,
      hp: me.hp,
      maxHp: me.maxHp,
      startHp: me.startHp,
      energy: me.energy,
      hand: [...me.hand],
      handIds: [...me.handIds],
      build: buildList(me),
      deckCount: me.deck.length,
      discardCount: me.discard.length,
      drawPile: countCards(me.deck),
      discardPile: countCards(me.discard),
      commit: myCommit ? { ...myCommit, cards: [...myCommit.cards] } : null,
      tackle: { ...me.tackle },
      redraw: { cost: TUNING.redraw.cost, used: e.redrawUsed[side] },
    },
    enemy: {
      hullClass: level >= R.hullClass ? them.hullClass : null,
      pilot: e.identified[side] ? seenPilot(e.pilots[foe]) : null,
      hp: hull ? them.hp : null,
      maxHp: hull ? them.maxHp : null,
      startHp: hull ? them.startHp : null,
      taken: hullTaken(e, foe),
      handCount: them.hand.length,
      deckList: level >= R.deckList ? buildList(them) : null,
      hand: level >= R.hand ? [...them.hand] : null,
      energy: theirEnergy,
      threat: threatAt(level >= R.hand ? them.hand : null, e.range, theirEnergy),
      tackle: { ...them.tackle },
    },
    incoming: shots(foe),
    outgoing: shots(side),
    lastReveal: e.lastReveal ? { mine: e.lastReveal[side], theirs: e.lastReveal[foe] } : null,
    log: logLines(e.events).slice(-40),
    result: e.result,
  };
}

/** Hull ship `side` has lost to hits this encounter, from the hits every ship sees land: no more than the events tell. */
function hullTaken(e: Encounter, side: Side): number {
  return sum(e.events.map((ev) => (ev.type === 'hit' && ev.target === side ? ev.damage - ev.blocked : 0)));
}

/**
 * The events one ship may see, from index `from` of Encounter.events on. Every event
 * is public today; a private one (the cards a ship draws) gets filtered here, so the
 * server can send this list as it is.
 */
export function eventsFor(e: Encounter, _side: Side, from = 0): GameEvent[] {
  return e.events.slice(from);
}
