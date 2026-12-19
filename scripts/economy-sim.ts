/**
 * Economy simulation, run by `npm run economy` (scripts/economy.mjs loads this file).
 *
 * A player who plays well and one who plays badly each play the run loop for a set
 * stretch of real time, many times over. The report lists the economy's sources and
 * sinks, says when each player first gains each thing a run offers, and measures
 * where each one runs out of things to do.
 *
 * Every game number comes from src/data/tuning.ts, so rerun this after changing them.
 * The run loop (streak, haul, loot, extraction, stash) is not in the game code yet; this
 * file models it from SPEC.md (Run, Goal). PACE and PLAYERS describe the simulated people,
 * not the game, so they live here and not in tuning.ts.
 */
import { enemyHull, npcCaptain, preferredRange } from '../src/ai/captain';
import {
  CAPTAINS,
  CARDS,
  HULLS,
  RANGE_NAMES,
  WEAPON_KINDS,
  TUNING,
  UI_TIMING,
  type CardDef,
  type CardId,
  type HullClassId,
  type RangeIndex,
} from '../src/data/tuning';
import { damageAt, firesAt } from '../src/rules/cards';
import { runEncounter, type Controller } from '../src/rules/driver';
import { EMPTY_COMMIT, buildList, commitCost, newEncounter, rollBuild, rollNpc, validateCommit } from '../src/rules/encounter';
import { mulberry32, pick, shuffle, type Rng } from '../src/rules/rng';
import type { Commit, Played, PlayerView, Result } from '../src/rules/types';

/** Seconds the simulated person spends on each step. The same for both players, so only their choices differ. */
const PACE = {
  commit: 8, // read the hand and the shots in flight, and choose a commit (or a disengage)
  betweenFights: 6, // result and jump screens
  newRun: 8, // destroyed or extract screen, then a look at the new build
};

const PLAYERS = {
  good: {
    extractAtStreak: 5, // banks the haul at this streak
    extractBelowHull: 0.6, // or, with a haul to bank, once hull falls below this share of the hull class's hull
  },
  bad: {
    panicAtIncoming: 6, // this much damage in flight toward it...
    panicChance: 0.5, // ...makes it disengage this often
  },
};

/** An encounter still going after this many turns counts as a stalemate, and the run goes on. */
const MAX_TURNS = 60;

// ---------------------------------------------------------------------------
// Small helpers. Values derived from the card table, not new numbers.

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const clampRange = (r: number): RangeIndex => Math.max(0, Math.min(2, r)) as RangeIndex;
const RANGES: RangeIndex[] = [0, 1, 2];
const fires = (c: CardDef, r: RangeIndex) => c.type === 'weapon' && firesAt(c, r);
/** Some weapon kind fires at r and lands the same turn (energy weapons, and kinetic at Close). */
const instantAt = (r: RangeIndex) => WEAPON_KINDS.some((k) => TUNING.weapons[k].flight[r] === 0 && TUNING.weapons[k].bands[r] > 0);
const WEAPONS = Object.values(CARDS).filter((c) => c.type === 'weapon');
const AVG_HIT = sum(WEAPONS.map((c) => c.damage!)) / WEAPONS.length;
const DMG_PER_ENERGY = Math.max(...WEAPONS.map((c) => c.damage! / Math.max(1, c.cost)));
const TYPICAL_ENERGY = (TUNING.energyPerTurn + TUNING.energyMax) / 2;
const CLOSE_BIAS = sum(Object.values(CAPTAINS).map((c) => c.closeBias)) / Object.values(CAPTAINS).length;

/** What a card is worth keeping: its cost plus half its damage. */
const worth = (id: CardId) => CARDS[id].cost + (CARDS[id].damage ?? 0) / 2;
const bestCard = (cards: CardId[]) => [...cards].sort((a, b) => worth(b) - worth(a))[0];

const moveOf = (defs: CardDef[], thrust: number) => thrust * TUNING.thrust.move + sum(defs.map((c) => c.move ?? 0));
const spendOf = (p: Played) =>
  sum(p.cards.map((id) => CARDS[id].cost)) + (p.thrust !== 0 ? TUNING.thrust.cost : 0) + (p.brace ? TUNING.brace.cost : 0);

