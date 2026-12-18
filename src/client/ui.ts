/**
 * The kit the screens around the fights share (title, ship, loot, jump, destroyed and the how-to-play
 * overlay): a scene that draws itself from a plain data object and redraws on every change, a
 * starfield behind it, labels, buttons and frames in the palette's colors, and keyboard focus
 * that reaches everything a click does (SPEC, Controls). EncounterScene keeps its own copies of
 * these for now.
 *
 * A screen never decides where the run goes next: its data carries callbacks that return the
 * next screen (`Next`), and the screen only goes there.
 */
import * as Phaser from 'phaser';
import { TEXT } from '../data/text';
import { UI_TIMING, type HullClassId } from '../data/tuning';
import { mulberry32, pick } from '../rules/rng';
import { fill } from '../rules/words';
import { FONT } from './icons';
import { cyclePalette, hex, mix, P } from './palette';
import type { Track } from './music';
import { sfx } from './sfx';
import { ShipArt } from './ships';

export const SCREEN = { w: 1280, h: 720 };

/** The scenes, by key. */
export type SceneKey = 'boot' | 'title' | 'ship' | 'encounter' | 'help' | 'loot' | 'jump' | 'destroyed';

/** Where a choice leads: the scene to open, and the data it opens with. */
export interface Next {
  key: SceneKey;
  data?: object;
}

/** 'main': the screen's main action, drawn in your color so the eye finds it. */
export type ButtonState = 'idle' | 'on' | 'off' | 'main';

type Container = Phaser.GameObjects.Container;

// ── Drawing, into any container ──────────────────────────────────────

export function addText(scene: Phaser.Scene, into: Container, x: number, y: number, s: string, size = 15, color = P.text, wrap?: number) {
  const t = scene.add.text(x, y, s, {
    fontFamily: FONT,
    fontSize: `${size}px`,
    color,
    ...(wrap ? { wordWrap: { width: wrap } } : {}),
  });
  into.add(t);
  return t;
}

export function addRect(scene: Phaser.Scene, into: Container, x: number, y: number, w: number, h: number, fill: number, edge?: number, lineWidth = 1, alpha = 1) {
  const r = scene.add.rectangle(x, y, w, h, fill, alpha).setOrigin(0, 0);
  if (edge !== undefined) r.setStrokeStyle(lineWidth, edge);
  into.add(r);
  return r;
}

export function addGraphics(scene: Phaser.Scene, into: Container) {
  const g = scene.add.graphics();
  into.add(g);
  return g;
}

/** Energy cost as pips in `color`, `r` in radius, from (x, y) rightward. Returns the width. */
export function costPips(g: Phaser.GameObjects.Graphics, x: number, y: number, n: number, r: number, color: string): number {
  g.fillStyle(hex(color));
  for (let i = 0; i < n; i++) g.fillCircle(x + r + i * (2 * r + 5), y + r, r);
  return n * (2 * r + 5) - 5;
}

/**
 * Where `n` boxes go in `area`: in rows of at most six, each box at most `max` in size and `gap`
 * apart, centered across the area from its top. Rows fill left to right, top to bottom.
 * `bottom`: where the last row ends.
 */
export function grid(n: number, area: { x: number; y: number; w: number; h: number }, max: { w: number; h: number }, gap: number) {
  const perRow = Math.max(1, Math.ceil(n / Math.ceil(n / 6)));
  const rows = Math.max(1, Math.ceil(n / perRow));
  const w = Math.min(max.w, (area.w - gap * (perRow - 1)) / perRow);
  const h = Math.min(max.h, (area.h - gap * (rows - 1)) / rows);
  const left = area.x + (area.w - (perRow * w + gap * (perRow - 1))) / 2;
  return {
    w,
    h,
    bottom: area.y + rows * h + gap * (rows - 1),
    at: (i: number) => ({ x: left + (i % perRow) * (w + gap), y: area.y + Math.floor(i / perRow) * (h + gap) }),
  };
}

// ── The starfield ────────────────────────────────────────────────────

interface Star {
  x: number;
  y: number;
  r: number;
  alpha: number;
  color: number;
  depth: number;
}

/**
 * Stars drifting slowly across the whole screen, as out of the cockpit (EncounterScene), at
 * UI_TIMING.ambient.starDrift. A fixed seed, so every screen shows the same sky.
 */
