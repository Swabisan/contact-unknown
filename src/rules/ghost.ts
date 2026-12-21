/**
 * Ghosts: real players' builds from earlier runs, which later runs meet flown by the AI. The server
 * and the client both pass every build through checkGhost, so neither trusts the other, and every
 * callsign passes checkCallsign before it reaches a screen.
 */
import { TEXT } from '../data/text';
import { CARDS, GHOSTS, HULLS, RUN, TUNING, type CardId, type HullClassId } from '../data/tuning';
import { checkCallsign } from './callsign';
import { pick, type Rng } from './rng';
import { fill } from './words';

/** A run's build as the ghost server keeps it: nothing else about the player. */
export interface GhostBuild {
  /** The player's callsign: typed, or rolled from TEXT.callsign's lists; checkCallsign passes it. */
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

/** Whether `s` is a callsign checkCallsign passes as it is, its spaces already tidy. */
export function isCallsign(s: unknown): s is string {
  const out = checkCallsign(s);
  return 'callsign' in out && out.callsign === s;
}

/** A random callsign from the word lists, other than `not` while the lists make another. */
export function rollCallsign(rng: Rng, not?: string): string {
  const { format, first, second } = TEXT.callsign;
  const roll = () => fill(format, { first: pick(first, rng), second: pick(second, rng) });
  let s = roll();
  for (let i = 0; i < 20 && s === not; i++) s = roll();
  return s;
}

/** The most cards a run that reached encounter `reached` can hold: its first deck, a stash card, one loot card an encounter. */
function deckMax(hull: HullClassId, reached: number): number {
  const first = Math.max(TUNING.deckSize, HULLS[hull].core.length);
  return Math.min(GHOSTS.server.maxCards, first + (RUN.stash ? 1 : 0) + reached);
}

/**
 * Checks a build from outside against the rules: a callsign checkCallsign passes, known hull class and
 * cards, its core cards all in, and a deck its run could hold. Returns a copy of only those fields, its
 * callsign's spaces tidied, or why not.
 */
export function checkGhost(raw: unknown): { ghost: GhostBuild } | { error: GhostError } {
  if (!isRecord(raw)) return { error: 'notAnObject' };
  const { hullClass, cards, reached } = raw;
  const checked = checkCallsign(raw.callsign);
  if ('error' in checked) return { error: 'callsign' };
  const { callsign } = checked;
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
