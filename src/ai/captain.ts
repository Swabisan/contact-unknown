/**
 * The AI controller. One AI with adjustable values; CAPTAINS in the data file sets every one of them.
 * It sees only its PlayerView, the same as a human would.
 *
 * Each turn it first asks whether to run: it does when the enemy would destroy it faster than it
 * destroys them, by more than its courage allows. Otherwise it scores every commit it can afford
 * and plays the best. The captain's numbers are what it values, in points of damage dealt, so its
 * habits (where it heads, when it shields, when it banks, when it runs) are tells a player can learn.
 */
import {
  CAPTAINS,
  CARDS,
  HULLS,
  PERSONAS,
  TUNING,
  type CaptainDef,
  type CardDef,
  type CardId,
  type PersonaId,
  type RangeIndex,
  type WeaponKind,
} from '../data/tuning';
import { RANGES, clampRange } from '../rules/bands';
import { bestRange, damageAt, firesAt, flightOf, landsAtOnce, launchDamage } from '../rules/cards';
import type { CommitAnswer, Controller } from '../rules/driver';
import { EMPTY_COMMIT, commitCost, dodgesByMove, isHeld, validateCommit } from '../rules/encounter';
import { sum } from '../rules/math';
import type { Rng } from '../rules/rng';
import { maxVolley } from '../rules/threat';
import type { Commit, Pilot, Played, PlayerView, ShotView } from '../rules/types';

/** What a ship whose energy it cannot see is likely to have: halfway between one turn's charge and the cap. */
const TYPICAL_ENERGY = (TUNING.energyPerTurn + TUNING.energyMax) / 2;

/** A ship's hull when sensors don't show its class: the classes' average. */
const TYPICAL_HULL = sum(Object.values(HULLS).map((h) => h.hull)) / Object.keys(HULLS).length;

/**
 * Their hull, as far as it can tell: what sensors show from TUNING.reveal.hull on, else a guess from
 * what they do show: their class's hull, the hull a ship starts a fight with outside a run, less what
 * its hits have taken this encounter. Never below 1: they are still flying.
 */
export function enemyHull(v: PlayerView): number {
  if (v.enemy.hp !== null) return v.enemy.hp;
  const full = v.enemy.hullClass ? HULLS[v.enemy.hullClass].hull : TYPICAL_HULL;
  return Math.max(1, full - v.enemy.taken);
}

/** Total weapon damage these cards fire at range r. */
function deckDamageAt(cards: readonly CardId[], r: RangeIndex): number {
  return sum(cards.map((id) => damageAt(CARDS[id], r)));
}

/** The range where this build's weapons hit hardest, counting closeBias damage per band closer. */
export function preferredRange(build: CardId[], closeBias: number): RangeIndex {
  let best: RangeIndex = 0;
  let bestScore = -Infinity;
  for (const r of RANGES) {
    const score = deckDamageAt(build, r) + closeBias * r;
    if (score > bestScore) [best, bestScore] = [r, score];
  }
  return best;
}

/**
 * A rough guess at what a deck fires in one turn when the hand is hidden: its best
 * weapons at `range` for `energy`, scaled by the share of the deck a hand holds.
 * With `atOnce`, only weapons whose shots land the turn they fire at `range`.
 */
function expectedVolley(deck: readonly CardId[], range: RangeIndex, energy: number, deckSize = deck.length, atOnce = false): number {
  const guns = deck
    .map((id) => CARDS[id])
    .filter((c) => firesAt(c, range) && c.type === 'weapon' && (!atOnce || landsAtOnce(c, range)))
    .sort((a, b) => damageAt(b, range) / Math.max(1, b.cost) - damageAt(a, range) / Math.max(1, a.cost));
  let left = energy;
  let damage = 0;
  for (const g of guns) {
    if (g.cost > left) continue;
    left -= g.cost;
    damage += damageAt(g, range);
  }
  return damage * Math.min(1, TUNING.handSize / Math.max(1, deckSize));
}

