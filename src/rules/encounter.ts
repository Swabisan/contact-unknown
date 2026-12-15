/**
 * The rules of one encounter: plain TypeScript, no Phaser (SPEC, architecture rule 1).
 * Each function moves the encounter one step. The driver calls them in order.
 */
import { CARDS, CARD_ORDER, HULLS, RANGE_NAMES, TUNING, type CardId, type HullClassId, type RangeIndex } from '../data/tuning';
import { pick, shuffle, type Rng, type SeededRng } from './rng';
import { describePayment, describePlayed } from './describe';
import {
  SIDES,
  other,
  type Commit,
  type Decision,
  type Encounter,
  type DisengagePayment,
  type Payment,
  type PilotKind,
  type Played,
  type Ship,
  type Side,
} from './types';

export interface Build {
  hullClass: HullClassId;
  cards: CardId[];
}

export const EMPTY_COMMIT: Commit = { cards: [], thrust: 0, brace: false };

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const clampRange = (r: number): RangeIndex => Math.max(0, Math.min(2, r)) as RangeIndex;

/** A random build: a hull class plus a deck from that class's core and weighted pool. */
export function rollBuild(rng: Rng, hullClass?: HullClassId): Build {
  const hc = hullClass ?? pick(Object.keys(HULLS) as HullClassId[], rng);
  const def = HULLS[hc];
  const cards: CardId[] = [...def.core];
  const copies = (id: CardId) => cards.filter((c) => c === id).length;
  const pool = Object.entries(def.pool) as [CardId, number][];
  while (cards.length < TUNING.deckSize) {
    const open = pool.filter(([id]) => copies(id) < TUNING.maxCopies);
    if (open.length === 0) break;
    let roll = rng() * sum(open.map(([, w]) => w));
    const chosen = open.find(([, w]) => (roll -= w) < 0) ?? open[open.length - 1];
    cards.push(chosen[0]);
  }
  return { hullClass: hc, cards };
}

export function newShip(build: Build, rng: Rng): Ship {
  const hull = HULLS[build.hullClass].hull;
  return {
    hullClass: build.hullClass,
    hp: hull,
    maxHp: hull,
    energy: 0,
    deck: shuffle([...build.cards], rng),
    hand: [],
    discard: [],
    revealMod: 0,
  };
}

/**
 * A new encounter. It keeps `rng`'s state (Encounter.rng), so pass the same `rng` to
 * runEncounter and to the AI captains, and the saved encounter knows where the stream is.
 */
export function newEncounter(builds: [Build, Build], rng: SeededRng, pilots: [PilotKind, PilotKind]): Encounter {
  const e: Encounter = {
    turn: 0,
    range: TUNING.startRange,
    phase: 'commit',
    ships: [newShip(builds[0], rng), newShip(builds[1], rng)],
    pilots,
    identified: [false, false],
    commits: [null, null],
    decisions: [null, null],
    lastReveal: null,
    log: [],
    result: null,
    rng: rng.state,
  };
  noteIdentification(e);
  return e;
}

/** Every card a ship owns, sorted. */
export function buildList(ship: Ship): CardId[] {
  return [...ship.deck, ...ship.hand, ...ship.discard].sort((a, b) => CARD_ORDER.indexOf(a) - CARD_ORDER.indexOf(b));
}

function draw(ship: Ship, rng: Rng) {
  while (ship.hand.length < TUNING.handSize) {
    if (ship.deck.length === 0) {
      if (ship.discard.length === 0) return;
      ship.deck = shuffle(ship.discard, rng);
      ship.discard = [];
    }
    ship.hand.push(ship.deck.pop()!);
  }
}

/** Step 1: both ships draw up to hand size and gain energy. */
export function startTurn(e: Encounter, rng: Rng) {
  if (e.result) throw new Error('encounter is over');
  e.turn++;
  e.phase = 'commit';
  e.commits = [null, null];
  e.decisions = [null, null];
  for (const ship of e.ships) {
    ship.energy = Math.min(TUNING.energyMax, ship.energy + TUNING.energyPerTurn);
    draw(ship, rng);
  }
}

export function commitCost(hand: CardId[], c: Commit): number {
  return (
    sum(c.cards.map((i) => CARDS[hand[i]].cost)) +
    (c.thrust !== 0 ? TUNING.thrust.cost : 0) +
    (c.brace ? TUNING.brace.cost : 0)
  );
}

/** The signature the enemy sees: real energy spent plus whatever decoys add. */
export function commitSignature(hand: CardId[], c: Commit): number {
  return commitCost(hand, c) + sum(c.cards.map((i) => CARDS[hand[i]].fakeSignature ?? 0));
}

