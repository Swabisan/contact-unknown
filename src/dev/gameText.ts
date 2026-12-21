/**
 * The words the running game draws at a spot on the page: every text object under it, topmost first,
 * read from the active scenes' display lists as they are drawn (scenes in order, each by depth,
 * a container's children in its own order).
 */
import type * as Phaser from 'phaser';

/** How far outside a text's bounds a click still counts as on it, in game pixels. */
const REACH = 3;

/** The parts of a game object this reads: containers hold others, texts hold words. */
type Drawn = Phaser.GameObjects.GameObject & {
  visible?: boolean;
  alpha?: number;
  depth?: number;
  list?: Drawn[];
  text?: string;
  getBounds?: () => Phaser.Geom.Rectangle;
};

const shown = (o: Drawn) => o.visible !== false && o.alpha !== 0;

/** The words of each text object under the page's point (clientX, clientY), topmost first. */
export function textsAt(game: Phaser.Game, clientX: number, clientY: number): string[] {
  const box = game.canvas.getBoundingClientRect();
  const x = ((clientX - box.left) * game.scale.width) / box.width;
  const y = ((clientY - box.top) * game.scale.height) / box.height;
  const found: string[] = [];
  /** Visits `objects` in the order they are drawn, recording each text under `at`. */
  const visit = (objects: Drawn[], at: Phaser.Math.Vector2) => {
    for (const o of objects) {
      if (!shown(o)) continue;
      if (o.type === 'Container') visit(o.list ?? [], at);
      else if (o.type === 'Text' && o.text?.trim() && o.getBounds) {
        const b = o.getBounds();
        if (at.x >= b.x - REACH && at.x <= b.right + REACH && at.y >= b.y - REACH && at.y <= b.bottom + REACH) found.push(o.text);
      }
    }
  };
  for (const scene of game.scene.getScenes(true)) {
    const byDepth = [...(scene.children.list as Drawn[])].sort((a, b) => (a.depth ?? 0) - (b.depth ?? 0));
    visit(byDepth, scene.cameras.main.getWorldPoint(x, y));
  }
  return found.reverse();
}
