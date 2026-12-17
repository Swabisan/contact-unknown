/**
 * The words on the run's screens: the how-to-play panel, what destroyed you, and what a fight did
 * to the run. The sentences are src/data/text.ts's; their numbers come from tuning.ts, as cardText
 * fills a card's text (src/rules/describe.ts), so the words follow any change to the numbers.
 * Plain text with no Phaser, so tests can read it.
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
import { TEXT } from '../data/text';
import { counterCard } from '../rules/cards';
import { describePilot, pinText } from '../rules/describe';
import { aCard, capital, fill, joinAnd, joinCommas, joinOr } from '../rules/words';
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
  /** Its share of a card's damage at Long, Medium and Close (TEXT.help.shares): full, a half, a quarter, or none where it can't fire. */
  shares: string[];
  /** The bands where it deals full damage. */
  full: RangeIndex[];
  /** Turns from launch until it lands, fired from Long, Medium and Close: 0 lands the turn it fires. */
  flight: number[];
  /** Its flight differs by the band it fires from (kinetic: by distance). */
  byBand: boolean;
  /** When it lands, short (landsIn), or TEXT.help.byDistance when byBand. */
  lands: string;
  /** The card that stops it as it lands, or what else can. */
  stoppedBy: string;
}

const RANGES: RangeIndex[] = [0, 1, 2];
const H = TEXT.help;

/** A band factor as a share of a card's damage: full, ½, ¼, ¾, none (can't fire there), else a percentage. */
export function share(f: number): string {
  const S = H.shares;
  if (f >= 1) return f === 1 ? S.full : fill(S.over, { factor: f });
  if (f <= 0) return S.none;
  const known: Record<number, string> = { 0.5: S.half, 0.25: S.quarter, 0.75: S.threeQuarters };
  return known[f] ?? fill(S.percent, { percent: Math.round(f * 100) });
}

/** When a shot lands, from its flight time, short, for the how-to-play table ("next turn"). */
export function landsIn(flight: number): string {
  if (flight <= 0) return TEXT.lands.now;
  if (flight === 1) return TEXT.lands.next;
  return fill(TEXT.lands.later, { turns: flight });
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
      lands: byBand ? H.byDistance : landsIn(w.flight[firesFrom(kind)[0] ?? 0]),
      stoppedBy: stop ? CARDS[stop].name : H.shieldsOnly,
    };
  });
}

/** When the kinds whose flight differs by band land from each: "Kinetic shots land in 2 turns from Long, next turn from Medium and at once from Close." */
export function distanceText(): string {
  return kindRows()
    .filter((row) => row.byBand)
    .map((row) => {
      const from = firesFrom(row.kind).map((r) => fill(TEXT.lands.from, { when: landsIn(row.flight[r]), band: RANGE_NAMES[r] }));
      return fill(H.distance, { kind: capital(TEXT.kinds[row.kind]), from: joinAnd(from) });
    })
    .join(' ');
}

/** What the sensors show at each band, in words: "at Long the hull class, at Medium their deck list, ...". */
function sensorText(): string {
  const r = TUNING.reveal;
  const shows: [number, string][] = [
    [r.hullClass, H.shows.hullClass],
    [r.deckList, H.shows.deckList],
    [r.hand, H.shows.hand],
    [r.pilot, H.shows.pilot],
    [r.energy, H.shows.energy],
  ];
  const parts: string[] = [];
  let seen = 0;
  for (const range of RANGES) {
    const level = r.byRange[range];
    const here = shows.filter(([lvl]) => lvl > seen && lvl <= level).map(([, what]) => what);
    if (here.length) parts.push(fill(H.sensorsAt, { band: RANGE_NAMES[range], what: joinAnd(here) }));
    seen = Math.max(seen, level);
  }
  const beyond = shows.filter(([lvl]) => lvl > seen).map(([, what]) => what);
  const scan = beyond.length ? fill(H.scan, { what: joinAnd(beyond) }) : '';
  return fill(H.sensors, { parts: joinCommas(parts), scan });
}

/** The disengage toll by band, and where it isn't allowed. */
function tollText(): string {
  const d = TUNING.disengage;
  const allowed = RANGES.filter((r) => r <= d.closest);
  const tolls = allowed.map((r) => fill(H.tollAt, { toll: d.toll[r], band: RANGE_NAMES[r] }));
  const barred = RANGES.filter((r) => r > d.closest).map((r) => RANGE_NAMES[r]);
  return fill(H.toll, { tolls: joinAnd(tolls), barred: barred.length ? fill(H.barred, { bands: joinAnd(barred) }) : '' });
}

/**
 * The how-to-play panel (SPEC, Deliberately out of scope: one panel instead of a tutorial).
 * Every number comes from tuning.ts.
 */
export function helpSections(): HelpSection[] {
  const t = TUNING;
  const tackle = CARD_ORDER.filter((id) => CARDS[id].type === 'tackle').map((id) => CARDS[id].name);
  const tackleAt = joinAnd(t.tackle.ranges.map((r) => RANGE_NAMES[r]));
  const pin = pinText(TEXT.tackle.its);
  return [
    {
      title: H.turnTitle,
      lines: [
        { text: fill(H.refill, { hand: t.handSize, energy: t.energyPerTurn, max: t.energyMax }) },
        { text: fill(H.commit, { hand: t.handSize, brace: t.brace.shield, redraw: t.redraw.cost }) },
        { text: H.spendAll, strong: true },
        { text: H.resolve },
      ],
    },
    {
      title: H.rangeTitle,
      kinds: true,
      lines: [
        { text: fill(H.range, { ranges: joinOr(RANGES.map((r) => RANGE_NAMES[r])) }) },
        { text: [distanceText(), H.shields].filter(Boolean).join(' ') },
        { text: sensorText() },
        { text: fill(H.tackle, { cards: joinCommas(tackle), bands: tackleAt, pin: pin && fill(H.tacklePin, { pin }) }) },
      ],
    },
    {
      title: H.disengageTitle,
      lines: [{ text: fill(H.disengage, { toll: tollText() }) }],
    },
    {
      title: H.runTitle,
      lines: [{ text: H.noRepair, strong: true }, { text: H.loot }, { text: H.extract }],
    },
  ];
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
  const D = TEXT.destroyed;
  const ship = c.hullClass ? fill(D.ship, { hull: HULLS[c.hullClass].name }) : D.unknownShip;
  const hit = capital(c.card ? fill(D.hitBy, { card: aCard(c.card), ship }) : ship);
  const first = fill(c.mutual ? D.mutual : D.lastHull, { hit });
  const second = c.pilot ? fill(D.pilot, { pilot: describePilot(c.pilot) }) : D.noPilot;
  return [first, second];
}

/** What a fight you survived did to the run, for the jump screen. */
export function outcomeText(o: RunOutcome): string {
  const J = TEXT.jump;
  const what = fill(J.outcomes[o.kind], { paid: amount(o.paid) });
  const cost = o.hullLost > 0 ? fill(J.cost, { hull: o.hullLost }) : J.unhurt;
  return what + cost;
}

/** An extraction, for the title: the run's length and its haul, and whether that is a new best. */
export function extractedText(encounters: number, haul: number, newBest: boolean): string {
  return fill(TEXT.title.extracted, { encounters, haul: amount(haul), newBest: newBest ? TEXT.title.newBest : '' });
}

/** A score or a haul: 1,230. */
export function amount(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}
