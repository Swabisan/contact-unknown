/**
 * The shots in flight as marks on the grid, each on the line of the round it lands: theirs fall down
 * the right half toward you, yours climb the left. A new mark waits unseen for its launch effect, and
 * a landed one waits for the event that ends it.
 */
import type * as Phaser from 'phaser';
import { CARDS, UI_TIMING, type CardId, type WeaponKind } from '../data/tuning';
import { counters } from '../rules/cards';
import type { Landing, PlayerView, ShotView } from '../rules/types';
import { GRID_BOTTOM, HORIZON, SHOT, VIEW, shotLine, shotPlace } from './fightLayout';
import type { Anchor } from './fx';
import type { Point } from './geometry';
import { drawShotMark } from './marks';
import { paletteName } from './palette';
import { sfx } from './sfx';

/** A shot in flight, drawn on the grid. */
export interface ShotMark {
  obj: Phaser.GameObjects.Container;
  x: number; // where it sits on the grid
  y: number;
  scale: number;
  card: CardId;
  mine: boolean; // your shot, flying at the enemy
  shot: ShotView; // the shot it shows, as of the last place()
  /** What it was drawn with: redrawn only when this changes. */
  look: string;
  /** The ring that pulses round a shot landing on you this turn; null on any other. */
  halo: Phaser.GameObjects.Graphics | null;
}

export class ShotsInFlight {
  private readonly layer: Phaser.GameObjects.Container;
  private readonly marks = new Map<string, ShotMark>();
  private unlaunched: ShotMark[] = []; // new marks, unseen at the enemy ship until their launch effect sends them out
  private landing: ShotMark[] = []; // marks whose shot landed, waiting for the hit, intercept or dodge that ends them
  private beat = -1; // the beat of the landing pulse update() last saw
  private tickTurn = -1; // the turn whose landing beats are being counted
  private ticks = 0; // how many of them have ticked

  /** `origin`: where their shots come from, the enemy ship. */
  constructor(
    private readonly scene: Phaser.Scene,
    private readonly origin: () => Point,
  ) {
    this.layer = scene.add.container(0, 0).setDepth(2);
  }

  /** The marks of the shots in flight now. */
  get list(): ShotMark[] {
    return [...this.marks.values()];
  }

  /** A new encounter: every mark goes. */
  clear() {
    for (const m of [...this.marks.values(), ...this.landing]) {
      this.scene.tweens.killTweensOf(m.obj);
      m.obj.destroy();
    }
    this.marks.clear();
    this.unlaunched = [];
    this.landing = [];
  }

  /**
   * Moves each mark to its place. `spare` are the hand cards outside your draft, which light the shots
   * they could stop; `landings` is what your draft does to each shot landing on you.
   */
  place(v: PlayerView, spare: CardId[], landings: (Landing | null)[]) {
    type Want = { shot: ShotView; mine: boolean; lit: boolean; landing: Landing | null; x: number; y: number; scale: number; look: string };
    const want = new Map<string, Want>();
    // Whether the ship a shot flies at holds the card that stops it: theirs once your sensors show it, or yours.
    const holds = (hand: CardId[] | null, kind: WeaponKind) => !!hand?.some((id) => counters(CARDS[id]) === kind);
    const lay = (shots: ShotView[], mine: boolean) => {
      const seen = new Map<string, number>();
      const lanes = [0, 0, 0];
      shots.forEach((shot, i) => {
        const base = `${mine ? 'out' : 'in'}:${shot.card}:${shot.damage}:${v.turn + shot.landsIn}`;
        const n = (seen.get(base) ?? 0) + 1;
        seen.set(base, n);
        const line = shotLine(shot.landsIn, mine);
        const { x, y, scale } = shotPlace(mine, line, lanes[line]++, shot.landsIn);
        const lit = holds(mine ? v.enemy.hand : spare, CARDS[shot.card].kind!);
        const landing = mine ? null : changed(landings[i]);
        const look = `${paletteName()}:${shot.landsIn}:${lit}:${landing ? JSON.stringify(landing) : ''}`;
        want.set(`${base}#${n}`, { shot, mine, lit, landing, x, y, scale, look });
      });
    };
    lay(v.incoming, false);
    lay(v.outgoing, true);

    for (const [key, mark] of this.marks) {
      if (want.has(key)) continue;
      this.marks.delete(key);
      this.unlaunched = this.unlaunched.filter((m) => m !== mark);
      this.landing.push(mark);
    }
    for (const [key, w] of want) {
      let mark = this.marks.get(key);
      if (!mark) {
        const from = this.origin();
        const obj = this.scene.add.container(from.x, from.y).setAlpha(0);
        this.layer.add(obj);
        mark = { obj, x: w.x, y: w.y, scale: w.scale, card: w.shot.card, mine: w.mine, shot: w.shot, look: '', halo: null };
        this.marks.set(key, mark);
        this.unlaunched.push(mark);
      }
      mark.shot = w.shot;
      if (mark.look !== w.look) {
        mark.obj.removeAll(true);
        mark.halo = drawShotMark(this.scene, mark.obj, w.shot, w.mine, w.lit, w.landing);
        mark.look = w.look;
      }
      if (mark.x === w.x && mark.y === w.y && mark.scale === w.scale) continue;
      mark.x = w.x;
      mark.y = w.y;
      mark.scale = w.scale;
      if (this.unlaunched.includes(mark)) continue; // its launch flies it to the new place
      this.scene.tweens.killTweensOf(mark.obj);
      this.scene.tweens.add({ targets: mark.obj, x: w.x, y: w.y, scale: w.scale, duration: UI_TIMING.moveMs, ease: 'Sine.easeInOut' });
    }
  }

