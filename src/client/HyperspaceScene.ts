/**
 * The hyperspace jump (slice 24): with a live server, every jump to a fight plays it while the queue
 * runs (flow.ts), so the wait looks the same however the queue ends (the owner, 2026-12-18).
 *
 * The camera rides ahead of your ship, looking back at it: the ship faces us, as ships.ts draws them.
 * Leaving, its drive charges and the stars behind it stream away into the point it leaves from, until
 * a flash. The stretch is a tunnel of the game's octagons, each ring falling away behind the ship to
 * that point, for as long as the wait runs. Dropping out, the tunnel rushes, a flash and a thump, and
 * the stars snap back to points. Then the fight. It has no words, and takes no key but M: no skip,
 * since a skip would let the wait tell. Its timeline is hyperspace.ts's; its numbers UI_TIMING.jump.
 */
import * as Phaser from 'phaser';
import { UI_TIMING, type HullClassId } from '../data/tuning';
import { mulberry32, pick } from '../rules/rng';
import { easeIn, easeOut, envelope } from './fx';
import { JumpClock } from './hyperspace';
import { bob, wave } from './motion';
import { hex, mix, P } from './palette';
import { sfx } from './sfx';
import { ShipArt } from './ships';
import { SCREEN, type Next } from './ui';

export interface HyperspaceData {
  /** Your hull class: your ship, in the jump. */
  hullClass: HullClassId;
  /**
   * Start the wait (the queue, flow.ts). It settles with how long after that the drop-out begins,
   * and where the jump lands; it never rejects.
   */
  wait: () => Promise<{ dropIn: number; next: () => Next }>;
}

type Graphics = Phaser.GameObjects.Graphics;

/** The point the world falls away to, behind your ship, and your ship's size there. */
const CENTER = { x: SCREEN.w / 2, y: SCREEN.h / 2 - 20 };
const SHIP_SCALE = 1.05;
/** How far out the tunnel's rings start: past the screen's corners. */
const REACH = Math.hypot(SCREEN.w, SCREEN.h) / 2 + 40;
/** How far away a ring is when it fades out, as a share of where it started: its size is 1 / (1 + DEPTH · u). */
const DEPTH = 14;
/** The tunnel's rings have eight sides, as the game's grid and badges do. */
const SIDES = 8;
const STARS = 260;
const DASHES = 48;

interface JumpStar {
  angle: number;
  d: number; // its distance from the center
  r: number;
  alpha: number;
  color: number;
}

export class HyperspaceScene extends Phaser.Scene {
  private props!: HyperspaceData;
  private clock!: JumpClock;
  private next: (() => Next) | null = null;
  private back!: Graphics; // space
  private light!: Graphics; // glows, rings and streaks, added onto it
  private flash!: Graphics; // the flashes, over everything
  private ship!: Phaser.GameObjects.Container;
  private art!: ShipArt;
  private stars: JumpStar[] = [];
  private dashes: { angle: number; phase: number }[] = [];
  private thumped = false;
  private fading = false;
  private gone = false;

  constructor() {
    super('hyperspace');
  }

  init(data: HyperspaceData) {
    this.props = data;
    this.next = null;
    this.thumped = false;
    this.fading = false;
    this.gone = false;
  }

  create() {
    // Its own sky, from a fixed seed, so every jump is the same jump.
    const rng = mulberry32(2207);
    // A palette with no stars (the greybox) jumps through the tunnel alone.
    this.stars = Array.from({ length: P.stars.length ? STARS : 0 }, () => {
      const bright = rng() < 0.08;
      return {
        angle: rng() * Math.PI * 2,
        d: 30 + Math.sqrt(rng()) * (REACH - 30),
        r: bright ? 1.4 + rng() * 0.8 : 0.6 + rng() * 0.6,
        alpha: bright ? 0.7 + rng() * 0.3 : 0.2 + rng() * 0.4,
        color: hex(pick(P.stars, rng)),
      };
    });
    this.dashes = Array.from({ length: DASHES }, () => ({ angle: rng() * Math.PI * 2, phase: rng() }));

    this.back = this.add.graphics().setDepth(0);
    this.light = this.add.graphics().setDepth(1).setBlendMode(Phaser.BlendModes.ADD);
    this.ship = this.add.container(CENTER.x, CENTER.y).setDepth(2).setScale(SHIP_SCALE);
    this.art = new ShipArt(this, this.props.hullClass, P.you);
    this.ship.add(this.art.parts);
    this.flash = this.add.graphics().setDepth(3).setBlendMode(Phaser.BlendModes.ADD);

    const page = hex(P.page);
    this.cameras.main.fadeIn(UI_TIMING.screens.fadeMs, (page >> 16) & 255, (page >> 8) & 255, page & 255);
    this.clock = new JumpClock(this.time.now);
    sfx.playMusic('bridge');
    sfx.play('jumpDrive');
    void this.props.wait().then(({ dropIn, next }) => {
      if (this.gone) return;
      this.next = next;
      this.clock.dropAt(this.time.now + dropIn);
    });

    const onKey = (ev: KeyboardEvent) => {
      if (ev.target instanceof HTMLElement && ev.target.closest('input, textarea, select, button')) return;
      sfx.unlock();
      if (!ev.repeat && ev.key.toLowerCase() === 'm') sfx.toggleMute();
    };
    const unlock = () => sfx.unlock();
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', unlock);
    this.events.once('shutdown', () => {
      this.gone = true;
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', unlock);
    });
    this.draw(this.time.now);
  }

