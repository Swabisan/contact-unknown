/** Short text for log lines and result screens. Shared by the rules and the client. */
import { CARDS, PERSONAS, RANGE_NAMES, TUNING, type CardDef, type CardId, type RangeIndex, type WeaponKind } from '../data/tuning';
import { bestRange, counterCard, flightByBand, flightOf, rangesOf, type CardEffect } from './cards';
import { other, type GameEvent, type LogLine, type NamedCard, type Pilot, type Played, type Side } from './types';

/**
 * A card's rules text with its current stats filled in, so the text follows any change to the numbers.
 * {best} names the range where a weapon hits hardest (TUNING.weapons), and {pin} is the sentence
 * that Tackle stops its target's moves from dodging, while that rule is on (pinText).
 */
export function cardText(c: CardDef): string {
  const stat = (key: string) => Math.abs(Number((c as unknown as Record<string, unknown>)[key] ?? 0));
  return c.text.replace(/\{(s:)?(\w+)\}/g, (_, plural: string | undefined, key: string) => {
    if (key === 'best') return RANGE_NAMES[bestRange(c)];
    if (key === 'pin') return pinText('Its') && ` ${pinText('Its')}.`; // after the sentence before it, so with the rule off nothing is left
    return plural ? (stat(key) === 1 ? '' : 's') : String(stat(key));
  });
}

/** What any Tackle does to the ship it holds, besides its own effect: `whose` moves don't dodge kinetic shots. '' with that rule off (TUNING.moveDodge). */
export const pinText = (whose: string) => (TUNING.moveDodge > 0 ? `${whose} moves won't dodge kinetic shots` : '');

/** The band your draft moves the ships to, and what that rests on: the enemy's move can't be known. */
export const stillText = (r: RangeIndex) => `${RANGE_NAMES[r]} if they hold still`;

export function describePlayed(p: Played): string {
  if (p.disengage) return 'Disengage';
  const parts = p.cards.map((id) => CARDS[id].name);
  if (p.thrust === 1) parts.push('Thrust in');
  if (p.thrust === -1) parts.push('Thrust out');
  if (p.brace) parts.push('Brace');
  return parts.length ? parts.join(', ') : 'nothing';
}

/** What a Tackle card does to the ship it lands on, for the log. */
function tackleText(id: CardId): string {
  const c = CARDS[id];
  if (c.scramble) return 'no Thrust, maneuvers or disengage next turn';
  if (c.tractor) return `pulled ${c.tractor} band${c.tractor === 1 ? '' : 's'} closer next turn`;
  return `Thrust costs +${c.web ?? 0} next turn`;
}

