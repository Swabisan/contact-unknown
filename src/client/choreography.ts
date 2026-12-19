/**
 * A resolved turn, played on the fight's screen: each event's effect (fx.ts), sound and words,
 * in order, a beat apart. Your weapons fire from below the canopy and theirs from the enemy
 * ship; each shot closes its last stretch and strikes a hull or a shield, or is shot down or
 * dodged; ships leave or blow apart. Banners and floating text say what happened.
 */
import type * as Phaser from 'phaser';
import { TEXT } from '../data/text';
import { CARDS, UI_TIMING, type CardId, type SoundId, type WeaponKind } from '../data/tuning';
import { pilotTag } from '../rules/describe';
import { other, type GameEvent, type PlayerView } from '../rules/types';
import { fill } from '../rules/words';
import type { EnemyShip } from './enemyShip';
import { underThreat, type FightMusic } from './fightMusic';
import { CANOPY, CX, GRID_BOTTOM, HORIZON, LAUNCHER, SALVO, VIEW } from './fightLayout';
import { Effects, fixed, type Anchor, type Tint } from './fx';
import { bend, lerp, rand, toward, type Point } from './geometry';
import { FONT } from './icons';
import { hex, mix, P } from './palette';
import { tackleBannerEffect } from './screenText';
import { sfx } from './sfx';
import type { ShotsInFlight } from './shotsInFlight';
import { wait } from './wait';

const F = TEXT.fight;

type HitEvent = Extract<GameEvent, { type: 'hit' }>;

/** A shot your hull takes sounds like its kind; one the shield stops all of rings, on either ship. */
const HIT_SOUND: Record<WeaponKind, SoundId> = { missile: 'hitMissile', kinetic: 'hitKinetic', energy: 'hitEnergy' };
function hitSound(ev: HitEvent, onYou: boolean): SoundId {
  if (ev.damage <= ev.blocked) return 'deflect';
  return onYou ? HIT_SOUND[CARDS[ev.card].kind!] : 'hitEnemy';
}

