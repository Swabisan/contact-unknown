/**
 * Combat effects drawn in code (SPEC, Screen, Art direction: Life): missile trails, kinetic
 * tracers, energy beams, shield shimmer, hit sparks and explosions.
 *
 * Each effect is a function of its own progress, from 0 to 1, drawn every frame into two
 * Graphics that are cleared every frame: `light` (glows, beams, sparks) adds onto what is under
 * it, and `matter` (smoke, debris) covers it. Effects stay inside the viewport they are given.
 * They only draw: which effect an event plays, and where, is EncounterScene's business, and how
 * long each one runs comes from UI_TIMING.fx through it. The sizes here are pixels at full size.
 */
import * as Phaser from 'phaser';

type Graphics = Phaser.GameObjects.Graphics;

export interface Point {
  x: number;
  y: number;
}
/** A point, and how large things are drawn there: 1 at full size, less on a ship far off. */
export interface Spot extends Point {
  s: number;
}
/** A spot that may move while an effect plays: a place on the enemy ship, or a shot mark. */
export type Anchor = () => Spot;
/** An anchor that stays put. */
export const fixed = (p: Point, s = 1): Anchor => {
  const spot = { x: p.x, y: p.y, s };
  return () => spot;
};
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The colors of one effect, as Phaser numbers: its own, and the white-hot middle of it. */
export interface Tint {
  color: number;
  hot: number;
}

interface Effect {
  start: number;
  ms: number;
  draw?: (p: number) => void;
  onEnd?: () => void;
}

interface When {
  delay?: number;
  onEnd?: () => void;
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const easeOut = (t: number) => 1 - (1 - t) * (1 - t);
export const easeIn = (t: number) => t * t;
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

/** The point t of the way along the curve from a to b that bends toward c. */
export function bend(a: Point, c: Point, b: Point, t: number): Point {
  const u = 1 - t;
  return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y };
}

export const toward = (a: Point, b: Point, t: number): Point => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });

/** Up over the first `rise` of p, full, then down over the last `fall`. */
export const envelope = (p: number, rise: number, fall: number) => Math.max(0, Math.min(1, p / rise, (1 - p) / fall));

/**
 * Alpha in twelfths. Phaser keeps one texture row per gradient, keyed by its stops, so a glow
 * that faded smoothly would make a new one every frame; in steps, a few are reused.
 */
const step = (a: number) => Math.round(Math.min(1, Math.max(0, a)) * 12) / 12;

export class Effects {
  private readonly matter: Graphics;
  private readonly light: Graphics;
  private list: Effect[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    depth: number,
    private readonly view: Rect,
  ) {
    this.matter = scene.add.graphics().setDepth(depth);
    this.light = scene.add.graphics().setDepth(depth + 0.01).setBlendMode(Phaser.BlendModes.ADD);
  }

  // ── Running ───────────────────────────────────────────────────────

  /** Draw `draw` over `ms`, starting `delay` from now; then call `onEnd`, unless clear() came first. */
  add(ms: number, draw?: (p: number) => void, when: When = {}) {
    this.list.push({ start: this.scene.time.now + (when.delay ?? 0), ms: Math.max(1, ms), draw, onEnd: when.onEnd });
  }

  /** Call `fn` in `ms`, unless clear() comes first. */
  after(ms: number, fn: () => void) {
    this.add(0, undefined, { delay: ms, onEnd: fn });
  }

  /** Every frame: draw what is playing, and finish what is done. */
  update(now: number) {
    this.light.clear();
    this.matter.clear();
    const ended: Effect[] = [];
    this.list = this.list.filter((e) => {
      if (now < e.start) return true;
      const p = (now - e.start) / e.ms;
      if (p >= 1) {
        ended.push(e);
        return false;
      }
      e.draw?.(p);
      return true;
    });
    for (const e of ended) e.onEnd?.();
  }

  /** Stop everything at once, calling nothing: a new encounter has begun. */
  clear() {
    this.list = [];
    this.light.clear();
    this.matter.clear();
  }

  // ── Effects ───────────────────────────────────────────────────────

