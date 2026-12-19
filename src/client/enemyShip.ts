/**
 * The enemy ship on the fight's viewport: drawn at its band, sliding when the range changes,
 * bobbing at rest, jinking aside from a dodge, and leaving or breaking up at the end.
 */
import type * as Phaser from 'phaser';
import { UI_TIMING, type HullClassId, type RangeIndex } from '../data/tuning';
import type { PlayerView } from '../rules/types';
import { CX, HORIZON, SHIP_AT } from './fightLayout';
import type { Anchor, Spot } from './fx';
import type { Point } from './geometry';
import { bob } from './motion';
import { P } from './palette';
import { ShipArt, shipSpan } from './ships';

export class EnemyShip {
  /** Placed at its band and moved by tweens. */
  private readonly root: Phaser.GameObjects.Container;
  /** Inside `root`: the ship's art, bobbing and jinking on its own. */
  private readonly body: Phaser.GameObjects.Container;
  private art: ShipArt | null = null;
  private hull: HullClassId | null = null;
  /** The hull class and color it was drawn with: redrawn when either changes. */
  private look = '';
  private range: RangeIndex | null = null;
  /** It left or blew apart: it stays where that put it. */
  private gone = false;
  /** Its sideways jink from a dodge, at full size. */
  private readonly jinkOffset = { x: 0 };

  constructor(private readonly scene: Phaser.Scene) {
    this.root = scene.add.container(CX, SHIP_AT[0].y).setDepth(1);
    this.body = scene.add.container(0, 0);
    this.root.add(this.body);
  }

  /** Its middle on the viewport now. */
  get at(): Point {
    return { x: this.root.x, y: this.root.y };
  }

  /** How far a shield or a net round it reaches, at full size: it fits the hull. */
  get span() {
    return shipSpan(this.hull);
  }

  /** A new encounter: no ship drawn yet, back at Long. */
  reset() {
    this.scene.tweens.killTweensOf(this.root);
    this.body.removeAll(true);
    this.art = null;
    this.hull = null;
    this.root.setPosition(CX, SHIP_AT[0].y).setScale(SHIP_AT[0].scale).setAlpha(1).setVisible(true);
    this.look = '';
    this.range = null;
    this.gone = false;
    this.scene.tweens.killTweensOf(this.jinkOffset);
    this.jinkOffset.x = 0;
  }

  /** Draw it again at its next place: the palette changed. */
  repaint() {
    this.look = '';
  }

  /** Put it at its band, sliding there if the range just changed. */
  place(v: PlayerView) {
    if (this.gone) return;
    const hull = v.enemy.hullClass;
    const look = `${hull}:${P.enemy}`;
    if (look !== this.look) {
      this.body.removeAll(true);
      this.art = new ShipArt(this.scene, hull, P.enemy);
      this.body.add(this.art.parts);
      this.hull = hull;
      this.look = look;
    }
    const at = SHIP_AT[v.range];
    if (this.range === null) this.root.setPosition(CX, at.y).setScale(at.scale);
    else if (this.range !== v.range) {
      this.scene.tweens.add({ targets: this.root, y: at.y, scale: at.scale, duration: UI_TIMING.moveMs, ease: 'Sine.easeInOut' });
    }
    this.range = v.range;
  }

  /** Every frame: its bob at rest, its jink, and its lights. */
  update(now: number) {
    this.body.x = this.jinkOffset.x;
    const rest = bob(now);
    this.body.y = rest.y;
    this.body.angle = rest.angle;
    this.art?.animate(now);
  }

  /**
   * A spot on it, (dx, dy) from its middle at full size. It follows the ship as it slides
   * between bands and bobs, and its size is the ship's.
   */
  anchor(dx = 0, dy = 0): Anchor {
    return () => {
      const s = this.root.scale;
      return { x: this.root.x + (this.body.x + dx) * s, y: this.root.y + (this.body.y + dy) * s, s };
    };
  }

  /** A hit on its hull: it flickers. */
  flicker() {
    this.scene.tweens.add({ targets: this.root, alpha: 0.25, duration: UI_TIMING.flashMs / 4, yoyo: true, repeat: 1 });
  }

  /** It dodges: a jink to `side` (−1 or 1) and back. */
  jink(side: number) {
    const f = UI_TIMING.fx;
    this.scene.tweens.killTweensOf(this.jinkOffset);
    this.scene.tweens.add({ targets: this.jinkOffset, x: side * 34, duration: f.jinkMs, ease: 'Sine.easeOut', yoyo: true, hold: f.jinkMs / 2 });
  }

  /** It jumps out: it shrinks away to the horizon. */
  leave() {
    this.gone = true;
    this.scene.tweens.killTweensOf(this.root);
    this.root.setAlpha(1);
    this.scene.tweens.add({ targets: this.root, y: HORIZON, scale: 0.05, alpha: 0, duration: UI_TIMING.moveMs * 2, ease: 'Sine.easeIn' });
  }

  /** It blows apart, swelling as it fades. Returns where it was. */
  breakUp(): Spot {
    this.gone = true;
    this.scene.tweens.killTweensOf(this.root);
    const at = this.anchor()();
    this.scene.tweens.add({ targets: this.root, scale: at.s * 1.3, alpha: 0, duration: UI_TIMING.flashMs * 0.6 });
    return at;
  }
}
