/**
 * A run: a string of encounters flown with one build, its hull lost for good. A kill grows the streak
 * and the haul and owes a loot pick; extracting banks the haul, dying loses it.
 * A Run is plain data, like Encounter, and each function returns a new one.
 */
import { GHOSTS, HULLS, PERSONAS, RUN, type CardId, type HullClassId, type TierDef } from '../data/tuning';
import { buildList, newEncounter, rollBuild, rollNpc, type Build, type Combatant, type Hull } from './encounter';
import { asGhost, type GhostBuild } from './ghost';
import { mulberry32, pick, rngFrom, shuffle, type Rng, type RngState, type SeededRng } from './rng';
import { other, type Encounter, type GhostPilot, type NpcPilot, type Result, type Side } from './types';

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
  /** A real player's build the client handed over (withGhost) for a coming contact, or null. Meeting it uses it up. */
  ghost: GhostBuild | null;
}

/** An NPC contact: a build, its persona, and the hull it arrives with. */
export type NpcContact = Combatant & { pilot: NpcPilot; hull: Hull };
/** A ghost contact: a stored player's build, the captain flying it, and the hull it arrives with. */
export type GhostContact = Combatant & { pilot: GhostPilot; hull: Hull };
export type Contact = NpcContact | GhostContact;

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

/** A random stream on a copy of the run's state, so the run given stays as it was. */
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

/** What a kill at encounter `n` adds to the haul. */
export function haulAt(n: number): number {
  return Math.round(RUN.haul.first * RUN.haul.growth ** (n - 1));
}

/** The most hull a run in `hullClass` has: its class's hull on the run's scale. */
export const runHull = (hullClass: HullClassId) => Math.round(HULLS[hullClass].hull * RUN.hullScale);

/** One hull class a new run can start in: the deck it brings, the stash card included, and its run hull. */
export interface ShipChoice {
  build: Build;
  maxHp: number;
}

/**
 * The build a run from `seed` starts with, stash card included, and the stream after it. newRun and
 * shipChoices both roll it here, so the deck the ship screen offers is the deck the run gets.
 */
function startBuild(banked: Banked, seed: number, hullClass?: HullClassId): ShipChoice & { rng: SeededRng } {
  const rng = mulberry32(seed);
  const build = rollBuild(rng, hullClass);
  if (RUN.stash && banked.stash) build.cards.push(banked.stash);
  return { build, maxHp: runHull(build.hullClass), rng };
}

/** The ships a new run from `seed` can start in, one per hull class: newRun with the same seed gets that very build. */
export function shipChoices(banked: Banked, seed: number): ShipChoice[] {
  return (Object.keys(HULLS) as HullClassId[]).map((hc) => {
    const { build, maxHp } = startBuild(banked, seed, hc);
    return { build, maxHp };
  });
}

/** A new run from `seed` at full hull, in `hullClass` or a random one. */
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
    ghost: null,
  };
}

/** Hands the run a stored build for a coming contact, replacing any it held. One checkGhost refuses is dropped. */
export function withGhost(run: Run, ghost: GhostBuild | null): Run {
  return { ...run, ghost: ghost && asGhost(ghost) };
}

/** The hull a contact of `hullClass` arrives with: on the run's scale, partly damaged as if mid-run. */
function arriving(hullClass: HullClassId, rng: Rng): Hull {
  const maxHp = Math.round(HULLS[hullClass].hull * RUN.contact.hullScale);
  const { arriveMin, arriveMax } = RUN.contact;
  const hp = Math.max(1, Math.min(maxHp, Math.round(maxHp * (arriveMin + (arriveMax - arriveMin) * rng()))));
  return { hp, maxHp };
}

/** The contact at encounter `n`, from its tier, arriving damaged as if mid-run so its hull bar looks like a player's. */
export function rollContact(n: number, rng: Rng): NpcContact {
  const tier = tierAt(n);
  const npc = rollNpc(rng, { hullClass: pick(tier.hulls, rng), persona: pick(tier.personas, rng) });
  return { ...npc, hull: arriving(npc.build.hullClass, rng) };
}

/** A ghost as the contact at encounter `n`: its captain and hull drawn as an NPC's are, so nothing tells them apart. */
export function ghostContact(n: number, ghost: GhostBuild, rng: Rng): GhostContact {
  const persona = pick(tierAt(n).personas, rng);
  return {
    build: { hullClass: ghost.hullClass, cards: [...ghost.cards] },
    pilot: { kind: 'ghost', callsign: ghost.callsign, captain: PERSONAS[persona].captain },
    hull: arriving(ghost.hullClass, rng),
  };
}

