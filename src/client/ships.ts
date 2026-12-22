/**
 * Each hull class as shaded vector art seen head-on, centered on (0, 0), about 200 wide at full size
 * and still legible at half that. Light falls from above; the engines glow from behind the hull.
 */
import * as Phaser from 'phaser';
import { UI_TIMING, type HullClassId } from '../data/tuning';
import { hex, mix, P } from './palette';

type Graphics = Phaser.GameObjects.Graphics;
type Corner = [number, number];

/** A soft light behind the hull (halo) or a lit part on it (core): its middle and radius at full size. */
interface Light {
  x: number;
  y: number;
  r: number;
}

interface HullArt {
  /** Half the ship's width and height at full size, for a shield or a net round it. */
  span: { rx: number; ry: number };
  /** Draws the hull itself. */
  draw: (p: Painter) => void;
  /** Engine glow behind the hull. */
  halos: Light[];
  /** Engine intakes and emitters on the hull's face, lit with the engines. */
  cores: Light[];
  /** Running lights, left and right in pairs: they blink by side. */
  nav: Corner[];
  /** The strobe on top. */
  strobe: Corner;
}

/** The left half of a shape, mirrored to the right. Give it from the top middle round the left side. */
const both = (left: Corner[]): Corner[] => [...left, ...left.map(([x, y]) => [-x, y] as Corner).reverse()];
const flip = (pts: Corner[]): Corner[] => pts.map(([x, y]) => [-x, y]);

/** The tools a hull is drawn with: plates, grooves between panels, windows (lit unless `lit` is false), dark ports. */
class Painter {
  constructor(
    private readonly g: Graphics,
    private readonly color: string,
    private readonly lit = true,
  ) {}

  /** A hull plate: shaded top to bottom, an edge in the ship's color, and a faint bevel inside it. `tone`: 1 the lightest. */
  plate(pts: Corner[], tone = 1) {
    const g = this.g;
    const ys = pts.map(([, y]) => y);
    const top = Math.min(...ys);
    const bottom = Math.max(...ys);
    g.fillLinearGradient(0, top, 0, bottom, [
      mix(P.space, this.color, 0.5 * tone),
      { color: mix(P.space, this.color, 0.27 * tone), offset: 0.45 },
      mix(P.space, this.color, 0.09 * tone),
    ]);
    this.path(pts);
    g.fillPath();
    g.lineStyle(1, mix(this.color, P.bright, 0.35), 0.35);
    this.path(inset(pts, 3));
    g.strokePath();
    g.lineStyle(2, hex(this.color));
    this.path(pts);
    g.strokePath();
  }

  /** A groove between panels: a dark line with a faint lit edge under it. */
  groove(x1: number, y1: number, x2: number, y2: number) {
    const g = this.g;
    g.lineStyle(1, mix(P.space, this.color, 0.04), 0.9);
    g.lineBetween(x1, y1, x2, y2);
    g.lineStyle(1, mix(P.space, this.color, 0.55), 0.35);
    g.lineBetween(x1, y1 + 1, x2, y2 + 1);
  }

  /** A window or slit, lit on a ship that flies and dark on one that doesn't. */
  window(x: number, y: number, w: number, h: number) {
    const g = this.g;
    if (!this.lit) {
      g.fillStyle(mix(P.space, this.color, 0.08));
      g.fillRect(x - w / 2, y - h / 2, w, h);
      return;
    }
    g.fillStyle(mix(this.color, P.bright, 0.55));
    g.fillRect(x - w / 2, y - h / 2, w, h);
    g.fillStyle(hex(P.bright), 0.8);
    g.fillRect(x - w / 2, y - h / 2, w, Math.max(1, h / 3));
  }

  /** A dark round port (a launch tube, a gun mouth), rimmed in the ship's color. */
  port(x: number, y: number, r: number) {
    const g = this.g;
    g.fillStyle(mix(P.space, this.color, 0.03));
    g.fillCircle(x, y, r);
    g.lineStyle(1.5, mix(this.color, P.bright, 0.2));
    g.strokeCircle(x, y, r);
  }

