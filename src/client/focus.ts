/**
 * Keyboard focus over what a screen can act on (SPEC, Controls): everything a click reaches, Tab
 * and the arrows reach too, and Enter acts on. A screen fills the list as it draws and clears it
 * before each redraw; the focus stays on its id from one redraw to the next. The screens around
 * the fights (ui.ts) and the fight (EncounterScene) each keep one, and an arrow moves the same on all.
 */
import type * as Phaser from 'phaser';
import type { Rect } from './geometry';
import { hex, P } from './palette';

export interface Focusable extends Rect {
  id: string;
  act: () => void;
}

const middle = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/**
 * Whether `f` lies wholly past `cur`'s edge in the direction (dx, dy), so that an arrow that way may
 * reach it. Where nothing lies that way, the arrow does nothing rather than jump aside. One rule for
 * every screen: the fight's cards, lines and buttons sit close together, and it keeps an arrow there
 * from landing on a neighbor that overlaps the focused one.
 */
const pastEdge = (f: Rect, cur: Rect, dx: number, dy: number) =>
  dx > 0 ? f.x >= cur.x + cur.w - 1 : dx < 0 ? f.x + f.w <= cur.x + 1 : dy > 0 ? f.y >= cur.y + cur.h - 1 : f.y + f.h <= cur.y + 1;

export class FocusList {
  /** What the keys reach this render, in Tab order. */
  items: Focusable[] = [];
  /** The focused item's id. */
  id: string | null = null;
  /** The focus moved by key last, so its ring shows. A click hides it. */
  byKey = false;

  /** A screen opened afresh: nothing listed, nothing focused. */
  reset() {
    this.items = [];
    this.id = null;
    this.byKey = false;
  }

  /** Before a redraw: the list fills again as the screen draws. */
  clear() {
    this.items = [];
  }

  add(f: Focusable) {
    this.items.push(f);
  }

  /** The focused item, if it is on screen this render. */
  get current(): Focusable | undefined {
    return this.items.find((f) => f.id === this.id);
  }

  /**
   * Make a shape clickable and reachable by Tab and the arrows: Enter on it does `act`, and so does
   * a click, unless `click` says otherwise. A click does nothing while `enabled` says no.
   */
  clickable(obj: Phaser.GameObjects.Rectangle, id: string, act: () => void, click: () => void = act, enabled: () => boolean = () => true) {
    this.add({ id, x: obj.x, y: obj.y, w: obj.width, h: obj.height, act });
    obj.setInteractive({ useHandCursor: true });
    obj.on('pointerdown', () => {
      if (!enabled()) return;
      this.id = id;
      this.byKey = false;
      queueMicrotask(click); // after Phaser finishes the input event, since it redraws
    });
  }

  /** Tab: the item `d` steps on from the focused one, round past the ends; the first if none is focused, null if none is listed. */
  step(d: number): Focusable | null {
    const n = this.items.length;
    if (n === 0) return null;
    const i = this.items.findIndex((f) => f.id === this.id);
    return this.items[i < 0 ? 0 : (i + d + n) % n];
  }

  /**
   * An arrow: the nearest item wholly past the focused one's edge in the direction (dx, dy), judged
   * from the middles, a step off the arrow's line counting double one along it. Null if none is there.
   */
  nearest(dx: number, dy: number): Focusable | null {
    const cur = this.current;
    if (!cur) return null;
    const from = middle(cur);
    let best: Focusable | null = null;
    let bestScore = Infinity;
    for (const f of this.items) {
      if (f === cur || !pastEdge(f, cur, dx, dy)) continue;
      const to = middle(f);
      const ahead = (to.x - from.x) * dx + (to.y - from.y) * dy;
      const aside = Math.abs((to.x - from.x) * dy) + Math.abs((to.y - from.y) * dx);
      const score = ahead + 2 * aside;
      if (score < bestScore) [best, bestScore] = [f, score];
    }
    return best;
  }
}

/** The ring round what has the focus. `tight` round a line of text, so it stays clear of its neighbors. */
export function drawFocusRing(g: Phaser.GameObjects.Graphics, r: Rect, tight = false) {
  const pad = tight ? 2 : 5;
  g.lineStyle(tight ? 2 : 3, hex(P.bright));
  g.strokeRect(r.x - pad, r.y - pad, r.w + pad * 2, r.h + pad * 2);
}
