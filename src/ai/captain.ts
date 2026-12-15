/**
 * The AI controller. One AI with adjustable values; CAPTAINS in the data file sets every one of them.
 * It sees only its PlayerView, the same as a human would. Its habits (where it heads,
 * when it shields, when it runs) are the tells a player can learn.
 */
import { CARDS, HULLS, TUNING, type CaptainDef, type CardDef, type CardId, type RangeIndex } from '../data/tuning';
import type { Controller } from '../rules/driver';
import type { Rng } from '../rules/rng';
import { firesAt } from '../rules/cards';
import { maxVolley } from '../rules/threat';
import type { Commit, Played, PlayerView } from '../rules/types';

const clampRange = (r: number): RangeIndex => Math.max(0, Math.min(2, r)) as RangeIndex;

const RANGES: readonly RangeIndex[] = [0, 1, 2];

/** Total weapon damage these cards fire at range r. */
function damageAt(cards: readonly CardId[], r: RangeIndex): number {
  return cards.map((id) => CARDS[id]).filter((c) => c.type === 'weapon' && firesAt(c, r)).reduce((a, c) => a + c.damage!, 0);
}

/** The range where this build's weapons hit hardest, counting closeBias damage per band closer. */
export function preferredRange(build: CardId[], closeBias: number): RangeIndex {
  let best: RangeIndex = 0;
  let bestScore = -Infinity;
  for (const r of RANGES) {
    const score = damageAt(build, r) + closeBias * r;
    if (score > bestScore) [best, bestScore] = [r, score];
  }
  return best;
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
    const score = maxVolley(v.me.hand, r, v.me.energy) + d.planAhead * share * damageAt(v.me.build, r) + d.closeBias * r;
    if (score > bestScore) [best, bestScore] = [r, score];
  }
  return best;
}

