/**
 * The hyperspace jump (slice 24): with a live server, every jump to a fight plays it while the queue
 * runs (flow.ts). The jump is travel to the next system (the owner, 2026-12-19): a navigation
 * hologram counts down to its arrival, and your deck sits beside it, to read on the way. Another
 * player meeting you is an interdiction: the jump is torn open early, in the enemy's color.
 *
 * The camera rides ahead of your ship, looking back at it: the ship faces us, as ships.ts draws them.
 * Leaving, its drive charges and the stars behind it stream away into the point it leaves from, until
 * a flash. The stretch is a tunnel of the game's octagons, each ring falling away behind the ship to
 * that point, until the jump's ETA. Dropping out, the tunnel rushes, a flash and a thump, and the
 * stars snap back to points. Interdicted, the tunnel buckles and turns violet, a rift tears across
 * it with a wrench, and it drops out in a violet flash. Then the fight. No skip: the arrows and the
 * pointer read your deck, and M mutes. Its timeline is hyperspace.ts's; its numbers UI_TIMING.jump.
 */
import * as Phaser from 'phaser';
import { TEXT } from '../data/text';
import { CARDS, HULLS, UI_TIMING, type CardId, type HullClassId } from '../data/tuning';
import { mulberry32, pick } from '../rules/rng';
import { countCards } from '../rules/view';
import { fill } from '../rules/words';
import { cardGlyph, kindColor } from './cardList';
import { drawCardPanel } from './cardPanel';
import { easeIn, easeOut, envelope } from './fx';
import { lerp, type Point } from './geometry';
import { JumpClock, type JumpPart } from './hyperspace';
import { bob, wave } from './motion';
import { hex, mix, P } from './palette';
import { arrivingText } from './screenText';
import { sfx } from './sfx';
import { ShipArt } from './ships';
import { addGraphics, addRect, addText, SCREEN, Screen, type Next } from './ui';

export interface HyperspaceData {
  /** Your hull class: your ship, in the jump. */
  hullClass: HullClassId;
  /** Your deck, to read on the way. */
  deck: readonly CardId[];
  /** When the jump drops out if nobody interdicts it, in ms after it starts: the queue's wait. */
  etaMs: number;
  /**
   * Start the wait (the queue, flow.ts). It settles with whether another player interdicts the
   * jump, and where it lands; it never rejects.
   */
  wait: () => Promise<{ interdicted: boolean; next: () => Next }>;
}

type Graphics = Phaser.GameObjects.Graphics;
type Box = { x: number; y: number; w: number; h: number };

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
/** The rift an interdiction tears across the tunnel: its corners, and how far each strays from its line. */
const RIFT = { points: 17, slope: -0.18, stray: 34 };
/** Your deck, down the left: its box, and a line's height. */
const DECK = { x: 40, y: 140, w: 280, rowH: 30 };
/** The shown card's panel, down the right. */
const PANEL = { x: 960, y: 140, w: 280 };
/** The navigation hologram, centered at the top: where, how wide, its padding and its corner brackets. */
const HOLO = { y: 28, w: 420, pad: 12, corner: 14 };

interface JumpStar {
  angle: number;
  d: number; // its distance from the center
  r: number;
  alpha: number;
  color: number;
}

/** A color as '#rrggbb', to mix again. */
const css = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

export class HyperspaceScene extends Screen<HyperspaceData> {
  protected readonly music = 'bridge';
  protected readonly sky = false;
  /** No how-to-play overlay: the jump lands on its own time, and would leave it open over the fight. */
  protected readonly helpKey = false;
  private clock!: JumpClock;
  private next: (() => Next) | null = null;
  private back!: Graphics; // space
  private light!: Graphics; // glows, rings and streaks, added onto it
  private flash!: Graphics; // the flashes, over everything
  private craft!: Phaser.GameObjects.Container; // your ship
  private art!: ShipArt;
  private jumpStars: JumpStar[] = [];
  private dashes: { angle: number; phase: number }[] = [];
  private rift: Point[] = [];
  private holo!: Phaser.GameObjects.Container;
  private holoFrame!: Graphics;
  private holoTitle!: Phaser.GameObjects.Text;
  private holoCount!: Phaser.GameObjects.Text;
  private holoTorn = false;
  /** The card the pointer is over in your deck, or null. */
  private hovered: CardId | null = null;
  /** Your deck's lines, where they are, for the details' outline. */
  private lines: { id: CardId; box: Box }[] = [];
  /** The details' layer: redrawn alone when the pointer moves between cards. */
  private detail: Phaser.GameObjects.Container | null = null;
  private thumped = false;
  private wrenched = false;
  private fading = false;
  private gone = false;