  update() {
    this.draw(this.time.now);
  }

  /** The jump at `now`, drawn afresh. */
  private draw(now: number) {
    const at = this.clock.at(now);
    if (at.part === 'done') return this.land();
    const J = UI_TIMING.jump;
    const m = this.back;
    const l = this.light;
    const f = this.flash;
    m.clear();
    l.clear();
    f.clear();
    m.fillStyle(hex(P.space));
    m.fillRect(0, 0, SCREEN.w, SCREEN.h);

    // How charged the drive is, how hard the ship shakes, and where the tunnel has got to.
    let charge = 0;
    let shake = 0;
    let lurch = 0;
    if (at.part === 'leave') {
      const p = at.p;
      charge = easeIn(p);
      shake = 1.5 * easeIn(p);
      lurch = envelope((p - 0.88) / 0.12, 0.4, 0.6) * 0.08;
      this.drawLeaving(p);
      const bang = envelope((p - 0.9) / 0.1, 0.7, 0.3);
      this.whiteout(f, 0.5 * bang);
    } else if (at.part === 'stretch') {
      charge = 0.8 + 0.2 * wave(now, J.pulseMs);
      shake = 0.8;
      this.drawTunnel(at.t, 1, 1);
      // The flash into hyperspace dies away, and its ring runs out from the ship.
      this.whiteout(f, 0.5 * Math.max(0, 1 - at.t / J.flashMs));
      this.shockwave(l, at.t / J.waveMs);
    } else {
      const p = at.p;
      const before = Math.min(1, p / J.flashAt);
      const after = Math.max(0, (p - J.flashAt) / (1 - J.flashAt));
      if (p < J.flashAt) {
        // The tunnel rushes, faster and faster, and the ship strains.
        charge = 1;
        shake = 0.8 + 3 * easeIn(before);
        this.drawTunnel(at.t + J.rushMs * easeIn(before) * before, 1 - 0.6 * easeIn(before), 1 - easeIn(before));
      } else {
        if (!this.thumped) {
          this.thumped = true;
          sfx.play('jumpDrop');
        }
        charge = 1 - easeOut(after);
        lurch = 0.06 * (1 - easeOut(Math.min(1, after * 2)));
        this.drawArriving(after);
        this.shockwave(l, (after * J.dropMs * (1 - J.flashAt)) / J.waveMs);
      }
      this.whiteout(f, 0.75 * envelope((p - J.flashAt + 0.05) / 0.25, 0.2, 0.8));
      if (!this.fading && p >= 1 - J.fadeMs / J.dropMs) {
        this.fading = true;
        const page = hex(P.page);
        this.cameras.main.fadeOut(J.fadeMs, (page >> 16) & 255, (page >> 8) & 255, page & 255);
      }
    }

    // The drive's glow behind your ship, in your color.
    const glow = 90 + 170 * charge;
    l.fillRadialGradient(CENTER.x, CENTER.y, 0, glow, [
      { color: mix(P.you, P.bright, 0.5), alpha: 0.2 + 0.45 * charge },
      { color: hex(P.you), alpha: 0.12 + 0.25 * charge, offset: 0.3 },
      { color: hex(P.you), alpha: 0 },
    ]);
    l.fillCircle(CENTER.x, CENTER.y, glow);

    const b = bob(now);
    const jitter = (k: number) => shake * Math.sin(now / (37 + 11 * k) + k);
    this.ship.setPosition(CENTER.x + jitter(1), CENTER.y + b.y * SHIP_SCALE + jitter(2));
    this.ship.setAngle(b.angle);
    this.ship.setScale(SHIP_SCALE * (1 + lurch));
    this.art.animate(now);
  }

  /** Leaving normal space: the stars stream away into the point behind the ship, trailing streaks, and thin out before the flash. */
  private drawLeaving(p: number) {
    const l = this.light;
    const pull = 0.85 * easeIn(p) ** 1.5;
    const fade = 1 - easeIn(Math.max(0, (p - 0.6) / 0.4));
    for (const s of this.stars) {
      const d = s.d * (1 - pull);
      const trail = s.d * 0.6 * easeIn(p);
      this.streak(l, s, d, d + trail, s.alpha * fade);
    }
  }

  /** Arriving: the stars come back, their streaks shortening to points as the ship slows. */
  private drawArriving(q: number) {
    const l = this.light;
    const left = (1 - q) ** 3;
    for (const s of this.stars) this.streak(l, s, s.d * (1 - 0.7 * left), s.d, s.alpha * Math.min(1, q * 4));
  }

