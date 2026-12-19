/**
 * The screens' kit. The screens around the fights (title, ship, loot, jump, destroyed and the
 * how-to-play overlay) extend `Screen`: a scene that draws itself from a plain data object and
 * redraws on every change, with a starfield behind it (starfield.ts) and keyboard focus that
 * reaches everything a click does (focus.ts; SPEC, Controls). Its drawing helpers (text, frames,
 * buttons, hull bars and energy pips in the palette's colors) draw into any container, so the fight
 * (EncounterScene), which keeps its cards and ships between renders and is no `Screen`, uses them too.
 *
 * A screen never decides where the run goes next: its data carries callbacks that return the
 * next screen (`Next`), and the screen only goes there.
 */
import * as Phaser from 'phaser';
import { TEXT } from '../data/text';
import { UI_TIMING, type HullClassId } from '../data/tuning';
import { pick } from '../rules/rng';
import { fill } from '../rules/words';
import { drawFocusRing, FocusList } from './focus';
import { FONT } from './icons';
import { cyclePalette, hex, mix, P } from './palette';
import { bob } from './motion';
import type { Track } from './music';
import { sfx } from './sfx';
import { ShipArt } from './ships';
import { Starfield, type Sky } from './starfield';

export const SCREEN = { w: 1280, h: 720 };

/** The scenes, by key. */
export type SceneKey = 'boot' | 'title' | 'ship' | 'hyperspace' | 'encounter' | 'help' | 'loot' | 'jump' | 'destroyed';

/** Where a choice leads: the scene to open, and the data it opens with. */
export interface Next {
  key: SceneKey;
  data?: object;
}

/** 'main': the screen's main action, drawn in your color so the eye finds it. */
export type ButtonState = 'idle' | 'on' | 'off' | 'main';

type Container = Phaser.GameObjects.Container;

// ── Drawing, into any container ──────────────────────────────────────

