/**
 * A run (SPEC, Run, Goal and How you lose): a string of encounters flown with one build: the hull
 * class you choose (or a random one), and a deck rolled from it.
 * Hull lost in a fight stays lost, and nothing repairs it. A kill grows the streak and the haul
 * and owes a loot pick; a forced disengage grows the streak alone. Every encounter, won or run,
 * draws the next contact from a later tier (RUN.tiers in tuning.ts). Extracting banks the haul
 * as score and stashes a card for the next run; dying loses the haul.
 *
 * A Run is plain data, like Encounter: JSON.stringify saves it and JSON.parse brings it back
 * (tests/run.test.ts). Each function returns a new Run and leaves the one it was given alone.
 * No DOM here: the client keeps Banked, the part that outlasts a run, in localStorage.
 */
import { HULLS, RUN, type CardId, type HullClassId, type TierDef } from '../data/tuning';
import { buildList, newEncounter, rollBuild, rollNpc, type Build, type Combatant } from './encounter';
import { mulberry32, pick, rngFrom, shuffle, type Rng, type RngState, type SeededRng } from './rng';
import { other, type Encounter, type NpcPilot, type Side } from './types';

/** What outlasts a run: the best score banked, and the card stashed for the next run. */
export interface Banked {
  best: number;
  stash: CardId | null;
}

export const NOTHING_BANKED: Banked = { best: 0, stash: null };

/**
 * jump: between encounters, ready to fight on or extract (a new run starts here).
 * fighting: an encounter is under way; its result comes back through applyResult.
 * destroyed: your hull hit 0. The run is over, and its haul is lost.
 * extracted: the haul is banked. The run is over.
 */
export type RunStatus = 'jump' | 'fighting' | 'destroyed' | 'extracted';

export interface Run extends Banked {
  status: RunStatus;
  /** Your hull class and deck. Loot adds to the deck; it only grows. */
  build: Build;
  /** Hull now. Hits and disengage tolls take it, and nothing gives it back. */
  hp: number;
  maxHp: number;
  /** Wins this run: kills and forced disengages. */
  streak: number;
  /** What this run's kills have paid. Extracting banks it; dying loses it. */
  haul: number;
  /** Encounters started this run: the number of the one under way or just fought, 0 before the first. */
  encounter: number;
  /** A kill's loot pick, owed: different cards of the enemy's deck (lootOffer), to take one of. Null when none is owed. */
  loot: CardId[] | null;
  /** The run's random stream: its contacts, and the seed of each encounter's own stream. */
  rng: RngState;
}

/** An NPC contact: a build, its persona, and the hull it arrives with. */
export type Contact = Combatant & { pilot: NpcPilot; hull: { hp: number; maxHp: number } };

/** What one encounter did to the run, for the screen to say. */
export interface RunOutcome {
  kind:
    | 'kill' // their hull hit 0 and yours didn't: streak +1, the haul grows, a loot pick is owed
    | 'enemyRan' // they disengaged: streak +1, nothing else
    | 'youRan' // you disengaged: only your hull changed
    | 'bothRan' // both disengaged: only your hull changed
    | 'destroyed'; // your hull hit 0, theirs too or not: the run is over
  /** Hull this encounter cost you: hits and the disengage toll. */
  hullLost: number;
  /** Haul a kill added (0 otherwise). */
  paid: number;
  /** Haul your destruction lost (0 otherwise). */
  lost: number;
}

/** Copy a run with a working random stream on a copy of its state, so the run given stays as it was. */
function stream(run: Run): { rng: Rng; state: RngState } {
  const state = { ...run.rng };
  return { rng: rngFrom(state), state };
}

/** The escalation tier encounter `n` draws its contact from: the last one that starts at or before n. */
export function tierAt(n: number): TierDef {
  let tier = RUN.tiers[0];
  for (const t of RUN.tiers) if (t.from <= n) tier = t;
  return tier;
}

/** What a kill at encounter `n` adds to the haul: every encounter, won or run, raises it. */
export function haulAt(n: number): number {
  return Math.round(RUN.haul.first * RUN.haul.growth ** (n - 1));
}

/** One hull class a new run can start in: the deck it brings, the stash card included, and its run hull. */
export interface ShipChoice {
  build: Build;
  maxHp: number;
}

/**
 * The build a run from `seed` starts with, and the stream after it: the deck rolled for
 * `hullClass` (a random class if none), plus the stash card if there is one. newRun and
 * shipChoices both roll it here, so the deck offered for a class is the deck its run gets.
 */
function startBuild(banked: Banked, seed: number, hullClass?: HullClassId): ShipChoice & { rng: SeededRng } {
  const rng = mulberry32(seed);
  const build = rollBuild(rng, hullClass);
  if (RUN.stash && banked.stash) build.cards.push(banked.stash);
  return { build, maxHp: Math.round(HULLS[build.hullClass].hull * RUN.hullScale), rng };
}

/**
 * The ships a new run from `seed` can start in, one for each hull class in HULLS order: newRun
 * with the same seed and class gets that very build.
 */
export function shipChoices(banked: Banked, seed: number): ShipChoice[] {
  return (Object.keys(HULLS) as HullClassId[]).map((hc) => {
    const { build, maxHp } = startBuild(banked, seed, hc);
    return { build, maxHp };
  });
}

/**
 * A new run from `seed` at full run hull: a deck rolled for `hullClass` (a random class if none),
 * plus the stash card if there is one.
 */