/** The most damage these cards can deal at range r with this much energy: best damage per energy first, then a lock if it fits. */
function bestVolley(cards: CardId[], r: RangeIndex, energy: number) {
  const defs = cards.map((id) => CARDS[id]);
  const guns = defs.filter((c) => fires(c, r)).sort((a, b) => damageAt(b, r) / Math.max(0.5, b.cost) - damageAt(a, r) / Math.max(0.5, a.cost));
  let left = energy;
  let damage = 0;
  let missile = 0;
  let n = 0;
  for (const g of guns) {
    if (g.cost > left) continue;
    left -= g.cost;
    damage += damageAt(g, r);
    if (g.kind === 'missile') missile += damageAt(g, r);
    n++;
  }
  const lock = defs.find((c) => (c.lock ?? 0) > 0);
  if (n > 0 && lock && lock.cost <= left) damage += lock.lock! * n;
  return { damage, missile };
}

interface Threat {
  damage: number[]; // by range
  missile: number[];
}

/** Average best volley over sample hands, at each range. */
function volleyByRange(hands: CardId[][], energy: number): Threat {
  const damage = RANGES.map((r) => sum(hands.map((h) => bestVolley(h, r, energy).damage)) / hands.length);
  const missile = RANGES.map((r) => sum(hands.map((h) => bestVolley(h, r, energy).missile)) / hands.length);
  return { damage, missile };
}

function sampleHands(deck: () => CardId[], n: number, rng: Rng): CardId[][] {
  const hands: CardId[][] = [];
  for (let k = 0; k < n; k++) hands.push(shuffle([...deck()], rng).slice(0, TUNING.handSize));
  return hands;
}

// ---------------------------------------------------------------------------
// The two players. Each sees only its PlayerView, like a person at the screen.

/**
 * Plays well: tries every allowed commit and keeps the best by expected damage dealt and
 * blocked, energy carried over and range position. It has learned the AI's habit of moving
 * toward the range its deck likes (SPEC, AI: habits are tells), counts the enemy's energy from
 * what it reveals, disengages only when the damage landing this turn that it can see or bound
 * would kill it, and extracts at a target streak or when the run is worn down.
 */
class GoodPlayer implements Controller {
  private enemyEnergy = 0;
  private threat: Threat = { damage: [0, 0, 0], missile: [0, 0, 0] };
  private edge = [0, 0, 0]; // my typical volley minus theirs, by range
  private drift = 0; // the range change it expects from the enemy this turn

  constructor(private rng: Rng) {}

  async commit(v: PlayerView): Promise<Commit> {
    if (v.turn === 1) this.enemyEnergy = 0;
    else if (v.lastReveal) this.enemyEnergy -= spendOf(v.lastReveal.theirs);
    this.enemyEnergy = Math.min(TUNING.energyMax, this.enemyEnergy + TUNING.energyPerTurn);

    const theirDeck = () => v.enemy.deckList ?? rollBuild(this.rng, v.enemy.hullClass ?? undefined).cards;
    const theirHands = v.enemy.hand ? [v.enemy.hand] : sampleHands(theirDeck, 24, this.rng);
    this.threat = volleyByRange(theirHands, this.enemyEnergy);
    const mine = volleyByRange(sampleHands(() => v.me.build, 24, this.rng), TYPICAL_ENERGY);
    const theirs = volleyByRange(sampleHands(theirDeck, 24, this.rng), TYPICAL_ENERGY);
    this.edge = RANGES.map((r) => mine.damage[r] - theirs.damage[r]);
    const known = v.enemy.deckList ?? (v.enemy.hullClass ? HULLS[v.enemy.hullClass].core : null);
    this.drift = known ? Math.sign(preferredRange(known, CLOSE_BIAS) - v.range) * TUNING.thrust.move : 0;

    const n = v.me.hand.length;
    let best: Commit = { ...EMPTY_COMMIT };
    let bestScore = -Infinity;
    for (let mask = 0; mask < 1 << n; mask++) {
      const cards = [...Array(n).keys()].filter((i) => mask & (1 << i));
      for (const thrust of [0, 1, -1] as const) {
        for (const brace of [false, true]) {
          const c: Commit = { cards, thrust, brace, disengage: false };
          if (validateCommit(v.me, c, v.disengage.blocked)) continue;
          const s = this.score(v, c);
          if (s > bestScore) [best, bestScore] = [c, s];
        }
      }
    }
    return this.wouldDie(v, best) && !v.disengage.blocked ? { ...EMPTY_COMMIT, disengage: true } : best;
  }