  /** A small raised block (a turret, a sensor), lit on top. */
  block(x: number, y: number, w: number, h: number) {
    const g = this.g;
    g.fillLinearGradient(0, y, 0, y + h, [mix(this.color, P.bright, 0.3), mix(P.space, this.color, 0.3)]);
    g.fillRect(x - w / 2, y, w, h);
    g.lineStyle(1, hex(this.color));
    g.strokeRect(x - w / 2, y, w, h);
  }

  /** A thin line in the ship's color: a barrel, a strut, a ring. */
  line(x1: number, y1: number, x2: number, y2: number, width = 2, alpha = 1) {
    this.g.lineStyle(width, hex(this.color), alpha);
    this.g.lineBetween(x1, y1, x2, y2);
  }

  ellipse(x: number, y: number, rx: number, ry: number, width: number, alpha: number) {
    this.g.lineStyle(width, hex(this.color), alpha);
    this.g.strokeEllipse(x, y, rx * 2, ry * 2);
  }

  private path(pts: Corner[]) {
    const g = this.g;
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    for (const [x, y] of pts.slice(1)) g.lineTo(x, y);
    g.closePath();
  }
}

/** A shape's corners moved `d` toward its middle: for the bevel just inside a plate's edge. */
function inset(pts: Corner[], d: number): Corner[] {
  const cx = pts.reduce((a, [x]) => a + x, 0) / pts.length;
  const cy = pts.reduce((a, [, y]) => a + y, 0) / pts.length;
  return pts.map(([x, y]) => {
    const len = Math.hypot(x - cx, y - cy) || 1;
    const k = Math.max(0, 1 - d / len);
    return [cx + (x - cx) * k, cy + (y - cy) * k];
  });
}