/** The enemy's deck as far as its sensors show: the list, or else its hull class's core cards, standing for a full deck. */
function enemyDeck(v: PlayerView): { cards: readonly CardId[]; size: number } {
  if (v.enemy.deckList) return { cards: v.enemy.deckList, size: v.enemy.deckList.length };
  return { cards: v.enemy.hullClass ? HULLS[v.enemy.hullClass].core : [], size: TUNING.deckSize };
}

/** What a deck deals in a typical turn, averaged over the ranges: ships contest the range, so neither gets its best for long. */
function damagePerTurn(deck: readonly CardId[], size = deck.length): number {
  return sum(RANGES.map((r) => expectedVolley(deck, r, TUNING.energyPerTurn, size))) / RANGES.length;
}

/**
 * The range to head for: where its hand can fire hardest now, plus planAhead times what
 * a hand from its deck fires there on average, plus closeBias per band closer. Heading
 * for the hand keeps it from holding weapons it can never fire.
 */
function targetRange(v: PlayerView, d: CaptainDef): RangeIndex {
  const share = TUNING.handSize / Math.max(1, v.me.build.length);
  let best = v.range;
  let bestScore = -Infinity;
  for (const r of RANGES) {
    const score = maxVolley(v.me.hand, r, v.me.energy) + d.planAhead * share * deckDamageAt(v.me.build, r) + d.closeBias * r;
    if (score > bestScore) [best, bestScore] = [r, score];
  }
  return best;
}

/**
 * Where it reads the enemy to be heading: where its hand can fire hardest once that shows,
 * else where its deck list (or its hull class's core cards) fires hardest.
 */
function enemyTarget(v: PlayerView): RangeIndex {
  const deck = enemyDeck(v);
  let best = v.range;
  let bestScore = -Infinity;
  for (const r of RANGES) {
    const hand = v.enemy.hand ? maxVolley(v.enemy.hand, r, v.enemy.energy ?? TUNING.energyMax) : 0;
    const score = hand + deckDamageAt(deck.cards, r) * (TUNING.handSize / deck.size);
    if (score > bestScore) [best, bestScore] = [r, score];
  }
  return best;
}

/** Bands a commit moves the ships toward each other (+) or apart (−). */
function moveOf(p: Played): number {
  return p.thrust * TUNING.thrust.move + sum(p.cards.map((id) => CARDS[id].move ?? 0));
}

/**
 * Last turn both ships moved: they pulled against each other, or overshot together
 * (both ships' moves add up). Pushing again would repeat it.
 */
function bothMoved(v: PlayerView): boolean {
  const last = v.lastReveal;
  if (!last || [...last.mine.cards, ...last.theirs.cards].some((id) => CARDS[id].anchor)) return false;
  return moveOf(last.mine) !== 0 && moveOf(last.theirs) !== 0;
}

/** Damage of the `n` hardest shots in `shots`. */
const hardest = (shots: ShotView[], n: number) => sum(shots.map((s) => s.damage).sort((a, b) => b - a).slice(0, n));

const isKinetic = (s: ShotView) => CARDS[s.card].kind === 'kinetic';

/** Kinetic shots a commit of its own dodges: its cards' (Evasive Roll) and its move's, unless Tackle holds the ship (dodgesByMove). */
const dodgesOf = (v: PlayerView, defs: readonly CardDef[], thrust: number) =>
  sum(defs.map((x) => x.dodge ?? 0)) + dodgesByMove(thrust, defs, v.range, v.me.tackle);

/** What a commit's Point Defense and dodges stop of the shots `landing`. */
function countered(v: PlayerView, defs: readonly CardDef[], thrust: number, landing: ShotView[]): number {
  const of = (kind: WeaponKind) => landing.filter((s) => CARDS[s.card].kind === kind);
  return hardest(of('missile'), sum(defs.map((x) => x.intercept ?? 0))) + hardest(of('kinetic'), dodgesOf(v, defs, thrust));
}

/** A move of its own could dodge a shot landing now: one is kinetic, and no Tackle holds it, or its hand has a Jammer to break it. */
function couldDodgeByMove(v: PlayerView): boolean {
  if (TUNING.moveDodge <= 0 || !v.incoming.some((s) => s.landsIn === 0 && isKinetic(s))) return false;
  return !isHeld(v.me.tackle) || v.me.hand.some((id) => CARDS[id].jam);
}

