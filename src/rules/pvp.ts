/**
 * Live PvP: what a player brings to the queue, the server's check of it, and the JSON messages each
 * way over the WebSocket. The server runs the fight and sends each client only its own view, so the
 * full Encounter never leaves it.
 */
import { CARDS, type CardId, type HullClassId } from '../data/tuning';
import type { CommitAnswer, Step } from './driver';
import { checkGhost, type GhostError } from './ghost';
import { runHull, type EncounterEnd, type Run } from './run';
import { other, type Commit, type GameEvent, type PlayerView, type Side } from './types';

/** A player waiting for a fight: callsign, build, hull and next encounter. Nothing else about them reaches the server. */
export interface PvpEntry {
  callsign: string;
  hullClass: HullClassId;
  cards: CardId[];
  /** The encounter the player is about to start, counted from 1. */
  encounter: number;
  /** The hull their run has now. Their max is their class's run hull (runHull). */
  hp: number;
}

/** Why checkEntry refuses an entry: checkGhost's reasons, or a hull the run can't have. */
export type EntryError = GhostError | 'hull';

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Checks an entry from outside: its build passes checkGhost, and its hull is a whole number from 1 to
 * its class's run hull. Returns a copy of only those fields, or why not.
 */
export function checkEntry(raw: unknown): { entry: PvpEntry } | { error: EntryError } {
  if (!isRecord(raw)) return { error: 'notAnObject' };
  const checked = checkGhost({ callsign: raw.callsign, hullClass: raw.hullClass, cards: raw.cards, reached: raw.encounter });
  if ('error' in checked) return checked;
  const { callsign, hullClass, cards, reached } = checked.ghost;
  const hp = raw.hp;
  if (typeof hp !== 'number' || !Number.isInteger(hp) || hp < 1 || hp > runHull(hullClass)) return { error: 'hull' };
  return { entry: { callsign, hullClass, cards, encounter: reached, hp } };
}

/** What a run brings to the queue, under your callsign. */
export function entryFor(run: Run, callsign: string): PvpEntry {
  return { callsign, hullClass: run.build.hullClass, cards: [...run.build.cards], encounter: run.encounter + 1, hp: run.hp };
}

/** A live fight's end for your run, from the server's last step; only that step carries the enemy's deck, for the loot. */
export function remoteEnd(view: PlayerView, enemyDeck: readonly CardId[] | null | undefined): EncounterEnd {
  if (!view.result) throw new Error('the fight has not ended');
  return { result: view.result, hp: view.me.hp, enemyDeck: enemyDeck ? [...enemyDeck] : null };
}

/** A fight cut off by a dropped connection: a free disengage at the hull you last saw, no win and no loss. */
export function lostEnd(view: PlayerView): EncounterEnd {
  return { result: { winner: other(view.side), how: 'disengage', destroyed: [false, false], toll: [0, 0] }, hp: view.me.hp, enemyDeck: null };
}

/**
 * An answer from outside in the driver's shape, or null: a redraw, or a commit with fields of the
 * right types. validateCommit still checks it, as it does a local one.
 */
export function asAnswer(raw: unknown): CommitAnswer | null {
  if (!isRecord(raw)) return null;
  if (raw.redraw === true) return { redraw: true };
  const { cards, thrust, brace, disengage } = raw;
  if (!Array.isArray(cards) || !cards.every((i) => Number.isInteger(i))) return null;
  if (thrust !== -1 && thrust !== 0 && thrust !== 1) return null;
  if (typeof brace !== 'boolean' || typeof disengage !== 'boolean') return null;
  return { cards: [...(cards as number[])], thrust, brace, disengage } satisfies Commit;
}

/** Whether a card id from outside is one the game knows. */
export const isCard = (id: unknown): id is CardId => typeof id === 'string' && Object.hasOwn(CARDS, id);

// ── Messages ────────────────────────────────────────────────────────────

/** What a client sends the server. */
export type ToServer =
  /** The first message: join the queue. The server refuses an entry checkEntry refuses, and closes. */
  | { t: 'join'; entry: PvpEntry }
  /** The answer to prompt `seq`: a commit, or a redraw (then a second prompt comes). */
  | { t: 'answer'; seq: number; answer: CommitAnswer }
  /** The screen has played step `seq`. The server waits for both screens, up to PVP.stepMs. */
  | { t: 'ready'; seq: number }
  /** Your draft for prompt `seq`, sent on each change, which the server commits if the round timer runs out. */
  | { t: 'draft'; seq: number; draft: Commit };

/** What the server sends a client. Every message after the match carries `seq`, counted per client. */
export type ToClient =
  /** The entry is in the queue. */
  | { t: 'queued' }
  /** Nobody was matched within PVP.waitMs: fight the contact you'd have met anyway. The server closes. */
  | { t: 'noMatch' }
  /** The entry was refused (checkEntry), or the server is full. The server closes. */
  | { t: 'refused'; error: EntryError | 'full' | 'join' }
  /** Matched, flying side `side`; the steps follow. The enemy's callsign is left out: sensors name them. */
  | { t: 'matched'; side: Side }
  /**
   * A step of the fight: your view and your side's events since the last step, answered with 'ready'
   * once played. Only the step after a kill carries `enemyDeck`, for the loot.
   */
  | { t: 'step'; seq: number; step: Step; view: PlayerView; events: GameEvent[]; enemyDeck?: CardId[] }
  /** Commit now, with `ms` left on the round timer. A redraw is answered with a second prompt. */
  | { t: 'prompt'; seq: number; view: PlayerView; ms: number }
  /** The round timer ran out on prompt `seq`: your ship commits the last draft you sent, or nothing. */
  | { t: 'timeUp'; seq: number };

/** A message from the server, parsed, or null when it isn't one. The client trusts the server's content. */
export function asToClient(text: string): ToClient | null {
  try {
    const raw: unknown = JSON.parse(text);
    return isRecord(raw) && typeof raw.t === 'string' ? (raw as ToClient) : null;
  } catch {
    return null;
  }
}

/** A message from a client, parsed and checked, or null. A refused join comes back as the reason. */
export function asToServer(text: string): ToServer | { t: 'join'; error: EntryError } | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(raw)) return null;
  const seq = raw.seq;
  const isSeq = typeof seq === 'number' && Number.isInteger(seq) && seq >= 0;
  switch (raw.t) {
    case 'join': {
      const out = checkEntry(raw.entry);
      return 'entry' in out ? { t: 'join', entry: out.entry } : { t: 'join', error: out.error };
    }
    case 'answer': {
      const answer = asAnswer(raw.answer);
      return isSeq && answer ? { t: 'answer', seq: seq as number, answer } : null;
    }
    case 'ready':
      return isSeq ? { t: 'ready', seq: seq as number } : null;
    case 'draft': {
      const draft = asAnswer(raw.draft);
      return isSeq && draft && !('redraw' in draft) ? { t: 'draft', seq: seq as number, draft } : null;
    }
    default:
      return null;
  }
}