/** Who a pilot is: an NPC persona's name, or a human. */
export function describePilot(p: Pilot): string {
  return p.kind === 'npc' ? `${PERSONAS[p.persona].name}, an NPC` : 'a human';
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** The log line for an event, or null for the events the log leaves out. All log wording lives here. */
export function describeEvent(ev: GameEvent): { actor: Side | null; text: string } | null {
  switch (ev.type) {
    case 'commitRejected':
      return { actor: ev.side, text: `commit rejected (${ev.reason}): commits nothing` };
    case 'disengaged': {
      const paid = ev.toll ? `, paying ${ev.toll} hull` : '';
      const left = ev.escaped ? ` and leaving ${plural(ev.escaped, 'shot')} behind` : '';
      return { actor: ev.side, text: `disengages${paid}${left}` };
    }
    case 'redraw':
      return { actor: ev.side, text: `Redraw: discards the hand and draws ${ev.drawn} new cards` };
    case 'tackleBroken':
      return { actor: ev.side, text: `${CARDS.jammer.name} breaks the Tackle` };
    case 'pulled':
      return { actor: ev.side, text: `pulled ${plural(ev.bands, 'band')} closer by ${CARDS.tractor.name}` };
    case 'launched':
      // A shot that lands at once (energy, kinetic at Close): its hit or dodge line says it all.
      return ev.lands > ev.turn
        ? { actor: ev.side, text: `${CARDS[ev.card].name} launched: ${ev.damage} damage, lands T${ev.lands}` }
        : null;
    case 'tackled':
      return { actor: ev.side, text: `${CARDS[ev.card].name} lands: ${tackleText(ev.card)}` };
    case 'revealed':
      return { actor: ev.side, text: `reveals ${describePlayed(ev.played)}` };
    case 'rangeHeld':
      return { actor: null, text: `${CARDS.stationKeep.name}: nobody changes range` };
    case 'rangeChanged':
      return { actor: null, text: `range ${RANGE_NAMES[ev.from]} → ${RANGE_NAMES[ev.to]}` };
    case 'sensorsJammed':
      return { actor: ev.side, text: 'sensors jammed' };
    case 'shieldsUp':
      return { actor: ev.side, text: `shields up: ${ev.shield}` };
    case 'outOfRange':
      return { actor: ev.side, text: `${CARDS[ev.card].name}: out of range at ${RANGE_NAMES[ev.range]}` };
    case 'shotDown':
      return { actor: ev.side, text: `${CARDS[ev.card].name}: shot down by ${CARDS[stopper('missile')].name}` };
    case 'dodged':
      return { actor: ev.side, text: `${CARDS[ev.card].name}: ${ev.by === 'move' ? 'dodged by moving' : 'dodged'}` };
    case 'hit': {
      const blocked = ev.blocked ? ` (${ev.blocked} blocked)` : '';
      const why = ev.pinned ? ': the target moved, but Tackle kept it from dodging' : '';
      return { actor: ev.side, text: `${CARDS[ev.card].name} hits for ${ev.damage}${blocked}${why}` };
    }
    case 'destroyed':
      return { actor: ev.side, text: 'hull breached: destroyed' };
    case 'identified': {
      const habits = ev.pilot.kind === 'npc' ? ` ${PERSONAS[ev.pilot.persona].blurb}` : '';
      return { actor: ev.side, text: `identifies the pilot: ${describePilot(ev.pilot)}.${habits}` };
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

const RANGE_LIST = (rs: readonly number[]) => {
  const names = rs.map((r) => RANGE_NAMES[r]);
  return names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
};

/**
 * When a weapon's shot lands, in words: one sentence when its kind's flight is the same from every
 * band it fires from, else the flight from each (kinetic: by distance).
 */
export function landsText(c: CardDef): string {
  const from = rangesOf(c);
  if (!flightByBand(c)) {
    const n = flightOf(c, from[0] ?? 0);
    if (n <= 0) return 'Lands the turn it fires.';
    if (n === 1) return 'Lands next turn.';
    return `Lands ${n} turns after it fires.`;
  }
  const when = (n: number) => (n <= 0 ? 'at once' : n === 1 ? 'next turn' : `${n} turns later`);
  return `Lands ${from.map((r) => `${when(flightOf(c, r))} from ${RANGE_NAMES[r]}`).join(', ')}.`;
}

/** What can stop a weapon's shot, in words: the card that stops its kind as it lands, or only shields. */
export function stopText(c: CardDef): string {
  const by = c.kind ? counterCard(c.kind) : null;
  return by ? `${CARDS[by].name} stops it as it lands.` : 'Only shields stop it.';
}

/** Where a Tackle card fires, in words. */
export function reachText(c: CardDef): string {
  const at = rangesOf(c);
  return at.length ? `Fires at ${RANGE_LIST(at)}.` : 'Fires nowhere.';
}

/**
 * One of a card's effects (cardEffects), as a short label: the words beside its glyph in the
 * card details and on the viewport's projection.
 */
export function effectLabel(e: CardEffect): string {
  const when = (next: boolean) => (next ? 'next turn' : 'this turn');
  switch (e.verb) {
    case 'hit':
      return `${e.kind} shot`;
    case 'move':
      return `range ${plural(Math.abs(e.bands), 'band')} ${e.bands > 0 ? 'closer' : 'farther'} ${when(e.next)}`;
    case 'hold':
      if (e.on === 'both') return `nobody moves ${when(e.next)}`;
      return e.web ? `Thrust costs +${e.web} ${when(e.next)}` : `no Thrust, maneuvers or disengage ${when(e.next)}`;
    case 'block':
      return `blocks ${e.amount} this turn`;
    case 'stop':
      return `stops the ${e.count === 1 ? 'hardest' : `${e.count} hardest`} ${e.kind === 'missile' ? 'missile' : 'kinetic shot'}${e.count === 1 ? '' : 's'} this turn`;
    case 'see':
      return `sees ${plural(e.levels, 'level')} deeper next turn`;
    case 'jam':
      return `enemy sensors fail, then see ${plural(e.levels, 'level')} less`;
    case 'lock':
      return `+${e.amount} damage on each weapon this turn`;
    case 'free':
      return 'breaks the Tackle on its own ship';
  }
}