  private score(v: PlayerView, c: Commit): number {
    const defs = c.cards.map((i) => CARDS[v.me.hand[i]]);
    const cost = commitCost(v.me.hand, c, v.me.tackle);
    const r = defs.some((d) => d.anchor) ? v.range : clampRange(v.range + moveOf(defs, c.thrust) + this.drift);
    const lock = sum(defs.map((d) => d.lock ?? 0));
    const out = sum(defs.filter((d) => fires(d, r)).map((d) => damageAt(d, r) + lock));
    const shield = (c.brace ? TUNING.brace.shield : 0) + sum(defs.map((d) => d.shield ?? 0));
    const dodge = sum(defs.map((d) => d.dodge ?? 0));
    const pd = sum(defs.map((d) => d.intercept ?? 0));
    const blocked = Math.min(this.threat.damage[r], shield + dodge * AVG_HIT + Math.min(this.threat.missile[r], pd * AVG_HIT));
    const carried = Math.min(v.me.energy - cost, TUNING.energyMax - TUNING.energyPerTurn);
    const scans = defs.some((d) => (d.scan ?? 0) > 0) && v.revealLevel < TUNING.reveal.max;
    const jams = defs.some((d) => (d.jam ?? 0) > 0);
    return (
      out +
      (out >= enemyHull(v) ? 10 : 0) +
      0.9 * blocked +
      0.5 * carried +
      (scans ? 0.6 : 0) +
      (jams ? 0.5 : 0) +
      0.4 * this.edge[r]
    );
  }

  /**
   * Whether the shots landing this turn, plus the energy volley it can see or bound where one fires,
   * would destroy it through what commit `c` blocks. Disengaging resolves first, so it escapes them.
   */
  private wouldDie(v: PlayerView, c: Commit): boolean {
    const defs = c.cards.map((i) => CARDS[v.me.hand[i]]);
    const landing = v.incoming.filter((s) => s.landsIn === 0);
    const r = defs.some((d) => d.anchor) ? v.range : clampRange(v.range + moveOf(defs, c.thrust) + this.drift);
    const energyVolley = instantAt(r) ? (v.enemy.threat ?? Math.min(this.threat.damage[r], this.enemyEnergy * DMG_PER_ENERGY)) : 0;
    const shield = (c.brace ? TUNING.brace.shield : 0) + sum(defs.map((d) => d.shield ?? 0));
    const stopped = (kind: string, n: number) =>
      sum(landing.filter((s) => CARDS[s.card].kind === kind).map((s) => s.damage).sort((a, b) => b - a).slice(0, n));
    const countered = stopped('missile', sum(defs.map((d) => d.intercept ?? 0))) + stopped('kinetic', sum(defs.map((d) => d.dodge ?? 0)));
    const incoming = sum(landing.map((s) => s.damage)) - countered + energyVolley;
    return incoming - shield >= v.me.hp;
  }
}

/**
 * Plays badly, the way a first-time player might: plays the costliest cards it can afford
 * every turn without checking range, never uses Thrust or Brace, panics at a big salvo in
 * flight toward it, and never extracts.
 */
class BadPlayer implements Controller {
  constructor(private rng: Rng) {}

  async commit(v: PlayerView): Promise<Commit> {
    const scary = sum(v.incoming.map((s) => s.damage)) >= PLAYERS.bad.panicAtIncoming;
    if (scary && !v.disengage.blocked && this.rng() < PLAYERS.bad.panicChance) return { ...EMPTY_COMMIT, disengage: true };
    const order = v.me.hand.map((_, i) => i).sort((a, b) => CARDS[v.me.hand[b]].cost - CARDS[v.me.hand[a]].cost);
    let energy = v.me.energy;
    const cards: number[] = [];
    for (const i of order) {
      const cost = CARDS[v.me.hand[i]].cost;
      if (cost <= energy) {
        cards.push(i);
        energy -= cost;
      }
    }
    return { cards, thrust: 0, brace: false, disengage: false };
  }
}