  /**
   * A missile from `from` to wherever `to` is, bending toward `via`: a hot head, its exhaust in
   * its kind's color, and smoke behind. `size` is the head's radius at the start and the end, so
   * it can shrink into the distance. `linger`: the trail stays a moment after the head arrives
   * and fades; otherwise it ends as the head arrives, where an impact takes over.
   */
  missile(from: Point, via: Point, to: Anchor, o: Tint & { smoke: number; ms: number; size: [number, number]; linger?: boolean } & When) {
    const arrive = o.linger ? 0.75 : 1;
    this.add(
      o.ms,
      (p) => {
        const t = Math.min(1, p / arrive);
        const fade = p <= arrive ? 1 : 1 - (p - arrive) / (1 - arrive);
        const head = 0.35 * t + 0.65 * t * t; // it speeds up as its motor burns
        const end = to();
        const at = (k: number) => bend(from, via, end, k);
        const n = 12;
        const tail = Math.max(0, head - 0.4);
        let prev = at(tail);
        for (let i = 1; i <= n; i++) {
          const k = i / n;
          const pt = at(lerp(tail, head, k));
          const w = lerp(o.size[0], o.size[1], lerp(tail, head, k));
          this.segment(this.matter, prev, pt, w * 1.8 * (0.5 + k), o.smoke, 0.5 * k * fade);
          this.segment(this.light, prev, pt, w * 0.9 * k, o.color, 0.8 * k * k * fade);
          prev = pt;
        }
        const r = lerp(o.size[0], o.size[1], head);
        this.glow(prev.x, prev.y, r * 4, o.color, fade, o.hot);
      },
      o,
    );
  }

  /** A trail from `from` to a moving head (a shot mark flying out), fading out over `ms`. */
  contrail(from: Point, head: Anchor, o: Tint & { smoke?: number; ms: number; width: number }) {
    this.add(o.ms, (p) => {
      const b = head();
      const fade = 1 - p;
      if (o.smoke !== undefined) this.segment(this.matter, from, b, o.width * 2.5, o.smoke, 0.45 * fade);
      this.segment(this.light, toward(from, b, 0.4), b, o.width, o.color, 0.7 * fade);
      this.glow(from.x, from.y, 14 * o.width, o.color, fade * fade, o.hot);
    });
  }

  /**
   * A kinetic tracer: a bright dash from `from` toward `to`, going `reach` of the way (1 arrives;
   * less fades out on the way, a slug still in flight). Its length is a share of the distance.
   */
  tracer(from: Point, to: Anchor, o: Tint & { ms: number; width: [number, number]; reach: number } & When) {
    this.add(
      o.ms,
      (p) => {
        const end = to();
        const head = p * o.reach;
        const tail = Math.max(0, head - 0.16);
        const fade = o.reach < 1 ? 1 - Math.max(0, (p - 0.6) / 0.4) : 1;
        const a = toward(from, end, tail);
        const b = toward(from, end, head);
        const w = lerp(o.width[0], o.width[1], head); // thinner going away from you, thicker coming in
        this.segment(this.light, a, b, w * 3, o.color, 0.25 * fade);
        this.segment(this.light, toward(from, end, lerp(tail, head, 0.5)), b, w, o.hot, 0.95 * fade);
      },
      o,
    );
  }

  /** An energy beam between two moving points: it flares, flickers and thins away, glowing where it lands. */
  beam(from: Anchor, to: Anchor, o: Tint & { ms: number; width: number }) {
    this.add(o.ms, (p) => {
      const a = from();
      const b = to();
      const on = envelope(p, 0.06, 0.65);
      const flicker = 0.82 + Math.random() * 0.18;
      const w = o.width * (0.35 + 0.65 * on);
      this.segment(this.light, a, b, w * 4, o.color, 0.16 * on * flicker);
      this.segment(this.light, a, b, w * 1.8, o.color, 0.5 * on * flicker);
      this.segment(this.light, a, b, w * 0.6, o.hot, 0.95 * on);
      this.glow(a.x, a.y, 7 * o.width * a.s, o.color, on, o.hot);
      this.glow(b.x, b.y, 34 * b.s, o.color, on * flicker, o.hot);
    });
  }

  /** An energy weapon gathering its charge: a glow swelling and motes drawn in, until it fires. */
  charge(at: Anchor, o: Tint & { ms: number }) {
    const motes = Array.from({ length: 8 }, () => ({ a: rand(0, TAU), d: rand(26, 44), late: rand(0, 0.3) }));
    this.add(o.ms, (p) => {
      const c = at();
      this.glow(c.x, c.y, (6 + 18 * easeIn(p)) * c.s, o.color, 0.3 + 0.7 * p, o.hot);
      for (const m of motes) {
        const k = Math.max(0, (p - m.late) / (1 - m.late));
        if (k <= 0) continue;
        const d = m.d * (1 - easeIn(k)) * c.s;
        const x = c.x + Math.cos(m.a) * d;
        const y = c.y + Math.sin(m.a) * d * 0.7;
        if (!this.inView(x, y)) continue;
        this.light.fillStyle(o.color, 0.9 * k);
        this.light.fillCircle(x, y, 1.6 * c.s);
      }
    });
  }

