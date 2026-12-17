/**
 * The rules of one encounter: plain TypeScript, no Phaser (SPEC, architecture rule 1).
 * Each function moves the encounter one step. The driver calls them in order.
 */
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
import { firesAt, flightOf, launchDamage, lockOf } from './cards';
import { pick, shuffle, type Rng, type SeededRng } from './rng';
import {
  SIDES,
  other,
  type Commit,
  type DisengageBlock,
  type DodgeBy,
  type Encounter,
  type EventBody,
  type NpcPilot,
  type Pilot,
  type Played,
  type PlayerView,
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

/**
 * One side of an encounter: the ship's build and who flies it, and its hull if not its class's
 * full hull: a run carries hull from fight to fight (src/rules/run.ts).
 */
export interface Combatant {
  build: Build;
  pilot: Pilot;
  hull?: Hull;
}

export const EMPTY_COMMIT: Commit = { cards: [], thrust: 0, brace: false, disengage: false };
export const NO_TACKLE: TackleEffect = { web: 0, tractor: 0, scramble: false };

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

/**
 * An NPC: a random build of `hullClass` flown by `persona` (SPEC, Multiplayer: hidden pilot).
 * Either one not given is picked at random, so an encounter can set the ship, the pilot, both or neither.
 */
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
 * A new encounter. It keeps `rng`'s state (Encounter.rng), so pass the same `rng` to
 * runEncounter and to the AI captains, and the saved encounter knows where the stream is.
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
 * The Redraw, a base action taken while committing: pay its energy, draw a whole new
 * hand, then discard the old one, so the old cards cannot come straight back. Once a turn.
 * The ship then commits from its new hand. Returns whether it happened.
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

/** These cards break the Tackle on the ship that plays them: one of them is a Jammer. */
const freesShip = (cards: readonly (CardDef | undefined)[]) => cards.some((c) => (c?.jam ?? 0) > 0);

/** The commit plays a Jammer, which breaks the Tackle on its ship for the turn. */
export function breaksTackle(hand: readonly CardId[], c: Commit): boolean {
  return freesShip(c.cards.map((i) => CARDS[hand[i]]));
}

/**
 * Energy a commit spends. A Web on the ship makes Thrust dearer, unless the commit
 * breaks it. Disengaging is free (its toll is hull), and drops the rest of the commit.
 */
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

/** What stops ship `s` from disengaging now, or null if it may. A Jammer cannot break a Scrambler and disengage at once. */
export function disengageBlock(e: Encounter, s: Side): DisengageBlock | null {
  if (e.range > TUNING.disengage.closest) return 'range';
  if (e.ships[s].tackle.scramble) return 'scrambled';
  if (e.ships[s].hp <= disengageToll(e)) return 'hull';
  return null;
}

const BLOCK_REASONS: Record<DisengageBlock, string> = {
  range: 'too close to disengage',
  scrambled: 'scrambled: cannot disengage',
  hull: 'not enough hull to pay the disengage toll',
};

/** What a commit is checked against: the ship as its own view shows it. */
export interface CommitShip {
  hand: readonly CardId[];
  energy: number;
  tackle: TackleEffect;
}

/** Why this commit is not allowed, or null. `block` is what stops the ship disengaging (disengageBlock). */
export function validateCommit(ship: CommitShip, c: Commit, block: DisengageBlock | null): string | null {
  if (!Array.isArray(c.cards)) return 'cards must be a list';
  if (new Set(c.cards).size !== c.cards.length) return 'a card was picked twice';
  if (c.cards.some((i) => !Number.isInteger(i) || i < 0 || i >= ship.hand.length)) return 'no such card in hand';
  if (![-1, 0, 1].includes(c.thrust)) return 'bad thrust';
  if (c.disengage) return block ? BLOCK_REASONS[block] : null;
  const moving = c.thrust !== 0 || c.cards.some((i) => CARDS[ship.hand[i]].type === 'maneuver');
  if (ship.tackle.scramble && moving && !breaksTackle(ship.hand, c)) return 'scrambled: no Thrust or maneuvers';
  if (commitCost(ship.hand, c, ship.tackle) > ship.energy) return 'not enough energy';
  return null;
}

/**
 * Kinetic shots a ship dodges by moving (TUNING.moveDodge): when its own commit, Thrust and maneuver
 * cards together, would move it from `from`, the range the turn started at. A move that can't go
 * anywhere dodges nothing: Thrust in at Close or out at Long, or moves that cancel each other. A move
 * the enemy's cancels, or that Station Keep holds, still dodges: the ship tried. A Tractor pull is
 * not a move. Any Tackle holding the ship (`tackle`) stops its moves from dodging, unless one of its
 * cards is a Jammer, which breaks the Tackle.
 */
export function dodgesByMove(thrust: number, cards: readonly CardDef[], from: RangeIndex, tackle: TackleEffect): number {
  if (isHeld(tackle) && !freesShip(cards)) return 0;
  return clampRange(from + ownMove(thrust, cards)) !== from ? TUNING.moveDodge : 0;
}

/** Bands a commit moves its own ship: its Thrust and its maneuver cards together, + toward the enemy. */
const ownMove = (thrust: number, cards: readonly CardDef[]) => thrust * TUNING.thrust.move + sum(cards.map((c) => c.move ?? 0));

/** What one side brings to the maneuvers: its Thrust, its cards, and the Tackle on its ship as the turn starts. */
interface Mover {
  thrust: number;
  cards: readonly CardDef[];
  tackle: TackleEffect;
}

/**
 * The range rule: where the maneuvers take the ships from `from`. Both sides' moves and any Tractor
 * pull add up, unless a Station Keep holds the range. A Jammer breaks the Tackle on its ship first,
 * so nothing pulls it. `held`: a Station Keep stopped a move or a pull. `pulls`: the bands each ship
 * is pulled. The rules (maneuverPhase) and the screen (launchFrom) both read it here, so they agree.
 */
function maneuver(from: RangeIndex, movers: readonly Mover[]): { to: RangeIndex; held: boolean; pulls: number[] } {
  const moves = movers.map((m) => ownMove(m.thrust, m.cards));
  const pulls = movers.map((m) => (freesShip(m.cards) ? 0 : m.tackle.tractor));
  if (movers.some((m) => m.cards.some((c) => c.anchor))) {
    return { to: from, held: [...moves, ...pulls].some((b) => b !== 0), pulls: movers.map(() => 0) };
  }
  return { to: clampRange(from + sum(moves) + sum(pulls)), held: false, pulls };
}

/** What a draft would launch its shots with, if the enemy holds still (launchFrom). */
export interface Launch {
  /** The band they would fire from. The enemy's shots fire from it too: every weapon fires after the maneuvers. */
  range: RangeIndex;
  /** What the draft's Target Locks add to each of its weapons. */
  lock: number;
  /** The draft's own move is part of why `range` is not the band the ships are in, so it rests on the enemy holding still. */
  moved: boolean;
}

/**
 * Where the shots of `c`, the commit you are drafting, would launch from if the enemy holds still:
 * your own move, and any Tractor pull on either ship. The enemy's move can't be known. A disengage
 * drops everything else, so nothing moves or fires.
 */
export function launchFrom(v: PlayerView, c: Commit): Launch {
  if (c.disengage) return { range: v.range, lock: 0, moved: false };
  const ids = c.cards.map((i) => v.me.hand[i]);
  const cards = ids.map((id) => CARDS[id]);
  const { to } = maneuver(v.range, [
    { thrust: c.thrust, cards, tackle: v.me.tackle },
    { thrust: 0, cards: [], tackle: v.enemy.tackle },
  ]);
  return { range: to, lock: lockOf(ids), moved: to !== v.range && ownMove(c.thrust, cards) !== 0 };
}

export function played(ship: Ship, c: Commit): Played {
  return { cards: c.cards.map((i) => ship.hand[i]), thrust: c.thrust, brace: c.brace, disengage: c.disengage };
}

/** Record a gameplay moment (types.ts, GameEvent). */
function emit(e: Encounter, body: EventBody) {
  e.events.push({ ...body, turn: e.turn });
}

/**
 * Step 2: both commits arrive together, face-down. A bad commit counts as committing nothing.
 * A disengage drops the rest of its commit: nothing else of that ship's resolves.
 */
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

/**
 * Step 3: reveal both commits, then resolve in the fixed order
 * disengage → maneuvers → sensors → shields → weapons. Weapons on both sides fire at once,
 * and every shot due this turn lands, the ones fired now at Close included.
 */
export function resolveTurn(e: Encounter) {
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
    return;
  }
  const from = e.range; // where the turn started: a move dodges only if it points somewhere from here
  maneuverPhase(e, p);
  const locks = sensorPhase(e, p);
  const guards = shieldPhase(e, p, from);
  const hullDamage = weaponPhase(e, p, locks, guards);
  for (const s of SIDES) e.ships[s].hp = Math.max(0, e.ships[s].hp - hullDamage[s]);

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
}

