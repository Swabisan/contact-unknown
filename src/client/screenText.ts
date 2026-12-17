/**
 * The words on the run's screens: the how-to-play panel, a card's details, and what destroyed
 * you. Written from tuning.ts, as cardText writes a card's text (src/rules/describe.ts), so the
 * words follow any change to the numbers. Plain text with no Phaser, so tests can read it.
 */
import {
  CARDS,
  CARD_ORDER,
  HULLS,
  RANGE_NAMES,
  TUNING,
  WEAPON_KINDS,
  type CardId,
  type HullClassId,
  type RangeIndex,
  type WeaponKind,
} from '../data/tuning';
import { counterCard } from '../rules/cards';
import { describePilot, pinText } from '../rules/describe';
import type { RunOutcome } from '../rules/run';
import type { Pilot } from '../rules/types';

/** One paragraph of help. `strong`: drawn bright, for what a new player most needs to know. */
export interface HelpLine {
  text: string;
  strong?: boolean;
}

/** A section of the how-to-play panel. `kinds`: the weapon kinds' table goes after its first line. */
export interface HelpSection {
  title: string;
  lines: HelpLine[];
  kinds?: boolean;
}

/** One weapon kind's row of the how-to-play table. */
export interface KindRow {
  kind: WeaponKind;
  /** Its share of a card's damage at Long, Medium and Close: 'full', '½', '¼', or '—' where it can't fire. */
  shares: string[];
  /** The bands where it deals full damage. */
  full: RangeIndex[];
  /** Turns from launch until it lands, fired from Long, Medium and Close: 0 lands the turn it fires. */
  flight: number[];
  /** Its flight differs by the band it fires from (kinetic: by distance). */
  byBand: boolean;
  /** When it lands, short: 'next turn', or 'by distance' when byBand. */
  lands: string;
  /** The card that stops it as it lands, or what else can. */
  stoppedBy: string;
}

const RANGES: RangeIndex[] = [0, 1, 2];

/** "a, b and c". */
export function joinAnd(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** "3 encounters", "1 kill". */
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** A band factor as a share of a card's damage: 'full', '½', '¼', '¾', '—' (can't fire there), else a percentage. */
export function share(f: number): string {
  if (f >= 1) return f === 1 ? 'full' : `×${f}`;
  if (f <= 0) return '—';
  const known: Record<number, string> = { 0.5: '½', 0.25: '¼', 0.75: '¾' };
  return known[f] ?? `${Math.round(f * 100)}%`;
}

/** When a shot lands, from its flight time, short, for the how-to-play table ("next turn"). */
export function landsIn(flight: number): string {
  if (flight <= 0) return 'at once';
  if (flight === 1) return 'next turn';
  return `in ${flight} turns`;
}

/** The bands a weapon kind fires from. */
const firesFrom = (kind: WeaponKind) => RANGES.filter((r) => (TUNING.weapons[kind].bands[r] ?? 0) > 0);

export function kindRows(): KindRow[] {
  return WEAPON_KINDS.map((kind) => {
    const w = TUNING.weapons[kind];
    const top = Math.max(...w.bands);
    const stop = counterCard(kind);
    const byBand = new Set(firesFrom(kind).map((r) => w.flight[r])).size > 1;
    return {
      kind,
      shares: RANGES.map((r) => share(w.bands[r] ?? 0)),
      full: RANGES.filter((r) => w.bands[r] === top),
      flight: [...w.flight],
      byBand,
      lands: byBand ? 'by distance' : landsIn(w.flight[firesFrom(kind)[0] ?? 0]),
      stoppedBy: stop ? CARDS[stop].name : 'only shields',
    };
  });
}

/** When the kinds whose flight differs by band land from each: "Kinetic shots land in 2 turns from Long, next turn from Medium and at once from Close." */
export function distanceText(): string {
  return kindRows()
    .filter((row) => row.byBand)
    .map((row) => {
      const from = firesFrom(row.kind).map((r) => `${landsIn(row.flight[r])} from ${RANGE_NAMES[r]}`);
      return `${row.kind[0].toUpperCase()}${row.kind.slice(1)} shots land ${joinAnd(from)}.`;
    })
    .join(' ');
}

/** What the sensors show at each band, in words: "at Long the hull class, at Medium their deck list, ...". */
function sensorText(): string {
  const r = TUNING.reveal;
  const shows: [number, string][] = [
    [r.hullClass, 'the hull class'],
    [r.deckList, 'their deck list'],
    [r.hand, 'their hand'],
    [r.pilot, 'the pilot'],
    [r.energy, 'their stored energy'],
  ];
  const parts: string[] = [];
  let seen = 0;
  for (const range of RANGES) {
    const level = r.byRange[range];
    const here = shows.filter(([lvl]) => lvl > seen && lvl <= level).map(([, what]) => what);
    if (here.length) parts.push(`at ${RANGE_NAMES[range]} ${joinAnd(here)}`);
    seen = Math.max(seen, level);
  }
  const beyond = shows.filter(([lvl]) => lvl > seen).map(([, what]) => what);
  const scan = beyond.length ? ` An Active Scan sees a level deeper, as far as ${joinAnd(beyond)}.` : '';
  return `Closer, your sensors show more: ${parts.join(', ')}.${scan}`;
}