  /** A flash at a point: a glow that blooms and fades. */
  flash(at: Point, o: Tint & { ms: number; radius: number } & When) {
    this.add(o.ms, (p) => this.glow(at.x, at.y, o.radius * (0.55 + 0.45 * easeOut(p)), o.color, (1 - p) ** 2, o.hot), o);
  }

  /**
   * Sparks bursting from a point. `aim` and `spread` (radians) narrow them to a cone; `reach` is
   * how far the fastest one gets, `flat` squashes them for the perspective of the grid.
   */
  sparks(at: Point, o: Tint & { count: number; reach: number; ms: number; aim?: number; spread?: number; flat?: number } & When) {
    const bits = Array.from({ length: o.count }, () => ({
      a: (o.aim ?? 0) + (Math.random() - 0.5) * (o.spread ?? TAU),
      d: o.reach * rand(0.35, 1),
      len: rand(0.12, 0.3),
      life: rand(0.45, 1),
      hot: Math.random() < 0.4,
    }));
    const flat = o.flat ?? 0.7;
    this.add(
      o.ms,
      (p) => {
        for (const b of bits) {
          const t = p / b.life;
          if (t >= 1) continue;
          const dx = Math.cos(b.a);
          const dy = Math.sin(b.a) * flat;
          const d = b.d * easeOut(t);
          const head = { x: at.x + dx * d, y: at.y + dy * d };
          if (!this.inView(head.x, head.y)) continue;
          const back = b.d * b.len * (1 - t);
          this.segment(this.light, { x: head.x - dx * back, y: head.y - dy * back }, head, 1.6, b.hot ? o.hot : o.color, (1 - t) ** 1.2);
        }
      },
      o,
    );
  }

  /** A shot striking home: a flash and a spray of sparks. */
  impact(at: Point, o: Tint & { ms: number; scale: number }) {
    this.flash(at, { ...o, ms: o.ms * 0.55, radius: 38 * o.scale });
    this.sparks(at, { ...o, count: 14, reach: 80 * o.scale });
  }

  /** A shot blown apart short of its target: a pop, a few sparks, a wisp of smoke. */
  pop(at: Point, o: Tint & { smoke: number; ms: number; scale: number }) {
    this.flash(at, { ...o, ms: o.ms * 0.5, radius: 26 * o.scale });
    this.sparks(at, { ...o, count: 9, reach: 46 * o.scale });
    this.add(o.ms * 1.4, (p) => this.puff(at.x, at.y - 10 * p, (6 + 16 * easeOut(p)) * o.scale, o.smoke, 0.45 * (1 - p)));
  }

  /** A shot stopped on a shield: rings spreading over the shield from where it struck. */
  ripple(at: Point, o: Tint & { ms: number; scale: number }) {
    this.add(o.ms, (p) => {
      for (const lag of [0, 0.25]) {
        const k = Math.max(0, p - lag) / (1 - lag);
        if (k <= 0) continue;
        this.ring(at, (8 + 44 * easeOut(k)) * o.scale, (4 + 18 * easeOut(k)) * o.scale, o.color, 0.9 * (1 - k), 2);
      }
      this.glow(at.x, at.y, 22 * o.scale, o.color, 1 - p, o.hot);
    });
  }

