/**
 * The screen's colors by role (SPEC, Screen, Art direction: Dusk). Screens read the current
 * palette from P and never write a color of their own.
 *
 * The greybox palette stays as a check: under `npm run dev`, P switches to it and back, and
 * anything that stops making sense without color needs a shape or a word as well.
 * ?palette=<name> picks one in any build. Colors are CSS hex strings, so they paste to and
 * from design tools; Phaser's shapes take numbers, through hex() and mix().
 */
import type { WeaponKind } from '../data/tuning';

export interface Palette {
  /** Behind and around the panels. */
  page: string;
  /** The cockpit viewport. */
  space: string;
  /** Your ship's panel and the log. */
  panel: string;
  /** The result box, the deck inspector and banners. */
  overlay: string;
  edge: string;
  grid: string;
  rail: string;
  /** The range bands' grid lines: one color for all three, the band you're in drawn bright. */
  range: string;
  card: string;
  cardEdge: string;
  /** Hidden information: sensor static. */
  static: string;
  staticLine: string;
  barBack: string;
  button: string;
  buttonEdge: string;
  buttonOff: string;
  text: string;
  dim: string;
  off: string;
  bright: string;
  /** Text on an accent fill. */
  ink: string;
  /** Your side: your ship, hull and energy, your picks, and everything you fire or raise. */
  you: string;
  /** The enemy, hostile from the first turn to the last: its color never changes. */
  enemy: string;
  /** Sensors and intel: the reveal level, the pilot identified, and their deck list and hand once revealed. */
  intel: string;
  /** Danger: your hull is gone. */
  danger: string;
  /** Each weapon kind: its icon, its cards and its shots in flight. */
  kind: Record<WeaponKind, string>;
  /** The starfield out of the cockpit: each star takes one of these. None: no stars. */
  stars: string[];
}

/**
 * Dusk: cream whites on a dark starfield, with orange, violet and pink accents (chosen 2026-12-15,
 * revised 2026-12-16). You in orange, the enemy violet from the first turn, pink for sensors and
 * intel. The weapon kinds take the rest of a sunset: missile gold, kinetic cream, and energy in a
 * cold cyan, clear of violet and pink.
 */
const DUSK: Palette = {
  page: '#07060c',
  space: '#0a0912',
  panel: '#13111b',
  overlay: '#0b0a11',
  edge: '#2e2a3a',
  grid: '#1c1a27',
  rail: '#363044',
  range: '#cfc4ad',
  card: '#1d1a27',
  cardEdge: '#423b52',
  static: '#16141f',
  staticLine: '#2a2636',
  barBack: '#211e2c',
  button: '#26222f',
  buttonEdge: '#4d4560',
  buttonOff: '#16141d',
  text: '#efe6d2',
  dim: '#a39a88',
  off: '#5b5549',
  bright: '#fff8ea',
  ink: '#140f0c',
  you: '#ff8a3d',
  enemy: '#9b7bff',
  intel: '#ff4f8f',
  danger: '#ff3b3b',
  kind: { missile: '#ffcf6b', kinetic: '#efe6d2', energy: '#5fdcff' },
  stars: ['#fff8ea', '#efe6d2', '#efe6d2', '#ffd6a8', '#ffc4de', '#c9c0ff'],
};

export const PALETTES = {
  dusk: DUSK,
  /** A candidate for the energy color, to compare with Dusk's cyan at the playtest: the one not picked goes. */
  'dusk-mint': { ...DUSK, kind: { ...DUSK.kind, energy: '#5ff2b5' } },
  /** The greybox as it was: no color at all. */
  greybox: {
    page: '#161616',
    space: '#0f0f0f',
    panel: '#202020',
    overlay: '#0c0c0c',
    edge: '#464646',
    grid: '#2c2c2c',
    rail: '#3a3a3a',
    range: '#bdbdbd',
    card: '#383838',
    cardEdge: '#6a6a6a',
    static: '#2a2a2a',
    staticLine: '#3e3e3e',
    barBack: '#303030',
    button: '#484848',
    buttonEdge: '#7a7a7a',
    buttonOff: '#282828',
    text: '#cfcfcf',
    dim: '#8a8a8a',
    off: '#555555',
    bright: '#ffffff',
    ink: '#161616',
    you: '#c8c8c8',
    enemy: '#d8d8d8',
    intel: '#f0f0f0',
    danger: '#ffffff',
    kind: { missile: '#ffffff', kinetic: '#ffffff', energy: '#ffffff' },
    stars: [],
  },
} satisfies Record<string, Palette>;

export type PaletteName = keyof typeof PALETTES;
export const PALETTE_NAMES = Object.keys(PALETTES) as PaletteName[];
const DEFAULT: PaletteName = 'dusk';
const STORE_KEY = 'contact-unknown:palette';

/** The palette in use. setPalette() changes it in place, so screens can hold on to it. */
export const P: Palette = structuredClone(PALETTES[DEFAULT]);
let current: PaletteName = DEFAULT;

const isName = (s: string | null): s is PaletteName => s !== null && s in PALETTES;

export function paletteName(): PaletteName {
  return current;
}

export function setPalette(name: PaletteName) {
  current = name;
  Object.assign(P, structuredClone(PALETTES[name]));
  document.body.style.background = P.page;
}

/** The next palette in the list. Under `npm run dev` the choice is remembered across reloads. */
export function cyclePalette(): PaletteName {
  const next = PALETTE_NAMES[(PALETTE_NAMES.indexOf(current) + 1) % PALETTE_NAMES.length];
  setPalette(next);
  if (import.meta.env.DEV) localStorage.setItem(STORE_KEY, next);
  return next;
}

/** Start with ?palette=<name>, else (under `npm run dev`) the last palette P picked, else the default. */
export function initPalette() {
  const url = new URLSearchParams(location.search).get('palette');
  const saved = import.meta.env.DEV ? localStorage.getItem(STORE_KEY) : null;
  setPalette(isName(url) ? url : isName(saved) ? saved : DEFAULT);
}

/** '#3fd0ff' → 0x3fd0ff, for Phaser's shapes. */
export const hex = (c: string): number => parseInt(c.slice(1, 7), 16);

/** The color t of the way from a to b, for Phaser's shapes. */
export function mix(a: string, b: string, t: number): number {
  const x = hex(a);
  const y = hex(b);
  const channel = (shift: number) => {
    const p = (x >> shift) & 255;
    const q = (y >> shift) & 255;
    return Math.round(p + (q - p) * t) << shift;
  };
  return channel(16) | channel(8) | channel(0);
}
