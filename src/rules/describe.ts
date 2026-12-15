/** Short text for log lines and result screens. Shared by the rules and the client. */
import { CARDS, RANGE_NAMES, type CardDef } from '../data/tuning';
import type { GameEvent, LogLine, Payment, Played, Side } from './types';

/** A card's rules text with its current stats filled in, so the text follows any change to the numbers. */
export function cardText(c: CardDef): string {
  const stat = (key: string) => Math.abs(Number((c as unknown as Record<string, unknown>)[key] ?? 0));
  return c.text.replace(/\{(s:)?(\w+)\}/g, (_, plural: string | undefined, key: string) =>
    plural ? (stat(key) === 1 ? '' : 's') : String(stat(key)),
  );
}

export function describePlayed(p: Played): string {
  const parts = p.cards.map((id) => CARDS[id].name);
  if (p.thrust === 1) parts.push('Thrust in');
  if (p.thrust === -1) parts.push('Thrust out');
  if (p.brace) parts.push('Brace');
  return parts.length ? parts.join(', ') : 'nothing';
}

export function describePayment(p: Payment): string {
  const parts: string[] = [];
  if (p.cards.length) {
    const names = p.cards.map((id) => CARDS[id].name).join(', ');
    parts.push(`${p.cards.length} card${p.cards.length > 1 ? 's' : ''} (${names})`);
  }
  if (p.maxHp) parts.push(`${p.maxHp} max HP`);
  return parts.join(' and ') || 'nothing';
}

/** The log line for an event, or null for the events the log leaves out. All log wording lives here. */
export function describeEvent(ev: GameEvent): { actor: Side | null; text: string } | null {
  switch (ev.type) {
    case 'commitRejected':
      return { actor: ev.side, text: `commit rejected (${ev.reason}): commits nothing` };
    case 'disengaged':
      return { actor: ev.side, text: `disengages and pays ${describePayment(ev.paid)}` };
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
      // Max HP worn to 0 by disengaging has no log line; the result screen says it.
      return ev.cause === 'hull' ? { actor: ev.side, text: 'hull breached: destroyed' } : null;
    case 'turnStarted':
    case 'committed':
    case 'decided':
    case 'looted':
    case 'revealLevelChanged':
    case 'identified':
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