/**
 * 0. Disengage, before anything else: the ship pays its toll and leaves, and nothing
 * else this turn resolves. Every shot in flight is lost. Returns whether anyone left.
 */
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

/** 1. Maneuvers. A Jammer breaks the Tackle on its ship first, then the ships move (maneuver). */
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

/** 2. Sensors. Jammers act first and cancel the other side's sensors. Returns each side's Target Lock bonus. */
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

/**
 * 3. Shields, Point Defense and dodges (Evasive Roll's and a move's), against the shots that land
 * this turn. The maneuvers have cleared any Tackle a Jammer broke, so what is left holds the ship.
 */
function shieldPhase(e: Encounter, p: Plays, from: RangeIndex): Guard[] {
  return SIDES.map((s) => {
    const d = p.defs[s];
    const byMove = (tackle: TackleEffect) => dodgesByMove(p.played[s].thrust, d, from, tackle);
    const moveDodge = byMove(e.ships[s].tackle);
    const g: Guard = {
      shield: (p.played[s].brace ? TUNING.brace.shield : 0) + sum(d.map((c) => c.shield ?? 0)),
      intercept: sum(d.map((c) => c.intercept ?? 0)),
      dodge: sum(d.map((c) => c.dodge ?? 0)),
      moveDodge,
      pinned: byMove(NO_TACKLE) - moveDodge,
    };
    if (g.shield > 0) emit(e, { type: 'shieldsUp', side: s, shield: g.shield });
    return g;
  });
}

