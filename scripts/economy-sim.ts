/**
 * Economy simulation, run by `npm run economy`. Player archetypes each play sessions of runs through the
 * game's run loop (playRun in src/ai/sim.ts), the AI flying their ship, for a set stretch of real time,
 * many times over; the report (economy-report.ts) lists the economy's sources and sinks and when each
 * archetype first gains each thing a run offers.
 *
 * Game numbers come from tuning.ts. PACE and ARCHETYPES describe the simulated people, so they live here.
 * Each archetype is the control but for one thing, so its column shows what that one thing does.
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
import { mulberry32 } from '../src/rules/rng';
import { NOTHING_BANKED, banked, newRun, type Banked, type Run, type RunOutcome } from '../src/rules/run';
import type { Encounter, PlayerView } from '../src/rules/types';
import {
  OUTCOMES,
  addTurnStats,
  clock,
  economyLines,
  emptyTurnStats,
  report,
  type MilestoneId,
  type Outcome,
  type Session,
  type TurnStats,
} from './economy-report';

/** Seconds the simulated person spends on each step. The same for every archetype, so only their choices differ. */
const PACE = {
  commit: 8, // read the hand and the shots in flight, and choose a commit (or a disengage)
  betweenFights: 6, // result, loot and jump screens
  newRun: 8, // destroyed or extract screen, then the ship screen
};

interface Archetype {
  label: string;
  pilot: PersonaId | null; // who flies your ship; null: the personas in turn, session by session
  extractAtStreak: number | null; // banks the haul at this streak; null: never for the streak alone
  extractBelowHull: number; // or, with a haul to bank, once hull falls below this share of the run's max hull
}

const ARCHETYPES = {
  control: { label: 'control', pilot: null, extractAtStreak: 5, extractBelowHull: 0.25 },
  defense: { label: 'defense first', pilot: 'quorne', extractAtStreak: 5, extractBelowHull: 0.25 }, // the Cagey captain flies
  trader: { label: 'trades damage', pilot: 'marrow', extractAtStreak: 5, extractBelowHull: 0.25 }, // the Reckless captain flies
  gambler: { label: 'pushes luck', pilot: null, extractAtStreak: null, extractBelowHull: 0.1 },
} satisfies Record<string, Archetype>;

type Kind = keyof typeof ARCHETYPES;
const KINDS = Object.keys(ARCHETYPES) as Kind[];

/** A fight still going after this many turns counts as a stalemate, and its run ends there. */
const MAX_TURNS = 60;

/** The personas fly your ship in turn, session by session, for an archetype with no pilot of its own. */
const PILOTS = Object.keys(PERSONAS) as PersonaId[];
const pilotFor = (kind: Kind, seed: number): PersonaId => ARCHETYPES[kind].pilot ?? PILOTS[(seed - 1) % PILOTS.length];

// ---------------------------------------------------------------------------
// The archetypes: what they choose between fights.

/** What a card is worth keeping: its cost plus half its damage. */
const worth = (id: CardId) => CARDS[id].cost + (CARDS[id].damage ?? 0) / 2;
const bestCard = (cards: CardId[]) => [...cards].sort((a, b) => worth(b) - worth(a))[0];

interface Player {
  /** The card it takes from a kill's loot. */
  pickLoot: (loot: CardId[]) => CardId;
  extract: Extractor;
}

/** Takes the loot card worth most, and extracts at its streak or, with a haul to bank, once worn down, stashing its best card. */
function playerFor(kind: Kind): Player {
  const a: Archetype = ARCHETYPES[kind];
  const wantsOut = (run: Run) =>
    (a.extractAtStreak !== null && run.streak >= a.extractAtStreak) || (run.haul > 0 && run.hp < run.maxHp * a.extractBelowHull);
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
/** Every fight opens with the hyperspace jump, offline: its short ETA, then the drop-out. */
const JUMP_SECONDS = (UI_TIMING.jump.offlineEtaMs + UI_TIMING.jump.dropMs) / 1000;
const names = (ids: CardId[]) => ids.map((id) => CARDS[id].name).join(', ');
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** The contact as the timeline names it: its captain and hull class. */
function contactName(e: Encounter): string {
  const p = e.pilots[1];
  const who = p.kind === 'npc' ? CAPTAINS[PERSONAS[p.persona].captain].name : p.kind === 'ghost' ? p.callsign : 'player';
  return `${who} ${HULLS[e.ships[1].hullClass].name}`;
}

async function playSession(kind: Kind, seed: number, limitSec: number): Promise<Session> {
  const seeds = mulberry32(seed); // each new run's seed: the same seeds, in order, for every archetype
  const player = playerFor(kind);
  const pilot = pilotFor(kind, seed);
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
    const seconds = JUMP_SECONDS + fight.stats.turns * TURN_SECONDS;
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
  const all = {} as Record<Kind, Session[]>;
  for (const kind of KINDS) {
    all[kind] = [];
    for (let seed = 1; seed <= o.sessions; seed++) all[kind].push(await playSession(kind, seed, o.minutes * 60));
  }
  const pilots = PILOTS.map((p) => `${PERSONAS[p].name} (${PERSONAS[p].captain})`).join(', ');
  const describe = (kind: Kind) => {
    const a: Archetype = ARCHETYPES[kind];
    const who = a.pilot ? `${PERSONAS[a.pilot].name} (${PERSONAS[a.pilot].captain}) flies` : 'the personas fly in turn';
    const hull = `below ${Math.round(a.extractBelowHull * 100)}% hull with a haul to bank`;
    const when = a.extractAtStreak === null ? `only ${hull}` : `at streak ${a.extractAtStreak}, or ${hull}`;
    return `  ${a.label}: ${who}; extracts ${when}.`;
  };
  const setup = [
    `SIMULATION: ${o.sessions} sessions of ${o.minutes} minutes per archetype (seeds 1–${o.sessions}), through the game's run loop.`,
    `The AI flies your ship (${pilots}). Every archetype gets the same run seeds in order on a seed, takes the loot card worth most, and stashes its best card.`,
    ...KINDS.map(describe),
    `Pace: commit ${PACE.commit}s, resolve ${UI_TIMING.resolvePauseMs / 1000}s, the jump into each fight ${JUMP_SECONDS}s, between fights ${PACE.betweenFights}s, new run ${PACE.newRun}s.`,
  ];
  const labels = Object.fromEntries(KINDS.map((k) => [k, ARCHETYPES[k].label]));
  console.log([...economyLines(), '', ...setup, ...report(all, o.show, labels)].join('\n'));
}
