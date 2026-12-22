/**
 * Economy simulation, run by `npm run economy`. A good and a bad player each play sessions of runs through
 * the game's run loop (playRun in src/ai/sim.ts), the AI flying their ship, for a set stretch of real time,
 * many times over; the report (economy-report.ts) lists the economy's sources and sinks and when each
 * player first gains each thing a run offers.
 *
 * Game numbers come from tuning.ts. PACE and PLAYERS describe the simulated people, so they live here. The
 * AI flies both players' ships alike, so they differ only in their choices between fights.
 */
import { playRun, type Extractor } from '../src/ai/sim';
import {
  CAPTAINS,
  CARDS,
  HULLS,
  PERSONAS,
  RANGE_NAMES,
  RUN,
  TUNING,
  UI_TIMING,
  type CardDef,
  type CardId,
  type PersonaId,
  type RangeIndex,
} from '../src/data/tuning';
import { clampRange } from '../src/rules/bands';
import { firesAt } from '../src/rules/cards';
import type { Step } from '../src/rules/driver';
import { commitCost } from '../src/rules/encounter';
import { mulberry32, pick, type Rng } from '../src/rules/rng';
import { NOTHING_BANKED, banked, newRun, type Banked, type Run, type RunOutcome } from '../src/rules/run';
import type { Encounter, PlayerView } from '../src/rules/types';
import {
  OUTCOMES,
  addTurnStats,
  clock,
  economyLines,
  emptyTurnStats,
  report,
  type Kind,
  type MilestoneId,
  type Outcome,
  type Session,
  type TurnStats,
} from './economy-report';

/** Seconds the simulated person spends on each step. The same for both players, so only their choices differ. */
const PACE = {
  commit: 8, // read the hand and the shots in flight, and choose a commit (or a disengage)
  betweenFights: 6, // result, loot and jump screens
  newRun: 8, // destroyed or extract screen, then the ship screen
};

const PLAYERS = {
  good: {
    extractAtStreak: 5, // banks the haul at this streak
    extractBelowHull: 0.6, // or, with a haul to bank, once hull falls below this share of the run's max hull
  },
};

/** A fight still going after this many turns counts as a stalemate, and its run ends there. */
const MAX_TURNS = 60;

/** The personas fly your ship in turn, session by session, so both players get the same pilot on a seed. */
const PILOTS = Object.keys(PERSONAS) as PersonaId[];

// ---------------------------------------------------------------------------
// The two players: what they choose between fights.

/** What a card is worth keeping: its cost plus half its damage. */
const worth = (id: CardId) => CARDS[id].cost + (CARDS[id].damage ?? 0) / 2;
const bestCard = (cards: CardId[]) => [...cards].sort((a, b) => worth(b) - worth(a))[0];

interface Player {
  /** The card it takes from a kill's loot. */
  pickLoot: (loot: CardId[]) => CardId;
  extract: Extractor;
}

/**
 * Good: takes the loot card worth most, and extracts at a target streak or, with a haul to bank, once worn
 * down, stashing its best card. Bad: takes a loot card at random and never extracts. `mind` is its coin flips.
 */
function playerFor(kind: Kind, mind: Rng): Player {
  if (kind === 'bad') return { pickLoot: (loot) => pick(loot, mind), extract: () => null };
  const g = PLAYERS.good;
  const wantsOut = (run: Run) => run.streak >= g.extractAtStreak || (run.haul > 0 && run.hp < run.maxHp * g.extractBelowHull);
  return { pickLoot: bestCard, extract: (run) => (wantsOut(run) ? { stash: bestCard(run.build.cards) } : null) };
}

// ---------------------------------------------------------------------------
// One fight's turns, as your side saw them.

const fires = (c: CardDef, r: RangeIndex) => c.type === 'weapon' && firesAt(c, r);

interface FightTally {
  stats: TurnStats;
  left: CardId[]; // hand cards not committed, every turn
  energyAfterCommit: number;
}

const freshFight = (): FightTally => ({ stats: emptyTurnStats(), left: [], energyAfterCommit: 0 });

