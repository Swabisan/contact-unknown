/**
 * Short text for log lines and result screens, shared by the rules and the client. The words are
 * src/data/text.ts's; this file picks the sentence and fills its slots.
 */
import { TEXT } from '../data/text';
import { CARDS, PERSONAS, RANGE_NAMES, TUNING, type CardDef, type CardId, type RangeIndex, type WeaponKind } from '../data/tuning';
import { bestRange, counterCard, flightByBand, flightOf, rangesOf, type CardEffect } from './cards';
import type { Why } from './forecast';
import { other, seenPilot, type GameEvent, type LogLine, type NamedCard, type Pilot, type Played, type Side } from './types';
import { capital, fill, joinAnd, joinCommas, type SlotValue } from './words';

/**
 * A card's rules text with its current stats filled in, so the text follows any change to the numbers.
 * {best} names the range where a weapon hits hardest (TUNING.weapons), and {pin} is the sentence
 * that Tackle stops its target's moves from dodging, while that rule is on (pinText).
 */
export function cardText(c: CardDef): string {
  const values: Record<string, SlotValue> = {};
  for (const [key, v] of Object.entries(c)) if (typeof v === 'number') values[key] = Math.abs(v);
  values.best = RANGE_NAMES[bestRange(c)];
  const pin = pinText(TEXT.tackle.its);
  values.pin = pin && fill(TEXT.tackle.cardPin, { pin: capital(pin) }); // after the sentence before it, so with the rule off nothing is left
  return fill(c.text, values);
}

/** What any Tackle does to the ship it holds, besides its own effect: `whose` moves don't dodge kinetic shots. '' with that rule off (TUNING.moveDodge). */
export const pinText = (whose: string) => (TUNING.moveDodge > 0 ? fill(TEXT.tackle.pin, { whose }) : '');

/**
 * The band your draft or a Tractor pull leaves the ships in, and what it rests on (Forecast.why): the
 * enemy's move can't be known, so every projected band holds only if they hold still.
 */
export const stillText = (r: RangeIndex, why: Why = 'move') => fill(why === 'pull' ? TEXT.details.pulled : TEXT.details.still, { band: RANGE_NAMES[r] });

export function describePlayed(p: Played): string {
  const w = TEXT.played;
  if (p.disengage) return w.disengage;
  const parts: string[] = p.cards.map((id) => CARDS[id].name);
  if (p.thrust === 1) parts.push(w.thrustIn);
  if (p.thrust === -1) parts.push(w.thrustOut);
  if (p.brace) parts.push(w.brace);
  return parts.length ? joinCommas(parts) : w.nothing;
}

/** What a Tackle card does to the ship it lands on, for the log. */
function tackleLogEffect(id: CardId): string {
  const c = CARDS[id];
  if (c.scramble) return TEXT.log.scrambled;
  if (c.tractor) return fill(TEXT.log.tractored, { bands: c.tractor });
  return fill(TEXT.log.webbed, { web: c.web ?? 0 });
}

/** Who a pilot is, as sensors show it (seenPilot): an NPC persona's name, a callsign, or a human. A ghost reads as its callsign. */
export function describePilot(p: Pilot): string {
  const seen = seenPilot(p);
  if (seen.kind === 'npc') return fill(TEXT.pilot.npc, { name: PERSONAS[seen.persona].name });
  return seen.callsign ? fill(TEXT.pilot.callsign, { callsign: seen.callsign }) : TEXT.pilot.human;
}

/** A pilot's name in capitals, for the contact line and the banner when it is identified: a persona's name, a callsign, or HUMAN. */
export function pilotTag(p: Pilot): string {
  const seen = seenPilot(p);
  if (seen.kind === 'npc') return PERSONAS[seen.persona].name.toUpperCase();
  return seen.callsign ? seen.callsign.toUpperCase() : TEXT.pilot.humanTag;
}

