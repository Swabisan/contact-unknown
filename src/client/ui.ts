/**
 * The screens' kit: `Screen`, the base of the screens around the fights, and drawing helpers any
 * container can use, the fight's included. A screen never decides where the run goes: its data's
 * callbacks return the next screen (`Next`).
 */
import * as Phaser from 'phaser';
import { TEXT } from '../data/text';
import { UI_TIMING, type HullClassId } from '../data/tuning';
import { fill } from '../rules/words';
import { drawFocusRing, FocusList } from './focus';
import { FONT } from './icons';
import { cyclePalette, hex, mix, P } from './palette';
import { bob } from './motion';
import type { Track } from './music';
import { sfx } from './sfx';
import { ShipArt } from './ships';
import { Starfield, starrySky } from './starfield';
import { buttonLabel, TOUCH } from './touch';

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

/**
 * A button's face: its box in its state's colors and its label centered, with `sub` in a smaller line
 * under it; on a touch screen, the label without its key. Returns the box.
 */
export function drawButton(scene: Phaser.Scene, into: Container, x: number, y: number, w: number, h: number, label: string, state: ButtonState, size: number, sub?: string) {
  const text = buttonLabel(label);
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

/**
 * A button in `into` that a click, Tab, the arrows and Enter reach through `focus`, unless it is off.
 * `sub`: a second, smaller line under its label.
 */
export function addButton(scene: Phaser.Scene, into: Container, focus: FocusList, id: string, x: number, y: number, w: number, h: number, text: string, state: ButtonState, act: () => void, size: number, sub?: string) {
  const r = drawButton(scene, into, x, y, w, h, text, state, size, sub);
  if (state !== 'off') focus.clickable(r, id, act);
  return r;
}

/** A hull bar: `value` of `max` in `color`. */
export function addBar(scene: Phaser.Scene, into: Container, x: number, y: number, w: number, h: number, value: number, max: number, color: string) {
  addRect(scene, into, x, y, w, h, hex(P.barBack), hex(P.edge));
  if (value > 0) addRect(scene, into, x, y, (Math.min(value, max) / Math.max(1, max)) * w, h, hex(color));
}

/** Where `n` boxes go in `area`: centered rows of at most six, filled left to right, top to bottom. */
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

/** Whether the sound is on, in words. */
export const soundWord = () => (sfx.muted ? TEXT.keys.off : TEXT.keys.on);

/** SOUND ON or SOUND OFF: the sound's button on a touch screen. */
export const soundButton = () => fill(TEXT.keys.soundTouch, { sound: soundWord() }).toUpperCase();

// ── The starfield ────────────────────────────────────────────────────

/** The sky behind every screen: dimmer stars than the fight's, still. */
const SCREEN_SKY = starrySky({
  area: { x: 0, y: 0, w: SCREEN.w, h: SCREEN.h },
  inset: 0,
  depth: { space: -2, stars: -1 },
  count: 220,
  alpha: { bright: { min: 0.6, spread: 0.3 }, faint: { min: 0.12, spread: 0.35 } },
  twinkle: false,
  depthFirst: false,
});

// ── The screen ───────────────────────────────────────────────────────

/** The scenes that open over a screen, which takes no keys while one is open: the how-to-play panel and the credits. */
const OVERLAYS = ['help', 'credits'] as const;

/** On a touch screen, the keys every screen shares as small buttons, HOW TO PLAY and SOUND: their widths, height and gap, and the labels' size. */
export const TOUCH_KEYS = { h: 30, w: { help: 120, sound: 100 }, gap: 10, size: 12 };
/** Where the screens around the fights put them: along the bottom, from the left. */
const TOUCH_BAR = { x: 40, y: 684 };

const NAV_KEYS = [' ', 'Tab', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
const ARROWS: Record<string, [number, number]> = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };

/**
 * A screen that draws itself from `props` and redraws everything on each change. Keys reach everything
 * a click does. A new screen ignores input for a moment, so a held key doesn't carry over.
 */
export abstract class Screen<D extends object = object> extends Phaser.Scene {
  protected props!: D;
  protected layer!: Container;
  /** What Tab, the arrows and Enter reach, and which of it has the focus. */
  protected readonly focus = new FocusList();
  /** When the screen opened, on the game loop's clock. */
  protected openedAt = 0;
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
    // A touch's pointerdown doesn't let a browser start audio; its pointerup does.
    for (const type of ['pointerdown', 'pointerup']) window.addEventListener(type, unlock);
    this.events.once('shutdown', () => {
      window.removeEventListener('keydown', onKey);
      for (const type of ['pointerdown', 'pointerup']) window.removeEventListener(type, unlock);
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
  protected covered() {
    return OVERLAYS.some((key) => key !== this.scene.key && this.scene.isActive(key));
  }

  /** Open an overlay over this screen. This screen redraws when it closes: the sound may have been muted meanwhile. */
  protected openOverlay(key: (typeof OVERLAYS)[number]) {
    // Empty data, not none: Phaser hands a scene launched with none the data it was last given.
    this.scene.launch(key, {});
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
    if (key === 'm') return this.toggleSound();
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

  /** M, or SOUND on a touch screen: mute the game, or let it play again. */
  private toggleSound() {
    sfx.toggleMute();
    this.render();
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

  /** An arrow: the nearest focusable wholly past the focused one's edge that way. The first press only shows the focus. */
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

  /** Makes a shape clickable and reachable by keys: Enter does `act`, and so does a click unless `click` is given. */
  protected clickable(obj: Phaser.GameObjects.Rectangle, id: string, act: () => void, click: () => void = act) {
    this.focus.clickable(obj, id, act, click, () => this.takesClicks());
  }

  /** Whether a click counts here: past the input delay, with no overlay over the screen. */
  protected takesClicks() {
    return this.ready() && !this.covered();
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

  /**
   * The line along the bottom: the screen's own keys, then the keys every screen shares. On a touch
   * screen, where no key works, the ones every screen shares as buttons.
   */
  protected footer(keys: string) {
    if (TOUCH) return this.touchBar();
    const shared = [this.helpKey ? TEXT.keys.help : '', fill(TEXT.keys.sound, { sound: soundWord() })];
    this.label(40, SCREEN.h - 30, [keys, ...shared].filter(Boolean).join('   '), 12, P.dim);
  }

  /** HOW TO PLAY, where H opens it, and SOUND, as buttons along the bottom. */
  private touchBar() {
    const K = TOUCH_KEYS;
    const { x, y } = TOUCH_BAR;
    const soundX = this.helpKey ? x + K.w.help + K.gap : x;
    if (this.helpKey) this.button('btn:help', x, y, K.w.help, K.h, TEXT.keys.helpTouch, 'idle', () => this.openOverlay('help'), K.size);
    this.button('btn:sound', soundX, y, K.w.sound, K.h, soundButton(), 'idle', () => this.toggleSound(), K.size);
  }
}