/**
 * 4. Weapons, fired at the range the maneuvers left: each launches a shot with its damage
 * at that band, landing after its kind's flight time from that band, and Tackle lands at once. Then every shot due this
 * turn lands, oldest first. Returns the hull damage each ship takes.
 */
function weaponPhase(e: Encounter, p: Plays, locks: number[], guards: Guard[]): number[] {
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
  // Point Defense takes out the hardest missiles landing on its ship. Evasive Roll dodges the hardest
  // kinetic shots, and a move the next hardest, or the same shots hit because Tackle pinned the mover.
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
  const hullDamage = [0, 0];
  for (const shot of landing) {
    const s = shot.from;
    const t = other(s);
    const g = guards[t];
    const stop = stopped.get(shot);
    if (stop === 'shotDown') {
      emit(e, { type: 'shotDown', side: s, target: t, card: shot.card });
    } else if (stop) {
      emit(e, { type: 'dodged', side: s, target: t, card: shot.card, by: stop });
    } else {
      const blocked = Math.min(g.shield, shot.damage);
      g.shield -= blocked;
      hullDamage[t] += shot.damage - blocked;
      emit(e, { type: 'hit', side: s, target: t, card: shot.card, damage: shot.damage, blocked, pinned: pinned.has(shot) });
    }
  }
  return hullDamage;
}

/** Played cards go to the discard pile. The hand indices in the commits are stale after this; lastReveal keeps what was played. */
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
    emit(e, { type: 'identified', side: s, pilot: { ...e.pilots[other(s)] } });
  }
}