/** The disengage toll by band, and where it isn't allowed. */
function tollText(): string {
  const d = TUNING.disengage;
  const allowed = RANGES.filter((r) => r <= d.closest);
  const tolls = allowed.map((r) => `${d.toll[r]} at ${RANGE_NAMES[r]}`);
  const barred = RANGES.filter((r) => r > d.closest).map((r) => RANGE_NAMES[r]);
  const no = barred.length ? ` You can't disengage at ${joinAnd(barred)}.` : '';
  return `It costs hull: ${joinAnd(tolls)}.${no}`;
}

/**
 * The how-to-play panel (SPEC, Deliberately out of scope: one panel instead of a tutorial).
 * Every number comes from tuning.ts.
 */
export function helpSections(): HelpSection[] {
  const t = TUNING;
  const tackle = CARD_ORDER.filter((id) => CARDS[id].type === 'tackle').map((id) => CARDS[id].name);
  const tackleAt = joinAnd(t.tackle.ranges.map((r) => RANGE_NAMES[r]));
  const pin = pinText('its');
  const ranges = joinAnd(RANGES.map((r) => RANGE_NAMES[r])).replace(' and ', ' or ');
  return [
    {
      title: 'THE TURN',
      lines: [
        { text: `1. Your hand refills to ${t.handSize} cards and you gain ${t.energyPerTurn} energy; unspent energy carries over, up to ${t.energyMax}.` },
        {
          text: `2. Commit face-down: cards (1–${t.handSize} or click), plus Thrust out or in (Q, E), Brace to block ${t.brace.shield} (B), or Redraw a new hand for ${t.redraw.cost} energy (R). Space commits.`,
        },
        { text: 'You may spend all your energy in one turn: play every card it covers.', strong: true },
        { text: '3. Both commits flip at once and resolve: disengage, maneuvers, sensors, shields, weapons.' },
      ],
    },
    {
      title: 'RANGE AND WEAPONS',
      kinds: true,
      lines: [
        { text: `Range is ${ranges}; both ships' Thrusts add up. Weapons hit hardest in their own band:` },
        { text: [distanceText(), "Shields block any kind, the turn they're up."].filter(Boolean).join(' ') },
        { text: sensorText() },
        { text: `Tackle (${tackle.join(', ')}) fires at ${tackleAt} and hinders the enemy's movement next turn${pin && `, and ${pin}`}. A Jammer breaks it.` },
      ],
    },
    {
      title: 'DISENGAGING',
      lines: [{ text: `Disengage (D) resolves first: you escape every shot in flight, but give up the win. ${tollText()}` }],
    },
    {
      title: 'THE RUN',
      lines: [
        { text: 'Your hull never repairs: damage stays for the whole run.', strong: true },
        {
          text: 'Destroy an enemy to take a card from its deck, raise your streak and grow your haul. Every encounter, won or run from, brings a tougher enemy.',
        },
        {
          text: 'Between fights, fight on or extract: extracting banks your haul as your score and stashes one card for your next run. Destroyed, you lose the haul.',
        },
      ],
    },
  ];
}

/** The keys, for the panel's last line. */
export const HELP_KEYS = 'I deck inspector · M sound · H this panel';

/** A card's name with "a" or "an". */
export function aCard(id: CardId): string {
  const name = CARDS[id].name;
  return `${/^[AEIOU]/.test(name) ? 'an' : 'a'} ${name}`;
}

/** What destroyed you, for the destroyed screen. */
export interface Cause {
  /** The card whose hit took your last hull, or null if unknown. */
  card: CardId | null;
  /** The enemy's hull class, or null if it was never seen. */
  hullClass: HullClassId | null;
  /** The enemy pilot, or null if it was never identified (SPEC, Multiplayer: hidden pilot). */
  pilot: Pilot | null;
  /** Both hulls hit 0 in the same exchange. */
  mutual: boolean;
}

/** What destroyed you, in two sentences: the hit, and who the pilot was if your sensors found out. */
export function causeText(c: Cause): string[] {
  const ship = c.hullClass ? `the ${HULLS[c.hullClass].name}` : 'an unknown contact';
  const hit = c.card ? `${capital(aCard(c.card))} from ${ship}` : capital(ship);
  const first = c.mutual ? `${hit} took your last hull as yours took its: you destroyed each other.` : `${hit} took your last hull.`;
  const second = c.pilot ? `Its pilot was ${describePilot(c.pilot)}.` : 'You never identified its pilot.';
  return [first, second];
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** What a fight you survived did to the run, for the jump screen. */
export function outcomeText(o: RunOutcome): string {
  const what = {
    kill: `Enemy destroyed: your haul grows by ${amount(o.paid)}.`,
    enemyRan: 'The enemy disengaged: your streak grows, but only a kill pays haul.',
    youRan: 'You disengaged.',
    bothRan: 'Both ships disengaged, and nobody won.',
    destroyed: 'You were destroyed.',
  }[o.kind];
  const cost = o.hullLost > 0 ? ` The fight cost you ${o.hullLost} hull.` : ' You took no damage.';
  return what + cost;
}

/** An extraction, for the title: the run's length and its haul, and whether that is a new best. */
export function extractedText(encounters: number, haul: number, newBest: boolean): string {
  return `Extracted after ${plural(encounters, 'encounter')}: ${amount(haul)} banked.${newBest ? ' A new best score!' : ''}`;
}

/** A score or a haul: 1,230. */
export function amount(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}