export function validateCommit(ship: Ship, c: Commit): string | null {
  if (!Array.isArray(c.cards)) return 'cards must be a list';
  if (new Set(c.cards).size !== c.cards.length) return 'a card was picked twice';
  if (c.cards.some((i) => !Number.isInteger(i) || i < 0 || i >= ship.hand.length)) return 'no such card in hand';
  if (![-1, 0, 1].includes(c.thrust)) return 'bad thrust';
  if (commitCost(ship.hand, c) > ship.energy) return 'not enough energy';
  return null;
}

export function played(ship: Ship, c: Commit): Played {
  return { cards: c.cards.map((i) => ship.hand[i]), thrust: c.thrust, brace: c.brace };
}

function log(e: Encounter, actor: Side | null, text: string) {
  e.log.push({ turn: e.turn, actor, text });
}

/** Step 2: both commits arrive together. A bad commit counts as committing nothing. */
export function applyCommits(e: Encounter, commits: [Commit, Commit]) {
  if (e.phase !== 'commit') throw new Error(`cannot commit during ${e.phase}`);
  for (const s of SIDES) {
    const ship = e.ships[s];
    const raw = commits[s];
    const error = validateCommit(ship, raw);
    if (error) log(e, s, `commit rejected (${error}): commits nothing`);
    const c: Commit = error ? { ...EMPTY_COMMIT } : { cards: [...raw.cards], thrust: raw.thrust, brace: raw.brace };
    ship.energy -= commitCost(ship.hand, c);
    e.commits[s] = c;
  }
  e.phase = 'decide';
}

export function signatureOf(e: Encounter, s: Side): number | null {
  const c = e.commits[s];
  return c ? commitSignature(e.ships[s].hand, c) : null;
}

/** Step 3: both choose to engage or disengage at the same time. */
export function applyDecisions(e: Encounter, decisions: [Decision, Decision]) {
  if (e.phase !== 'decide') throw new Error(`cannot decide during ${e.phase}`);
  e.decisions = [decisions[0] === 'disengage' ? 'disengage' : 'engage', decisions[1] === 'disengage' ? 'disengage' : 'engage'];
  e.phase = e.decisions.includes('disengage') ? 'pay' : 'resolve';
}

export function disengageCost(e: Encounter): number {
  return TUNING.disengageCost[e.range];
}

/** Each ship that disengages pays the disengage cost in hand cards (the enemy loots them) or max HP (nobody gets it). */
export function applyPayments(e: Encounter, payments: [DisengagePayment | null, DisengagePayment | null]) {
  if (e.phase !== 'pay') throw new Error(`cannot pay during ${e.phase}`);
  const cost = disengageCost(e);
  const paid: [Payment | null, Payment | null] = [null, null];
  for (const s of SIDES) {
    if (e.decisions[s] !== 'disengage') continue;
    const ship = e.ships[s];
    const asked = payments[s]?.cards ?? [];
    const indices = [...new Set(asked)]
      .filter((i) => Number.isInteger(i) && i >= 0 && i < ship.hand.length)
      .slice(0, cost);
    const cards = indices.map((i) => ship.hand[i]);
    for (const i of [...indices].sort((a, b) => b - a)) ship.hand.splice(i, 1);
    const hpPaid = cost - cards.length;
    ship.maxHp = Math.max(0, ship.maxHp - hpPaid);
    ship.hp = Math.min(ship.hp, ship.maxHp);
    paid[s] = { cards, maxHp: hpPaid };
    log(e, s, `disengages and pays ${describePayment(paid[s]!)}`);
  }
  e.commits = [null, null]; // hand indices may be stale after paying with cards
  const leaving = SIDES.filter((s) => e.decisions[s] === 'disengage');
  const destroyed: [boolean, boolean] = [e.ships[0].maxHp <= 0, e.ships[1].maxHp <= 0];
  if (leaving.length === 1) {
    const leaver = leaving[0];
    e.result = { winner: other(leaver), how: 'disengage', destroyed, paid, loot: paid[leaver]!.cards };
  } else {
    e.result = { winner: null, how: 'bothDisengage', destroyed, paid, loot: [] };
  }
  e.phase = 'over';
}

/**
 * Both engaged: reveal, then resolve in the fixed order
 * maneuvers → sensors → shields → weapons. Weapons on both sides fire at once.
 */
