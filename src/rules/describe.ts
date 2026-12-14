/** Short text for log lines and result screens. Shared by the rules and the client. */
import { CARDS } from '../data/tuning';
import type { Payment, Played } from './types';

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