const HULL_ART: Record<HullClassId | 'unknown', HullArt> = {
  /** A narrow dart with swept wings: fast, and built to close. */
  corvette: {
    span: { rx: 76, ry: 32 },
    draw: (p) => {
      p.plate([[-14, -4], [-70, 17], [-74, 26], [-16, 15]], 0.8);
      p.plate(flip([[-14, -4], [-70, 17], [-74, 26], [-16, 15]]), 0.8);
      p.groove(-22, 4, -66, 20);
      p.groove(22, 4, 66, 20);
      p.plate(both([[0, -28], [-13, -6], [-17, 14], [0, 32]]));
      p.groove(0, -18, 0, 26);
      p.window(0, -8, 10, 4);
      p.line(-46, 13, -46, 4, 1.5);
      p.line(46, 13, 46, 4, 1.5);
    },
    halos: [
      { x: -18, y: 20, r: 30 },
      { x: 18, y: 20, r: 30 },
    ],
    cores: [{ x: 0, y: 22, r: 4 }],
    nav: [
      [-73, 24],
      [73, 24],
    ],
    strobe: [0, -27],
  },
  /** A broad hull with an engine nacelle on each side. */
  frigate: {
    span: { rx: 98, ry: 28 },
    draw: (p) => {
      for (const side of [-1, 1]) {
        p.line(side * 46, -2, side * 60, -4, 3);
        p.line(side * 46, 10, side * 58, 12, 3);
        const nacelle: Corner[] = [[-96, -6], [-62, -12], [-56, 16], [-92, 20]];
        p.plate(side < 0 ? nacelle : flip(nacelle), 0.85);
        p.groove(side * 92, 4, side * 59, 2);
      }
      p.plate(both([[0, -22], [-34, -22], [-48, 4], [-34, 26], [0, 26]]));
      p.groove(-34, 9, 34, 9);
      p.groove(-18, -22, -18, 26);
      p.groove(18, -22, 18, 26);
      p.window(0, -11, 28, 5);
      p.port(-26, 17, 3);
      p.port(26, 17, 3);
    },
    halos: [
      { x: -78, y: 4, r: 34 },
      { x: 78, y: 4, r: 34 },
    ],
    cores: [
      { x: -77, y: 4, r: 6 },
      { x: 77, y: 4, r: 6 },
    ],
    nav: [
      [-96, -6],
      [96, -6],
    ],
    strobe: [0, -22],
  },
  /** A heavy block between two missile pods. */
  monitor: {
    span: { rx: 102, ry: 32 },
    draw: (p) => {
      for (const side of [-1, 1]) {
        const pod: Corner[] = [[-62, -22], [-100, -22], [-100, 22], [-62, 22]];
        p.line(side * 54, -8, side * 64, -8, 4);
        p.line(side * 54, 10, side * 64, 10, 4);
        p.plate(side < 0 ? pod : flip(pod), 0.85);
        for (let i = 0; i < 3; i++) p.port(side * 81, -12 + i * 12, 3.5);
      }
      p.plate(both([[0, -30], [-50, -30], [-58, 30], [0, 30]]));
      p.groove(-54, 2, 54, 2);
      p.groove(-25, -30, -27, 30);
      p.groove(25, -30, 27, 30);
      p.window(0, -16, 40, 6);
      p.block(-38, -26, 10, 6);
      p.block(38, -26, 10, 6);
    },
    halos: [
      { x: -42, y: 26, r: 34 },
      { x: 42, y: 26, r: 34 },
    ],
    cores: [],
    nav: [
      [-100, -22],
      [100, -22],
    ],
    strobe: [0, -30],
  },
  /** A compact hull with a grapple claw on each side and a tractor emitter in the middle. */
  interdictor: {
    span: { rx: 102, ry: 32 },
    draw: (p) => {
      const claw: Corner[] = [[-38, -6], [-92, -30], [-100, -20], [-76, -4], [-100, 14], [-92, 22], [-38, 10]];
      for (const side of [-1, 1]) {
        p.plate(side < 0 ? claw : flip(claw), 0.8);
        p.groove(side * 44, 2, side * 78, -4);
      }
      p.plate(both([[0, -22], [-28, -22], [-40, 0], [-28, 24], [0, 24]]));
      p.groove(-34, -10, 34, -10);
      p.groove(-34, 14, 34, 14);
      p.ellipse(0, 1, 11, 11, 2, 1);
      p.ellipse(0, 1, 16, 16, 1, 0.4);
      p.window(0, -16, 14, 3);
    },
    halos: [
      { x: -24, y: 20, r: 30 },
      { x: 24, y: 20, r: 30 },
    ],
    cores: [{ x: 0, y: 1, r: 7 }],
    nav: [
      [-98, -22],
      [98, -22],
    ],
    strobe: [0, -22],
  },
  /** A broad armored slab behind a shield ring, with a turret for each weapon kind. */
  ironclad: {
    span: { rx: 116, ry: 48 },
    draw: (p) => {
      p.ellipse(0, 2, 114, 46, 4, 0.12);
      p.ellipse(0, 2, 114, 46, 1, 0.55);
      p.plate(both([[0, -26], [-72, -26], [-90, 2], [-72, 30], [0, 30]]));
      p.groove(-84, -6, 84, -6);
      p.groove(-84, 12, 84, 12);
      for (const x of [-48, -24, 24, 48]) p.groove(x, -6, x, 30);
      for (const x of [-36, 0, 36]) {
        p.line(x - 3, -20, x - 3, -32, 2);
        p.line(x + 3, -20, x + 3, -32, 2);
        p.block(x, -22, 14, 9);
      }
      p.window(0, 3, 30, 4);
    },
    halos: [
      { x: -60, y: 24, r: 34 },
      { x: 0, y: 28, r: 30 },
      { x: 60, y: 24, r: 34 },
    ],
    cores: [],
    nav: [
      [-90, 2],
      [90, 2],
    ],
    strobe: [0, -32],
  },
  /** A contact the sensors cannot yet shape. */
  unknown: {
    span: { rx: 44, ry: 40 },
    draw: (p) => {
      p.plate([[0, -30], [30, 0], [0, 30], [-30, 0]]);
      p.groove(-30, 0, 30, 0);
    },
    halos: [{ x: 0, y: 0, r: 40 }],
    cores: [],
    nav: [
      [-30, 0],
      [30, 0],
    ],
    strobe: [0, -30],
  },
};

