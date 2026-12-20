/** The rules of one encounter. Each function moves it one step; the driver calls them in order. */
import {
  CARDS,
  CARD_ORDER,
  HULLS,
  PERSONAS,
  TUNING,
  type CardDef,
  type CardId,
  type HullClassId,
  type PersonaId,
  type RangeIndex,
  type WeaponKind,
} from '../data/tuning';
import { clampRange } from './bands';
import { firesAt, flightOf, launchDamage, lockOf } from './cards';
import { sum } from './math';
import { pick, shuffle, type Rng, type SeededRng } from './rng';
import {
  SIDES,
  other,
  seenPilot,
  type Commit,
  type CommitError,
  type DisengageBlock,
  type DodgeBy,
  type Encounter,
  type EventBody,
  type Landing,
  type NpcPilot,
  type Pilot,
  type Played,
  type Result,
  type Ship,
  type Shot,
  type Side,
  type TackleEffect,
} from './types';

export interface Build {
  hullClass: HullClassId;
  cards: CardId[];
}

/** A ship's hull at the start of an encounter: what it has left, and the most it can hold. */
export interface Hull {
  hp: number;
  maxHp: number;
}

/** One side of an encounter: the ship's build, who flies it, and its hull when not full (a run carries hull over). */
export interface Combatant {
  build: Build;
  pilot: Pilot;
  hull?: Hull;
}

export const EMPTY_COMMIT: Commit = { cards: [], thrust: 0, brace: false, disengage: false };
export const NO_TACKLE: TackleEffect = { web: 0, tractor: 0, scramble: false };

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

/** An NPC: a build of `hullClass` flown by `persona`, each picked at random when not given. */
export function rollNpc(rng: Rng, choice: { hullClass?: HullClassId; persona?: PersonaId } = {}): Combatant & { pilot: NpcPilot } {
  const build = rollBuild(rng, choice.hullClass);
  const persona = choice.persona ?? pick(Object.keys(PERSONAS) as PersonaId[], rng);
  return { build, pilot: { kind: 'npc', persona } };
}

/** A ship at the start of an encounter: its hull class's full hull, unless `hull` says otherwise. */
export function newShip(build: Build, rng: Rng, hull?: Hull): Ship {
  const full = HULLS[build.hullClass].hull;
  const { hp, maxHp } = hull ?? { hp: full, maxHp: full };
  return {
    hullClass: build.hullClass,
    hp,
    maxHp,
    startHp: hp,
    energy: 0,
    deck: shuffle([...build.cards], rng),
    hand: [],
    handIds: [],
    drawn: 0,
    discard: [],
    revealMod: 0,
    tackle: { ...NO_TACKLE },
  };
}

/**
 * A new encounter. It stores `rng`'s state, so pass the same `rng` to runEncounter and the AI
 * captains, and a saved encounter resumes the stream where it was.
 */
export function newEncounter(sides: [Combatant, Combatant], rng: SeededRng): Encounter {
  const e: Encounter = {
    turn: 0,
    range: TUNING.startRange,
    phase: 'commit',
    ships: [newShip(sides[0].build, rng, sides[0].hull), newShip(sides[1].build, rng, sides[1].hull)],
    pilots: [{ ...sides[0].pilot }, { ...sides[1].pilot }],
    identified: [false, false],
    commits: [null, null],
    redrawUsed: [false, false],
    shots: [],
    lastReveal: null,
    events: [],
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
    ship.handIds.push(ship.drawn++);
  }
}

/** Step 1: both ships draw up to hand size and gain energy. */
export function startTurn(e: Encounter, rng: Rng) {
  if (e.result) throw new Error('encounter is over');
  e.turn++;
  e.phase = 'commit';
  e.commits = [null, null];
  e.redrawUsed = [false, false];
  for (const ship of e.ships) {
    ship.energy = Math.min(TUNING.energyMax, ship.energy + TUNING.energyPerTurn);
    draw(ship, rng);
  }
  emit(e, { type: 'turnStarted' });
}