/**
 * The next encounter: you on side 0 at the run's hull, against the run's ghost or an NPC. The ghost
 * comes from GHOSTS.from with chance GHOSTS.share, or for sure with `meetGhost`. A loot pick still owed
 * lapses. Run it with rngFrom(encounter.rng) and hand its result to applyResult.
 */
export function nextEncounter(run: Run, { meetGhost = false } = {}): { run: Run; encounter: Encounter; contact: Contact } {
  if (run.status !== 'jump') throw new Error(`cannot start an encounter while the run is ${run.status}`);
  const { rng, state } = stream(run);
  const n = run.encounter + 1;
  // Roll only when a ghost could come, so a run without one draws the same stream.
  const ghost = run.ghost && (meetGhost || (n >= GHOSTS.from && rng() < GHOSTS.share)) ? run.ghost : null;
  const contact: Contact = ghost ? ghostContact(n, ghost, rng) : rollContact(n, rng);
  const seed = Math.floor(rng() * 2 ** 32);
  const you: Combatant = {
    build: { hullClass: run.build.hullClass, cards: [...run.build.cards] },
    pilot: { kind: 'human' },
    hull: { hp: run.hp, maxHp: run.maxHp },
  };
  const encounter = newEncounter([you, contact], mulberry32(seed));
  const next: Run = { ...run, status: 'fighting', encounter: n, loot: null, rng: state, ghost: ghost ? null : run.ghost };
  return { run: next, encounter, contact };
}

/**
 * The next encounter against another player, which the server runs: no contact is rolled, and the
 * stream and ghost wait for the next one. The end comes back through applyEnd.
 */
export function startLive(run: Run): Run {
  if (run.status !== 'jump') throw new Error(`cannot start an encounter while the run is ${run.status}`);
  return { ...run, status: 'fighting', encounter: run.encounter + 1, loot: null };
}

/**
 * What a finished encounter tells one side's run: how it ended, its hull left, and the enemy's deck
 * after a kill, for the loot. A live fight builds it from the view and the server's last message.
 */
export interface EncounterEnd {
  result: Result;
  hp: number;
  enemyDeck: CardId[] | null;
}

/** Whether `side` destroyed the enemy and lives: the ending that pays haul and owes a loot pick. */
export const isKill = (r: Result, side: Side) => r.winner === side && r.how === 'hull' && !r.destroyed[side];

/** What a finished encounter tells the run of the ship on side `side`. */
export function encounterEnd(e: Encounter, side: Side): EncounterEnd {
  if (!e.result) throw new Error('the encounter has not ended');
  return { result: e.result, hp: e.ships[side].hp, enemyDeck: isKill(e.result, side) ? buildList(e.ships[other(side)]) : null };
}

/** How a finished encounter changes the run, for the ship on side `side`. */
export function applyResult(run: Run, e: Encounter, side: Side = 0): { run: Run; outcome: RunOutcome } {
  return applyEnd(run, encounterEnd(e, side), side);
}

/** How a finished encounter changes the run, from what it told the ship on side `side` (encounterEnd). */
export function applyEnd(run: Run, end: EncounterEnd, side: Side): { run: Run; outcome: RunOutcome } {
  if (run.status !== 'fighting') throw new Error(`no encounter is under way: the run is ${run.status}`);
  const r = end.result;
  const hp = end.hp;
  const outcome: RunOutcome = { kind: 'youRan', hullLost: run.hp - hp, paid: 0, lost: 0 };
  const next: Run = { ...run, hp, status: 'jump' };
  if (r.destroyed[side]) {
    outcome.kind = 'destroyed';
    outcome.lost = run.haul;
    next.status = 'destroyed';
    next.haul = 0;
  } else if (isKill(r, side)) {
    if (!end.enemyDeck) throw new Error('a kill needs the enemy’s deck for the loot pick');
    outcome.kind = 'kill';
    outcome.paid = haulAt(run.encounter);
    next.streak++;
    next.haul += outcome.paid;
    const { rng, state } = stream(run);
    next.loot = lootOffer(end.enemyDeck, rng);
    next.rng = state;
  } else if (r.winner === side) {
    outcome.kind = 'enemyRan';
    next.streak++;
  } else if (r.how === 'bothDisengage') {
    outcome.kind = 'bothRan';
  }
  return { run: next, outcome };
}

/** A kill's loot offer: RUN.lootChoices different cards of the loser's deck, at random, in card order. */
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
 * Banks the haul and ends the run. `stash` names a deck card to carry into every new run until the
 * next extraction; left out, the stash stays as it was.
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
