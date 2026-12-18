/**
 * Ghosts (SPEC, Multiplayer; slice 14): a real player's build from an earlier run, stored under the
 * player's callsign, which later runs meet as a contact flown by the AI (nextEncounter in run.ts).
 *
 * The ghost server (src/server/) stores builds and hands them out; the client fetches them ahead of
 * time. Both run every build through checkGhost, so neither trusts the other: a build must fit the
 * rules in tuning.ts, and its callsign must be one the word lists in text.ts make, so no free text
 * ever reaches a screen. No network here: the rules only check and use what they are handed.
 */
import { TEXT } from '../data/text';
import { CARDS, GHOSTS, HULLS, RUN, TUNING, type CardId, type HullClassId } from '../data/tuning';
import { pick, type Rng } from './rng';
import { fill } from './words';

/** A run's build as the ghost server keeps it: nothing else about the player. */
export interface GhostBuild {
  /** The player's callsign: a word from each of TEXT.callsign's lists. */
  callsign: string;
  hullClass: HullClassId;
  /** The deck the run ended with, its loot and stash card included. */
  cards: CardId[];
  /** The encounter number the run reached. */
  reached: number;
}

/** Why checkGhost refuses a build. A code, not a sentence: no player reads it. */
export type GhostError = 'notAnObject' | 'callsign' | 'hullClass' | 'cards' | 'unknownCard' | 'core' | 'deckSize' | 'reached';

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Every callsign the word lists make. */
export function callsigns(): string[] {
  const { format, first, second } = TEXT.callsign;
  return first.flatMap((a) => second.map((b) => fill(format, { first: a, second: b })));
}

/** Whether `s` is a callsign the word lists make. */
export const isCallsign = (s: unknown): s is string => typeof s === 'string' && callsigns().includes(s);

/** A random callsign from the word lists, other than `not` while the lists make another. */
export function rollCallsign(rng: Rng, not?: string): string {
  const { format, first, second } = TEXT.callsign;
  const roll = () => fill(format, { first: pick(first, rng), second: pick(second, rng) });
  let s = roll();
  for (let i = 0; i < 20 && s === not; i++) s = roll();
  return s;
}

/**
 * The most cards a run of `hull` that reached encounter `reached` can hold: its first deck
 * (rollBuild), a stash card, and a loot card for each kill, at most one an encounter.
 */
function deckMax(hull: HullClassId, reached: number): number {
  const first = Math.max(TUNING.deckSize, HULLS[hull].core.length);
  return Math.min(GHOSTS.server.maxCards, first + (RUN.stash ? 1 : 0) + reached);
}

/**
 * A build from outside (a request to the server, the server's answer, its data file), checked
 * against the rules: a known hull class whose core cards are all in the deck, known cards, a deck
 * no longer than a run reaching `reached` could hold, a whole encounter number, and a callsign the
 * word lists make. Returns a copy with only those four fields, or why it was refused.
 */
export function checkGhost(raw: unknown): { ghost: GhostBuild } | { error: GhostError } {
  if (!isRecord(raw)) return { error: 'notAnObject' };
  const { callsign, hullClass, cards, reached } = raw;
  if (!isCallsign(callsign)) return { error: 'callsign' };
  if (typeof hullClass !== 'string' || !Object.hasOwn(HULLS, hullClass)) return { error: 'hullClass' };
  if (typeof reached !== 'number' || !Number.isInteger(reached) || reached < 1 || reached > GHOSTS.server.maxReached) return { error: 'reached' };
  if (!Array.isArray(cards)) return { error: 'cards' };
  if (!cards.every((id) => typeof id === 'string' && Object.hasOwn(CARDS, id))) return { error: 'unknownCard' };
  const deck = cards as CardId[];
  const hull = HULLS[hullClass as HullClassId];
  const count = (list: readonly CardId[], id: CardId) => list.filter((c) => c === id).length;
  if (!hull.core.every((id) => count(deck, id) >= count(hull.core, id))) return { error: 'core' };
  if (deck.length > deckMax(hullClass as HullClassId, reached)) return { error: 'deckSize' };
  return { ghost: { callsign, hullClass: hullClass as HullClassId, cards: [...deck], reached } };
}

/** The build if checkGhost passes it, else null. */
export function asGhost(raw: unknown): GhostBuild | null {
  const out = checkGhost(raw);
  return 'ghost' in out ? out.ghost : null;
}