/** Why ship `s` cannot redraw now, or null if it can. */
export function redrawBlock(e: Encounter, s: Side): string | null {
  if (e.phase !== 'commit') return 'only while committing';
  if (e.redrawUsed[s]) return 'already used this turn';
  if (e.ships[s].energy < TUNING.redraw.cost) return 'not enough energy';
  return null;
}

/**
 * Pays for and draws a whole new hand, then discards the old one, so the old cards can't come
 * straight back. Once a turn, before the ship commits. Returns whether it happened.
 */
export function redraw(e: Encounter, s: Side, rng: Rng): boolean {
  if (redrawBlock(e, s)) return false;
  const ship = e.ships[s];
  ship.energy -= TUNING.redraw.cost;
  const old = ship.hand;
  ship.hand = [];
  ship.handIds = [];
  draw(ship, rng);
  ship.discard.push(...old);
  e.redrawUsed[s] = true;
  emit(e, { type: 'redraw', side: s, drawn: ship.hand.length });
  return true;
}

/** Any Tackle holds the ship: a Web, a Tractor or a Scrambler that landed last resolution. */
export function isHeld(t: TackleEffect): boolean {
  return t.web > 0 || t.tractor > 0 || t.scramble;
}

/** Whether these cards include a Jammer, which breaks the Tackle on the ship that plays it. */
const freesShip = (cards: readonly (CardDef | undefined)[]) => cards.some((c) => (c?.jam ?? 0) > 0);

/** The commit plays a Jammer, which breaks the Tackle on its ship for the turn. */
export function breaksTackle(hand: readonly CardId[], c: Commit): boolean {
  return freesShip(c.cards.map((i) => CARDS[hand[i]]));
}

/** Energy a commit spends. A Web makes Thrust dearer unless the commit breaks it; a disengage costs hull, not energy. */
export function commitCost(hand: readonly CardId[], c: Commit, tackle: TackleEffect = NO_TACKLE): number {
  if (c.disengage) return 0;
  const web = breaksTackle(hand, c) ? 0 : tackle.web;
  return (
    sum(c.cards.map((i) => CARDS[hand[i]].cost)) +
    (c.thrust !== 0 ? TUNING.thrust.cost + web : 0) +
    (c.brace ? TUNING.brace.cost : 0)
  );
}

/** Hull it costs to disengage at the current range. */
export function disengageToll(e: Encounter): number {
  return TUNING.disengage.toll[e.range];
}

/** What stops ship `s` from disengaging now, or null. A disengage drops the Jammer that would break a Scrambler. */
export function disengageBlock(e: Encounter, s: Side): DisengageBlock | null {
  if (e.range > TUNING.disengage.closest) return 'range';
  if (e.ships[s].tackle.scramble) return 'scrambled';
  if (e.ships[s].hp <= disengageToll(e)) return 'hull';
  return null;
}

const BLOCK_REASONS: Record<DisengageBlock, CommitError> = {
  range: 'tooClose',
  scrambled: 'scrambledRun',
  hull: 'noHull',
};

/** What a commit is checked against: the ship as its own view shows it. */
export interface CommitShip {
  hand: readonly CardId[];
  energy: number;
  tackle: TackleEffect;
}

/** Why this commit is refused, or null. `block` is what stops the ship disengaging (disengageBlock). */
export function validateCommit(ship: CommitShip, c: Commit, block: DisengageBlock | null): CommitError | null {
  if (!Array.isArray(c.cards)) return 'notAList';
  if (new Set(c.cards).size !== c.cards.length) return 'pickedTwice';
  if (c.cards.some((i) => !Number.isInteger(i) || i < 0 || i >= ship.hand.length)) return 'notInHand';
  if (![-1, 0, 1].includes(c.thrust)) return 'badThrust';
  if (c.disengage) return block ? BLOCK_REASONS[block] : null;
  const moving = c.thrust !== 0 || c.cards.some((i) => CARDS[ship.hand[i]].type === 'maneuver');
  if (ship.tackle.scramble && moving && !breaksTackle(ship.hand, c)) return 'scrambledMove';
  if (commitCost(ship.hand, c, ship.tackle) > ship.energy) return 'energy';
  return null;
}