type Kind = 'good' | 'bad';

// ---------------------------------------------------------------------------
// One session: the run loop from SPEC.md, played for a set number of seconds.

const MILESTONES = [
  ['win', 'first win (streak 1; the haul starts)'],
  ['loot', 'first loot card added to the deck'],
  ['streak3', 'streak 3'],
  ['streak5', 'streak 5'],
  ['bigDeck', `deck grows to ${TUNING.deckSize + 3} cards`],
  ['extract', 'first extraction (haul banked, stash card earned)'],
  ['stashRun', 'first run that starts with a stash card'],
  ['disengage', 'first time it disengages (pays the toll in hull)'],
  ['destroyed', 'first time destroyed (build, haul and streak lost)'],
] as const;
type MilestoneId = (typeof MILESTONES)[number][0];

interface TurnStats {
  turns: number;
  energyGained: number;
  energyLost: number; // income lost to the cap
  energySpent: number;
  cardsLeft: number; // hand cards not committed
  idle: number; // turns committing nothing at all
  noShot: number; // turns with no weapon in hand that fires at this range or one band away
  fired: number;
  offRange: number; // weapons played where they cannot fire
}
const emptyTurnStats = (): TurnStats => ({
  turns: 0,
  energyGained: 0,
  energyLost: 0,
  energySpent: 0,
  cardsLeft: 0,
  idle: 0,
  noShot: 0,
  fired: 0,
  offRange: 0,
});

const OUTCOMES = ['wonHull', 'wonDisengage', 'disengaged', 'bothDisengaged', 'destroyed', 'stalemate'] as const;
type Outcome = (typeof OUTCOMES)[number];

interface Session {
  firsts: Partial<Record<MilestoneId, number>>;
  stats: TurnStats;
  outcomes: Record<Outcome, number>;
  encounters: number;
  encounterTurns: number;
  runs: number;
  extracted: number;
  banked: number;
  bestStreak: number;
  streakAtEnd: number;
  deckAtEnd: number;
  hullLostAtEnd: number; // the current run's hull lost, when time runs out
  wins: number;
  lootedWins: number; // wins that brought at least one card
  looted: CardId[];
  leftInHand: Partial<Record<CardId, number>>; // hand cards not committed, counted every turn
  timeline: string[];
}

interface RunState {
  hullClass: HullClassId;
  deck: CardId[];
  hull: number; // nothing repairs it during a run (SPEC, Attrition)
  streak: number;
  haul: number;
}

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
const names = (ids: CardId[]) => ids.map((id) => CARDS[id].name).join(', ');