export class Starfield {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly back: Phaser.GameObjects.Graphics;
  private stars: Star[] = [];

  constructor(scene: Phaser.Scene) {
    this.back = scene.add.graphics().setDepth(-2);
    this.g = scene.add.graphics().setDepth(-1);
    this.repaint();
  }

  /** Lay the sky out again in the palette's colors. */
  repaint() {
    this.back.clear();
    this.back.fillStyle(hex(P.space));
    this.back.fillRect(0, 0, SCREEN.w, SCREEN.h);
    const rng = mulberry32(1977);
    this.stars = !P.stars.length
      ? []
      : Array.from({ length: 220 }, () => {
          const bright = rng() < 0.07;
          return {
            x: rng() * SCREEN.w,
            y: rng() * SCREEN.h,
            r: bright ? 1.2 + rng() * 0.8 : 0.5 + rng() * 0.6,
            alpha: bright ? 0.6 + rng() * 0.3 : 0.12 + rng() * 0.35,
            color: hex(pick(P.stars, rng)),
            depth: bright ? 1 : 0.25 + rng() * 0.45,
          };
        });
  }

  draw(now: number) {
    const g = this.g;
    g.clear();
    const drift = (now / 1000) * UI_TIMING.ambient.starDrift;
    for (const s of this.stars) {
      const x = (((s.x - drift * s.depth) % SCREEN.w) + SCREEN.w) % SCREEN.w;
      g.fillStyle(s.color, s.alpha);
      g.fillCircle(x, s.y, s.r);
    }
  }
}

// ── The screen ───────────────────────────────────────────────────────

interface Focusable {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  act: () => void;
}

/** How far a ship on a screen bobs and rolls at full size, in pixels and degrees, as the enemy does in a fight. */
const BOB = { px: 4, rollDeg: 1.2 };

/** 0 → 1 → 0 once every `ms`, smoothly. */
const wave = (now: number, ms: number, phase = 0) => 0.5 - 0.5 * Math.cos(((now / ms + phase) % 1) * Math.PI * 2);

/** The scenes that open over a screen, which takes no keys while one is open: the how-to-play panel and the credits. */
const OVERLAYS = ['help', 'credits'] as const;

const NAV_KEYS = [' ', 'Tab', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
const ARROWS: Record<string, [number, number]> = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };

/**
 * A screen: it draws itself from `props` (the data it was opened with) and redraws everything
 * on each change. Keys and clicks both land on the same actions: Tab and the arrows move the
 * focus, Enter acts on it, M mutes, H opens the how-to-play overlay, and under `npm run dev`
 * P switches the palette. A new screen ignores input for UI_TIMING.screens.inputDelayMs.
 */
export abstract class Screen<D extends object = object> extends Phaser.Scene {
  protected props!: D;
  protected layer!: Container;
  protected focusId: string | null = null;
  private focusables: Focusable[] = [];
  private keyboardNav = false;
  private openedAt = 0;
  private stars: Starfield | null = null;
  private ships: { body: Container; art: ShipArt; y: number; scale: number }[] = [];
  /** The how-to-play overlay floats over a screen; it draws no sky of its own. */
  protected readonly overlay: boolean = false;
  /** Whether H opens the how-to-play overlay here. */
  protected readonly helpKey: boolean = true;
  /** The music this screen plays (music.ts): the theme, or the battle song's bridge between fights. */
  protected readonly music: Track = 'theme';

  init(data: D) {
    this.props = data;
    this.focusId = null;
    this.keyboardNav = false;
    this.focusables = [];
    this.reset();
  }

  /** Clear what the screen keeps between redraws (a selection, a step): it is opened afresh. */
  protected reset() {}

  /** Draw the whole screen into `layer`. */
  protected abstract draw(): void;

  /** A key the kit leaves to the screen, lowercased. */
  protected onKey(_key: string, _ev: KeyboardEvent) {}