export function resolveTurn(e: Encounter) {
  if (e.phase !== 'resolve') throw new Error(`cannot resolve during ${e.phase}`);
  const commits = SIDES.map((s) => e.commits[s] ?? EMPTY_COMMIT);
  const plays = SIDES.map((s) => played(e.ships[s], commits[s])) as [Played, Played];
  e.lastReveal = plays;
  const defs = plays.map((p) => p.cards.map((id) => CARDS[id]));
  for (const s of SIDES) log(e, s, `reveals ${describePlayed(plays[s])}`);

  // 1. Maneuvers
  const before = e.range;
  const moves = SIDES.map((s) => plays[s].thrust * TUNING.thrust.move + sum(defs[s].map((c) => c.move ?? 0)));
  const anchored = defs.some((d) => d.some((c) => c.anchor));
  if (anchored) {
    if (moves.some((m) => m !== 0)) log(e, null, 'Station Keep: nobody changes range');
  } else {
    e.range = clampRange(before + moves[0] + moves[1]);
  }
  if (e.range !== before) log(e, null, `range ${RANGE_NAMES[before]} → ${RANGE_NAMES[e.range]}`);
  const dodges = defs.map((d) => sum(d.map((c) => c.dodge ?? 0)));

  // 2. Sensors. Jammers act first and cancel the other side's sensors.
  const jams = defs.map((d) => sum(d.map((c) => c.jam ?? 0)));
  const locks = [0, 0];
  for (const s of SIDES) {
    const jammed = jams[other(s)] > 0;
    const scan = sum(defs[s].map((c) => c.scan ?? 0));
    const lock = sum(defs[s].map((c) => c.lock ?? 0));
    if (jammed && scan + lock > 0) log(e, s, 'sensors jammed');
    locks[s] = jammed ? 0 : lock;
    e.ships[s].revealMod = (jammed ? 0 : scan) - jams[other(s)];
  }

  // 3. Shields
  const shields = SIDES.map(
    (s) => (plays[s].brace ? TUNING.brace.shield : 0) + sum(defs[s].map((c) => c.shield ?? 0)),
  );
  const pointDefense = defs.map((d) => d.some((c) => c.pointDefense));
  for (const s of SIDES) if (shields[s] > 0) log(e, s, `shields up: ${shields[s]}`);

  // 4. Weapons, fired at the range the maneuvers left.
  const hullDamage = [0, 0];
  for (const s of SIDES) {
    const t = other(s);
    for (const c of defs[s]) {
      if (c.type !== 'weapon') continue;
      if (!c.ranges!.includes(e.range)) {
        log(e, s, `${c.name}: out of range at ${RANGE_NAMES[e.range]}`);
        continue;
      }
      if (c.missile && pointDefense[t]) {
        log(e, s, `${c.name}: shot down by point defense`);
        continue;
      }
      if (dodges[t] > 0) {
        dodges[t]--;
        log(e, s, `${c.name}: dodged`);
        continue;
      }
      const dmg = c.damage! + locks[s];
      const absorbed = Math.min(shields[t], dmg);
      shields[t] -= absorbed;
      hullDamage[t] += dmg - absorbed;
      log(e, s, `${c.name} hits for ${dmg}${absorbed ? ` (${absorbed} blocked)` : ''}`);
    }
  }
  for (const s of SIDES) e.ships[s].hp = Math.max(0, e.ships[s].hp - hullDamage[s]);

  // Played cards go to the discard pile.
  for (const s of SIDES) {
    const ship = e.ships[s];
    for (const i of [...commits[s].cards].sort((a, b) => b - a)) ship.discard.push(...ship.hand.splice(i, 1));
  }
  e.commits = [null, null]; // the hand indices are stale now; lastReveal keeps what was played

  noteIdentification(e);

  const destroyed: [boolean, boolean] = [e.ships[0].hp <= 0, e.ships[1].hp <= 0];
  if (destroyed[0] || destroyed[1]) {
    const winner = destroyed[0] && destroyed[1] ? null : destroyed[0] ? 1 : 0;
    e.result = { winner, how: 'hull', destroyed, paid: [null, null], loot: [] };
    for (const s of SIDES) if (destroyed[s]) log(e, s, 'hull breached: destroyed');
    e.phase = 'over';
  }
}

/** How deep a ship's sensors see this turn: set by range, nudged by last turn's scans and jams. */
export function revealLevel(e: Encounter, s: Side): number {
  const { byRange, min, max } = TUNING.reveal;
  return Math.max(min, Math.min(max, byRange[e.range] + e.ships[s].revealMod));
}

/** Sensors identify the enemy pilot once a ship's reveal level reaches TUNING.reveal.pilot. It stays identified. */
export function noteIdentification(e: Encounter) {
  for (const s of SIDES) if (revealLevel(e, s) >= TUNING.reveal.pilot) e.identified[s] = true;
}
