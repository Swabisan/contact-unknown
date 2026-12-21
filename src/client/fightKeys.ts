/**
 * The fight's keys: what each one asks for, as data, and the listener that hands them to the fight. A few
 * work at any time (mute, the inspector, help, and the palette under `npm run dev`); a tutorial step sees
 * the rest first, and in ?watch they play nothing. Tab and the arrows move the keyboard focus.
 */
import type * as Phaser from 'phaser';
import { inHand } from './cardSpots';
import type { Focusable, FocusList } from './focus';

/** What a key asks the fight for. */
export type KeyAction =
  | { do: 'mute' | 'palette' | 'inspect' | 'help' }
  | { do: 'commit' | 'enter' | 'disengage' | 'redraw' | 'brace' }
  | { do: 'pick'; card: number }
  | { do: 'thrust'; dir: -1 | 1 }
  | { do: 'tab'; step: -1 | 1 }
  | { do: 'arrow'; dx: number; dy: number };

/** Keys whose browser default (scrolling the page, moving its focus) the fight takes over. */
const TAKEN_KEYS = [' ', 'Tab', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];

/** Keys typed into these page controls (the dev panel's number boxes, say) are not game input. */
const PAGE_CONTROLS = 'input, textarea, select, button';

/** A key that works at any time, even in ?watch or under a tutorial step, since none of them plays: null for any other. */
export function anyTimeKey(key: string, o: { dev: boolean; inspecting: boolean }): KeyAction | null {
  const k = key.toLowerCase();
  if (k === 'm') return { do: 'mute' };
  if (k === 'p' && o.dev) return { do: 'palette' };
  if (k === 'i' || (key === 'Escape' && o.inspecting)) return { do: 'inspect' };
  if (k === 'h') return { do: 'help' };
  return null;
}

/** A key that plays your side or moves the focus: null for any other. */
export function playKey(key: string, shift: boolean): KeyAction | null {
  if (/^[1-9]$/.test(key)) return { do: 'pick', card: Number(key) - 1 };
  switch (key.toLowerCase()) {
    case ' ':
      return { do: 'commit' };
    case 'enter':
      return { do: 'enter' };
    case 'd':
      return { do: 'disengage' };
    case 'r':
      return { do: 'redraw' };
    case 'q':
      return { do: 'thrust', dir: -1 };
    case 'e':
      return { do: 'thrust', dir: 1 };
    case 'b':
      return { do: 'brace' };
    case 'tab':
      return { do: 'tab', step: shift ? -1 : 1 };
    case 'arrowright':
      return { do: 'arrow', dx: 1, dy: 0 };
    case 'arrowleft':
      return { do: 'arrow', dx: -1, dy: 0 };
    case 'arrowup':
      return { do: 'arrow', dx: 0, dy: -1 };
    case 'arrowdown':
      return { do: 'arrow', dx: 0, dy: 1 };
  }
  return null;
}

/** Where an arrow takes the focus: the nearest item wholly past the focused one's edge that way; with nothing focused, your first card. */
export function arrowTarget(focus: FocusList, dx: number, dy: number): Focusable | null {
  if (!focus.current) return focus.items.find((f) => inHand(f.id)) ?? focus.items[0] ?? null;
  return focus.nearest(dx, dy);
}

/** What you can do in a fight, by key or by your panel's buttons; the keys make the focus moves themselves. */
export interface FightActs {
  mute(): void;
  palette(): void;
  inspect(): void;
  help(): void;
  pick(card: number): void;
  commit(): void;
  disengage(): void;
  redraw(): void;
  thrust(dir: -1 | 1): void;
  brace(): void;
}

/** What the keys need of the fight screen. */
export interface KeyHost {
  /** The how-to-play panel is open over the fight: it takes the keys. */
  helpOpen(): boolean;
  inspecting(): boolean;
  /** In ?watch the AI plays your side: only the keys that work at any time do anything. */
  watching(): boolean;
  /** A tutorial step sees each key first, but those that work at any time; true if it took it. */
  guide(key: string): boolean;
  /** A key is the player acting, which lets the browser start the sound. */
  unlock(): void;
  /** The focus moves by key: the card details follow it. */
  focusing(): void;
  render(): void;
  acts: FightActs;
}

/** Listens to the page's keys for the fight until `scene` shuts down. */
export function listenKeys(scene: Phaser.Scene, focus: FocusList, host: KeyHost) {
  const onKey = (ev: KeyboardEvent) => takeKey(ev, focus, host);
  window.addEventListener('keydown', onKey);
  scene.events.once('shutdown', () => window.removeEventListener('keydown', onKey));
}

function takeKey(ev: KeyboardEvent, focus: FocusList, host: KeyHost) {
  if (ev.target instanceof HTMLElement && ev.target.closest(PAGE_CONTROLS)) return;
  if (host.helpOpen()) return;
  host.unlock();
  const k = ev.key;
  if (TAKEN_KEYS.includes(k)) ev.preventDefault();
  if (ev.repeat) return;
  const any = anyTimeKey(k, { dev: import.meta.env.DEV, inspecting: host.inspecting() });
  if (any) return act(any, focus, host);
  if (host.guide(k) || host.watching()) return;
  const play = playKey(k, ev.shiftKey);
  if (play) act(play, focus, host);
}

function act(a: KeyAction, focus: FocusList, host: KeyHost) {
  const { acts } = host;
  switch (a.do) {
    case 'pick':
      return acts.pick(a.card);
    case 'thrust':
      return acts.thrust(a.dir);
    case 'enter':
      return focus.current?.act();
    case 'tab':
    case 'arrow':
      return moveFocus(a, focus, host);
    default:
      return acts[a.do]();
  }
}

/** Tab, the next item in order, round to the first; or an arrow (arrowTarget). Tab with nothing listed moves nothing. */
function moveFocus(a: Extract<KeyAction, { do: 'tab' | 'arrow' }>, focus: FocusList, host: KeyHost) {
  focus.byKey = true;
  host.focusing();
  const next = a.do === 'tab' ? focus.step(a.step) : arrowTarget(focus, a.dx, a.dy);
  if (a.do === 'tab' && !next) return;
  if (next) focus.id = next.id;
  host.render();
}