  /**
   * A shield around a ship, `rx` by `ry` at full size: a glowing shell with a light sweeping
   * round it and glints on its rim. It rises, holds while the shots land, and fades.
   */
  bubble(at: Anchor, o: Tint & { ms: number; rx: number; ry: number }) {
    const glints = Array.from({ length: 10 }, () => ({ a: rand(0, TAU), phase: rand(0, 1) }));
    this.add(o.ms, (p) => {
      const c = at();
      const on = envelope(p, 0.12, 0.35);
      const grow = 0.92 + 0.08 * easeOut(Math.min(1, p * 5));
      const rx = o.rx * c.s * grow;
      const ry = o.ry * c.s * grow;
      const rim = (a: number) => ({ x: c.x + Math.cos(a) * rx, y: c.y + Math.sin(a) * ry });
      this.light.fillStyle(o.color, 0.05 * on);
      this.light.fillEllipse(c.x, c.y, rx * 2, ry * 2);
      this.light.lineStyle(7, o.color, 0.1 * on);
      this.light.strokeEllipse(c.x, c.y, rx * 2, ry * 2);
      this.light.lineStyle(1.5, o.color, 0.65 * on);
      this.light.strokeEllipse(c.x, c.y, rx * 2, ry * 2);
      this.sweep(rim, p * TAU * 1.5, 1.1, o, on);
      for (const g of glints) {
        const pt = rim(g.a);
        const twinkle = Math.max(0, Math.sin((p * 3 + g.phase) * TAU));
        this.light.fillStyle(o.hot, 0.8 * on * twinkle);
        this.light.fillCircle(pt.x, pt.y, 1.4);
      }
    });
  }

  /** Your shield: the same shimmer on an arc across the bottom of the canopy, swept left to right. */
  canopy(center: Point, radius: number, from: number, to: number, o: Tint & { ms: number }) {
    const glints = Array.from({ length: 12 }, () => ({ a: rand(from, to), phase: rand(0, 1) }));
    this.add(o.ms, (p) => {
      const on = envelope(p, 0.12, 0.35);
      const g = this.light;
      for (const [w, a, dr] of [
        [12, 0.08, 0],
        [2, 0.8, 0],
        [1, 0.3, 12],
      ] as const) {
        g.lineStyle(w, o.color, a * on);
        g.beginPath();
        g.arc(center.x, center.y, radius - dr, from, to);
        g.strokePath();
      }
      const rim = (a: number) => ({ x: center.x + Math.cos(a) * radius, y: center.y + Math.sin(a) * radius });
      const head = lerp(from - 0.3, to + 0.3, (p * 1.6) % 1);
      this.sweep(rim, head, 0.3, o, on, from, to);
      for (const s of glints) {
        const pt = rim(s.a);
        g.fillStyle(o.hot, 0.8 * on * Math.max(0, Math.sin((p * 3 + s.phase) * TAU)));
        g.fillCircle(pt.x, pt.y, 1.4);
      }
    });
  }

  /** Tackle closing on a ship: rings tightening round it, to `rx` by `ry` at full size. */
  net(at: Anchor, o: Tint & { ms: number; rx: number; ry: number }) {
    this.add(o.ms, (p) => {
      const c = at();
      for (let i = 0; i < 3; i++) {
        const k = Math.max(0, Math.min(1, p * 1.6 - i * 0.18));
        if (k <= 0) continue;
        const s = lerp(1.9, 1, easeOut(k));
        this.ring(c, o.rx * c.s * s, o.ry * c.s * s, o.color, (1 - p) * 0.9 * (0.4 + 0.6 * k), 2);
      }
    });
  }

  /** A streak of light from a ship to where it jumps out: its engines as it leaves. */
  jump(from: Anchor, to: Point, o: Tint & { ms: number }) {
    this.add(o.ms, (p) => {
      const a = from();
      const on = envelope(p, 0.2, 0.5);
      this.segment(this.light, a, to, 3, o.color, 0.4 * on);
      this.glow(a.x, a.y, 30 * a.s, o.color, on, o.hot);
      this.glow(to.x, to.y, 16, o.color, p > 0.7 ? (1 - p) / 0.3 : 0, o.hot);
    });
  }