/** Counts one step of the driver into the fight's tally, from your side's view. */
function tallyStep(f: FightTally, step: Step, v: PlayerView) {
  const t = f.stats;
  if (step === 'turnStart') {
    const gained = v.me.energy - f.energyAfterCommit;
    t.turns++;
    t.energyGained += gained;
    t.energyLost += TUNING.energyPerTurn - gained;
    const near = [v.range - 1, v.range, v.range + 1].map(clampRange);
    if (!v.me.hand.some((id) => near.some((r) => fires(CARDS[id], r)))) t.noShot++;
  } else if (step === 'committed') {
    const c = v.me.commit!;
    t.energySpent += commitCost(v.me.hand, c, v.me.tackle);
    t.cardsLeft += v.me.hand.length - c.cards.length;
    f.left.push(...v.me.hand.filter((_, i) => !c.cards.includes(i)));
    if (c.cards.length === 0 && c.thrust === 0 && !c.brace) t.idle++;
    f.energyAfterCommit = v.me.energy;
  } else if (step === 'resolved') {
    for (const id of v.lastReveal!.mine.cards) {
      if (CARDS[id].type !== 'weapon') continue;
      t.fired++;
      if (!fires(CARDS[id], v.range)) t.offRange++;
    }
  }
}

// ---------------------------------------------------------------------------
// One session: runs played one after another for a set number of seconds.

const emptySession = (): Session => ({
  firsts: {},
  stats: emptyTurnStats(),
  outcomes: Object.fromEntries(OUTCOMES.map((o) => [o, 0])) as Record<Outcome, number>,
  encounters: 0,
  encounterTurns: 0,
  runs: 0,
  extracted: 0,
  banked: 0,
  best: 0,
  bestStreak: 0,
  streakAtEnd: 0,
  deckAtEnd: 0,
  hullLostAtEnd: 0,
  wins: 0,
  lootedWins: 0,
  looted: [],
  leftInHand: {},
  timeline: [],
});

const TURN_SECONDS = PACE.commit + UI_TIMING.resolvePauseMs / 1000;
const names = (ids: CardId[]) => ids.map((id) => CARDS[id].name).join(', ');
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** The contact as the timeline names it: its captain and hull class. */
function contactName(e: Encounter): string {
  const p = e.pilots[1];
  const who = p.kind === 'npc' ? CAPTAINS[PERSONAS[p.persona].captain].name : p.kind === 'ghost' ? p.callsign : 'player';
  return `${who} ${HULLS[e.ships[1].hullClass].name}`;
}