export class Choreography {
  private readonly effects: Effects;
  private readonly fx: Phaser.GameObjects.Container; // banners, floating text and flashes: each plays once and removes itself
  private charged: { mine: boolean; card: CardId; from: Anchor }[] = []; // energy weapons that charged this turn, to fire as they hit
  private salvoSide = 1; // which side of the canopy your next weapon fires from
  private banners = 0; // banners on screen now
  private floats = new Map<string, number>(); // floating texts on screen now, by where they started

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly ship: EnemyShip,
    private readonly shots: ShotsInFlight,
    private readonly music: FightMusic,
  ) {
    this.effects = new Effects(scene, 2.5, VIEW);
    this.fx = scene.add.container(0, 0).setDepth(3);
  }

  /** A new encounter: every effect, banner and floating text goes. */
  clear() {
    this.charged = [];
    this.effects.clear();
    this.scene.tweens.killTweensOf(this.fx.list);
    this.fx.removeAll(true);
    this.banners = 0;
    this.floats.clear();
  }

  /** Every frame: the effects playing. */
  update(now: number) {
    this.effects.update(now);
  }

  /**
   * Play each event's effect in order, a beat apart. Effects overlap, so they make the turn no
   * longer. `alive`: whether the fight the events belong to is still on screen; it stops early
   * once it isn't. Afterwards, shot marks no event called for go too: new ones fly out, landed
   * ones drop out of sight.
   */
  async play(events: GameEvent[], view: PlayerView | null, alive: () => boolean) {
    for (const ev of events) {
      if (!alive()) return;
      const ms = this.effect(ev, view);
      if (ms > 0) await wait(ms);
    }
    if (!alive()) return;
    this.shots.settle();
    this.charged = [];
  }

  /** The effect for one event. Returns how long to wait before the next: a beat, longer for an explosion, or none. */
  private effect(ev: GameEvent, view: PlayerView | null): number {
    const me = view?.side ?? 0;
    // Each effect in the color of the side that caused it.
    const them = P.enemy;
    const by = (side: number) => (side === me ? P.you : them);
    const shipY = () => this.ship.at.y;
    const beat = UI_TIMING.effectGapMs;
    switch (ev.type) {
      case 'revealed': // the face-off showed both commits
      case 'redraw': // the face-off shows it as a plate
        return 0;
      case 'disengaged':
        sfx.play('disengage');
        if (ev.side === me) this.banner(F.moments.youDisengage, P.you);
        else this.shipLeaves();
        return beat;
      case 'rangeChanged':
        sfx.play('move');
        return beat;
      case 'pulled':
        this.float(CX, ev.side === me ? 330 : shipY() - 40, ev.side === me ? F.moments.pullsYou : F.moments.pulled, 15, by(other(ev.side)));
        return beat;
      case 'tackleBroken':
        this.float(CX, ev.side === me ? 330 : shipY() - 40, F.moments.tackleBroken, 15, by(ev.side));
        return beat;
      case 'shieldsUp':
        sfx.play('shield');
        if (ev.side === me) this.effects.canopy({ x: CX, y: CANOPY.y }, CANOPY.r, CANOPY.from, CANOPY.to, { ...tint(P.you), ms: UI_TIMING.fx.shieldMs });
        else this.effects.bubble(this.ship.anchor(), { ...tint(them), ms: UI_TIMING.fx.shieldMs, ...this.ship.span });
        return beat;
      case 'launched':
        sfx.play('launch');
        if (ev.target === me && view && underThreat(view)) this.music.heatUp(); // a shot flies at you
        if (ev.side === me) this.launchOut(ev.card);
        else this.launchIn(ev.card);
        return beat;
      case 'tackled':
        sfx.play('tackle');
        if (ev.target === me) this.banner(fill(F.moments.tackledYou, { card: CARDS[ev.card].name.toUpperCase(), effect: tackleBannerEffect(ev.card) }), them);
        else this.effects.net(this.ship.anchor(), { ...tint(P.you), ms: UI_TIMING.fx.netMs, ...this.ship.span });
        return beat;
      case 'shotDown':
        sfx.play('intercept');
        this.intercepted(ev.target === me, ev.card);
        return beat;
      case 'dodged':
        sfx.play('dodge');
        this.dodge(ev.target === me, ev.card);
        return beat;
      case 'hit':
        sfx.play(hitSound(ev, ev.target === me), ev.damage - ev.blocked);
        if (ev.damage > ev.blocked) this.music.heatUp(); // the first hull damage, either ship's
        this.shotLands(ev, ev.target === me);
        return beat;
      case 'identified':
        if (ev.side === me) {
          sfx.play('identify');
          this.float(CX, 96, fill(F.moments.identified, { pilot: pilotTag(ev.pilot) }), 15, P.intel);
        }
        return 0;
      case 'destroyed':
        sfx.play('destroyed');
        if (ev.side === me) this.youExplode();
        else this.shipExplodes();
        return UI_TIMING.fx.explodeHoldMs;
      case 'commitRejected':
      case 'turnStarted':
      case 'committed':
      case 'rangeHeld':
      case 'sensorsJammed':
      case 'outOfRange':
      case 'revealLevelChanged':
      case 'encounterOver':
        return 0;
    }
  }

  /** Where one of your weapons fires from: the bottom edge of the canopy, missiles out wide, energy in the middle, sides taking turns. */
  private launcher(kind: WeaponKind): Point {
    this.salvoSide = -this.salvoSide;
    return { x: CX + this.salvoSide * LAUNCHER[kind] + rand(-12, 12), y: VIEW.y + VIEW.h - 2 };
  }

  /** Somewhere on your ship for a shot to strike: the bottom edge of the canopy. */
  private cockpitSpot(): Point {
    return { x: CX + rand(-200, 200), y: VIEW.y + VIEW.h - 2 };
  }

  /** The point on your shield's arc above x: where a shot stops when the shield holds it. */
  private canopyPoint(x: number): Point {
    const dx = Math.max(-CANOPY.r, Math.min(CANOPY.r, x - CX));
    return { x, y: CANOPY.y - Math.sqrt(CANOPY.r * CANOPY.r - dx * dx) };
  }

  /**
   * Your weapon fires from below the canopy. A missile climbs away and a kinetic slug fades into
   * the distance: they land on a later turn. An energy weapon gathers its charge, and its beam
   * fires as its hit lands, later in this same turn.
   */
  private launchOut(card: CardId) {
    const kind = CARDS[card].kind!;
    const t = tint(P.kind[kind]);
    const f = UI_TIMING.fx;
    this.shots.launch(card, true);
    if (kind === 'energy') {
      const from = fixed(this.launcher(kind));
      this.effects.charge(from, { ...t, ms: f.chargeMs });
      this.charged.push({ mine: true, card, from });
      return;
    }
    for (let i = 0; i < salvo(card); i++) {
      const from = this.launcher(kind);
      const delay = i * f.tracerGapMs;
      if (kind === 'missile') {
        const side = from.x < CX ? -1 : 1;
        const to = fixed({ x: CX + side * rand(230, 320), y: HORIZON + rand(0, 14) });
        const via = { x: from.x + side * 70, y: from.y - 240 };
        this.effects.missile(from, via, to, { ...t, smoke: smoke(), ms: f.missileOutMs, size: [3.5 * heft(card), 0.8], linger: true, delay });
      } else {
        this.effects.tracer(from, this.ship.anchor(rand(-30, 30), 0), { ...t, ms: f.tracerMs, width: [3 * heft(card), 1.2], reach: 0.6, delay });
      }
    }
  }

  /**
   * Their weapon fires from the ship: a muzzle flash, and the shot's mark flies out to the grid
   * line it waits on, trailing smoke or a tracer line. Energy gathers its charge instead, and
   * fires as its hit lands.
   */
  private launchIn(card: CardId) {
    const kind = CARDS[card].kind!;
    const t = tint(P.kind[kind]);
    const f = UI_TIMING.fx;
    const muzzle = this.ship.anchor(rand(-40, 40), rand(-8, 8));
    if (kind === 'energy') {
      this.effects.charge(muzzle, { ...t, ms: f.chargeMs });
      this.charged.push({ mine: false, card, from: muzzle });
      return;
    }
    const at = muzzle();
    this.effects.flash(at, { ...t, ms: f.sparkMs * 0.5, radius: 28 * at.s });
    const head = this.shots.launch(card);
    if (!head) return;
    const missile = kind === 'missile';
    this.effects.contrail(at, head, { ...t, smoke: missile ? smoke() : undefined, ms: UI_TIMING.moveMs * 1.4, width: missile ? 2 : 1.5 });
  }

  /** A shot lands on its target, after closing the last stretch: on the hull, or on a shield. */
  private shotLands(ev: HitEvent, onYou: boolean) {
    const kind = CARDS[ev.card].kind!;
    const t = tint(P.kind[kind]);
    const f = UI_TIMING.fx;
    const charge = kind === 'energy' ? this.takeCharge(!onYou, ev.card) : null;
    if (onYou) {
      const spot = this.cockpitSpot();
      // A shot your shield stops all of stops on the shield; any other reaches the hull.
      const at = ev.damage > ev.blocked ? spot : this.canopyPoint(spot.x);
      const strike = () => this.strikeYou(ev, at, kind);
      if (kind === 'energy') {
        this.effects.beam(charge ?? this.ship.anchor(), fixed(at), { ...t, ms: f.beamMs, width: beamWidth(ev.card) });
        strike();
      } else this.closeIn(kind, ev.card, this.shots.take(ev.card), at, strike);
    } else {
      this.shots.landOut(ev.card);
      const spot = this.ship.anchor(rand(-46, 46), rand(-12, 10));
      const strike = () => this.strikeThem(ev, spot, kind);
      if (kind === 'energy') {
        this.effects.beam(charge ?? fixed(this.launcher(kind)), spot, { ...t, ms: f.beamMs, width: beamWidth(ev.card) });
        strike();
      } else this.closeOn(kind, ev.card, spot, strike);
    }
  }

  /**
   * One of their shots on its last stretch, from where its mark waited (or the ship) to `to`,
   * calling `then` as it gets there. A missile comes in on a slight curve; kinetic slugs straight.
   */
  private closeIn(kind: WeaponKind, card: CardId, from: Point | null, to: Point, then: () => void) {
    const start = from ?? this.ship.anchor()();
    const t = tint(P.kind[kind]);
    const f = UI_TIMING.fx;
    const end = fixed(to);
    if (kind === 'missile') {
      const via = { x: lerp(start.x, to.x, 0.2) + (to.x < start.x ? 50 : -50), y: lerp(start.y, to.y, 0.55) };
      this.effects.missile(start, via, end, { ...t, smoke: smoke(), ms: f.arriveMs, size: [2.2, 5 * heft(card)], onEnd: then });
    } else {
      for (let i = 0; i < salvo(card); i++) {
        const from = { x: start.x + rand(-10, 10), y: start.y + rand(-6, 6) };
        this.effects.tracer(from, end, { ...t, ms: f.arriveMs, width: [1.5, 4 * heft(card)], reach: 1, delay: i * f.tracerGapMs, onEnd: i === 0 ? then : undefined });
      }
    }
  }

  /**
   * One of your shots closing on the enemy ship, calling `then` as it gets there: a missile
   * arcing down from high on one side, or tracers from mid-way, where they faded last turn.
   * `short`: the share of the way it gets, for a missile their point defense stops. Returns
   * where the first shot ends up.
   */
  private closeOn(kind: WeaponKind, card: CardId, to: Anchor, then: () => void, short = 1): Anchor {
    const t = tint(P.kind[kind]);
    const f = UI_TIMING.fx;
    let first = to;
    for (let i = 0; i < salvo(card); i++) {
      const delay = i * f.tracerGapMs;
      const onEnd = i === 0 ? then : undefined;
      const end = to();
      if (kind === 'missile') {
        const side = Math.random() < 0.5 ? -1 : 1;
        const from = { x: CX + side * rand(360, 430), y: VIEW.y + rand(30, 60) };
        const via = { x: end.x + side * 130 * end.s, y: Math.min(from.y, end.y - 70 * end.s) };
        // Stopped short, it flies the first part of the same curve.
        const target = short < 1 ? fixed(bend(from, via, end, short), end.s) : to;
        if (i === 0) first = target;
        const bent = short < 1 ? toward(from, via, short) : via;
        this.effects.missile(from, bent, target, { ...t, smoke: smoke(), ms: f.arriveMs * short, size: [2.5, 3 * heft(card) * end.s], delay, onEnd });
      } else {
        const from = toward(this.launcher(kind), end, 0.5);
        this.effects.tracer(from, to, { ...t, ms: f.arriveMs, width: [2 * heft(card), 1.5 * heft(card)], reach: 1, delay, onEnd });
      }
    }
    return first;
  }

  /** Their shot strikes you: on your shield, your hull, or both. */
  private strikeYou(ev: HitEvent, at: Point, kind: WeaponKind) {
    const through = ev.damage - ev.blocked;
    const f = UI_TIMING.fx;
    if (ev.blocked > 0) this.effects.ripple(this.canopyPoint(at.x), { ...tint(P.you), ms: f.rippleMs, scale: 1.3 });
    if (through > 0) {
      this.scene.cameras.main.shake(UI_TIMING.shakeMs, 0.006);
      this.flashRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h, 0.25, P.enemy);
      this.effects.cockpitHit(at.x, { ...tint(P.kind[kind]), ms: f.sparkMs, size: 60 + 8 * through });
    } else {
      this.effects.sparks(at, { ...tint(P.you), count: 10, reach: 50, ms: f.sparkMs, aim: -Math.PI / 2, spread: 2.6 });
    }
    this.float(CX, 330, fill(through > 0 ? F.moments.hitYou : F.moments.blockedYou, { card: CARDS[ev.card].name, damage: through }), 22, through > 0 ? P.enemy : P.you);
  }

  /** Your shot strikes them: on their shield, their hull, or both. */
  private strikeThem(ev: HitEvent, spot: Anchor, kind: WeaponKind) {
    const through = ev.damage - ev.blocked;
    const f = UI_TIMING.fx;
    const at = spot();
    if (ev.blocked > 0) this.effects.ripple(at, { ...tint(P.enemy), ms: f.rippleMs, scale: at.s });
    if (through > 0) {
      this.ship.flicker();
      this.effects.impact(at, { ...tint(P.kind[kind]), ms: f.sparkMs, scale: at.s * (0.8 + 0.05 * through) });
    } else {
      this.effects.sparks(at, { ...tint(P.enemy), count: 8, reach: 40 * at.s, ms: f.sparkMs });
    }
    const ship = this.ship.at;
    this.float(ship.x, ship.y - 50, through > 0 ? fill(F.moments.hitThem, { damage: through }) : F.moments.blocked, 20, through > 0 ? P.you : P.enemy);
  }

  /** Point defense shoots a missile down short of its target: tracers from the defender meet it, and it pops. */
  private intercepted(onYou: boolean, card: CardId) {
    const f = UI_TIMING.fx;
    const t = tint(onYou ? P.you : P.enemy);
    const short = 0.6;
    const pop = (at: Point, s: number) => {
      this.effects.pop(at, { ...t, smoke: smoke(), ms: f.sparkMs, scale: s });
      this.float(at.x, at.y - 24, F.moments.intercepted, 15, onYou ? P.you : P.enemy);
    };
    if (onYou) {
      const from = this.shots.take(card) ?? this.ship.anchor()();
      const end = toward(from, this.cockpitSpot(), short);
      this.closeIn('missile', card, from, end, () => pop(end, 1));
      for (let i = 0; i < 3; i++) {
        this.effects.tracer(this.launcher('kinetic'), fixed(end), { ...t, ms: f.arriveMs * 0.7, width: [1.6, 1], reach: 1, delay: f.arriveMs * 0.3 + (i * f.tracerGapMs) / 2 });
      }
    } else {
      this.shots.landOut(card);
      const stop = this.closeOn('missile', card, this.ship.anchor(rand(-40, 40), 0), () => pop(stop(), stop().s), short);
      for (let i = 0; i < 3; i++) {
        const from = this.ship.anchor(rand(-50, 50), rand(-10, 10))();
        const ms = f.arriveMs * short * 0.6;
        this.effects.tracer(from, stop, { ...t, ms, width: [1.4, 1], reach: 1, delay: f.arriveMs * short - ms + (i * f.tracerGapMs) / 2 });
      }
    }
  }

  /** A kinetic shot dodged: it streaks past, and if the enemy dodged it, the ship jinks aside. */
  private dodge(onYou: boolean, card: CardId) {
    const side = Math.random() < 0.5 ? -1 : 1;
    const say = (x: number, y: number) => this.float(x, y, F.moments.dodged, 15, onYou ? P.you : P.enemy);
    if (onYou) {
      const from = this.shots.take(card) ?? this.ship.anchor()();
      const past = { x: CX + side * 430, y: VIEW.y + VIEW.h - 40 };
      this.closeIn('kinetic', card, from, past, () => say(CX + 160, GRID_BOTTOM - 20));
    } else {
      this.shots.landOut(card);
      this.ship.jink(side);
      // Aimed where the ship was: beside it now, and on past.
      const past = () => {
        const c = this.ship.anchor()();
        return { x: c.x - side * 80 * c.s, y: c.y - 46 * c.s, s: c.s };
      };
      this.closeOn('kinetic', card, past, () => say(this.ship.at.x, this.ship.at.y - 40));
    }
  }

  /** The charge an energy weapon gathered at launch, where its beam fires from; null if none was seen. */
  private takeCharge(mine: boolean, card: CardId): Anchor | null {
    const i = this.charged.findIndex((c) => c.mine === mine && c.card === card);
    return i < 0 ? null : this.charged.splice(i, 1)[0].from;
  }

  /** A line of text across the viewport. Banners shown together stack downward. */
  banner(text: string, color = P.bright) {
    const y = 222 + this.banners * 34;
    this.banners++;
    const t = this.scene.add.text(0, y, text, { fontFamily: FONT, fontSize: '16px', color, backgroundColor: `${P.overlay}cc`, padding: { x: 10, y: 6 } });
    t.setX(CX - t.width / 2);
    this.fx.add(t);
    this.scene.tweens.add({
      targets: t,
      alpha: 0,
      delay: UI_TIMING.bannerMs * 0.7,
      duration: UI_TIMING.bannerMs * 0.3,
      onComplete: () => {
        t.destroy();
        this.banners--;
      },
    });
  }

  /** Text that rises and fades. Floats at the same spot stack upward. */
  float(x: number, y: number, text: string, size = 15, color = P.bright) {
    const key = `${Math.round(x)},${Math.round(y)}`;
    const n = this.floats.get(key) ?? 0;
    this.floats.set(key, n + 1);
    const y0 = y - n * (size + 8);
    const t = this.scene.add.text(x, y0, text, { fontFamily: FONT, fontSize: `${size}px`, color, stroke: P.page, strokeThickness: 4 });
    t.setOrigin(0.5, 0.5);
    this.fx.add(t);
    this.scene.tweens.add({
      targets: t,
      y: y0 - 36,
      alpha: 0,
      duration: UI_TIMING.floatMs,
      ease: 'Sine.easeOut',
      onComplete: () => {
        t.destroy();
        this.floats.set(key, (this.floats.get(key) ?? 1) - 1);
      },
    });
  }

  private flashRect(x: number, y: number, w: number, h: number, alpha: number, color = P.bright) {
    const r = this.scene.add.rectangle(x, y, w, h, hex(color), alpha).setOrigin(0, 0);
    this.fx.add(r);
    this.scene.tweens.add({ targets: r, alpha: 0, duration: UI_TIMING.flashMs, onComplete: () => r.destroy() });
  }

  /** The enemy jumps out: it shrinks away to the horizon, its engines streaking. */
  private shipLeaves() {
    this.ship.leave();
    this.effects.jump(this.ship.anchor(), { x: CX, y: HORIZON }, { ...tint(P.enemy), ms: UI_TIMING.moveMs * 2 });
  }

  /** The enemy blows apart. Its fire takes your color: you did it. */
  private shipExplodes() {
    const at = this.ship.breakUp();
    this.effects.explosion(at, {
      color: hex(P.enemy),
      hot: hex(P.bright),
      fire: mix(P.you, P.bright, 0.55),
      smoke: smoke(),
      hull: mix(P.space, P.enemy, 0.35),
      ms: UI_TIMING.fx.explodeMs,
      scale: at.s,
    });
    this.flashRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h, 0.3);
    this.scene.cameras.main.shake(UI_TIMING.shakeMs, 0.004);
  }

  /** Your ship breaks up, in their fire. */
  private youExplode() {
    this.scene.cameras.main.shake(UI_TIMING.shakeMs * 3, 0.012);
    this.flashRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h, 0.6, P.enemy);
    this.effects.cockpitBlast({ color: hex(P.enemy), hot: hex(P.bright), fire: mix(P.enemy, P.bright, 0.55), smoke: smoke(), ms: UI_TIMING.fx.explodeMs });
  }
}

/** A palette color as an effect's tint: the color, with the palette's brightest white in its middle. */
const tint = (color: string): Tint => ({ color: hex(color), hot: hex(P.bright) });
/** Smoke: dark, a little warm. */
const smoke = () => mix(P.space, P.dim, 0.3);
/** How many shots a weapon's salvo shows, and how heavy each is drawn. */
const salvo = (id: CardId) => ((CARDS[id].damage ?? 0) >= SALVO.heavyAt ? 1 : SALVO.count);
const heft = (id: CardId) => ((CARDS[id].damage ?? 0) >= SALVO.heavyAt ? 1.5 : 1);
/** An energy beam's width: wider for a harder hit. */
const beamWidth = (id: CardId) => 2 + (CARDS[id].damage ?? 0) * 0.5;