async function playSession(kind: Kind, seed: number, limitSec: number): Promise<Session> {
  const rng = mulberry32(seed); // builds, enemies and fights: the same first build for both players
  const mind = mulberry32(seed + 1_000_003); // the player's own estimates and coin flips
  const player = kind === 'good' ? new GoodPlayer(mind) : new BadPlayer(mind);
  const s: Session = {
    firsts: {},
    stats: emptyTurnStats(),
    outcomes: Object.fromEntries(OUTCOMES.map((o) => [o, 0])) as Record<Outcome, number>,
    encounters: 0,
    encounterTurns: 0,
    runs: 0,
    extracted: 0,
    banked: 0,
    bestStreak: 0,
    streakAtEnd: 0,
    deckAtEnd: 0,
    hullLostAtEnd: 0,
    wins: 0,
    lootedWins: 0,
    looted: [],
    leftInHand: {},
    timeline: [],
  };
  let now = 0;
  const mark = (id: MilestoneId) => (s.firsts[id] ??= now);
  const note = (text: string) => s.timeline.push(`${clock(now).padStart(5)}  ${text}`);

  let stash: CardId | null = null;
  const startRun = (): RunState => {
    const build = rollBuild(rng);
    const deck = stash ? [...build.cards, stash] : build.cards;
    s.runs++;
    if (stash) mark('stashRun');
    note(
      `new run: ${HULLS[build.hullClass].name}, ${deck.length} cards, ${HULLS[build.hullClass].hull} hull` +
        (stash ? `, stash card ${CARDS[stash].name}` : ''),
    );
    stash = null;
    return { hullClass: build.hullClass, deck, hull: HULLS[build.hullClass].hull, streak: 0, haul: 0 };
  };
  let run = startRun();

  while (now < limitSec) {
    const enemy = rollNpc(rng);
    const captain = npcCaptain(enemy.pilot.persona, rng);
    // Hull damage and tolls carry through the run, so the ship starts the fight below its max.
    const hull = { hp: run.hull, maxHp: HULLS[run.hullClass].hull };
    const e = newEncounter([{ build: { hullClass: run.hullClass, cards: run.deck }, pilot: { kind: 'human' }, hull }, enemy], rng);

    const t = emptyTurnStats();
    const left: CardId[] = [];
    let seconds = 0;
    let energyAfterCommit = 0;
    const result: Result | null = await runEncounter(e, [player, captain], rng, {
      maxTurns: MAX_TURNS,
      onEvent: (event, view) => {
        const v = view(0);
        if (event === 'turnStart') {
          seconds += PACE.commit;
          const gained = v.me.energy - energyAfterCommit;
          t.turns++;
          t.energyGained += gained;
          t.energyLost += TUNING.energyPerTurn - gained;
          const near = [v.range - 1, v.range, v.range + 1].map(clampRange);
          if (!v.me.hand.some((id) => near.some((r) => fires(CARDS[id], r)))) t.noShot++;
        } else if (event === 'committed') {
          const c = v.me.commit!;
          t.energySpent += commitCost(v.me.hand, c, v.me.tackle);
          t.cardsLeft += v.me.hand.length - c.cards.length;
          left.push(...v.me.hand.filter((_, i) => !c.cards.includes(i)));
          if (c.cards.length === 0 && c.thrust === 0 && !c.brace) t.idle++;
          energyAfterCommit = v.me.energy;
        } else if (event === 'resolved') {
          seconds += UI_TIMING.resolvePauseMs / 1000;
          for (const id of v.lastReveal!.mine.cards) {
            if (CARDS[id].type !== 'weapon') continue;
            t.fired++;
            if (!fires(CARDS[id], v.range)) t.offRange++;
          }
        }
      },
    });

    if (now + seconds > limitSec) {
      now = limitSec;
      note(`time up during fight ${s.encounters + 1}`);
      break;
    }
    now += seconds;
    s.encounters++;
    s.encounterTurns += e.turn;
    for (const k of Object.keys(t) as (keyof TurnStats)[]) s.stats[k] += t[k];
    for (const id of left) s.leftInHand[id] = (s.leftInHand[id] ?? 0) + 1;

    const me = e.ships[0];
    run.deck = buildList(me);
    run.hull = me.hp;
    const vs = `vs ${captain.def.name} ${HULLS[enemy.build.hullClass].name}`;
    const fight = `fight ${s.encounters} (${e.turn} turn${e.turn === 1 ? '' : 's'}) ${vs}`;
    const ran = !!result && result.how !== 'hull' && result.winner !== 0;
    if (ran) mark('disengage');

    if (!result) {
      s.outcomes.stalemate++;
      note(`${fight}: stalemate after ${MAX_TURNS} turns`);
    } else if (result.destroyed[0]) {
      s.outcomes.destroyed++;
      mark('destroyed');
      note(`${fight}: DESTROYED (hull breached); lost streak ${run.streak} and a ${run.deck.length}-card build`);
      now += PACE.newRun;
      run = startRun();
      continue;
    } else if (result.winner === 0) {
      const enemyDeck = buildList(e.ships[1]);
      // SPEC: a hull win picks 1 card from the loser's deck (the code does not do this yet).
      // What a forced disengage pays the winner is still open, so it loots nothing here.
      const loot = result.how === 'hull' ? [kind === 'good' ? bestCard(enemyDeck) : pick(enemyDeck, mind)] : [];
      run.deck.push(...loot);
      run.streak++;
      if (result.how === 'hull') run.haul++; // a forced disengage is a win with nothing attached (SPEC, 2026-12-15)
      s.wins++;
      s.looted.push(...loot);
      if (loot.length) s.lootedWins++;
      mark('win');
      if (loot.length) mark('loot');
      if (run.streak >= 3) mark('streak3');
      if (run.streak >= 5) mark('streak5');
      if (run.deck.length >= TUNING.deckSize + 3) mark('bigDeck');
      s.outcomes[result.how === 'hull' ? 'wonHull' : 'wonDisengage']++;
      const how = result.how === 'hull' ? 'won by hull' : 'enemy disengaged';
      note(`${fight}: ${how}, looted ${loot.length ? names(loot) : 'nothing'}; streak ${run.streak}`);
    } else {
      s.outcomes[result.how === 'bothDisengage' ? 'bothDisengaged' : 'disengaged']++;
      const both = result.how === 'bothDisengage' ? 'both disengaged' : 'disengaged';
      note(`${fight}: ${both} at ${RANGE_NAMES[e.range]}, paid ${result.toll[0]} hull; hull now ${run.hull}`);
    }
    s.bestStreak = Math.max(s.bestStreak, run.streak);

    now += PACE.betweenFights;
    const g = PLAYERS.good;
    const worn = run.hull < HULLS[run.hullClass].hull * g.extractBelowHull;
    if (kind === 'good' && (run.streak >= g.extractAtStreak || (worn && run.haul > 0))) {
      stash = bestCard(run.deck);
      s.extracted++;
      s.banked += run.haul;
      mark('extract');
      note(`extracted: banked haul ${run.haul}, stashed ${CARDS[stash].name}`);
      now += PACE.newRun;
      run = startRun();
    }
  }
  s.streakAtEnd = run.streak;
  s.deckAtEnd = run.deck.length;
  s.hullLostAtEnd = HULLS[run.hullClass].hull - run.hull;
  return s;
}