/** The log line for an event, or null for the events the log leaves out. Its words are TEXT.log's. */
export function describeEvent(ev: GameEvent): { actor: Side | null; text: string } | null {
  const L = TEXT.log;
  const name = (id: CardId) => CARDS[id].name;
  switch (ev.type) {
    case 'commitRejected':
      return { actor: ev.side, text: fill(L.commitRejected, { reason: TEXT.rejects[ev.reason] }) };
    case 'disengaged': {
      const paid = ev.toll ? fill(L.paid, { toll: ev.toll }) : '';
      const left = ev.escaped ? fill(L.leftBehind, { shots: ev.escaped }) : '';
      return { actor: ev.side, text: fill(L.disengaged, { paid, left }) };
    }
    case 'redraw':
      return { actor: ev.side, text: fill(L.redraw, { drawn: ev.drawn }) };
    case 'tackleBroken':
      return { actor: ev.side, text: fill(L.tackleBroken, { card: name('jammer') }) };
    case 'pulled':
      return { actor: ev.side, text: fill(L.pulled, { bands: ev.bands, card: name('tractor') }) };
    case 'launched':
      // A shot that lands at once (energy, kinetic at Close): its hit or dodge line says it all.
      return ev.lands > ev.turn ? { actor: ev.side, text: fill(L.launched, { card: name(ev.card), damage: ev.damage, lands: ev.lands }) } : null;
    case 'tackled':
      return { actor: ev.side, text: fill(L.tackled, { card: name(ev.card), effect: tackleLogEffect(ev.card) }) };
    case 'revealed':
      return { actor: ev.side, text: fill(L.revealed, { played: describePlayed(ev.played) }) };
    case 'rangeHeld':
      return { actor: null, text: fill(L.rangeHeld, { card: name('stationKeep') }) };
    case 'rangeChanged':
      return { actor: null, text: fill(L.rangeChanged, { from: RANGE_NAMES[ev.from], to: RANGE_NAMES[ev.to] }) };
    case 'sensorsJammed':
      return { actor: ev.side, text: L.sensorsJammed };
    case 'shieldsUp':
      return { actor: ev.side, text: fill(L.shieldsUp, { shield: ev.shield }) };
    case 'outOfRange':
      return { actor: ev.side, text: fill(L.outOfRange, { card: name(ev.card), range: RANGE_NAMES[ev.range] }) };
    case 'shotDown':
      return { actor: ev.side, text: fill(L.shotDown, { card: name(ev.card), by: name(stopper('missile')) }) };
    case 'dodged':
      return { actor: ev.side, text: fill(ev.by === 'move' ? L.dodgedByMove : L.dodged, { card: name(ev.card) }) };
    case 'hit': {
      const blocked = ev.blocked ? fill(L.blocked, { blocked: ev.blocked }) : '';
      const pinned = ev.pinned ? L.pinned : '';
      return { actor: ev.side, text: fill(L.hit, { card: name(ev.card), damage: ev.damage, blocked, pinned }) };
    }
    case 'destroyed':
      return { actor: ev.side, text: L.destroyed };
    case 'identified': {
      const habits = ev.pilot.kind === 'npc' ? fill(L.habits, { blurb: PERSONAS[ev.pilot.persona].blurb }) : '';
      return { actor: ev.side, text: fill(L.identified, { pilot: describePilot(ev.pilot), habits }) };
    }
    case 'turnStarted':
    case 'committed':
    case 'revealLevelChanged':
    case 'encounterOver':
      return null;
  }
}

/** The card that stops a kind's shots, for the log: there is always one where an event says a shot was stopped. */
const stopper = (kind: WeaponKind): CardId => counterCard(kind)!;

/**
 * The cards an event's log line names, in the order its text names them, each with the ship
 * that played it. Every name here appears in describeEvent's text (tests/details.test.ts).
 */