/** Text at (x, y): wrapped at `wrap`, and on a padded background of `bg` if given. */
export function addText(scene: Phaser.Scene, into: Container, x: number, y: number, s: string, size = 15, color = P.text, wrap?: number, bg?: string) {
  const t = scene.add.text(x, y, s, {
    fontFamily: FONT,
    fontSize: `${size}px`,
    color,
    ...(wrap ? { wordWrap: { width: wrap } } : {}),
    ...(bg ? { backgroundColor: bg, padding: { x: 4, y: 2 } } : {}),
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

/** How an energy pip shows: 'spend' is energy the commit being drafted will use. */
export type PipState = 'full' | 'spend' | 'empty';

/** Energy pips in `color`, `r` in radius, from (x, y) rightward: full, dimmed where the draft spends them, or an empty ring. */
export function energyPips(g: Phaser.GameObjects.Graphics, x: number, y: number, states: PipState[], r: number, color: string) {
  states.forEach((s, i) => {
    const cx = x + r + i * (2 * r + 5);
    const cy = y + r;
    if (s === 'full') {
      g.fillStyle(hex(color));
      g.fillCircle(cx, cy, r);
    } else if (s === 'spend') {
      g.fillStyle(mix(P.panel, color, 0.35));
      g.fillCircle(cx, cy, r);
    } else {
      g.lineStyle(1.5, hex(P.off));
      g.strokeCircle(cx, cy, r - 1);
    }
  });
}

/** A button's face: its box in its state's colors and its label centered, with `sub` in a smaller line under it. Returns the box. */
export function drawButton(scene: Phaser.Scene, into: Container, x: number, y: number, w: number, h: number, text: string, state: ButtonState, size: number, sub?: string) {
  const look = {
    idle: { fill: hex(P.button), edge: hex(P.buttonEdge), line: 1, text: P.bright },
    on: { fill: hex(P.you), edge: hex(P.you), line: 1, text: P.ink },
    off: { fill: hex(P.buttonOff), edge: hex(P.edge), line: 1, text: P.off },
    main: { fill: mix(P.button, P.you, 0.25), edge: hex(P.you), line: 2, text: P.bright },
  }[state];
  const r = addRect(scene, into, x, y, w, h, look.fill, look.edge, look.line);
  const t = addText(scene, into, 0, 0, text, size, look.text);
  if (sub) {
    const s = addText(scene, into, 0, 0, sub, 12, look.text);
    const top = y + (h - t.height - s.height) / 2;
    t.setPosition(x + (w - t.width) / 2, top);
    s.setPosition(x + (w - s.width) / 2, top + t.height).setAlpha(0.8);
  } else t.setPosition(x + (w - t.width) / 2, y + (h - t.height) / 2);
  return r;
}

/** A hull bar: `value` of `max` in `color`. */
export function addBar(scene: Phaser.Scene, into: Container, x: number, y: number, w: number, h: number, value: number, max: number, color: string) {
  addRect(scene, into, x, y, w, h, hex(P.barBack), hex(P.edge));
  if (value > 0) addRect(scene, into, x, y, (Math.min(value, max) / Math.max(1, max)) * w, h, hex(color));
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

/** The sky behind every screen: 220 stars over the whole screen, 7% of them large and bright, from the fight's seed. */
const SCREEN_SKY: Sky = {
  area: { x: 0, y: 0, w: SCREEN.w, h: SCREEN.h },
  inset: 0,
  depth: { space: -2, stars: -1 },
  count: 220,
  seed: 1977,
  star: (rng) => {
    const bright = rng() < 0.07;
    return {
      x: rng() * SCREEN.w,
      y: rng() * SCREEN.h,
      r: bright ? 1.2 + rng() * 0.8 : 0.5 + rng() * 0.6,
      alpha: bright ? 0.6 + rng() * 0.3 : 0.12 + rng() * 0.35,
      color: hex(pick(P.stars, rng)),
      depth: bright ? 1 : 0.25 + rng() * 0.45,
      bright,
      phase: 0,
    };
  },
  twinkle: false,
};

// ── The screen ───────────────────────────────────────────────────────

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
  /** What Tab, the arrows and Enter reach, and which of it has the focus. */
  protected readonly focus = new FocusList();
  private openedAt = 0;
  private stars: Starfield | null = null;
  private ships: { body: Container; art: ShipArt; y: number; scale: number }[] = [];
  /** The how-to-play overlay floats over a screen; it draws no sky of its own. */
  protected readonly overlay: boolean = false;
  /** Whether H opens the how-to-play overlay here. */
  protected readonly helpKey: boolean = true;
  /** The music this screen plays (music.ts): the theme, or the battle song's bridge between fights. */
  protected readonly music: Track = 'theme';
  /** Whether the kit draws its starfield behind the screen: the hyperspace jump draws a sky of its own. */
  protected readonly sky: boolean = true;

  init(data: D) {
    this.props = data;
    this.focus.reset();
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
    this.stars = this.overlay || !this.sky ? null : new Starfield(this, SCREEN_SKY);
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
    const b = bob(now);
    for (const s of this.ships) {
      s.body.y = s.y + b.y * s.scale;
      s.body.angle = b.angle;
      s.art.animate(now);
    }
  }

  render() {
    this.layer.removeAll(true);
    this.focus.clear();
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
      const f = this.focus.current;
      if (f) return f.act();
    }
    this.onKey(key, ev);
  }

  /** Focus moved to `id` by key: a picker selects the card under it. */
  protected onFocus(_id: string) {}

  /** Put the keyboard focus on `id`. */
  protected focusOn(id: string) {
    this.focus.byKey = true;
    this.focus.id = id;
    this.onFocus(id);
    this.render();
  }

  private moveFocus(d: number) {
    const next = this.focus.step(d);
    if (next) this.focusOn(next.id);
  }

  /** An arrow: the nearest focusable wholly past the focused one's edge that way, as in the fight. The first arrow press only shows where the focus is. */
  private moveFocusToward(dx: number, dy: number) {
    const cur = this.focus.current;
    if (!cur) return this.moveFocus(1);
    if (!this.focus.byKey) return this.focusOn(cur.id);
    const best = this.focus.nearest(dx, dy);
    if (best) this.focusOn(best.id);
  }

  private drawFocus() {
    if (!this.focus.byKey) return;
    const f = this.focus.current;
    if (f) drawFocusRing(this.graphics(), f);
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
    this.focus.clickable(obj, id, act, click, () => this.ready() && !this.covered());
  }

  /** A button. `sub`: a second, smaller line under its label. */
  protected button(id: string, x: number, y: number, w: number, h: number, text: string, state: ButtonState, act: () => void, size = 16, sub?: string) {
    const r = drawButton(this, this.layer, x, y, w, h, text, state, size, sub);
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
    addBar(this, this.layer, x, y, w, h, value, max, color);
  }

  /** The line along the bottom: the screen's own keys, then the keys every screen shares. */
  protected footer(keys: string) {
    const shared = [this.helpKey ? TEXT.keys.help : '', fill(TEXT.keys.sound, { sound: sfx.muted ? TEXT.keys.off : TEXT.keys.on })];
    this.label(40, SCREEN.h - 30, [keys, ...shared].filter(Boolean).join('   '), 12, P.dim);
  }
}