/**
 * Kinetic shots a ship dodges by moving: its Thrust and maneuvers must take it somewhere from `from`,
 * the range the turn started at, and no Tackle may hold it unless it plays a Jammer. A Tractor pull is
 * not a move. shieldPhase also asks that the range really changed; this alone assumes the enemy holds still.
 */
export function dodgesByMove(thrust: number, cards: readonly CardDef[], from: RangeIndex, tackle: TackleEffect): number {
  if (isHeld(tackle) && !freesShip(cards)) return 0;
  return clampRange(from + ownMove(thrust, cards)) !== from ? TUNING.moveDodge : 0;
}

/** Bands a commit moves its own ship, positive toward the enemy. */
export const ownMove = (thrust: number, cards: readonly CardDef[]) => thrust * TUNING.thrust.move + sum(cards.map((c) => c.move ?? 0));

/** What one side brings to the maneuvers: its Thrust, its cards, and the Tackle on its ship as the turn starts. */
interface Mover {
  thrust: number;
  cards: readonly CardDef[];
  tackle: TackleEffect;
}

/**
 * Where the maneuvers take the range from `from`: both moves and the Tractor pulls add up, unless
 * a Station Keep holds it (`held` if that stopped anything). A ship playing a Jammer can't be pulled.
 */
function maneuver(from: RangeIndex, movers: readonly Mover[]): { to: RangeIndex; held: boolean; pulls: number[] } {
  const moves = movers.map((m) => ownMove(m.thrust, m.cards));
  const pulls = movers.map((m) => (freesShip(m.cards) ? 0 : m.tackle.tractor));
  if (movers.some((m) => m.cards.some((c) => c.anchor))) {
    return { to: from, held: [...moves, ...pulls].some((b) => b !== 0), pulls: movers.map(() => 0) };
  }
  return { to: clampRange(from + sum(moves) + sum(pulls)), held: false, pulls };
}

export function played(ship: Ship, c: Commit): Played {
  return { cards: c.cards.map((i) => ship.hand[i]), thrust: c.thrust, brace: c.brace, disengage: c.disengage };
}

/** Records a gameplay moment for the log, the sounds and the animations. */
function emit(e: Encounter, body: EventBody) {
  e.events.push({ ...body, turn: e.turn });
}

/** Step 2: both commits arrive face-down. A refused commit counts as nothing; a disengage drops the rest of its commit. */
export function applyCommits(e: Encounter, commits: [Commit, Commit]) {
  if (e.phase !== 'commit') throw new Error(`cannot commit during ${e.phase}`);
  for (const s of SIDES) {
    const ship = e.ships[s];
    const raw = commits[s];
    const error = validateCommit(ship, raw, disengageBlock(e, s));
    if (error) emit(e, { type: 'commitRejected', side: s, reason: error });
    const c: Commit = error
      ? { ...EMPTY_COMMIT }
      : raw.disengage
        ? { ...EMPTY_COMMIT, disengage: true }
        : { cards: [...raw.cards], thrust: raw.thrust, brace: raw.brace, disengage: false };
    ship.energy -= commitCost(ship.hand, c, ship.tackle);
    e.commits[s] = c;
    emit(e, { type: 'committed', side: s });
  }
  e.phase = 'resolve';
}

/** Both ships' revealed commits, with the cards looked up. */
interface Plays {
  played: [Played, Played];
  defs: [CardDef[], CardDef[]];
}

/** What each ship's shields do to the shots landing on it this turn. */
interface Guard {
  shield: number;
  intercept: number; // missiles Point Defense destroys
  dodge: number; // kinetic shots Evasive Roll dodges
  moveDodge: number; // kinetic shots its own move dodges, after Evasive Roll's (dodgesByMove)
  pinned: number; // kinetic shots its own move would have dodged, had Tackle not held it
}

/** A shot that landed this turn, and what it did. */
export type Landed = Landing & { shot: Shot };

