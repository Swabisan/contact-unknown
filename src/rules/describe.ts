/** Short text for log lines and result screens. Shared by the rules and the client. */
import { CARDS, PERSONAS, RANGE_NAMES, type CardDef, type CardId } from '../data/tuning';
import { bestRange } from './cards';
import type { GameEvent, LogLine, Pilot, Played, Side } from './types';

/**
 * A card's rules text with its current stats filled in, so the text follows any change to the numbers.
 * {best} names the range where a weapon hits hardest (TUNING.weapons).
 */
export function cardText(c: CardDef): string {
  const stat = (key: string) => Math.abs(Number((c as unknown as Record<string, unknown>)[key] ?? 0));
  return c.text.replace(/\{(s:)?(\w+)\}/g, (_, plural: string | undefined, key: string) =>
    key === 'best' ? RANGE_NAMES[bestRange(c)] : plural ? (stat(key) === 1 ? '' : 's') : String(stat(key)),
  );
}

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
      return { actor: ev.side, text: 'Jammer breaks the Tackle' };
    case 'pulled':
      return { actor: ev.side, text: `pulled ${plural(ev.bands, 'band')} closer by Tractor` };
    case 'launched':
      // An energy weapon lands at once: its hit line says it all.
      return ev.lands > ev.turn
        ? { actor: ev.side, text: `${CARDS[ev.card].name} launched: ${ev.damage} damage, lands T${ev.lands}` }
        : null;
    case 'tackled':
      return { actor: ev.side, text: `${CARDS[ev.card].name} lands: ${tackleText(ev.card)}` };
    case 'revealed':
      return { actor: ev.side, text: `reveals ${describePlayed(ev.played)}` };
    case 'rangeHeld':
      return { actor: null, text: 'Station Keep: nobody changes range' };
    case 'rangeChanged':
      return { actor: null, text: `range ${RANGE_NAMES[ev.from]} → ${RANGE_NAMES[ev.to]}` };
    case 'sensorsJammed':
      return { actor: ev.side, text: 'sensors jammed' };
    case 'shieldsUp':
      return { actor: ev.side, text: `shields up: ${ev.shield}` };
    case 'outOfRange':
      return { actor: ev.side, text: `${CARDS[ev.card].name}: out of range at ${RANGE_NAMES[ev.range]}` };
    case 'shotDown':
      return { actor: ev.side, text: `${CARDS[ev.card].name}: shot down by point defense` };
    case 'dodged':
      return { actor: ev.side, text: `${CARDS[ev.card].name}: dodged` };
    case 'hit':
      return { actor: ev.side, text: `${CARDS[ev.card].name} hits for ${ev.damage}${ev.blocked ? ` (${ev.blocked} blocked)` : ''}` };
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

/** The log, written from the events. */
export function logLines(events: readonly GameEvent[]): LogLine[] {
  const lines: LogLine[] = [];
  for (const ev of events) {
    const line = describeEvent(ev);
    if (line) lines.push({ turn: ev.turn, ...line });
  }
  return lines;
}