// ---------------------------------------------------------------------------
// The report.

function economyLines(): string[] {
  const e = (n: number) => `${n}e`;
  const cards = Object.values(CARDS);
  const costs = [...new Set(cards.map((c) => c.cost))].sort((a, b) => a - b);
  const shields = cards
    .filter((c) => c.shield || c.dodge || c.intercept)
    .map((c) => `${c.name} ${c.shield ? c.shield : c.dodge ? `dodges ${c.dodge} kinetic` : `stops ${c.intercept} missile`} (${e(c.cost)})`);
  const weapons = WEAPONS.map((c) => {
    const w = TUNING.weapons[c.kind!];
    const from = RANGES.filter((r) => firesAt(c, r));
    const at = from.map((r) => `${RANGE_NAMES[r][0]}${damageAt(c, r)}`);
    const flights = [...new Set(from.map((r) => `+${w.flight[r]}`))];
    return `${c.name} ${c.damage} (${e(c.cost)}, ${c.kind} at ${at.join(' ')}, lands ${flights.length > 1 ? from.map((r) => `+${w.flight[r]}`).join('/') : flights[0]})`;
  });
  const lock = cards.find((c) => c.lock);
  const scan = cards.find((c) => c.scan);
  const jam = cards.find((c) => c.jam);
  const firstTurn = (cost: number) =>
    cost > TUNING.energyMax ? 'never (over the cap)' : `turn ${Math.max(1, Math.ceil(cost / TUNING.energyPerTurn))}`;
  const R = TUNING.reveal;
  return [
    'ECONOMY (numbers from src/data/tuning.ts)',
    '',
    'In a fight',
    '  Sources',
    `    energy       +${TUNING.energyPerTurn} a turn, starts at 0, unspent energy carries over up to ${TUNING.energyMax}`,
    `    cards        hand refills to ${TUNING.handSize} a turn from a ${TUNING.deckSize}-card deck; played cards reshuffle back in, so playing never uses a card up`,
    `    hull         ${Object.values(HULLS).map((h) => `${h.name} ${h.hull}`).join(' · ')}; nothing repairs it during a fight`,
    `    shields      this turn only: Brace ${TUNING.brace.shield} (${e(TUNING.brace.cost)}) · ${shields.join(' · ')}`,
    `    information  reveal level ${R.byRange.join('/')} at ${RANGE_NAMES.join('/')}; ${scan?.name} +${scan?.scan} next turn; max ${R.max}`,
    '  Sinks',
    `    energy       cards cost ${costs[0]}–${costs[costs.length - 1]} · Thrust ${TUNING.thrust.cost} · Brace ${TUNING.brace.cost}`,
    `    hull         ${weapons.join(' · ')}${lock ? ` · ${lock.name} +${lock.lock} per weapon (${e(lock.cost)})` : ''}`,
    `    escape       disengage tolls ${TUNING.disengage.toll.join('/')} hull at ${RANGE_NAMES.join('/')}, allowed out to ${RANGE_NAMES[TUNING.disengage.closest]}; hull stays lost for the run`,
    `    information  ${jam?.name}: the enemy's level −${jam?.jam} next turn, and its sensors fail this turn`,
    'Across a run (SPEC; not in the game code yet, modeled here)',
    '  Sources',
    '    loot         enemy destroyed: pick 1 card from its deck, and the haul grows · enemy disengages: a win (streak +1) with nothing attached',
    '    streak/haul  +1 streak per win; the haul grows per win (no number yet, so counted as 1 per win)',
    '    stash        extracting stashes 1 card for the next run',
    '    score        extracting banks the haul',
    '  Sinks',
    '    hull         damage and disengage tolls stay lost for the run (no repair exists)',
    '    everything   destroyed (hull 0): build, haul and streak are gone',
    '  Nothing is bought: there is no currency and no shop (LATER.md), and no escalation numbers yet.',
    '',
    'WHEN ENERGY FIRST AFFORDS EACH CARD (starting from 0, saving everything)',
    ...costs.map((cost) => {
      const list = cards.filter((c) => c.cost === cost).map((c) => c.name);
      return `  cost ${cost}: ${firstTurn(cost).padEnd(8)} ${list.join(', ')}`;
    }),
    `  most energy in one turn: ${TUNING.energyMax} (${firstTurn(TUNING.energyMax)}); income past the cap is lost`,
  ];
}

