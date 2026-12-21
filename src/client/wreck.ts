/**
 * The wreck of your ship, for the destroyed screen: its hull with the engines, lights and windows dead,
 * darkened, broken in two. The halves drift apart and slowly turn, embers glow along the break, and
 * sparks drift out of it; wreckMotion.ts says where everything is at each moment.
 */
import * as Phaser from 'phaser';
import type { HullClassId } from '../data/tuning';
import type { Point } from './geometry';
import { css, hex, mix, P } from './palette';
import { drawHull, shipSpan } from './ships';
import { breakCore, breakLine, ember, halfPose, spark, WRECK, type Side } from './wreckMotion';

type Container = Phaser.GameObjects.Container;
type Graphics = Phaser.GameObjects.Graphics;

/** How the wreck is drawn: sizes in pixels at full size, `heat` how far a color whitens, alphas at full glow. */
const LOOK = {
  ash: 0.45, // how far the hull darkens toward the page
  emberReach: 8, // how far an ember's glow reaches
  emberHalo: 0.5, // its glow's alpha at the middle
  emberDot: 1.3, // its hot middle's radius
  emberHeat: 0.4,
  emberAlpha: 0.9,
  sparkDot: 1.4, // a spark's radius as it leaves the break
  sparkShrink: 0.5, // the share of that it shrinks to as it fades
  sparkHeat: 0.6,
  sparkAlpha: 0.9,
};

interface Half {
  side: Side;
  box: Container;
  embers: Graphics;
}

export class Wreck {
  private readonly halves: Half[];
  private readonly sparks: Graphics;
  private readonly core: Point[];

  /** The wreck of a `hull` ship in `color`, centered on `at`, at `scale` times full size, into `layer`. */
  constructor(
    scene: Phaser.Scene,
    layer: Container,
    hull: HullClassId,
    color: string,
    private readonly at: Point,
    private readonly scale: number,
  ) {
    const span = shipSpan(hull);
    this.core = breakCore(span, scale);
    const ash = css(mix(color, P.page, LOOK.ash));
    this.halves = ([-1, 1] as const).map((side) => {
      const key = `wreck:${hull}:${ash}:${scale}:${side}`;
      if (!scene.textures.exists(key)) bakeHalf(scene, key, hull, ash, span, scale, side);
      const embers = scene.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
      const box = scene.add.container(at.x, at.y, [scene.add.image(0, 0, key), embers]);
      layer.add(box);
      return { side, box, embers };
    });
    this.sparks = scene.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
    layer.add(this.sparks);
    this.animate(0);
  }

  /** Every frame, `t` ms after the screen opened: the halves part and sway, the embers flicker, the sparks fly. */
  animate(t: number) {
    for (const half of this.halves) {
      const pose = halfPose(half.side, t, this.scale);
      half.box.setPosition(this.at.x + pose.x, this.at.y + pose.y).setAngle(pose.angle);
      this.drawEmbers(half, t);
    }
    this.drawSparks(t);
  }

  private drawEmbers(half: Half, t: number) {
    const g = half.embers.clear();
    const warm = hex(P.you);
    const hot = mix(P.you, P.bright, LOOK.emberHeat);
    const reach = LOOK.emberReach * this.scale;
    for (let i = 0; i < WRECK.embers; i++) {
      const { at, glow } = ember(this.core, half.side, i, t);
      g.fillRadialGradient(at.x, at.y, 0, reach, [
        { color: warm, alpha: LOOK.emberHalo * glow },
        { color: warm, alpha: 0 },
      ]);
      g.fillCircle(at.x, at.y, reach);
      g.fillStyle(hot, LOOK.emberAlpha * glow).fillCircle(at.x, at.y, LOOK.emberDot * this.scale);
    }
  }

  private drawSparks(t: number) {
    const g = this.sparks.clear();
    const color = mix(P.you, P.bright, LOOK.sparkHeat);
    for (let i = 0; i < WRECK.sparks; i++) {
      const { at, left } = spark(this.core, i, t, this.scale);
      const r = LOOK.sparkDot * this.scale * (LOOK.sparkShrink + (1 - LOOK.sparkShrink) * left);
      g.fillStyle(color, LOOK.sparkAlpha * left).fillCircle(this.at.x + at.x, this.at.y + at.y, r);
    }
  }
}

/** One half of the wreck as a texture: the whole hull, unlit, with the other half erased beyond the break. */
function bakeHalf(scene: Phaser.Scene, key: string, hull: HullClassId, color: string, span: { rx: number; ry: number }, scale: number, side: Side) {
  const w = Math.ceil(2 * span.rx * scale);
  const h = Math.ceil(2 * span.ry * scale);
  const body = scene.make.graphics({}, false);
  drawHull(body, hull, color, false);
  body.setScale(scale);
  const line = breakLine(span, scale);
  const far = -side * w;
  const outline = [...line, { x: far, y: line[line.length - 1].y }, { x: far, y: line[0].y }];
  const cut = scene.make.graphics({}, false);
  cut.fillStyle(0xffffff).fillPoints(outline.map((p) => new Phaser.Math.Vector2(p.x, p.y)), true);
  scene.textures.addDynamicTexture(key, w, h)?.draw(body, w / 2, h / 2).erase(cut, w / 2, h / 2).render();
  body.destroy();
  cut.destroy();
}