  /**
   * A ship blowing apart: a flash, a shockwave racing out flat, fireballs, sparks, pieces of
   * hull tumbling away, smoke, and a few late blasts. `hull` is the color of the pieces.
   */
  explosion(at: Point, o: Tint & { fire: number; smoke: number; hull: number; ms: number; scale: number }) {
    const s = o.scale;
    const ms = o.ms;
    const hot = { color: o.fire, hot: o.hot };
    this.add(ms * 0.3, (p) => this.glow(at.x, at.y, (50 + 120 * easeOut(p)) * s, o.color, (1 - p) ** 1.5, o.hot));
    this.add(ms * 0.45, (p) => {
      const k = easeOut(p);
      this.ring(at, (20 + 250 * k) * s, (8 + 90 * k) * s, o.color, (1 - p) ** 1.5, 1 + 3 * (1 - p));
    });
    for (let i = 0; i < 7; i++) {
      const c = { x: at.x + rand(-45, 45) * s, y: at.y + rand(-18, 18) * s };
      const r0 = rand(12, 22) * s;
      const r1 = r0 * rand(2, 3);
      this.add(ms * rand(0.3, 0.5), (p) => this.glow(c.x, c.y, lerp(r0, r1, easeOut(p)), o.fire, (1 - p) ** 1.2, o.hot), {
        delay: rand(0, ms * 0.15),
      });
    }
    for (let i = 0; i < 9; i++) {
      const a = rand(0, TAU);
      const d = rand(30, 90) * s;
      this.add(
        ms * rand(0.7, 0.95),
        (p) => {
          const k = easeOut(p);
          this.puff(at.x + Math.cos(a) * d * k, at.y + Math.sin(a) * d * 0.5 * k, (14 + 38 * k) * s, o.smoke, 0.6 * envelope(p, 0.15, 0.7));
        },
        { delay: ms * rand(0.05, 0.15) },
      );
    }
    for (let i = 0; i < 16; i++) this.debris(at, s, ms * rand(0.6, 1), o.hull, o.fire);
    this.sparks(at, { ...hot, count: 32, reach: 200 * s, ms: ms * 0.5, flat: 0.55 });
    for (const late of [0.1, 0.22, 0.36]) {
      const c = { x: at.x + rand(-60, 60) * s, y: at.y + rand(-22, 22) * s };
      this.flash(c, { ...hot, ms: ms * 0.25, radius: 34 * s, delay: ms * late });
      this.sparks(c, { ...hot, count: 8, reach: 60 * s, ms: ms * 0.3, delay: ms * late });
    }
  }

  /** Your ship breaking up: blasts along the bottom of the canopy, sparks thrown up, smoke rising. */
  cockpitBlast(o: Tint & { fire: number; smoke: number; ms: number }) {
    const v = this.view;
    const floor = v.y + v.h;
    for (let i = 0; i < 6; i++) {
      const x = v.x + v.w * rand(0.15, 0.85);
      const delay = o.ms * rand(0, 0.35);
      this.add(o.ms * 0.35, (p) => this.edgeGlow(x, (60 + 80 * easeOut(p)), o.fire, (1 - p) ** 1.3, o.hot), { delay });
      this.sparks({ x, y: floor - 2 }, { color: o.fire, hot: o.hot, count: 12, reach: 170, ms: o.ms * 0.45, aim: -Math.PI / 2, spread: 2.2, flat: 1, delay });
    }
    for (let i = 0; i < 8; i++) {
      const x = v.x + v.w * rand(0.1, 0.9);
      this.add(o.ms, (p) => this.puff(x + 20 * p, floor - 20 - 120 * easeOut(p), 30 + 50 * p, o.smoke, 0.55 * envelope(p, 0.2, 0.6)), {
        delay: o.ms * rand(0.05, 0.3),
      });
    }
  }

  /** A shot hitting your ship: light flaring up from the bottom edge of the canopy at x. */
  cockpitHit(x: number, o: Tint & { ms: number; size: number }) {
    const floor = this.view.y + this.view.h;
    this.add(o.ms * 0.6, (p) => this.edgeGlow(x, o.size * (0.6 + 0.4 * easeOut(p)), o.color, (1 - p) ** 1.6, o.hot));
    this.sparks({ x, y: floor - 2 }, { ...o, count: 12, reach: o.size * 1.4, aim: -Math.PI / 2, spread: 2.4, flat: 1 });
  }

  // ── Drawing ───────────────────────────────────────────────────────

  private inView(x: number, y: number) {
    const v = this.view;
    return x >= v.x && x <= v.x + v.w && y >= v.y && y <= v.y + v.h;
  }

  /** The most a round glow at (x, y) can spread and stay inside the viewport. */
  private room(x: number, y: number) {
    const v = this.view;
    return Math.max(0, Math.min(x - v.x, v.x + v.w - x, y - v.y, v.y + v.h - y));
  }

  private segment(g: Graphics, a: Point, b: Point, width: number, color: number, alpha: number) {
    if (alpha <= 0.01 || width <= 0) return;
    g.lineStyle(width, color, Math.min(1, alpha));
    g.lineBetween(a.x, a.y, b.x, b.y);
  }

  /** A soft round light: white-hot `hot` in the middle, `color` round it, fading to nothing at radius r. */
  private glow(x: number, y: number, r: number, color: number, alpha: number, hot = color) {
    const a = step(alpha);
    const radius = Math.min(r, this.room(x, y));
    if (a <= 0 || radius < 0.5) return;
    this.light.fillRadialGradient(x, y, 0, radius, [
      { color: hot, alpha: a },
      { color, alpha: a * 0.5, offset: 0.3 },
      { color, alpha: 0 },
    ]);
    this.light.fillCircle(x, y, radius);
  }