export function cardsNamed(ev: GameEvent): NamedCard[] {
  switch (ev.type) {
    case 'revealed':
      return ev.played.cards.map((card) => ({ card, side: ev.side }));
    case 'launched':
    case 'tackled':
    case 'outOfRange':
    case 'dodged':
    case 'hit':
      return [{ card: ev.card, side: ev.side }];
    case 'shotDown':
      return [
        { card: ev.card, side: ev.side },
        { card: stopper('missile'), side: ev.target },
      ];
    case 'tackleBroken':
      return [{ card: 'jammer', side: ev.side }];
    case 'pulled':
      return [{ card: 'tractor', side: other(ev.side) }];
    case 'rangeHeld':
      return [{ card: 'stationKeep', side: null }];
    default:
      return [];
  }
}

/** The log, written from the events. */
export function logLines(events: readonly GameEvent[]): LogLine[] {
  const lines: LogLine[] = [];
  for (const ev of events) {
    const line = describeEvent(ev);
    if (line) lines.push({ turn: ev.turn, ...line, cards: cardsNamed(ev) });
  }
  return lines;
}

// ── A card's details: the words for what its icons say (the card detail panel) ──

/** When a shot lands, from its flight time: "at once", "next turn", "in 2 turns". The card details and the how-to-play panel both say it so. */
export function landsIn(flight: number): string {
  if (flight <= 0) return TEXT.lands.now;
  if (flight === 1) return TEXT.lands.next;
  return fill(TEXT.lands.later, { turns: flight });
}

/** When a shot lands from each band it fires from: "in 2 turns from Long, next turn from Medium and at once from Close". */
export function landsFromEach(flights: readonly [RangeIndex, number][]): string {
  return joinAnd(flights.map(([r, n]) => fill(TEXT.lands.from, { when: landsIn(n), band: RANGE_NAMES[r] })));
}

/**
 * When a weapon's shot lands, in words: one phrase when its kind's flight is the same from every
 * band it fires from, else the flight from each (kinetic: by distance).
 */
export function landsText(c: CardDef): string {
  const from = rangesOf(c);
  const when = flightByBand(c) ? landsFromEach(from.map((r) => [r, flightOf(c, r)])) : landsIn(flightOf(c, from[0] ?? 0));
  return fill(TEXT.details.lands, { when });
}

/** What can stop a weapon's shot, in words: the card that stops its kind as it lands, or only shields. */
export function stopText(c: CardDef): string {
  const by = c.kind ? counterCard(c.kind) : null;
  return by ? fill(TEXT.details.stop, { card: CARDS[by].name }) : TEXT.details.shieldsOnly;
}

/** Where a Tackle card fires, in words. */
export function reachText(c: CardDef): string {
  const at = rangesOf(c);
  return at.length ? fill(TEXT.details.reach, { bands: joinAnd(at.map((r) => RANGE_NAMES[r])) }) : TEXT.details.reachNowhere;
}

/**
 * One of a card's effects (cardEffects), as a short label: the words beside its glyph in the
 * card details and on the viewport's projection.
 */
export function effectLabel(e: CardEffect): string {
  const E = TEXT.effects;
  const when = (next: boolean) => (next ? E.nextTurn : E.thisTurn);
  switch (e.verb) {
    case 'hit':
      return fill(E.hit, { kind: TEXT.kinds[e.kind] });
    case 'move':
      return fill(E.move, { bands: Math.abs(e.bands), way: e.bands > 0 ? E.closer : E.farther, when: when(e.next) });
    case 'hold':
      if (e.on === 'both') return fill(E.holdBoth, { when: when(e.next) });
      return e.web ? fill(E.holdWeb, { web: e.web, when: when(e.next) }) : fill(E.holdScramble, { when: when(e.next) });
    case 'block':
      return fill(E.block, { amount: e.amount });
    case 'stop':
      return fill(e.count === 1 ? E.stopOne : E.stopMany, { count: e.count, shot: TEXT.stopped[e.kind] });
    case 'see':
      return fill(E.see, { levels: e.levels });
    case 'jam':
      return fill(E.jam, { levels: e.levels });
    case 'lock':
      return fill(E.lock, { amount: e.amount });
    case 'free':
      return E.free;
  }
}