  create() {
    // The game loop's clock: a scene's own clock still holds the time it last ran until its first update.
    this.openedAt = this.game.loop.time;
    this.stars = this.overlay ? null : new Starfield(this);
    this.layer = this.add.container(0, 0);
    const onKey = (ev: KeyboardEvent) => this.handleKey(ev);
    const unlock = () => sfx.unlock();
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', unlock);
    this.events.once('shutdown', () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', unlock);
    });
    if (!this.overlay) {
      sfx.playMusic(this.music);
      const page = hex(P.page);
      this.cameras.main.fadeIn(UI_TIMING.screens.fadeMs, (page >> 16) & 255, (page >> 8) & 255, page & 255);
    }
    this.render();
  }

  update() {
    const now = this.time.now;
    this.stars?.draw(now);
    const a = UI_TIMING.ambient;
    for (const s of this.ships) {
      s.body.y = s.y + (wave(now, a.bobMs) - 0.5) * 2 * BOB.px * s.scale;
      s.body.angle = (wave(now, a.bobMs * 1.618, 0.3) - 0.5) * 2 * BOB.rollDeg;
      s.art.animate(now);
    }
  }

  render() {
    this.layer.removeAll(true);
    this.focusables = [];
    this.ships = [];
    this.draw();
    this.drawFocus();
  }

  /** Go where a choice leads. */
  protected go(next: Next) {
    this.scene.start(next.key, next.data);
  }

  /** Past the input delay: a key or click now is meant for this screen. */
  protected ready() {
    return this.game.loop.time - this.openedAt >= UI_TIMING.screens.inputDelayMs;
  }

  /** An overlay (the how-to-play panel, the credits) is open over this screen: it takes the keys. */
  private covered() {
    return OVERLAYS.some((key) => key !== this.scene.key && this.scene.isActive(key));
  }

  /** Open an overlay over this screen. This screen redraws when it closes: the sound may have been muted meanwhile. */
  protected openOverlay(key: (typeof OVERLAYS)[number]) {
    this.scene.launch(key);
    this.scene.bringToTop(key);
    this.scene.get(key).events.once('shutdown', () => this.render());
  }

  private handleKey(ev: KeyboardEvent) {
    // Keys typed into a page control (the dev panel's number boxes, say) are not game input.
    if (ev.target instanceof HTMLElement && ev.target.closest('input, textarea, select, button')) return;
    if (this.covered()) return;
    sfx.unlock();
    if (NAV_KEYS.includes(ev.key)) ev.preventDefault();
    if (ev.repeat) return;
    const key = ev.key.toLowerCase();
    if (key === 'm') {
      sfx.toggleMute();
      return this.render();
    }
    if (key === 'p' && import.meta.env.DEV && !this.overlay) {
      cyclePalette();
      this.stars?.repaint();
      return this.render();
    }
    if (!this.ready()) return;
    if (key === 'h' && this.helpKey) return this.openOverlay('help');
    if (key === 'tab') return this.moveFocus(ev.shiftKey ? -1 : 1);
    if (ARROWS[key]) return this.moveFocusToward(...ARROWS[key]);
    if (key === 'enter') {
      const f = this.focusables.find((x) => x.id === this.focusId);
      if (f) return f.act();
    }
    this.onKey(key, ev);
  }

  /** Focus moved to `id` by key: a picker selects the card under it. */
  protected onFocus(_id: string) {}

  /** Put the keyboard focus on `id`. */
  protected focus(id: string) {
    this.keyboardNav = true;
    this.focusId = id;
    this.onFocus(id);
    this.render();
  }

  private moveFocus(d: number) {
    const n = this.focusables.length;
    if (n === 0) return;
    const i = this.focusables.findIndex((f) => f.id === this.focusId);
    this.focus(this.focusables[i < 0 ? 0 : (i + d + n) % n].id);
  }

  /**
   * The nearest focusable in a direction, judged from the middles: straight ahead counts more than
   * off to the side. The first arrow press only shows where the focus is.
   */
  private moveFocusToward(dx: number, dy: number) {
    const cur = this.focusables.find((f) => f.id === this.focusId);
    if (!cur) return this.moveFocus(1);
    if (!this.keyboardNav) return this.focus(cur.id);
    const mid = (f: Focusable) => ({ x: f.x + f.w / 2, y: f.y + f.h / 2 });
    const from = mid(cur);
    let best: Focusable | null = null;
    let bestScore = Infinity;
    for (const f of this.focusables) {
      if (f === cur) continue;
      const to = mid(f);
      const ahead = (to.x - from.x) * dx + (to.y - from.y) * dy;
      if (ahead <= 4) continue;
      const aside = Math.abs((to.x - from.x) * dy) + Math.abs((to.y - from.y) * dx);
      const score = ahead + aside * 2;
      if (score < bestScore) {
        bestScore = score;
        best = f;
      }
    }
    if (best) this.focus(best.id);
  }

  private drawFocus() {
    if (!this.keyboardNav) return;
    const f = this.focusables.find((x) => x.id === this.focusId);
    if (!f) return;
    const g = this.graphics();
    g.lineStyle(3, hex(P.bright));
    g.strokeRect(f.x - 5, f.y - 5, f.w + 10, f.h + 10);
  }

  // ── Helpers, drawing into the layer ────────────────────────────────

  protected graphics() {
    return addGraphics(this, this.layer);
  }

  protected rect(x: number, y: number, w: number, h: number, fill: number, edge?: number, lineWidth = 1, alpha = 1) {
    return addRect(this, this.layer, x, y, w, h, fill, edge, lineWidth, alpha);
  }

  protected label(x: number, y: number, s: string, size = 15, color = P.text, wrap?: number) {
    return addText(this, this.layer, x, y, s, size, color, wrap);
  }

  /**
   * Make a shape clickable and reachable by Tab and the arrow keys: Enter on it does `act`, and so
   * does a click, unless `click` says otherwise.
   */
  protected clickable(obj: Phaser.GameObjects.Rectangle, id: string, act: () => void, click: () => void = act) {
    this.focusables.push({ id, x: obj.x, y: obj.y, w: obj.width, h: obj.height, act });
    obj.setInteractive({ useHandCursor: true });
    obj.on('pointerdown', () => {
      if (!this.ready() || this.covered()) return;
      this.focusId = id;
      this.keyboardNav = false;
      queueMicrotask(click); // after Phaser finishes the input event, since it redraws
    });
  }

  /** A button. `sub`: a second, smaller line under its label. */
  protected button(id: string, x: number, y: number, w: number, h: number, text: string, state: ButtonState, act: () => void, size = 16, sub?: string) {
    const look = {
      idle: { fill: hex(P.button), edge: hex(P.buttonEdge), line: 1, text: P.bright },
      on: { fill: hex(P.you), edge: hex(P.you), line: 1, text: P.ink },
      off: { fill: hex(P.buttonOff), edge: hex(P.edge), line: 1, text: P.off },
      main: { fill: mix(P.button, P.you, 0.25), edge: hex(P.you), line: 2, text: P.bright },
    }[state];
    const r = this.rect(x, y, w, h, look.fill, look.edge, look.line);
    const t = this.label(0, 0, text, size, look.text);
    if (sub) {
      const s = this.label(0, 0, sub, 12, look.text);
      const top = y + (h - t.height - s.height) / 2;
      t.setPosition(x + (w - t.width) / 2, top);
      s.setPosition(x + (w - s.width) / 2, top + t.height).setAlpha(0.8);
    } else t.setPosition(x + (w - t.width) / 2, y + (h - t.height) / 2);
    if (state !== 'off') this.clickable(r, id, act);
    return r;
  }

  /** A ship of `hull` in `color` (null: the unknown contact), centered on (x, y), bobbing with its lights on. */
  protected ship(hull: HullClassId | null, color: string, x: number, y: number, scale: number) {
    const body = this.add.container(x, y).setScale(scale);
    const art = new ShipArt(this, hull, color);
    body.add(art.parts);
    this.layer.add(body);
    this.ships.push({ body, art, y, scale });
  }

  /** A hull bar: `value` of `max` in `color`. */
  protected bar(x: number, y: number, w: number, h: number, value: number, max: number, color: string) {
    this.rect(x, y, w, h, hex(P.barBack), hex(P.edge));
    if (value > 0) this.rect(x, y, (Math.min(value, max) / Math.max(1, max)) * w, h, hex(color));
  }

  /** The line along the bottom: the screen's own keys, then the keys every screen shares. */
  protected footer(keys: string) {
    const shared = [this.helpKey ? TEXT.keys.help : '', fill(TEXT.keys.sound, { sound: sfx.muted ? TEXT.keys.off : TEXT.keys.on })];
    this.label(40, SCREEN.h - 30, [keys, ...shared].filter(Boolean).join('   '), 12, P.dim);
  }
}