/** The most damage a move of the target's would dodge of the `shots` landing `turn` turns from now (TUNING.moveDodge). */
const dodgeable = (shots: ShotView[], turn: number) => hardest(shots.filter((s) => s.landsIn === turn && isKinetic(s)), TUNING.moveDodge);

/** The hardest kinetic shot the enemy could fire at `r` that lands at once (at Close): from their hand once seen, else their deck. */
function kineticAtOnce(v: PlayerView, r: RangeIndex): number {
  const cards = v.enemy.hand ?? enemyDeck(v).cards;
  return Math.max(0, ...cards.map((id) => CARDS[id]).filter((c) => c.kind === 'kinetic' && landsAtOnce(c, r)).map((c) => damageAt(c, r)));
}

/** Every commit of cards, Thrust and Brace: up to 2^5 card sets × 3 × 2. */
function* allCommits(handSize: number): Generator<Commit> {
  for (let mask = 0; mask < 1 << handSize; mask++) {
    const cards = [...Array(handSize).keys()].filter((i) => mask & (1 << i));
    for (const thrust of [0, 1, -1] as const) {
      for (const brace of [false, true]) yield { cards, thrust, brace, disengage: false };
    }
  }
}

/** The AI flying an NPC: the captain its persona flies by. */
export function npcCaptain(persona: PersonaId, rng: Rng): Captain {
  return new Captain(CAPTAINS[PERSONAS[persona].captain], rng);
}

/** The AI flying a pilot that isn't a person: an NPC's persona's captain, or the captain a ghost was given. */
export function captainFor(pilot: Pilot, rng: Rng): Captain {
  if (pilot.kind === 'npc') return npcCaptain(pilot.persona, rng);
  if (pilot.kind === 'ghost') return new Captain(CAPTAINS[pilot.captain], rng);
  throw new Error('a human pilot has no captain');
}

export class Captain implements Controller {
  constructor(
    readonly def: CaptainDef,
    private rng: Rng,
  ) {}

  async commit(v: PlayerView): Promise<CommitAnswer> {
    if (this.shouldRun(v)) return { ...EMPTY_COMMIT, disengage: true };
    const target = targetRange(v, this.def);
    if (this.wantsRedraw(v, target)) return { redraw: true };
    const theirTarget = v.enemy.tackle.scramble ? null : enemyTarget(v);
    // It may hold still after both ships moved, but not when a move would dodge a kinetic shot landing now.
    const stay = !couldDodgeByMove(v) && bothMoved(v) && this.rng() < this.def.yieldRate;
    let best: Commit = { ...EMPTY_COMMIT };
    let bestScore = -Infinity;
    for (const c of allCommits(v.me.hand.length)) {
      if (validateCommit(v.me, c, v.disengage.blocked)) continue;
      if (stay && (c.thrust !== 0 || c.cards.some((i) => CARDS[v.me.hand[i]].move))) continue;
      const score = this.score(v, c, target, theirTarget);
      if (score > bestScore) [best, bestScore] = [c, score];
    }
    return best;
  }

  /**
   * Run when the shots landing this turn would destroy it, past what its hand can stop, or
   * when it has fewer than runHorizon turns of hull left and the enemy would destroy it
   * `courage` times faster than it destroys them. Each side's damage per turn is what it has
   * dealt so far this encounter (the hull each ship lost since it started, not since its max: in
   * a run, ships start fights hurt), with priorTurns turns of its read of the deck. Their hull
   * left is its guess (enemyHull) until sensors show it.
   */
  private shouldRun(v: PlayerView): boolean {
    if (v.disengage.blocked) return false;
    const d = this.def;
    const noise = d.threatNoiseMin + d.threatNoiseSpread * this.rng();
    // Only what lands this turn forces the choice now: it can still outrun later shots next turn.
    const landing = sum(v.incoming.filter((s) => s.landsIn === 0).map((s) => s.damage));
    const inFlight = Math.max(0, landing - this.stoppable(v)) * noise;
    if (inFlight >= v.me.hp) return true;
    const played = v.turn - 1;
    const rate = (dealt: number, read: number) => Math.max(0.5, (dealt + d.priorTurns * read) / (played + d.priorTurns));
    const deck = enemyDeck(v);
    const theirs = rate(v.me.startHp - v.me.hp, damagePerTurn(deck.cards, deck.size)) * noise;
    const mine = rate(v.enemy.taken, damagePerTurn(v.me.build));
    const myLife = (v.me.hp - inFlight) / theirs;
    const theirLife = Math.max(0, enemyHull(v) - sum(v.outgoing.map((s) => s.damage))) / mine;
    return myLife < d.runHorizon && theirLife > d.courage * myLife;
  }

