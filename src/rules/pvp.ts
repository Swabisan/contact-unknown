/**
 * Live PvP (SPEC, Multiplayer; slice 22): what a player brings to the queue, the server's check of
 * it, and the messages the server and a client send each other over a WebSocket, as JSON.
 *
 * The server (src/server/lobby.ts, pvpFight.ts) matches any two players in its queue, builds the
 * encounter from their builds and run hulls, and runs it with this folder's own runEncounter. It
 * sends each client only its own PlayerView and the events its side may see (eventsFor), so the
 * full Encounter never leaves the server. Each client keeps its own run (src/rules/run.ts), which
 * takes the fight's end as it takes an NPC fight's.
 *
 * No network here: the rules only check and shape what is handed to them.
 */
import { CARDS, type CardId, type HullClassId } from '../data/tuning';
import type { CommitAnswer, Step } from './driver';
import { checkGhost, type GhostError } from './ghost';
import { runHull, type EncounterEnd, type Run } from './run';
import { other, type Commit, type GameEvent, type PlayerView, type Side } from './types';

/**
 * A player waiting for their next fight: their callsign, their run's build and hull, and the
 * encounter they are about to start (Run.encounter + 1). Nothing else about them reaches the server.
 */
export interface PvpEntry {
  callsign: string;
  hullClass: HullClassId;
  cards: CardId[];
  /** The encounter the player is about to start, counted from 1. */
  encounter: number;
  /** The hull their run has now. Their max is their class's run hull (runHull). */
  hp: number;
}

/** Why checkEntry refuses an entry: checkGhost's reasons, or a hull the run can't have. A code: no player reads it. */
export type EntryError = GhostError | 'hull';

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * An entry from outside, checked: the build passes checkGhost (src/rules/ghost.ts) as a run that
 * reached `encounter` (a callsign the word lists make, a known hull class with its core cards, a
 * deck no longer than such a run holds), and the hull is a whole number from 1 to the class's run
 * hull. Nothing else is trusted. Returns a copy with only those fields, or why it was refused.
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

/** What a run brings to the queue: its build and hull, the encounter it is about to start, under your callsign. */
export function entryFor(run: Run, callsign: string): PvpEntry {
  return { callsign, hullClass: run.build.hullClass, cards: [...run.build.cards], encounter: run.encounter + 1, hp: run.hp };
}

/**
 * A live fight's end, for your run (applyEnd), from the server's last step: its view's result and your
 * hull, and after a kill the enemy's deck, for the loot pick, which only that step carries.
 */
export function remoteEnd(view: PlayerView, enemyDeck: readonly CardId[] | null | undefined): EncounterEnd {
  if (!view.result) throw new Error('the fight has not ended');
  return { result: view.result, hp: view.me.hp, enemyDeck: enemyDeck ? [...enemyDeck] : null };
}

/**
 * Your connection dropped before the fight ended (the owner, 2026-12-18): for you it ends as if you
 * had disengaged, with no toll, at the hull you last saw. No win and no loss: your run counts it as
 * a disengage (applyEnd), and the enemy sees your ship disengage at its first chance (src/server/pvpFight.ts).
 */
export function lostEnd(view: PlayerView): EncounterEnd {
  return { result: { winner: other(view.side), how: 'disengage', destroyed: [false, false], toll: [0, 0] }, hp: view.me.hp, enemyDeck: null };
}

/**
 * A commit prompt's answer from outside, in the shape the driver takes: a redraw, or a commit whose
 * fields have the right types. The rules check what it holds (validateCommit), and refuse a commit
 * that breaks them as they refuse a local one. Null when it isn't an answer at all.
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
  /** The screen has played step `seq`: the server waits for both screens (at most PVP.stepMs) before it goes on. */
  | { t: 'ready'; seq: number }
  /** What you have drafted for prompt `seq` so far, sent on each change: the server commits it if the round timer runs out first. */
  | { t: 'draft'; seq: number; draft: Commit };

/** What the server sends a client. Every message after the match carries `seq`, counted per client. */
export type ToClient =
  /** The entry is in the queue. */
  | { t: 'queued' }
  /** Nobody was matched within PVP.waitMs: fight the contact you'd have met anyway. The server closes. */
  | { t: 'noMatch' }
  /** The entry was refused (checkEntry), or the server is full. The server closes. */
  | { t: 'refused'; error: EntryError | 'full' | 'join' }
  /**
   * You are matched, flying side `side`, and the fight has started: its steps follow. The enemy's
   * callsign isn't here: sensors name them, as they would anyone.
   */
  | { t: 'matched'; side: Side }
  /**
   * A step of the fight, as the driver hands it out (DriverHooks.onEvent): your view and your
   * side's events since the last step. After a kill, `enemyDeck` is the enemy's deck, for the loot
   * pick; no other step carries it. Answer with 'ready' once the screen has played it.
   */
  | { t: 'step'; seq: number; step: Step; view: PlayerView; events: GameEvent[]; enemyDeck?: CardId[] }
  /** Commit now: `ms` is what's left of the round timer (PVP.turnMs). A redraw is answered with a second prompt. */
  | { t: 'prompt'; seq: number; view: PlayerView; ms: number }
  /** The round timer ran out on prompt `seq`: your ship commits the last draft you sent, or nothing if you sent none. */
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

/**
 * A message from a client, parsed and checked, or null when it isn't one. A join whose entry
 * checkEntry refuses comes back as the reason, for the server to say before it closes.
 */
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