/** How far a shield or a net round a ship of this hull class reaches, at full size. */
export function shipSpan(hull: HullClassId | null): { rx: number; ry: number } {
  const { rx, ry } = HULL_ART[hull ?? 'unknown'].span;
  return { rx: rx + 16, ry: ry + 18 };
}

/** The hull of `hull` alone, in `color`, with no engine glow or running lights; `lit` false darkens its windows too. */
export function drawHull(g: Graphics, hull: HullClassId | null, color: string, lit = true) {
  HULL_ART[hull ?? 'unknown'].draw(new Painter(g, color, lit));
}

/** One ship, drawn in layers so its lights can animate on their own. */
export class ShipArt {
  /** Back to front, to add to a container. */
  readonly parts: Graphics[];
  private readonly halo: Graphics;
  private readonly cores: Graphics;
  private readonly nav: [Graphics, Graphics];
  private readonly strobe: Graphics;

  constructor(scene: Phaser.Scene, hull: HullClassId | null, color: string) {
    const art = HULL_ART[hull ?? 'unknown'];
    const engine = mix(color, P.bright, 0.35);
    const light = (lights: Light[], hot: number) => {
      const g = scene.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
      for (const l of lights) {
        g.fillRadialGradient(l.x, l.y, 0, l.r, [
          { color: hot, alpha: 0.9 },
          { color: engine, alpha: 0.35, offset: 0.35 },
          { color: engine, alpha: 0 },
        ]);
        g.fillCircle(l.x, l.y, l.r);
      }
      return g;
    };
    this.halo = light(art.halos, engine);
    const body = scene.add.graphics();
    drawHull(body, hull, color);
    this.cores = light(art.cores, hex(P.bright));

    const lamp = (at: Corner[], hot: string) => {
      const g = scene.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
      for (const [x, y] of at) {
        g.fillRadialGradient(x, y, 0, 10, [
          { color: hex(color), alpha: 0.7 },
          { color: hex(color), alpha: 0 },
        ]);
        g.fillCircle(x, y, 10);
        g.fillStyle(hex(hot));
        g.fillCircle(x, y, 3);
      }
      return g;
    };
    this.nav = [lamp(art.nav.filter(([x]) => x < 0), P.bright), lamp(art.nav.filter(([x]) => x >= 0), P.bright)];
    this.strobe = lamp([art.strobe], P.bright);
    this.parts = [this.halo, body, this.cores, ...this.nav, this.strobe];
    this.animate(0);
  }

  /** Every frame: the engines swell and dim, the running lights blink side to side, the strobe double-flashes. */
  animate(now: number) {
    const a = UI_TIMING.ambient;
    const swell = 0.5 - 0.5 * Math.cos(((now % a.engineMs) / a.engineMs) * Math.PI * 2);
    const flicker = 0.9 + 0.1 * Math.sin((now / a.engineMs) * Math.PI * 11);
    this.halo.setAlpha((0.55 + 0.3 * swell) * flicker);
    this.cores.setAlpha((0.65 + 0.35 * swell) * flicker);
    const blink = (now % a.blinkMs) / a.blinkMs;
    this.nav[0].setAlpha(blink < 0.5 ? 1 - blink : 0.15);
    this.nav[1].setAlpha(blink >= 0.5 ? 1.5 - blink : 0.15);
    const t = (now % a.strobeMs) / a.strobeFlashMs; // in flashes
    const flash = (at: number) => Math.max(0, 1 - Math.abs(t - at));
    this.strobe.setAlpha(Math.max(flash(1), flash(4)));
  }
}
