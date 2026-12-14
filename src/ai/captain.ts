/**
 * The AI controller. One AI with adjustable values; CAPTAINS in the data file sets them.
 * It sees only its PlayerView, the same as a human would.
 * It bluffs with decoys only when its hand is weak, so its signature is a tell you can learn.
 */
import { CARDS, TUNING, type CaptainDef, type CardDef, type CardId, type RangeIndex } from '../data/tuning';
import type { Controller } from '../rules/driver';
import type { Rng } from '../rules/rng';
import type { Commit, Decision, DisengagePayment, Played, PlayerView } from '../rules/types';

const clampRange = (r: number): RangeIndex => Math.max(0, Math.min(2, r)) as RangeIndex;

/** The range where this build's weapons hit hardest, tie-broken toward close by closeBias. */
export function preferredRange(build: CardId[], closeBias: number): RangeIndex {
  let best: RangeIndex = 0;
  let bestScore = -Infinity;
  for (const r of [0, 1, 2] as RangeIndex[]) {
    const dmg = build.map((id) => CARDS[id]).filter((c) => c.ranges?.includes(r)).reduce((a, c) => a + c.damage!, 0);
    const score = dmg + closeBias * r * 0.5;
    if (score > bestScore) [best, bestScore] = [r, score];
  }
  return best;
}

function damageAt(p: Played, range: RangeIndex): number {
  return p.cards.map((id) => CARDS[id]).filter((c) => c.ranges?.includes(range)).reduce((a, c) => a + c.damage!, 0);
}

function cardValue(id: CardId): number {
  const c = CARDS[id];
  return c.type === 'decoy' ? 0 : c.cost + (c.damage ?? 0) / 2;
}

export class Captain implements Controller {
  constructor(
    readonly def: CaptainDef,
    private rng: Rng,
  ) {}

  async commit(v: PlayerView): Promise<Commit> {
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
    const target = preferredRange(v.me.build, this.def.closeBias);
    let range = v.range;
    const dir = Math.sign(target - range) as -1 | 0 | 1;
    if (dir !== 0) {
      const burn = open((c) => (c.move ?? 0) * dir > 0)[0];
      if (burn !== undefined && this.rng() < 0.7) {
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
    if (firepower > 0 && lock !== undefined && this.rng() < 0.6) take(lock);

    // 4. Defense, more likely when hurt.
    const hurt = v.me.hp / v.me.maxHp < 0.5;
    if (this.rng() < this.def.shieldBias + (hurt ? 0.3 : 0)) {
      const guard = open((c) => c.type === 'shield' || (c.dodge ?? 0) > 0).sort(
        (a, b) => (card(b).shield ?? 4) - (card(a).shield ?? 4),
      )[0];
      if (guard !== undefined) take(guard);
      else if (energy >= TUNING.brace.cost) {
        brace = true;
        energy -= TUNING.brace.cost;
      }
    }

    // 5. Sensors, and anchoring once it is where it wants to be.
    const sensor = open((c) => (c.scan ?? 0) > 0 || (c.jam ?? 0) > 0)[0];
    if (sensor !== undefined && this.rng() < this.def.scanRate) take(sensor);
    const anchor = open((c) => !!c.anchor)[0];
    if (anchor !== undefined && v.range === target && this.rng() < 0.4) take(anchor);

    // 6. Bluff only from weakness, so the signature stays a readable tell.
    if (firepower < 4 && this.rng() < this.def.bluffRate) for (const i of open((c) => c.type === 'decoy')) take(i);

    return { cards: chosen, thrust, brace };
  }

  async decide(v: PlayerView): Promise<Decision> {
    const mine = v.me.commit;
    const myShield =
      (mine?.brace ? TUNING.brace.shield : 0) + (mine?.cards ?? []).reduce((a, i) => a + (CARDS[v.me.hand[i]].shield ?? 0), 0);
    const threat = v.enemy.committed
      ? damageAt(v.enemy.committed, v.range)
      : (v.enemy.signature ?? 0) * this.def.threatPerSignature;
    const exposure = Math.max(0, threat - myShield) * (0.75 + 0.5 * this.rng());
    return exposure >= v.me.hp * this.def.disengageAt ? 'disengage' : 'engage';
  }

  async pay(v: PlayerView, cost: number): Promise<DisengagePayment> {
    const mustUseCards = v.me.maxHp <= cost;
    if (!mustUseCards && this.rng() >= this.def.payInCards) return { cards: [] };
    const cheapest = v.me.hand.map((_, i) => i).sort((a, b) => cardValue(v.me.hand[a]) - cardValue(v.me.hand[b]));
    return { cards: cheapest.slice(0, cost) };
  }
}
