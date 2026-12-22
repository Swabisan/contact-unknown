/**
 * The economy report for scripts/economy-sim.ts: the economy's sources and sinks, read from tuning.ts,
 * and the tables over each player's sessions. A Session is what one session of play tallies.
 */
import { CAPTAINS, CARDS, HULLS, PERSONAS, RANGE_NAMES, RUN, TUNING, type CardId, type HullClassId, type PersonaId } from '../src/data/tuning';
import { RANGES } from '../src/rules/bands';
import { damageAt, firesAt } from '../src/rules/cards';
import { sum } from '../src/rules/math';
import { haulAt, runHull } from '../src/rules/run';

export type Kind = string;

// ---------------------------------------------------------------------------
// What a session tallies.

export interface TurnStats {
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

export const emptyTurnStats = (): TurnStats => ({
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

export function addTurnStats(into: TurnStats, from: TurnStats) {
  for (const k of Object.keys(into) as (keyof TurnStats)[]) into[k] += from[k];
}

export const MILESTONES = [
  ['win', 'first win (streak 1)'],
  ['loot', 'first kill (the haul starts, a loot card joins the deck)'],
  ['streak3', 'streak 3'],
  ['streak5', 'streak 5'],
  ['bigDeck', `deck grows to ${TUNING.deckSize + 3} cards`],
  ['extract', 'first extraction (haul banked, stash card earned)'],
  ['stashRun', 'first run that starts with a stash card'],
  ['disengage', 'first time it disengages (pays the toll in hull)'],
  ['destroyed', 'first time destroyed (build, haul and streak lost)'],
] as const;
export type MilestoneId = (typeof MILESTONES)[number][0];

/** How a fight ended for the run (RunOutcome's kinds), or a stalemate: still going after the turn cap. */
export const OUTCOMES = ['kill', 'enemyRan', 'youRan', 'bothRan', 'destroyed', 'stalemate'] as const;
export type Outcome = (typeof OUTCOMES)[number];

export interface Session {
  firsts: Partial<Record<MilestoneId, number>>; // seconds into the session
  stats: TurnStats;
  outcomes: Record<Outcome, number>;
  encounters: number;
  encounterTurns: number;
  runs: number;
  extracted: number;
  banked: number; // haul banked, summed over extractions
  best: number; // the best score when time runs out
  bestStreak: number;
  streakAtEnd: number;
  deckAtEnd: number;
  hullLostAtEnd: number; // the current run's hull lost, when time runs out
  wins: number;
  lootedWins: number; // wins that brought a card
  looted: CardId[];
  leftInHand: Partial<Record<CardId, number>>; // hand cards not committed, counted every turn
  timeline: string[];
}

export const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

// ---------------------------------------------------------------------------
// Sources and sinks.

const WEAPONS = Object.values(CARDS).filter((c) => c.type === 'weapon');
const HULL_IDS = Object.keys(HULLS) as HullClassId[];
/** Encounters whose kill pay the report lists. */
const PAY_SHOWN = 5;
const captainName = (p: PersonaId) => CAPTAINS[PERSONAS[p].captain].name;

export function economyLines(): string[] {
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
  const C = RUN.contact;
  const pay = Array.from({ length: PAY_SHOWN }, (_, i) => haulAt(i + 1));
  const tiers = RUN.tiers.map((t) => `from ${t.from}: ${t.hulls.map((h) => HULLS[h].name).join(', ')} (${[...new Set(t.personas.map(captainName))].join(', ')})`);
  return [
    'ECONOMY (numbers from src/data/tuning.ts)',
    '',
    'In a fight',
    '  Sources',
    `    energy       +${TUNING.energyPerTurn} a turn, starts at 0, unspent energy carries over up to ${TUNING.energyMax}`,
    `    cards        hand refills to ${TUNING.handSize} a turn from a ${TUNING.deckSize}-card deck; played cards reshuffle back in, so playing never uses a card up`,
    `    hull         a run's, at its start (${RUN.hullScale}× the class's): ${HULL_IDS.map((h) => `${HULLS[h].name} ${runHull(h)}`).join(' · ')}; nothing repairs it`,
    `    shields      this turn only: Brace ${TUNING.brace.shield} (${e(TUNING.brace.cost)}) · ${shields.join(' · ')}`,
    `    information  reveal level ${R.byRange.join('/')} at ${RANGE_NAMES.join('/')}; ${scan?.name} +${scan?.scan} next turn; max ${R.max}`,
    '  Sinks',
    `    energy       cards cost ${costs[0]}–${costs[costs.length - 1]} · Thrust ${TUNING.thrust.cost} · Brace ${TUNING.brace.cost}`,
    `    hull         ${weapons.join(' · ')}${lock ? ` · ${lock.name} +${lock.lock} per weapon (${e(lock.cost)})` : ''}`,
    `    escape       disengage tolls ${TUNING.disengage.toll.join('/')} hull at ${RANGE_NAMES.join('/')}, allowed out to ${RANGE_NAMES[TUNING.disengage.closest]}; hull stays lost for the run`,
    `    information  ${jam?.name}: the enemy's level −${jam?.jam} next turn, and its sensors fail this turn`,
    "Across a run (the game's run loop, src/rules/run.ts)",
    '  Sources',
    `    loot         a kill offers ${RUN.lootChoices} different cards of the enemy's deck, to take 1 · enemy disengages: a win (streak +1) with nothing attached`,
    `    streak/haul  +1 streak per win; a kill at encounter n adds ${RUN.haul.first} × ${RUN.haul.growth}^(n−1) to the haul: ${pay.join(', ')} at encounters 1–${PAY_SHOWN}`,
    RUN.stash
      ? '    stash        extracting stashes 1 deck card, added to every new run until the next extraction replaces it; dying keeps it'
      : '    stash        off: extracting banks the score only',
    '    score        extracting banks the haul; the best score is the best haul banked',
    '  Sinks',
    '    hull         damage and disengage tolls stay lost for the run (no repair exists)',
    '    everything   destroyed (hull 0): build, haul and streak are gone',
    '  Escalation',
    `    contacts     arrive with ${Math.round(C.arriveMin * 100)}–${Math.round(C.arriveMax * 100)}% of ${C.hullScale}× their class's hull`,
    `    tiers        by encounter number, ${tiers.join(' · ')}`,
    '  Nothing is bought: there is no currency and no shop (LATER.md).',
    '',
    'WHEN ENERGY FIRST AFFORDS EACH CARD (starting from 0, saving everything)',
    ...costs.map((cost) => {
      const list = cards.filter((c) => c.cost === cost).map((c) => c.name);
      return `  cost ${cost}: ${firstTurn(cost).padEnd(8)} ${list.join(', ')}`;
    }),
    `  most energy in one turn: ${TUNING.energyMax} (${firstTurn(TUNING.energyMax)}); income past the cap is lost`,
  ];
}

// ---------------------------------------------------------------------------
// The tables over each player's sessions.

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

function table(rows: string[][], head: string[]): string[] {
  const widths = head.map((_, i) => Math.max(...[head, ...rows].map((r) => r[i].length)));
  return [head, ...rows].map((r) => `  ${r.map((cell, i) => (i < r.length - 1 ? cell.padEnd(widths[i]) : cell)).join('   ')}`);
}

function totals(ss: Session[]): TurnStats {
  const t = emptyTurnStats();
  for (const s of ss) addTurnStats(t, s.stats);
  return t;
}

/** The cards each player most often left in hand, as shares of all its cards left over. */
function leftInHand(all: Record<Kind, Session[]>, labels: Record<Kind, string>): string[] {
  const w = Math.max(...Object.keys(all).map((k) => labels[k].length));
  return Object.keys(all).map((kind) => {
    const counts: Partial<Record<CardId, number>> = {};
    for (const s of all[kind]) for (const [id, n] of Object.entries(s.leftInHand)) counts[id as CardId] = (counts[id as CardId] ?? 0) + n;
    const total = sum(Object.values(counts));
    const top = (Object.entries(counts) as [CardId, number][]).sort((a, b) => b[1] - a[1]).slice(0, 6);
    return `  ${labels[kind].padEnd(w)}  ${top.map(([id, n]) => `${CARDS[id].name} ${pct(n, total)}`).join(' · ')}`;
  });
}

/** The per-session tables comparing the players, then session `show`'s timeline for each. */
export function report(all: Record<Kind, Session[]>, show: number, labels: Record<Kind, string>): string[] {
  const kinds = Object.keys(all);
  const both = (f: (s: Session[]) => string): string[] => kinds.map((k) => f(all[k]));
  const per = (f: (s: Session) => number, digits = 1) => (ss: Session[]) => fixed(avg(ss.map(f)), digits);
  const total = (f: (s: Session) => number) => (ss: Session[]) => sum(ss.map(f));
  const outcome = (o: Outcome) => (ss: Session[]) => pct(total((s) => s.outcomes[o])(ss), total((s) => s.encounters)(ss));
  const turnShare = (k: keyof TurnStats, of: keyof TurnStats) => (ss: Session[]) => pct(totals(ss)[k], totals(ss)[of]);
  const head = ['', ...kinds.map((k) => labels[k])];

  return [
    '',
    'Per session',
    ...table(
      [
        ['fights finished', ...both(per((s) => s.encounters))],
        ['turns per fight', ...both((ss) => fixed(total((s) => s.encounterTurns)(ss) / total((s) => s.encounters)(ss)))],
        ['won: enemy hull destroyed', ...both(outcome('kill'))],
        ['won: enemy disengaged', ...both(outcome('enemyRan'))],
        ['you disengaged', ...both(outcome('youRan'))],
        ['both disengaged', ...both(outcome('bothRan'))],
        ['you were destroyed', ...both(outcome('destroyed'))],
        ['stalemate', ...both(outcome('stalemate'))],
        ['runs started', ...both(per((s) => s.runs))],
        ['extractions', ...both(per((s) => s.extracted))],
        ['haul banked', ...both(per((s) => s.banked, 0))],
        ['best score', ...both(per((s) => s.best, 0))],
        ['best streak', ...both(per((s) => s.bestStreak))],
        ['deck size at the end', ...both(per((s) => s.deckAtEnd))],
        ['hull lost, current run', ...both(per((s) => s.hullLostAtEnd))],
        ['loot cards per win', ...both((ss) => fixed(total((s) => s.looted.length)(ss) / total((s) => s.wins)(ss)))],
        ['wins that loot nothing', ...both((ss) => pct(total((s) => s.wins - s.lootedWins)(ss), total((s) => s.wins)(ss)))],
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
    'Signs of running out of things to do (per turn, your ship as the AI flies it)',
    ...table(
      [
        ['no weapon in hand fires here or one band away', ...both(turnShare('noShot', 'turns'))],
        ['committed nothing at all', ...both(turnShare('idle', 'turns'))],
        ['energy income lost to the cap', ...both((ss) => pct(totals(ss).energyLost, totals(ss).turns * TUNING.energyPerTurn))],
        ['energy spent per turn', ...both((ss) => fixed(totals(ss).energySpent / totals(ss).turns))],
        ['cards left in hand after committing', ...both((ss) => fixed(totals(ss).cardsLeft / totals(ss).turns))],
        ['weapons played out of range', ...both(turnShare('offRange', 'fired'))],
      ],
      head,
    ),
    '',
    'Cards most often left in hand after committing (share of all cards left over)',
    ...leftInHand(all, labels),
    ...kinds.flatMap((kind) => ['', `Session ${show}, ${labels[kind]}:`, ...all[kind][show - 1].timeline]),
  ];
}