async function playSession(kind: Kind, seed: number, limitSec: number): Promise<Session> {
  const seeds = mulberry32(seed); // each new run's seed: the same seeds, in order, for both players
  const player = playerFor(kind, mulberry32(seed + 1_000_003));
  const pilot = PILOTS[(seed - 1) % PILOTS.length];
  const s = emptySession();
  let now = 0;
  let timeUp = false;
  let fight = freshFight();
  const mark = (id: MilestoneId) => (s.firsts[id] ??= now);
  const note = (text: string) => s.timeline.push(`${clock(now).padStart(5)}  ${text}`);

  const startRun = (from: Banked): Run => {
    const run = newRun(from, Math.floor(seeds() * 2 ** 32));
    const stash = RUN.stash ? from.stash : null;
    s.runs++;
    if (stash) mark('stashRun');
    const what = `${HULLS[run.build.hullClass].name}, ${run.build.cards.length} cards, ${run.maxHp} hull`;
    note(`new run: ${what}${stash ? `, stash card ${CARDS[stash].name}` : ''}`);
    return run;
  };

  /** Adds the fight just played to the session, unless it ends past the limit, which ends the session. */
  const fits = (): boolean => {
    const seconds = fight.stats.turns * TURN_SECONDS;
    if (now + seconds > limitSec) {
      now = limitSec;
      timeUp = true;
      note(`time up during fight ${s.encounters + 1}`);
      return false;
    }
    now += seconds;
    s.encounters++;
    s.encounterTurns += fight.stats.turns;
    addTurnStats(s.stats, fight.stats);
    for (const id of fight.left) s.leftInHand[id] = (s.leftInHand[id] ?? 0) + 1;
    return true;
  };

  /** Counts a finished fight's outcome and what it did to the run, and notes it in the timeline. */
  const countFight = (before: Run, e: Encounter, outcome: RunOutcome, after: Run) => {
    const loot = after.build.cards.slice(before.build.cards.length);
    const title = `fight ${s.encounters} (encounter ${after.encounter}, ${plural(e.turn, 'turn')}) vs ${contactName(e)}`;
    s.outcomes[outcome.kind]++;
    if (outcome.kind === 'destroyed') {
      mark('destroyed');
      note(`${title}: DESTROYED; lost streak ${before.streak}, haul ${outcome.lost} and a ${before.build.cards.length}-card build`);
      return;
    }
    if (outcome.kind === 'kill' || outcome.kind === 'enemyRan') {
      s.wins++;
      mark('win');
      if (loot.length) {
        s.lootedWins++;
        s.looted.push(...loot);
        mark('loot');
      }
      if (after.streak >= 3) mark('streak3');
      if (after.streak >= 5) mark('streak5');
      if (after.build.cards.length >= TUNING.deckSize + 3) mark('bigDeck');
      const how = outcome.kind === 'kill' ? `kill, haul +${outcome.paid}, took ${loot.length ? names(loot) : 'nothing'}` : 'enemy disengaged';
      note(`${title}: ${how}; streak ${after.streak}, haul ${after.haul}`);
    } else {
      mark('disengage');
      const who = outcome.kind === 'bothRan' ? 'both disengaged' : 'disengaged';
      note(`${title}: ${who} at ${RANGE_NAMES[e.range]}, paid ${e.result!.toll[0]} hull; hull now ${after.hp}`);
    }
    s.bestStreak = Math.max(s.bestStreak, after.streak);
    now += PACE.betweenFights;
  };

  let current = startRun(NOTHING_BANKED); // the run in play, as of its last counted fight
  while (now < limitSec) {
    const { run, ended } = await playRun(current, pilot, {
      maxTurns: MAX_TURNS,
      pickLoot: player.pickLoot,
      extract: player.extract,
      stop: () => now >= limitSec,
      onEvent: (step, view) => {
        if (step === 'turnStart' && view(0).turn === 1) fight = freshFight();
        tallyStep(fight, step, view(0));
      },
      onEncounter: (before, e, outcome, after) => {
        if (timeUp || !fits()) return;
        countFight(before, e, outcome, after);
        current = after;
      },
    });
    if (timeUp || ended === 'stopped') break;
    if (ended === 'unfinished') {
      if (!fits()) break;
      s.outcomes.stalemate++;
      note(`fight ${s.encounters} (encounter ${run.encounter}): stalemate after ${MAX_TURNS} turns; the run ends there`);
    } else if (ended === 'extracted') {
      s.extracted++;
      s.banked += run.haul;
      mark('extract');
      note(`extracted: banked haul ${run.haul}, stashed ${run.stash ? CARDS[run.stash].name : 'nothing'}`);
    }
    s.best = run.best;
    now += PACE.newRun;
    current = startRun(banked(run));
  }
  s.streakAtEnd = current.streak;
  s.deckAtEnd = current.build.cards.length;
  s.hullLostAtEnd = current.maxHp - current.hp;
  return s;
}

// ---------------------------------------------------------------------------
// The whole simulation.

export interface Options {
  minutes: number;
  sessions: number;
  show: number; // which session's timeline to print
}

export async function main(o: Options) {
  const all: Record<Kind, Session[]> = { good: [], bad: [] };
  for (const kind of ['good', 'bad'] as const) {
    for (let seed = 1; seed <= o.sessions; seed++) all[kind].push(await playSession(kind, seed, o.minutes * 60));
  }
  const g = PLAYERS.good;
  const pilots = PILOTS.map((p) => `${PERSONAS[p].name} (${PERSONAS[p].captain})`).join(', ');
  const setup = [
    `SIMULATION: ${o.sessions} sessions of ${o.minutes} minutes per player (seeds 1–${o.sessions}), through the game's run loop.`,
    `The AI flies your ship: ${pilots} in turn, session by session; both players get the same pilot, and the same run seeds in order, on a seed.`,
    `Good player: takes the loot card worth most; extracts at streak ${g.extractAtStreak}, or below ${Math.round(g.extractBelowHull * 100)}% hull ` +
      'with a haul to bank, stashing its best card. Bad player: takes a random loot card and never extracts.',
    `Pace: commit ${PACE.commit}s, resolve ${UI_TIMING.resolvePauseMs / 1000}s, between fights ${PACE.betweenFights}s, new run ${PACE.newRun}s.`,
  ];
  console.log([...economyLines(), '', ...setup, ...report(all, o.show)].join('\n'));
}
