/**
 * The AI controller. One AI with adjustable values; CAPTAINS in the data file sets every one of them.
 * It sees only its PlayerView, the same as a human would. Its habits (where it heads,
 * when it shields, when it runs) are the tells a player can learn.
 */
import { CARDS, HULLS, TUNING, type CaptainDef, type CardDef, type CardId, type RangeIndex } from '../data/tuning';
import type { Controller } from '../rules/driver';
import type { Rng } from '../rules/rng';
import { maxVolley } from '../rules/threat';
import type { Commit, Played, PlayerView } from '../rules/types';

const clampRange = (r: number): RangeIndex => Math.max(0, Math.min(2, r)) as RangeIndex;

/** The range where this build's weapons hit hardest, counting closeBias damage per band closer. */
export function preferredRange(build: CardId[], closeBias: number): RangeIndex {
  let best: RangeIndex = 0;
  let bestScore = -Infinity;
  for (const r of [0, 1, 2] as RangeIndex[]) {
    const dmg = build.map((id) => CARDS[id]).filter((c) => c.ranges?.includes(r)).reduce((a, c) => a + c.damage!, 0);
    const score = dmg + closeBias * r;
    if (score > bestScore) [best, bestScore] = [r, score];
  }
  return best;
}

/** Bands a commit moves the ships toward each other (+) or apart (−). */
function moveOf(p: Played): number {
  return p.thrust * TUNING.thrust.move + p.cards.reduce((a, id) => a + (CARDS[id].move ?? 0), 0);
}

/** Last turn both ships pushed the range opposite ways, so it did not change. */
function tugOfWar(v: PlayerView): boolean {
  const last = v.lastReveal;
  if (!last || [...last.mine.cards, ...last.theirs.cards].some((id) => CARDS[id].anchor)) return false;
  const mine = moveOf(last.mine);
  return mine !== 0 && Math.sign(moveOf(last.theirs)) === -Math.sign(mine);
}

/**
 * A rough guess at what a deck fires in one turn when the hand is hidden: its best
 * weapons at `range` for `energy`, scaled by the share of the deck a hand holds.
 */
function expectedVolley(deck: readonly CardId[], range: RangeIndex, energy: number): number {
  const guns = deck
    .map((id) => CARDS[id])
    .filter((c) => c.type === 'weapon' && c.ranges!.includes(range))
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

    // 1. Move toward the range where this build hits hardest.
    const target = preferredRange(v.me.build, d.closeBias);
    let range = v.range;
    const dir = Math.sign(target - range) as -1 | 0 | 1;
    if (dir !== 0 && !(tugOfWar(v) && this.rng() < d.yieldRate)) {
      const burn = open((c) => (c.move ?? 0) * dir > 0)[0];
      if (burn !== undefined && this.rng() < d.burnRate) {
        take(burn);
        range = clampRange(range + card(burn).move!);
      } else if (energy >= TUNING.thrust.cost) {
        thrust = dir;
        energy -= TUNING.thrust.cost;
        range = clampRange(range + dir);
      }
    }

    // 2. Every weapon that reaches the expected range, biggest first.
    const weapons = open((c) => c.type === 'weapon' && c.ranges!.includes(range)).sort(
      (a, b) => card(b).damage! - card(a).damage!,
    );
    for (const i of weapons) if (card(i).cost <= energy) take(i);
    const firepower = chosen.reduce((a, i) => a + (card(i).damage ?? 0), 0);

    // 3. Lock on if there is something to fire.
    const lock = open((c) => (c.lock ?? 0) > 0)[0];
    if (firepower > 0 && lock !== undefined && this.rng() < d.lockRate) take(lock);

    // 4. Defense, more likely when hurt.
    const hurt = v.me.hp / v.me.maxHp < d.hurtBelow;
    if (this.rng() < d.shieldBias + (hurt ? d.hurtShieldBonus : 0)) {
      const guard = open((c) => c.type === 'shield' || (c.dodge ?? 0) > 0).sort(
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

    // 6. Run if the damage it expects, past its own shields, is too much for its hull.
    const shield = (brace ? TUNING.brace.shield : 0) + chosen.reduce((a, i) => a + (card(i).shield ?? 0), 0);
    const exposure = Math.max(0, enemyThreat(v) - shield) * (d.threatNoiseMin + d.threatNoiseSpread * this.rng());
    if (v.disengage.blocked === null && exposure >= v.me.hp * d.disengageAt) {
      return { cards: [], thrust: 0, brace: false, disengage: true };
    }

    return { cards: chosen, thrust, brace, disengage: false };
  }
}