  /**
   * Trade the hand for a new one when it can fire less than redrawBelow where the ship
   * is or where it heads, unless it holds counters for shots landing this turn. It keeps
   * enough energy to play something from the new hand.
   */
  private wantsRedraw(v: PlayerView, target: RangeIndex): boolean {
    const rr = v.me.redraw;
    if (rr.used || v.me.energy < rr.cost + 1) return false;
    if (this.stoppable(v) > 0) return false;
    const fire = Math.max(maxVolley(v.me.hand, v.range, v.me.energy), maxVolley(v.me.hand, target, v.me.energy));
    return fire < this.def.redrawBelow;
  }

  /** The most it could stop of the shots landing this turn: Point Defense, dodges (a move's too) and shields, energy allowing. */
  private stoppable(v: PlayerView): number {
    const landing = v.incoming.filter((s) => s.landsIn === 0);
    // Thrust stops something only by dodging a kinetic shot.
    const thrusts = couldDodgeByMove(v);
    let best = 0;
    for (const c of allCommits(v.me.hand.length)) {
      if ((c.thrust !== 0 && !thrusts) || validateCommit(v.me, c, null)) continue;
      const defs = c.cards.map((i) => CARDS[v.me.hand[i]]);
      const stopped = countered(v, defs, c.thrust, landing);
      const shield = (c.brace ? TUNING.brace.shield : 0) + sum(defs.map((x) => x.shield ?? 0));
      best = Math.max(best, stopped + Math.min(shield, sum(landing.map((s) => s.damage)) - stopped));
    }
    return best;
  }