/**
 * Step 3: reveal both commits and resolve them in a fixed order. Each step reads only what the
 * steps before it settled, and ties go to the older shot, so the same table always resolves the same:
 *
 * 0. Disengage. The ship pays its toll and leaves; nothing else resolves, and shots in flight are lost.
 * 1. Maneuvers. A Jammer breaks the Tackle on its own ship. A Station Keep holds the range; otherwise
 *    both ships' moves and the Tractor pulls add up and move it once, stopping at Long and Close.
 * 2. Sensors. A Jammer cancels the other ship's Active Scan and Target Lock. Target Locks add to this
 *    turn's weapons; scans and jams set next turn's reveal levels.
 * 3. Shields. Brace and shield cards add up; Point Defense and Evasive Roll count the shots they stop;
 *    a ship whose move changed the range dodges kinetic shots, unless Tackle holds it (dodgesByMove).
 * 4. Weapons. Every weapon and Tackle card fires at the new band, both ships at once. Tackle holds
 *    next turn; a shot carries its damage plus Target Locks and lands after its flight. Then every shot
 *    due lands, new ones included: Point Defense downs the hardest missiles, Evasive Roll then a move
 *    dodge the hardest kinetic shots, shields soak the rest oldest first, and the hull takes what's left.
 * 5. Hull. Both ships take their damage at once. A ship at 0 is destroyed; both at 0, nobody wins.
 *
 * Returns each shot that landed and what it did, in order. forecast.ts runs this same function.
 */
export function resolveTurn(e: Encounter): Landed[] {
  if (e.phase !== 'resolve') throw new Error(`cannot resolve during ${e.phase}`);
  const commits = SIDES.map((s) => e.commits[s] ?? EMPTY_COMMIT);
  const p: Plays = {
    played: [played(e.ships[0], commits[0]), played(e.ships[1], commits[1])],
    defs: [commits[0].cards.map((i) => CARDS[e.ships[0].hand[i]]), commits[1].cards.map((i) => CARDS[e.ships[1].hand[i]])],
  };
  e.lastReveal = p.played;
  const levelsBefore = SIDES.map((s) => revealLevel(e, s));
  for (const s of SIDES) emit(e, { type: 'revealed', side: s, played: { ...p.played[s], cards: [...p.played[s].cards] } });

  if (disengagePhase(e, p)) {
    discardPlayed(e, commits);
    return [];
  }
  const from = e.range; // where the turn started: a move dodges only if it points somewhere from here
  maneuverPhase(e, p);
  const locks = sensorPhase(e, p);
  const guards = shieldPhase(e, p, from);
  const landed = weaponPhase(e, p, locks, guards);
  for (const s of SIDES) {
    const hull = sum(landed.filter((l) => l.shot.from !== s).map((l) => l.hull));
    e.ships[s].hp = Math.max(0, e.ships[s].hp - hull);
  }

  discardPlayed(e, commits);
  for (const s of SIDES) {
    const to = revealLevel(e, s);
    if (to !== levelsBefore[s]) emit(e, { type: 'revealLevelChanged', side: s, from: levelsBefore[s], to });
  }
  noteIdentification(e);

  const destroyed: [boolean, boolean] = [e.ships[0].hp <= 0, e.ships[1].hp <= 0];
  if (destroyed[0] || destroyed[1]) {
    const winner = destroyed[0] && destroyed[1] ? null : destroyed[0] ? 1 : 0;
    for (const s of SIDES) if (destroyed[s]) emit(e, { type: 'destroyed', side: s });
    endEncounter(e, { winner, how: 'hull', destroyed, toll: [0, 0] });
  }
  return landed;
}