  /** Sends out the mark waiting for this card's launch. Returns where it is as it flies, or null if none waits. */
  launch(card: CardId, mine = false): Anchor | null {
    const i = this.unlaunched.findIndex((m) => m.card === card && m.mine === mine);
    if (i < 0) return null;
    const [mark] = this.unlaunched.splice(i, 1);
    this.fly(mark);
    return () => ({ x: mark.obj.x, y: mark.obj.y, s: 1 });
  }

  /** Every new mark flies to its place now: shots already in flight as a fight opens. */
  launchAll() {
    for (const m of this.unlaunched.splice(0)) this.fly(m);
  }

  /** After a turn's effects: new marks no launch sent fly out, and landed ones nothing ended go out of sight. */
  settle() {
    this.launchAll();
    for (const m of this.landing.splice(0)) this.drop(m);
  }

  /** Take away the mark of a shot landing on you, and say where it was; null if it has none (energy lands the turn it fires). */
  take(card: CardId): Point | null {
    const i = this.landing.findIndex((m) => !m.mine && m.card === card);
    if (i < 0) return null;
    const [mark] = this.landing.splice(i, 1);
    this.scene.tweens.killTweensOf(mark.obj);
    const at = { x: mark.obj.x, y: mark.obj.y };
    mark.obj.destroy();
    return at;
  }

  /** Your shot lands: its mark fades where it waited on the Long line as the shot closes on the enemy. */
  landOut(card: CardId) {
    const i = this.landing.findIndex((m) => m.mine && m.card === card);
    if (i < 0) return;
    const [mark] = this.landing.splice(i, 1);
    this.scene.tweens.killTweensOf(mark.obj);
    this.scene.tweens.add({ targets: mark.obj, alpha: 0, scale: 0.6 * mark.scale, duration: UI_TIMING.fx.arriveMs, onComplete: () => mark.obj.destroy() });
  }

  /** Every frame: the rings round shots landing on you beat, and tick (tick). `turn`: the view's. */
  update(now: number, turn: number) {
    for (const m of [...this.marks.values(), ...this.landing]) if (m.halo) beatHalo(m.halo, now);
    this.tick(now, turn);
  }

  /** A mark flies to its place on the grid: theirs out of the enemy ship, yours up from below the canopy. */
  private fly(m: ShotMark) {
    this.scene.tweens.killTweensOf(m.obj);
    const from = m.mine ? { x: m.x + (SHOT.w * m.scale) / 2, y: VIEW.y + VIEW.h } : this.origin();
    m.obj.setPosition(from.x, from.y).setAlpha(1).setScale(0.4 * m.scale);
    this.scene.tweens.add({ targets: m.obj, x: m.x, y: m.y, scale: m.scale, duration: UI_TIMING.moveMs, ease: 'Sine.easeOut' });
  }

  /** A landed mark no event ended, such as one escaped by a disengage, goes out of sight. */
  private drop(m: ShotMark) {
    const to = m.mine ? { y: HORIZON, scale: 0.4 * m.scale } : { y: GRID_BOTTOM + 30, scale: 1.6 * m.scale };
    this.scene.tweens.add({ targets: m.obj, ...to, alpha: 0, duration: UI_TIMING.moveMs, onComplete: () => m.obj.destroy() });
  }

  /** Only the first few beats each round tick, so the warning doesn't nag while you think. */
  private tick(now: number, turn: number) {
    const a = UI_TIMING.ambient;
    if (turn !== this.tickTurn) {
      this.tickTurn = turn;
      this.ticks = 0;
    }
    const n = Math.floor(now / a.landingMs);
    if (n === this.beat) return;
    this.beat = n;
    if (this.ticks >= a.landingTicks || ![...this.marks.values()].some((m) => m.halo)) return;
    this.ticks++;
    sfx.play('incoming');
  }
}

/** A ring round a shot landing on you this turn, at its place in the beat now: it swells as it fades. */
export function beatHalo(halo: Phaser.GameObjects.Graphics, now: number) {
  const beat = (now % UI_TIMING.ambient.landingMs) / UI_TIMING.ambient.landingMs;
  halo.setScale(1 + 0.7 * beat).setAlpha(0.9 * (1 - beat));
}

/** What the forecast says a shot landing on you does, when your draft changes it from a plain hit; null when it doesn't. */
function changed(l: Landing | null): Landing | null {
  return l && (l.stop || l.blocked || l.pinned) ? l : null;
}