const avg = (xs: number[]) => (xs.length ? sum(xs) / xs.length : 0);
const pct = (n: number, d: number) => (d ? `${Math.round((100 * n) / d)}%` : '—');
const fixed = (n: number, digits = 1) => n.toFixed(digits);

/** Median first time, counting sessions where it never happened as later than the limit. */
function medianFirst(sessions: Session[], id: MilestoneId): string {
  const times = sessions.map((x) => x.firsts[id] ?? Infinity).sort((a, b) => a - b);
  const reached = times.filter((t) => t !== Infinity).length;
  const mid = times[Math.floor(times.length / 2)];
  return `${mid === Infinity ? 'not by end' : clock(mid)} (${pct(reached, sessions.length)})`;
}

function table(rows: [string, string, string][], head: [string, string, string]): string[] {
  const w0 = Math.max(...[head, ...rows].map((r) => r[0].length));
  const w1 = Math.max(...[head, ...rows].map((r) => r[1].length));
  return [head, ...rows].map(([a, b, c]) => `  ${a.padEnd(w0)}   ${b.padEnd(w1)}   ${c}`);
}

export interface Options {
  minutes: number;
  sessions: number;
  show: number; // which session's timeline to print
}

export async function main(o: Options) {
  const limit = o.minutes * 60;
  const all: Record<Kind, Session[]> = { good: [], bad: [] };
  for (const kind of ['good', 'bad'] as const) {
    for (let seed = 1; seed <= o.sessions; seed++) all[kind].push(await playSession(kind, seed, limit));
  }
  const both = (f: (s: Session[]) => string): [string, string] => [f(all.good), f(all.bad)];
  const per = (f: (s: Session) => number, digits = 1) => (ss: Session[]) => fixed(avg(ss.map(f)), digits);
  const totals = (ss: Session[]) => {
    const t = emptyTurnStats();
    for (const s of ss) for (const k of Object.keys(t) as (keyof TurnStats)[]) t[k] += s.stats[k];
    return t;
  };
  const outcome = (o: Outcome) => (ss: Session[]) =>
    pct(sum(ss.map((s) => s.outcomes[o])), sum(ss.map((s) => s.encounters)));
  const head: [string, string, string] = ['', 'good player', 'bad player'];

  const out = [
    ...economyLines(),
    '',
    `SIMULATION: ${o.sessions} sessions of ${o.minutes} minutes per player (seeds 1–${o.sessions}), against the AI captains.`,
    `Pace: commit ${PACE.commit}s, resolve ${UI_TIMING.resolvePauseMs / 1000}s, ` +
      `between fights ${PACE.betweenFights}s, new run ${PACE.newRun}s.`,
    '',
    'Per session',
    ...table(
      [
        ['fights finished', ...both(per((s) => s.encounters))],
        ['turns per fight', ...both((ss) => fixed(sum(ss.map((s) => s.encounterTurns)) / sum(ss.map((s) => s.encounters))))],
        ['won: enemy hull destroyed', ...both(outcome('wonHull'))],
        ['won: enemy disengaged', ...both(outcome('wonDisengage'))],
        ['you disengaged', ...both(outcome('disengaged'))],
        ['both disengaged', ...both(outcome('bothDisengaged'))],
        ['you were destroyed', ...both(outcome('destroyed'))],
        ['stalemate', ...both(outcome('stalemate'))],
        ['runs started', ...both(per((s) => s.runs))],
        ['extractions', ...both(per((s) => s.extracted))],
        ['haul banked (wins)', ...both(per((s) => s.banked))],
        ['best streak', ...both(per((s) => s.bestStreak))],
        ['deck size at the end', ...both(per((s) => s.deckAtEnd))],
        ['hull lost, current run', ...both(per((s) => s.hullLostAtEnd))],
        ['loot cards per win', ...both((ss) => fixed(sum(ss.map((s) => s.looted.length)) / sum(ss.map((s) => s.wins))))],
        ['wins that loot nothing', ...both((ss) => pct(sum(ss.map((s) => s.wins)) - sum(ss.map((s) => s.lootedWins)), sum(ss.map((s) => s.wins))))],
      ],
      head,
    ),
    '',
    'First time each thing happens: median time (share of sessions where it happened at all)',
    ...table(
      MILESTONES.map(([id, label]) => [label, ...both((ss) => medianFirst(ss, id))]),
      head,
    ),
    '',
    'Signs of running out of things to do (per turn)',
    ...table(
      [
        ['no weapon in hand fires here or one band away', ...both((ss) => pct(totals(ss).noShot, totals(ss).turns))],
        ['committed nothing at all', ...both((ss) => pct(totals(ss).idle, totals(ss).turns))],
        ['energy income lost to the cap', ...both((ss) => pct(totals(ss).energyLost, totals(ss).turns * TUNING.energyPerTurn))],
        ['energy spent per turn', ...both((ss) => fixed(totals(ss).energySpent / totals(ss).turns))],
        ['cards left in hand after committing', ...both((ss) => fixed(totals(ss).cardsLeft / totals(ss).turns))],
        ['weapons played out of range', ...both((ss) => pct(totals(ss).offRange, totals(ss).fired))],
      ],
      head,
    ),
  ];
  out.push('', 'Cards most often left in hand after committing (share of all cards left over)');
  for (const kind of ['good', 'bad'] as const) {
    const counts: Partial<Record<CardId, number>> = {};
    for (const s of all[kind]) for (const [id, n] of Object.entries(s.leftInHand)) counts[id as CardId] = (counts[id as CardId] ?? 0) + n;
    const total = sum(Object.values(counts));
    const top = (Object.entries(counts) as [CardId, number][]).sort((a, b) => b[1] - a[1]).slice(0, 6);
    out.push(`  ${kind.padEnd(4)}  ${top.map(([id, n]) => `${CARDS[id].name} ${pct(n, total)}`).join(' · ')}`);
  }
  for (const kind of ['good', 'bad'] as const) {
    out.push('', `Session ${o.show}, ${kind} player:`, ...all[kind][o.show - 1].timeline);
  }
  console.log(out.join('\n'));
}