/** 0. Disengage. Returns whether anyone left. */
function disengagePhase(e: Encounter, p: Plays): boolean {
  const leaving = SIDES.filter((s) => p.played[s].disengage);
  if (!leaving.length) return false;
  const toll: [number, number] = [0, 0];
  for (const s of leaving) {
    toll[s] = disengageToll(e);
    e.ships[s].hp -= toll[s];
    const escaped = e.shots.filter((shot) => shot.from !== s).length;
    emit(e, { type: 'disengaged', side: s, toll: toll[s], escaped });
  }
  e.shots = [];
  const winner = leaving.length === 1 ? other(leaving[0]) : null;
  endEncounter(e, { winner, how: winner === null ? 'bothDisengage' : 'disengage', destroyed: [false, false], toll });
  return true;
}

/** 1. Maneuvers: Jammers break Tackle, then the range moves. */
function maneuverPhase(e: Encounter, p: Plays) {
  for (const s of SIDES) {
    if (isHeld(e.ships[s].tackle) && freesShip(p.defs[s])) {
      e.ships[s].tackle = { ...NO_TACKLE };
      emit(e, { type: 'tackleBroken', side: s });
    }
  }
  const before = e.range;
  const { to, held, pulls } = maneuver(before, SIDES.map((s) => ({ thrust: p.played[s].thrust, cards: p.defs[s], tackle: e.ships[s].tackle })));
  if (held) emit(e, { type: 'rangeHeld' });
  for (const s of SIDES) if (pulls[s] > 0) emit(e, { type: 'pulled', side: s, bands: pulls[s] });
  e.range = to;
  if (to !== before) emit(e, { type: 'rangeChanged', from: before, to });
}

/** 2. Sensors. Returns each side's Target Lock bonus. */
function sensorPhase(e: Encounter, p: Plays): number[] {
  const jams = p.defs.map((d) => sum(d.map((c) => c.jam ?? 0)));
  const locks = [0, 0];
  for (const s of SIDES) {
    const jammed = jams[other(s)] > 0;
    const scan = sum(p.defs[s].map((c) => c.scan ?? 0));
    const lock = lockOf(p.played[s].cards);
    if (jammed && scan + lock > 0) emit(e, { type: 'sensorsJammed', side: s });
    locks[s] = jammed ? 0 : lock;
    e.ships[s].revealMod = (jammed ? 0 : scan) - jams[other(s)];
  }
  return locks;
}

/** 3. Shields, Point Defense and dodges. Any Tackle still on a ship holds it: maneuverPhase cleared what Jammers broke. */
function shieldPhase(e: Encounter, p: Plays, from: RangeIndex): Guard[] {
  return SIDES.map((s) => {
    const d = p.defs[s];
    // A move the enemy's cancels, or a Station Keep holds, dodges nothing.
    const moveDodge = e.range === from ? 0 : dodgesByMove(p.played[s].thrust, d, from, e.ships[s].tackle);
    // The shots Tackle pins: what the move would have dodged with no Tackle on the ship and no pull.
    const movers = SIDES.map((m) => ({ thrust: p.played[m].thrust, cards: p.defs[m], tackle: m === s ? NO_TACKLE : e.ships[m].tackle }));
    const free = maneuver(from, movers).to === from ? 0 : dodgesByMove(p.played[s].thrust, d, from, NO_TACKLE);
    const g: Guard = {
      shield: (p.played[s].brace ? TUNING.brace.shield : 0) + sum(d.map((c) => c.shield ?? 0)),
      intercept: sum(d.map((c) => c.intercept ?? 0)),
      dodge: sum(d.map((c) => c.dodge ?? 0)),
      moveDodge,
      pinned: free - moveDodge,
    };
    if (g.shield > 0) emit(e, { type: 'shieldsUp', side: s, shield: g.shield });
    return g;
  });
}