  /** A star as a line from `d0` to `d1` out from the center, along its angle (a dot when they meet). */
  private streak(g: Graphics, s: JumpStar, d0: number, d1: number, alpha: number) {
    if (alpha <= 0.01) return;
    const cx = Math.cos(s.angle);
    const cy = Math.sin(s.angle);
    if (d1 - d0 < 1.5) {
      g.fillStyle(s.color, alpha);
      g.fillCircle(CENTER.x + cx * d1, CENTER.y + cy * d1, s.r);
      return;
    }
    g.lineStyle(s.r * 1.4, s.color, alpha);
    g.lineBetween(CENTER.x + cx * d0, CENTER.y + cy * d0, CENTER.x + cx * d1, CENTER.y + cy * d1);
  }

  /**
   * The tunnel at `t` ms into the stretch: a ring passes every UI_TIMING.jump.ringMs, each falling away
   * from past the screen's edge to the point behind the ship, a little turned from the one before, so the
   * tunnel twists. Rails run down its corners, and dashes of light fall away along it. `alpha` dims it;
   * `born` (1 to 0) thins out new rings as it ends.
   */
  private drawTunnel(t: number, alpha: number, born: number) {
    const J = UI_TIMING.jump;
    const l = this.light;
    const size = (u: number) => REACH / (1 + DEPTH * u);
    // The rails: faint lines from the corners in to the center, where the rings' corners run.
    for (let k = 0; k < SIDES; k++) {
      const a = (k / SIDES) * Math.PI * 2 + Math.PI / SIDES;
      l.lineStyle(1, hex(P.rail), 0.55 * alpha);
      l.lineBetween(CENTER.x + Math.cos(a) * REACH, CENTER.y + Math.sin(a) * REACH, CENTER.x + Math.cos(a) * size(1), CENTER.y + Math.sin(a) * size(1));
    }
    const newest = Math.floor(t / J.ringMs);
    const oldest = Math.max(0, Math.ceil((t - J.ringLifeMs) / J.ringMs));
    for (let k = oldest; k <= newest; k++) {
      const u = (t - k * J.ringMs) / J.ringLifeMs;
      if (u < 0 || u > 1) continue;
      // Rings born as the tunnel fades come in fainter: born < 1 only while the drop-out rushes.
      const fresh = born < 1 && u < 0.3 ? born : 1;
      const a = alpha * fresh * Math.min(1, u / 0.06) * (1 - u) ** 0.7;
      if (a < 0.02) continue;
      const r = size(u);
      const turn = k * 0.16;
      const pts: Phaser.Math.Vector2[] = [];
      for (let c = 0; c < SIDES; c++) {
        const ang = turn + (c / SIDES) * Math.PI * 2 + Math.PI / SIDES;
        pts.push(new Phaser.Math.Vector2(CENTER.x + Math.cos(ang) * r, CENTER.y + Math.sin(ang) * r * 0.86));
      }
      // Near rings in the grid's color, warming to your drive's as they fall away.
      const color = mix(P.range, P.you, 0.2 + 0.6 * u);
      l.lineStyle(1 + 2.5 * (1 - u), color, a);
      l.strokePoints(pts, true, true);
    }
    // Dashes of light falling away down the tunnel, quicker than the rings.
    for (const d of this.dashes) {
      const u = (t / J.dashMs + d.phase) % 1;
      const r0 = size(u);
      const r1 = size(Math.max(0, u - 0.035));
      const cx = Math.cos(d.angle);
      const cy = Math.sin(d.angle) * 0.86;
      l.lineStyle(1.2, hex(P.bright), 0.35 * alpha * (1 - u));
      l.lineBetween(CENTER.x + cx * r0, CENTER.y + cy * r0, CENTER.x + cx * r1, CENTER.y + cy * r1);
    }
  }

  /** A ring of light running out from the ship at the flash, `p` from 0 to 1. */
  private shockwave(g: Graphics, p: number) {
    if (p <= 0 || p >= 1) return;
    const r = 60 + easeOut(p) * REACH * 0.9;
    g.lineStyle(6 * (1 - p) + 1, mix(P.bright, P.you, p), 0.7 * (1 - p));
    g.strokeCircle(CENTER.x, CENTER.y, r);
  }

  /** A flash bursting from your ship, at its brightest there. */
  private whiteout(g: Graphics, alpha: number) {
    if (alpha <= 0.01) return;
    const a = Math.min(1, alpha);
    g.fillRadialGradient(CENTER.x, CENTER.y, 0, REACH, [
      { color: hex(P.bright), alpha: a },
      { color: mix(P.bright, P.you, 0.4), alpha: a * 0.45, offset: 0.25 },
      { color: hex(P.you), alpha: 0 },
    ]);
    g.fillCircle(CENTER.x, CENTER.y, REACH);
  }

  /** The jump is over: on to where it lands. */
  private land() {
    if (this.gone || !this.next) return;
    this.gone = true;
    const next = this.next();
    this.scene.start(next.key, next.data);
  }
}