export function newRun(banked: Banked, seed: number, hullClass?: HullClassId): Run {
  const { build, maxHp, rng } = startBuild(banked, seed, hullClass);
  return {
    status: 'jump',
    build,
    hp: maxHp,
    maxHp,
    streak: 0,
    haul: 0,
    encounter: 0,
    loot: null,
    best: banked.best,
    stash: banked.stash,
    rng: { ...rng.state },
  };
}

/**
 * The contact at encounter `n`: a hull class and persona from its tier, on the run's hull scale,
 * arriving partly damaged as if mid-run, so its hull bar does not tell an NPC from a player.
 */
export function rollContact(n: number, rng: Rng): Contact {
  const tier = tierAt(n);
  const npc = rollNpc(rng, { hullClass: pick(tier.hulls, rng), persona: pick(tier.personas, rng) });
  const maxHp = Math.round(HULLS[npc.build.hullClass].hull * RUN.contact.hullScale);
  const { arriveMin, arriveMax } = RUN.contact;
  const hp = Math.max(1, Math.min(maxHp, Math.round(maxHp * (arriveMin + (arriveMax - arriveMin) * rng()))));
  return { ...npc, hull: { hp, maxHp } };
}

/**
 * Fight on: the next encounter, with you on side 0 at the run's hull and its contact on side 1.
 * A loot pick still owed lapses. The encounter has its own random stream, seeded from the run's:
 * run it with rngFrom(encounter.rng), and give its result to applyResult.
 */
export function nextEncounter(run: Run): { run: Run; encounter: Encounter; contact: Contact } {
  if (run.status !== 'jump') throw new Error(`cannot start an encounter while the run is ${run.status}`);
  const { rng, state } = stream(run);
  const n = run.encounter + 1;
  const contact = rollContact(n, rng);
  const seed = Math.floor(rng() * 2 ** 32);
  const you: Combatant = {
    build: { hullClass: run.build.hullClass, cards: [...run.build.cards] },
    pilot: { kind: 'human' },
    hull: { hp: run.hp, maxHp: run.maxHp },
  };
  const encounter = newEncounter([you, contact], mulberry32(seed));
  return { run: { ...run, status: 'fighting', encounter: n, loot: null, rng: state }, encounter, contact };
}

/** How a finished encounter changes the run, for the ship on side `side`. */
export function applyResult(run: Run, e: Encounter, side: Side = 0): { run: Run; outcome: RunOutcome } {
  if (run.status !== 'fighting') throw new Error(`no encounter is under way: the run is ${run.status}`);
  const r = e.result;
  if (!r) throw new Error('the encounter has not ended');
  const hp = e.ships[side].hp;
  const outcome: RunOutcome = { kind: 'youRan', hullLost: run.hp - hp, paid: 0, lost: 0 };
  const next: Run = { ...run, hp, status: 'jump' };
  if (r.destroyed[side]) {
    outcome.kind = 'destroyed';
    outcome.lost = run.haul;
    next.status = 'destroyed';
    next.haul = 0;
  } else if (r.winner === side && r.how === 'hull') {
    outcome.kind = 'kill';
    outcome.paid = haulAt(run.encounter);
    next.streak++;
    next.haul += outcome.paid;
    const { rng, state } = stream(run);
    next.loot = lootOffer(buildList(e.ships[other(side)]), rng);
    next.rng = state;
  } else if (r.winner === side) {
    outcome.kind = 'enemyRan';
    next.streak++;
  } else if (r.how === 'bothDisengage') {
    outcome.kind = 'bothRan';
  }
  return { run: next, outcome };
}

/**
 * A kill's loot offer from the loser's deck: RUN.lootChoices of its different cards, drawn at
 * random (all of them if it has fewer), in card order.
 */
export function lootOffer(deck: readonly CardId[], rng: Rng): CardId[] {
  const different = [...new Set(deck)];
  const drawn = new Set(shuffle([...different], rng).slice(0, RUN.lootChoices));
  return different.filter((id) => drawn.has(id));
}

/** Take a card from the loot pick owed into the deck, or pass on it (null). */
export function takeLoot(run: Run, card: CardId | null): Run {
  if (!run.loot) throw new Error('no loot pick is owed');
  if (card !== null && !run.loot.includes(card)) throw new Error(`${card} is not in the loot`);
  const cards = card === null ? run.build.cards : [...run.build.cards, card];
  return { ...run, build: { ...run.build, cards }, loot: null };
}

/**
 * Extract at the jump: bank the haul (the best score is the highest haul banked) and end the run.
 * `stash` names a card of the deck to carry into every new run until the next extraction
 * replaces it; left out, the stash stays as it was. A loot pick still owed lapses.
 */
export function extract(run: Run, stash?: CardId): Run {
  if (run.status !== 'jump') throw new Error(`cannot extract while the run is ${run.status}`);
  if (stash !== undefined && !run.build.cards.includes(stash)) throw new Error(`${stash} is not in the deck`);
  return {
    ...run,
    status: 'extracted',
    best: Math.max(run.best, run.haul),
    stash: RUN.stash && stash !== undefined ? stash : run.stash,
    loot: null,
  };
}

/** The part of a run that outlasts it, to save and to start the next run from. */
export function banked(run: Run): Banked {
  return { best: run.best, stash: run.stash };
}