/** 4. Weapons fire, then every shot due lands, oldest first. Returns what each did. */
function weaponPhase(e: Encounter, p: Plays, locks: number[], guards: Guard[]): Landed[] {
  const tackle: TackleEffect[] = [{ ...NO_TACKLE }, { ...NO_TACKLE }];
  for (const s of SIDES) {
    const t = other(s);
    for (const card of p.played[s].cards) {
      const c = CARDS[card];
      if (c.type !== 'weapon' && c.type !== 'tackle') continue;
      if (!firesAt(c, e.range)) {
        emit(e, { type: 'outOfRange', side: s, card, range: e.range });
      } else if (c.type === 'tackle') {
        tackle[t].web += c.web ?? 0;
        tackle[t].tractor += c.tractor ?? 0;
        tackle[t].scramble ||= !!c.scramble;
        emit(e, { type: 'tackled', side: s, target: t, card });
      } else {
        const shot = { from: s, card, damage: launchDamage(c, e.range, locks[s]), launched: e.turn, lands: e.turn + flightOf(c, e.range) };
        e.shots.push(shot);
        emit(e, { type: 'launched', side: s, target: t, card, damage: shot.damage, lands: shot.lands });
      }
    }
  }
  for (const s of SIDES) e.ships[s].tackle = tackle[s];

  const landing = e.shots.filter((shot) => shot.lands <= e.turn);
  e.shots = e.shots.filter((shot) => shot.lands > e.turn);
  // Point Defense downs the hardest missiles; Evasive Roll, then a move, dodges the hardest kinetic shots.
  const stopped = new Map<Shot, 'shotDown' | DodgeBy>();
  const pinned = new Set<Shot>();
  for (const t of SIDES) {
    const g = guards[t];
    const on = (kind: WeaponKind) =>
      landing.filter((shot) => shot.from !== t && CARDS[shot.card].kind === kind).sort((a, b) => b.damage - a.damage);
    for (const shot of on('missile').slice(0, g.intercept)) stopped.set(shot, 'shotDown');
    const kinetic = on('kinetic');
    kinetic.slice(0, g.dodge + g.moveDodge).forEach((shot, i) => stopped.set(shot, i < g.dodge ? 'card' : 'move'));
    for (const shot of kinetic.slice(g.dodge, g.dodge + g.pinned)) pinned.add(shot);
  }
  return landing.map((shot) => {
    const s = shot.from;
    const t = other(s);
    const g = guards[t];
    const stop = stopped.get(shot) ?? null;
    if (stop === 'shotDown') {
      emit(e, { type: 'shotDown', side: s, target: t, card: shot.card });
    } else if (stop) {
      emit(e, { type: 'dodged', side: s, target: t, card: shot.card, by: stop });
    } else {
      const blocked = Math.min(g.shield, shot.damage);
      g.shield -= blocked;
      emit(e, { type: 'hit', side: s, target: t, card: shot.card, damage: shot.damage, blocked, pinned: pinned.has(shot) });
      return { shot, stop, blocked, hull: shot.damage - blocked, pinned: pinned.has(shot) };
    }
    return { shot, stop, blocked: 0, hull: 0, pinned: false };
  });
}

/** Played cards go to the discard pile. The commits' hand indices are stale after this; lastReveal keeps the cards. */
function discardPlayed(e: Encounter, commits: Commit[]) {
  for (const s of SIDES) {
    const ship = e.ships[s];
    for (const i of [...commits[s].cards].sort((a, b) => b - a)) {
      ship.discard.push(...ship.hand.splice(i, 1));
      ship.handIds.splice(i, 1);
    }
  }
  e.commits = [null, null];
}

function endEncounter(e: Encounter, result: Result) {
  e.result = result;
  e.phase = 'over';
  emit(e, { type: 'encounterOver', result });
}

/** How deep a ship's sensors see this turn: set by range, nudged by last turn's scans and jams. */
export function revealLevel(e: Encounter, s: Side): number {
  const { byRange, min, max } = TUNING.reveal;
  return Math.max(min, Math.min(max, byRange[e.range] + e.ships[s].revealMod));
}

/** Sensors identify the enemy pilot once a ship's reveal level reaches TUNING.reveal.pilot. It stays identified. */
export function noteIdentification(e: Encounter) {
  for (const s of SIDES) {
    if (e.identified[s] || revealLevel(e, s) < TUNING.reveal.pilot) continue;
    e.identified[s] = true;
    emit(e, { type: 'identified', side: s, pilot: seenPilot(e.pilots[other(s)]) });
  }
}