  /** A glow on the bottom edge of the viewport, spreading up into it. */
  private edgeGlow(x: number, r: number, color: number, alpha: number, hot = color) {
    const v = this.view;
    const y = v.y + v.h;
    const a = step(alpha);
    const radius = Math.min(r, x - v.x, v.x + v.w - x, v.h);
    if (a <= 0 || radius < 0.5) return;
    this.light.fillRadialGradient(x, y, 0, radius, [
      { color: hot, alpha: a },
      { color, alpha: a * 0.45, offset: 0.35 },
      { color, alpha: 0 },
    ]);
    this.light.slice(x, y, radius, Math.PI, TAU);
    this.light.fillPath();
  }

  /** A puff of smoke: it covers what is behind it. */
  private puff(x: number, y: number, r: number, color: number, alpha: number) {
    const a = step(alpha);
    const radius = Math.min(r, this.room(x, y));
    if (a <= 0 || radius < 0.5) return;
    this.matter.fillRadialGradient(x, y, 0, radius, [
      { color, alpha: a },
      { color, alpha: 0 },
    ]);
    this.matter.fillCircle(x, y, radius);
  }

  /** An ellipse outline, kept inside the viewport. */
  private ring(at: Point, rx: number, ry: number, color: number, alpha: number, width: number) {
    const v = this.view;
    const w = Math.min(rx, at.x - v.x, v.x + v.w - at.x);
    const h = Math.min(ry, at.y - v.y, v.y + v.h - at.y);
    if (alpha <= 0.01 || w <= 0 || h <= 0) return;
    this.light.lineStyle(width, color, alpha);
    this.light.strokeEllipse(at.x, at.y, w * 2, h * 2);
  }

  /** A bright stretch of a shield's rim, from `head` back over `length` radians, clipped to [from, to]. */
  private sweep(rim: (a: number) => Point, head: number, length: number, o: Tint, on: number, from = -Infinity, to = Infinity) {
    const n = 10;
    let prev: Point | null = null;
    for (let i = 0; i <= n; i++) {
      const a = head - length + (length * i) / n;
      if (a < from || a > to) {
        prev = null;
        continue;
      }
      const pt = rim(a);
      if (prev) {
        this.segment(this.light, prev, pt, 5, o.color, 0.25 * on * (i / n));
        this.segment(this.light, prev, pt, 1.5, o.hot, 0.9 * on * (i / n));
      }
      prev = pt;
    }
  }

  /** One piece of hull tumbling away from a blast, glowing hot at first, then dark. */
  private debris(at: Point, s: number, ms: number, hull: number, fire: number) {
    const corners = Math.floor(rand(3, 6));
    const size = rand(3, 9) * s;
    const shape = Array.from({ length: corners }, (_, i) => {
      const a = (i / corners) * TAU + rand(-0.3, 0.3);
      const r = size * rand(0.6, 1.2);
      return { x: Math.cos(a) * r, y: Math.sin(a) * r };
    });
    const dir = rand(0, TAU);
    const dist = rand(60, 230) * s;
    const spin = rand(-3, 3) * TAU;
    this.add(ms, (p) => {
      const k = easeOut(p);
      const x = at.x + Math.cos(dir) * dist * k;
      const y = at.y + Math.sin(dir) * dist * 0.55 * k;
      if (!this.inView(x, y)) return;
      const turn = spin * p;
      const pts = shape.map((c) => ({
        x: x + c.x * Math.cos(turn) - c.y * Math.sin(turn),
        y: y + c.x * Math.sin(turn) + c.y * Math.cos(turn),
      }));
      const fade = 1 - p ** 3;
      for (const [g, color, alpha] of [
        [this.matter, hull, fade],
        [this.light, fire, (1 - p) ** 2],
      ] as const) {
        if (g === this.light) g.lineStyle(1.2, color, alpha);
        else g.fillStyle(color, alpha);
        g.beginPath();
        g.moveTo(pts[0].x, pts[0].y);
        for (const pt of pts.slice(1)) g.lineTo(pt.x, pt.y);
        g.closePath();
        if (g === this.light) g.strokePath();
        else g.fillPath();
      }
    });
  }
}