/** Bands a commit moves the ships toward each other (+) or apart (−). */
function moveOf(p: Played): number {
  return p.thrust * TUNING.thrust.move + p.cards.reduce((a, id) => a + (CARDS[id].move ?? 0), 0);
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

/**
 * A rough guess at what a deck fires in one turn when the hand is hidden: its best
 * weapons at `range` for `energy`, scaled by the share of the deck a hand holds.
 */
function expectedVolley(deck: readonly CardId[], range: RangeIndex, energy: number): number {
  const guns = deck
    .map((id) => CARDS[id])
    .filter((c) => c.type === 'weapon' && firesAt(c, range))
    .sort((a, b) => b.damage! / Math.max(1, b.cost) - a.damage! / Math.max(1, a.cost));
  let left = energy;
  let damage = 0;
  for (const g of guns) {
    if (g.cost > left) continue;
    left -= g.cost;
    damage += g.damage!;
  }
  return damage * Math.min(1, TUNING.handSize / Math.max(1, deck.length));
}

/** The most damage it thinks the enemy can fire this turn, from what its sensors show. */
function enemyThreat(v: PlayerView): number {
  const e = v.enemy;
  const energy = e.energy ?? TUNING.energyMax;
  if (e.hand) return maxVolley(e.hand, v.range, energy);
  const deck = e.deckList ?? (e.hullClass ? HULLS[e.hullClass].core : []);
  return expectedVolley(deck, v.range, energy);
}

export class Captain implements Controller {
  constructor(
    readonly def: CaptainDef,
    private rng: Rng,
  ) {}

  async commit(v: PlayerView): Promise<Commit> {
    const d = this.def;
    const hand = v.me.hand;
    let energy = v.me.energy;
    const chosen: number[] = [];
    let thrust: -1 | 0 | 1 = 0;
    let brace = false;
    const card = (i: number) => CARDS[hand[i]];
    const open = (pred: (c: CardDef) => boolean) =>
      hand.map((_, i) => i).filter((i) => !chosen.includes(i) && pred(card(i)) && card(i).cost <= energy);
    const take = (i: number) => {
      chosen.push(i);
      energy -= card(i).cost;
    };

    // 1. Move toward the range where this build hits hardest. A Scrambler stops it; a Web makes Thrust dearer.
    const target = targetRange(v, d);
    const thrustCost = TUNING.thrust.cost + v.me.tackle.web;
    let range = clampRange(v.range + v.me.tackle.tractor);
    const dir = Math.sign(target - range) as -1 | 0 | 1;
    if (dir !== 0 && !v.me.tackle.scramble && !(bothMoved(v) && this.rng() < d.yieldRate)) {
      const burn = open((c) => (c.move ?? 0) * dir > 0)[0];
      if (burn !== undefined && this.rng() < d.burnRate) {
        take(burn);
        range = clampRange(range + card(burn).move!);
      } else if (energy >= thrustCost) {
        thrust = dir;
        energy -= thrustCost;
        range = clampRange(range + dir);
      }
    }

    // 2. Every weapon that reaches the expected range, biggest first.
    const weapons = open((c) => c.type === 'weapon' && firesAt(c, range)).sort(
      (a, b) => card(b).damage! - card(a).damage!,
    );
    for (const i of weapons) if (card(i).cost <= energy) take(i);
    const firepower = chosen.reduce((a, i) => a + (card(i).damage ?? 0), 0);

    // 3. Lock on if there is something to fire.
    const lock = open((c) => (c.lock ?? 0) > 0)[0];
    if (firepower > 0 && lock !== undefined && this.rng() < d.lockRate) take(lock);

    // 4. Defense. Counter what lands this turn: Point Defense for missiles, a dodge for kinetic shots
    // (not while scrambled: Evasive Roll is a maneuver). Then a shield, more likely when hurt.
    const landing = v.incoming.filter((s) => s.landsIn === 0).map((s) => CARDS[s.card].kind);
    const canDodge = landing.includes('kinetic') && !v.me.tackle.scramble;
    const counter = open((c) => (landing.includes('missile') && !!c.pointDefense) || (canDodge && (c.dodge ?? 0) > 0))[0];
    if (counter !== undefined) take(counter);
    const hurt = v.me.hp / v.me.maxHp < d.hurtBelow;
    if (this.rng() < d.shieldBias + (hurt ? d.hurtShieldBonus : 0)) {
      const guard = open((c) => c.type === 'shield' || (canDodge && (c.dodge ?? 0) > 0)).sort(
        (a, b) => (card(b).shield ?? d.dodgeWorth) - (card(a).shield ?? d.dodgeWorth),
      )[0];
      if (guard !== undefined) take(guard);
      else if (energy >= TUNING.brace.cost) {
        brace = true;
        energy -= TUNING.brace.cost;
      }
    }

    // 5. Sensors, and anchoring once it is where it wants to be.
    const sensor = open((c) => (c.scan ?? 0) > 0 || (c.jam ?? 0) > 0)[0];
    if (sensor !== undefined && this.rng() < d.scanRate) take(sensor);
    const anchor = open((c) => !!c.anchor)[0];
    if (anchor !== undefined && v.range === target && this.rng() < d.anchorRate) take(anchor);

    // 6. Energy past the cap next turn would be lost: spend it on cards that change nothing here
    // (a weapon out of range, a maneuver that cannot move the ships further) or only help (a shield),
    // so the hand turns over.
    let overflow = energy + TUNING.energyPerTurn - TUNING.energyMax;
    const idle = open((c) => {
      if (c.type === 'maneuver') return !v.me.tackle.scramble && !c.anchor && clampRange(range + (c.move ?? 0)) === range;
      if (c.type === 'weapon' || c.type === 'tackle') return !firesAt(c, range);
      return c.type === 'shield' || (c.type === 'sensor' && !c.jam && !c.scan);
    }).sort((a, b) => card(a).cost - card(b).cost);
    for (const i of idle) {
      if (card(i).cost > overflow || card(i).cost > energy) break;
      overflow -= card(i).cost;
      take(i);
    }

    // 7. Run if the damage it expects, shots in flight included, past its own shields, is too much for its hull.
    const shield = (brace ? TUNING.brace.shield : 0) + chosen.reduce((a, i) => a + (card(i).shield ?? 0), 0);
    const inFlight = v.incoming.reduce((a, s) => a + s.damage, 0);
    const exposure = Math.max(0, inFlight + enemyThreat(v) - shield) * (d.threatNoiseMin + d.threatNoiseSpread * this.rng());
    if (v.disengage.blocked === null && exposure >= v.me.hp * d.disengageAt) {
      return { cards: [], thrust: 0, brace: false, disengage: true };
    }

    return { cards: chosen, thrust, brace, disengage: false };
  }
}