  constructor() {
    super('hyperspace');
  }

  protected reset() {
    this.next = null;
    this.hovered = null;
    this.holoTorn = false;
    this.thumped = false;
    this.wrenched = false;
    this.fading = false;
    this.gone = false;
  }

  /** The game loop's clock: a scene's own clock still holds the time it last ran until its first update. */
  private now() {
    return this.game.loop.time;
  }

  create() {
    // Its own sky, from a fixed seed, so every jump is the same jump.
    const rng = mulberry32(2207);
    // A palette with no stars (the greybox) jumps through the tunnel alone.
    this.jumpStars = Array.from({ length: P.stars.length ? STARS : 0 }, () => {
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
    this.rift = Array.from({ length: RIFT.points }, (_, i) => {
      const x = -20 + (i / (RIFT.points - 1)) * (SCREEN.w + 40);
      const side = i % 2 ? 1 : -1;
      return { x, y: CENTER.y + RIFT.slope * (x - CENTER.x) + side * RIFT.stray * (0.25 + 0.75 * rng()) };
    });

    // The jump under the kit's layer (your deck), the flash over it.
    this.back = this.add.graphics().setDepth(-3);
    this.light = this.add.graphics().setDepth(-2).setBlendMode(Phaser.BlendModes.ADD);
    this.craft = this.add.container(CENTER.x, CENTER.y).setDepth(-1).setScale(SHIP_SCALE);
    this.art = new ShipArt(this, this.props.hullClass, P.you);
    this.craft.add(this.art.parts);
    this.flash = this.add.graphics().setDepth(3).setBlendMode(Phaser.BlendModes.ADD);
    this.clock = new JumpClock(this.now(), this.props.etaMs);
    this.buildHolo();

    super.create();
    sfx.play('jumpDrive');
    void this.props.wait().then(({ interdicted, next }) => {
      if (this.gone) return;
      this.next = next;
      if (interdicted) this.clock.interdict(this.now());
      else this.clock.arrive(this.now());
    });
    this.events.once('shutdown', () => (this.gone = true));
    this.drawJump(this.now());
  }

  update() {
    super.update();
    this.drawJump(this.now());
  }

  // ── Your deck, to read on the way ──────────────────────────────────

  /** Your deck down the left, a line for each different card, and the details of the one pointed at or focused down the right. */
  protected draw() {
    const S = TEXT.hyperspace;
    const counts = countCards(this.props.deck);
    const head = this.label(DECK.x + 14, DECK.y + 12, S.deck, 13, P.dim, DECK.w - 28);
    const top = head.y + head.height + 10;
    const box = this.rect(DECK.x, DECK.y, DECK.w, top - DECK.y + counts.length * DECK.rowH + 8, hex(P.page), hex(P.edge), 1, 0.8);
    this.layer.sendToBack(box);

    this.lines = [];
    const glyphs: [CardId, number, number][] = [];
    counts.forEach(({ card: id, count }, i) => {
      const line = { x: DECK.x + 10, y: top + i * DECK.rowH, w: DECK.w - 20, h: DECK.rowH - 4 };
      const cy = line.y + line.h / 2;
      const r = this.rect(line.x, line.y, line.w, line.h, hex(P.card), hex(P.cardEdge));
      glyphs.push([id, line.x + 16, cy]);
      this.label(line.x + 30, cy, fill(TEXT.count, { count, card: CARDS[id].name }), 14, kindColor(id) ?? P.bright).setOrigin(0, 0.5);
      this.lines.push({ id, box: line });
      // Enter or a click keeps its details up.
      this.clickable(r, `card:${i}`, () => this.render());
      r.on('pointerover', () => this.hover(id));
      r.on('pointerout', () => {
        if (this.hovered === id) this.hover(null);
      });
    });
    // The glyphs after the lines' boxes, so the boxes don't cover them.
    const g = this.graphics();
    for (const [id, x, cy] of glyphs) cardGlyph(g, id, x, cy);
    this.footer(S.footer);

    this.detail = this.add.container(0, 0);
    this.layer.add(this.detail);
    this.drawDetail();
  }

  /** The card whose details show: the one pointed at, else the line the focus is on. */
  private shown(): CardId | null {
    if (this.hovered) return this.hovered;
    const m = /^card:(\d+)$/.exec(this.focus.id ?? '');
    return m ? (this.lines[Number(m[1])]?.id ?? null) : null;
  }

  /** The shown card's details in the panel, and its line outlined; or where they will show. */
  private drawDetail() {
    const into = this.detail;
    if (!into) return;
    const id = this.shown();
    const line = this.lines.find((l) => l.id === id);
    if (!id || !line) {
      addRect(this, into, PANEL.x, PANEL.y, PANEL.w, 84, hex(P.page), hex(P.edge), 1, 0.8);
      addText(this, into, PANEL.x + 14, PANEL.y + 16, TEXT.ship.pointAt, 13, P.dim, PANEL.w - 28);
      return;
    }
    const count = this.props.deck.filter((c) => c === id).length;
    const header = fill(TEXT.ship.panelHeader, { count, hull: HULLS[this.props.hullClass].name }).toUpperCase();
    drawCardPanel(this, into, { card: id, x: PANEL.x, y: PANEL.y, w: PANEL.w, header, tone: P.you, range: null });
    const g = addGraphics(this, into);
    g.lineStyle(2, hex(P.you));
    g.strokeRect(line.box.x, line.box.y, line.box.w, line.box.h);
  }

  private hover(id: CardId | null) {
    if (this.hovered === id) return;
    this.hovered = id;
    this.detail?.removeAll(true);
    this.drawDetail();
  }

  protected onFocus() {
    this.hovered = null;
  }

  // ── The navigation hologram ────────────────────────────────────────

  private buildHolo() {
    this.holo = this.add.container(SCREEN.w / 2, HOLO.y).setDepth(0.5);
    this.holoFrame = addGraphics(this, this.holo);
    const wrap = HOLO.w - 2 * HOLO.pad;
    this.holoTitle = addText(this, this.holo, 0, HOLO.pad, TEXT.hyperspace.active, 14, P.range, wrap).setOrigin(0.5, 0).setAlign('center');
    this.holoCount = addText(this, this.holo, 0, 0, arrivingText(this.clock.secondsLeft(this.now())), 26, P.bright).setOrigin(0.5, 0);
    this.frameHolo(P.range);
  }

  /** The hologram's frame, in `edge`, fitted round its words: a faint fill, scanlines and corner brackets. */
  private frameHolo(edge: string) {
    const count = this.holoCount.visible;
    this.holoCount.setY(this.holoTitle.y + this.holoTitle.height + 4);
    const bottom = count ? this.holoCount.y + this.holoCount.height : this.holoTitle.y + this.holoTitle.height;
    const h = bottom + HOLO.pad;
    const w = HOLO.w;
    const x0 = -w / 2;
    const c = HOLO.corner;
    const g = this.holoFrame;
    g.clear();
    g.fillStyle(hex(P.space), 0.6);
    g.fillRect(x0, 0, w, h);
    g.lineStyle(1, hex(edge), 0.08);
    for (let y = 2; y < h; y += 3) g.lineBetween(x0 + 1, y, x0 + w - 1, y);
    g.lineStyle(1, hex(edge), 0.3);
    g.strokeRect(x0, 0, w, h);
    g.lineStyle(2, hex(edge), 0.95);
    for (const [x, dx] of [[x0, 1], [x0 + w, -1]] as const) {
      for (const [y, dy] of [[0, 1], [h, -1]] as const) {
        g.lineBetween(x, y, x + dx * c, y);
        g.lineBetween(x, y, x, y + dy * c);
      }
    }
  }

  /** The hologram at `now`: flickering on, counting down, stuttering in the enemy's color once the jump is torn, fading as it drops out. */
  private drawHolo(now: number, at: JumpPart) {
    const J = UI_TIMING.jump;
    const on = Math.min(1, (now - this.clock.start) / J.holoMs);
    let alpha = on < 1 ? on * (wave(now, J.holoMs / 4) > 0.5 ? 1 : 0.4) : 1;
    const torn = this.clock.interdicted && (at.part === 'drop' || (at.part === 'stretch' && at.torn !== null));
    if (torn) {
      if (!this.holoTorn) {
        this.holoTorn = true;
        this.holoTitle.setText(TEXT.hyperspace.interdicted).setColor(P.enemy);
        this.holoCount.setVisible(false);
        this.frameHolo(P.enemy);
      }
      alpha *= wave(now, J.tearPulseMs) > 0.5 ? 1 : 0.55;
    } else {
      const words = arrivingText(this.clock.secondsLeft(now));
      if (this.holoCount.text !== words) this.holoCount.setText(words);
    }
    if (at.part === 'drop') alpha *= 1 - Math.min(1, at.p / J.flashAt);
    this.holo.setAlpha(alpha);
  }

  // ── The jump ───────────────────────────────────────────────────────

  /** The jump at `now`, drawn afresh. */
  private drawJump(now: number) {
    const at = this.clock.at(now);
    if (at.part === 'done') return this.land();
    const J = UI_TIMING.jump;
    const enemy = this.clock.interdicted;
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
      const torn = at.torn ?? 0;
      if (at.torn !== null && !this.wrenched) {
        this.wrenched = true;
        sfx.play('jumpInterdict');
      }
      charge = 0.8 + 0.2 * wave(now, J.pulseMs);
      shake = 0.8 + 3.5 * torn;
      this.drawTunnel(at.t, 1, 1, easeOut(torn), torn);
      // The flash into hyperspace dies away, and its ring runs out from the ship.
      this.whiteout(f, 0.5 * Math.max(0, 1 - at.t / J.flashMs));
      this.shockwave(l, at.t / J.waveMs, P.you);
      if (at.torn !== null) {
        // The rift opens across the tunnel, and violet light stutters in through it.
        this.drawRift(l, torn, 1, now);
        this.whiteout(f, 0.3 * torn * wave(now, J.tearPulseMs), P.enemy);
      }
    } else {
      const p = at.p;
      const before = Math.min(1, p / J.flashAt);
      const after = Math.max(0, (p - J.flashAt) / (1 - J.flashAt));
      const tint = enemy ? P.enemy : P.you;
      if (p < J.flashAt) {
        // The tunnel rushes, faster and faster, and the ship strains; torn open, the rift gapes.
        charge = 1;
        shake = 0.8 + 3 * easeIn(before) + (enemy ? 3.5 : 0);
        this.drawTunnel(at.t + J.rushMs * easeIn(before) * before, 1 - 0.6 * easeIn(before), 1 - easeIn(before), enemy ? 1 : 0, enemy ? 1 : 0);
        if (enemy) this.drawRift(l, 1, 1 + 2 * easeIn(before), now);
      } else {
        if (!this.thumped) {
          this.thumped = true;
          sfx.play('jumpDrop');
        }
        charge = 1 - easeOut(after);
        lurch = 0.06 * (1 - easeOut(Math.min(1, after * 2)));
        this.drawArriving(after);
        this.shockwave(l, (after * J.dropMs * (1 - J.flashAt)) / J.waveMs, tint);
      }
      this.whiteout(f, 0.75 * envelope((p - J.flashAt + 0.05) / 0.25, 0.2, 0.8), tint);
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
    this.craft.setPosition(CENTER.x + jitter(1), CENTER.y + b.y * SHIP_SCALE + jitter(2));
    this.craft.setAngle(b.angle);
    this.craft.setScale(SHIP_SCALE * (1 + lurch));
    this.art.animate(now);
    this.drawHolo(now, at);
  }

  /** Leaving normal space: the stars stream away into the point behind the ship, trailing streaks, and thin out before the flash. */
  private drawLeaving(p: number) {
    const l = this.light;
    const pull = 0.85 * easeIn(p) ** 1.5;
    const fade = 1 - easeIn(Math.max(0, (p - 0.6) / 0.4));
    for (const s of this.jumpStars) {
      const d = s.d * (1 - pull);
      const trail = s.d * 0.6 * easeIn(p);
      this.streak(l, s, d, d + trail, s.alpha * fade);
    }
  }

  /** Arriving: the stars come back, their streaks shortening to points as the ship slows. */
  private drawArriving(q: number) {
    const l = this.light;
    const left = (1 - q) ** 3;
    for (const s of this.jumpStars) this.streak(l, s, s.d * (1 - 0.7 * left), s.d, s.alpha * Math.min(1, q * 4));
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
   * `born` (1 to 0) thins out new rings as it ends. `hostile` (0 to 1) turns it the enemy's color, and
   * `buckle` (0 to 1) shakes its near rings out of line, as an interdiction tears it.
   */
  private drawTunnel(t: number, alpha: number, born: number, hostile = 0, buckle = 0) {
    const J = UI_TIMING.jump;
    const l = this.light;
    const size = (u: number) => REACH / (1 + DEPTH * u);
    // The rails: faint lines from the corners in to the center, where the rings' corners run.
    const rail = hostile > 0 ? mix(P.rail, P.enemy, 0.5 * hostile) : hex(P.rail);
    for (let k = 0; k < SIDES; k++) {
      const a = (k / SIDES) * Math.PI * 2 + Math.PI / SIDES;
      l.lineStyle(1, rail, 0.55 * alpha);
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
      const turn = k * 0.16;
      // Buckling, a near ring strays from the tunnel's line and swells and shrinks; a far one hardly.
      const near = buckle * (1 - u);
      const r = size(u) * (1 + 0.07 * near * Math.sin(k * 3.1 + t / 45));
      const cx = CENTER.x + 22 * near * Math.sin(k * 2.3 + t / 60);
      const cy = CENTER.y + 15 * near * Math.cos(k * 1.7 + t / 85);
      const pts: Phaser.Math.Vector2[] = [];
      for (let c = 0; c < SIDES; c++) {
        const ang = turn + (c / SIDES) * Math.PI * 2 + Math.PI / SIDES;
        pts.push(new Phaser.Math.Vector2(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r * 0.86));
      }
      // Near rings in the grid's color, warming to your drive's as they fall away; violet as the jump is torn.
      const own = mix(P.range, P.you, 0.2 + 0.6 * u);
      const color = hostile > 0 ? mix(css(own), P.enemy, 0.85 * hostile) : own;
      l.lineStyle(1 + 2.5 * (1 - u), color, a);
      l.strokePoints(pts, true, true);
    }
    // Dashes of light falling away down the tunnel, quicker than the rings.
    const dash = hostile > 0 ? mix(P.bright, P.enemy, 0.6 * hostile) : hex(P.bright);
    for (const d of this.dashes) {
      const u = (t / J.dashMs + d.phase) % 1;
      const r0 = size(u);
      const r1 = size(Math.max(0, u - 0.035));
      const cx = Math.cos(d.angle);
      const cy = Math.sin(d.angle) * 0.86;
      l.lineStyle(1.2, dash, 0.35 * alpha * (1 - u));
      l.lineBetween(CENTER.x + cx * r0, CENTER.y + cy * r0, CENTER.x + cx * r1, CENTER.y + cy * r1);
    }
  }

  /**
   * The rift an interdiction tears across the tunnel, behind your ship: a jagged line opening from the
   * middle out (`open`, 0 to 1), `width` times its usual glow, stuttering with violet light.
   */
  private drawRift(g: Graphics, open: number, width: number, now: number) {
    if (open <= 0) return;
    const pts = this.rift;
    const n = pts.length - 1;
    const lo = (n / 2) * (1 - open);
    const hi = n - lo;
    const along = (s: number): Point => {
      const i = Math.min(n - 1, Math.floor(s));
      return { x: lerp(pts[i].x, pts[i + 1].x, s - i), y: lerp(pts[i].y, pts[i + 1].y, s - i) };
    };
    const line = [along(lo), ...pts.filter((_, i) => i > lo && i < hi), along(hi)];
    const flicker = 0.75 + 0.25 * wave(now, UI_TIMING.jump.tearPulseMs);
    const layers: [number, number, number][] = [
      [16 * width, hex(P.enemy), 0.16],
      [6 * width, hex(P.enemy), 0.4],
      [1.5 * width, mix(P.enemy, P.bright, 0.6), 0.95],
    ];
    const points = line.map((p) => new Phaser.Math.Vector2(p.x, p.y));
    for (const [w, color, a] of layers) {
      g.lineStyle(w * Math.max(0.3, open), color, a * flicker);
      g.strokePoints(points, false, true);
    }
  }

  /** A ring of light running out from the ship at a flash, `p` from 0 to 1, fading to `tint`. */
  private shockwave(g: Graphics, p: number, tint: string) {
    if (p <= 0 || p >= 1) return;
    const r = 60 + easeOut(p) * REACH * 0.9;
    g.lineStyle(6 * (1 - p) + 1, mix(P.bright, tint, p), 0.7 * (1 - p));
    g.strokeCircle(CENTER.x, CENTER.y, r);
  }

  /** A flash bursting from your ship, at its brightest there, its edge in `tint`. */
  private whiteout(g: Graphics, alpha: number, tint: string = P.you) {
    if (alpha <= 0.01) return;
    const a = Math.min(1, alpha);
    g.fillRadialGradient(CENTER.x, CENTER.y, 0, REACH, [
      { color: hex(P.bright), alpha: a },
      { color: mix(P.bright, tint, 0.4), alpha: a * 0.45, offset: 0.25 },
      { color: hex(tint), alpha: 0 },
    ]);
    g.fillCircle(CENTER.x, CENTER.y, REACH);
  }

  /** The jump is over: on to where it lands. */
  private land() {
    if (this.gone || !this.next) return;
    this.gone = true;
    this.go(this.next());
  }
}