  /**
   * What this commit is worth to the captain, in points of damage dealt. Where the turn
   * ends depends on the enemy's move too, so the range-dependent part is weighed over two
   * outcomes: the enemy holds still, or (as much as it trusts its read, readMoves) it
   * thrusts toward the range its cards favor from where this commit would leave the range,
   * countering a move that pushes it out of that range.
   */
  private score(v: PlayerView, c: Commit, target: RangeIndex, theirTarget: RangeIndex | null): number {
    const d = this.def;
    const defs = c.cards.map((i) => CARDS[v.me.hand[i]]);
    const has = (f: (x: (typeof defs)[number]) => unknown) => defs.some(f);
    const anchored = has((x) => x.anchor);
    const breaks = has((x) => x.jam);
    const pull = breaks ? 0 : v.me.tackle.tractor;
    const move = c.thrust * TUNING.thrust.move + sum(defs.map((x) => x.move ?? 0));
    const still = anchored ? v.range : clampRange(v.range + move + pull);
    const repeat = anchored || theirTarget === null ? still : clampRange(still + Math.sign(theirTarget - still) * TUNING.thrust.move);

    const lock = sum(defs.map((x) => x.lock ?? 0));
    const landing = v.incoming.filter((s) => s.landsIn === 0);
    const stopped = countered(v, defs, c.thrust, landing);
    // Dodges the kinetic shots landing now leave over, for one fired at Close that lands at once.
    const spare = Math.max(0, dodgesOf(v, defs, c.thrust) - landing.filter(isKinetic).length);
    const shield = (c.brace ? TUNING.brace.shield : 0) + sum(defs.map((x) => x.shield ?? 0));
    const hurt = v.me.hp < v.me.startHp * d.hurtBelow;
    const theirHull = enemyHull(v);
    const guardWorth = d.guardWorth + (hurt ? d.hurtGuardBonus : 0);

    /** The part of the score that depends on the range the turn ends at, and on whether the enemy moves this turn. */
    const atRange = (r: RangeIndex, theyMove: boolean) => {
      // Attack: what it launches there, less what it expects the enemy to dodge by moving, and whether
      // what lands this turn finishes them.
      const fired: ShotView[] = c.cards
        .map((i) => v.me.hand[i])
        .filter((id) => CARDS[id].type === 'weapon' && firesAt(CARDS[id], r))
        .map((card) => ({ card, damage: launchDamage(CARDS[card], r, lock), landsIn: flightOf(CARDS[card], r) }));
      const shots = [...v.outgoing, ...fired];
      const tackles = defs.filter((x) => x.type === 'tackle' && firesAt(x, r));
      // Tackle pins them, so nothing is dodged: this turn if it landed last turn, next turn if this commit lands one.
      const dodgesNow = theyMove && !isHeld(v.enemy.tackle);
      const dodgedNow = dodgesNow ? dodgeable(shots, 0) : 0;
      const later = [...new Set(shots.map((s) => s.landsIn))].filter((turn) => turn > (tackles.length ? 1 : 0));
      const dodgedLater = d.expectDodge * sum(later.map((turn) => dodgeable(shots, turn)));
      // The shots it fired earlier that land now are dodged or not whatever it commits, so they don't count here.
      const attack = sum(fired.map((s) => s.damage)) - dodgedLater - (dodgedNow - (dodgesNow ? dodgeable(v.outgoing, 0) : 0));
      const landsNow = sum(shots.filter((s) => s.landsIn === 0).map((s) => s.damage)) - dodgedNow;
      const finish = landsNow >= theirHull ? d.finishWorth : 0;
      // Guard: what counters and shields stop of the shots landing now, and of a volley it expects there that
      // lands at once (energy, and kinetic at Close, where a spare dodge meets the hardest kinetic shot).
      const seen = !!v.enemy.hand;
      const fear = seen
        ? maxVolley(v.enemy.hand!, r, v.enemy.energy ?? TUNING.energyMax, true)
        : d.closeFear * expectedVolley(enemyDeck(v).cards, r, v.enemy.energy ?? TYPICAL_ENERGY, enemyDeck(v).size, true);
      const juked = spare > 0 ? Math.min(fear, spare * kineticAtOnce(v, r) * (seen ? 1 : d.closeFear)) : 0;
      const blocked = stopped + juked + Math.min(shield, sum(landing.map((s) => s.damage)) - stopped + fear - juked);
      // Range: ending away from where it heads costs; Station Keep there also holds the enemy.
      const range = -d.rangeWorth * Math.abs(r - target) + (anchored && r === target ? d.rangeWorth / 2 : 0);
      // Tackle, for what it does to their movement: a Scrambler, half for a Web, and half for a Tractor when it
      // wants them closer. What any of them is worth to its kinetic shots is in the attack above.
      const tackle = sum(tackles.map((x) => (x.scramble ? d.tackleWorth : x.web ? d.tackleWorth / 2 : target > r ? d.tackleWorth / 2 : 0)));
      return attack + finish + guardWorth * blocked + range + tackle;
    };
    const p = repeat === still ? 0 : d.readMoves;
    const ranged = (1 - p) * atRange(still, false) + p * atRange(repeat, true);

    // Energy carried into next turn (what the cap would waste is worth nothing), sensors, turning the hand
    // over, and weapons kept in hand for the range where they hit hardest.
    const left = v.me.energy - commitCost(v.me.hand, c, v.me.tackle);
    const bank = d.bankWorth * Math.min(left, TUNING.energyMax - TUNING.energyPerTurn);
    const scan = has((x) => x.scan) && v.revealLevel < TUNING.reveal.max ? d.scanWorth : 0;
    const jam = breaks ? d.jamWorth : 0;
    const cycle = d.cycleWorth * c.cards.length;
    const kept = v.me.hand.filter((id, i) => CARDS[id].type === 'weapon' && !c.cards.includes(i)).map((id) => CARDS[id]);
    const hold = d.holdWorth * sum(kept.map((w) => damageAt(w, bestRange(w))));

    return ranged + bank + scan + jam + cycle + hold;
  }
}
