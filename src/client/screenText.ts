/**
 * The words on the run's screens: the how-to-play panel (a cheat sheet), what destroyed you, and
 * what a fight did to the run. The sentences are src/data/text.ts's; their numbers come from tuning.ts, as cardText
 * fills a card's text (src/rules/describe.ts), so the words follow any change to the numbers.
 * Plain text with no Phaser, so tests can read it.
 */
import {
  CARDS,
  CARD_ORDER,
  HULLS,
  RUN,
  TUNING,
  WEAPON_KINDS,
  type CardId,
  type HullClassId,
  type RangeIndex,
  type WeaponKind,
} from '../data/tuning';
import { TEXT } from '../data/text';
import { RANGES } from '../rules/bands';
import { bestRange, counterCard, damageAt, flightOf } from '../rules/cards';
import { describePilot, landsIn, pinText } from '../rules/describe';
import { aCard, capital, fill, joinAnd, joinCommas } from '../rules/words';
import type { RunOutcome } from '../rules/run';
import type { Pilot, ShotView } from '../rules/types';

/** One weapon kind's row of the how-to-play table. */
export interface KindRow {
  kind: WeaponKind;
  /** Its share of a card's damage at Long, Medium and Close (TEXT.help.shares): full, a half, a quarter, or none where it can't fire. */
  shares: string[];
  /** The bands where it deals full damage. */
  full: RangeIndex[];
  /** Turns from launch until it lands, fired from Long, Medium and Close: 0 lands the turn it fires. */
  flight: number[];
  /** Its flight differs by the band it fires from (kinetic: by distance): the table shows it from each. */
  byBand: boolean;
  /** When it lands, short (landsIn), where it is the same from every band it fires from. */
  lands: string;
  /** The card that stops it as it lands, or TEXT.help.shieldsOnly. */
  stoppedBy: string;
  /** A move of your own dodges it too (TUNING.moveDodge): TEXT.help.orMove, or null. */
  orMove: string | null;
}

const H = TEXT.help;
const F = TEXT.fight;

/** A band factor as a share of a card's damage: full, ½, ¼, ¾, none (can't fire there), else a percentage. */
export function share(f: number): string {
  const S = H.shares;
  if (f >= 1) return f === 1 ? S.full : fill(S.over, { factor: f });
  if (f <= 0) return S.none;
  const known: Record<number, string> = { 0.5: S.half, 0.25: S.quarter, 0.75: S.threeQuarters };
  return known[f] ?? fill(S.percent, { percent: Math.round(f * 100) });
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
      lands: landsIn(w.flight[firesFrom(kind)[0] ?? 0]),
      stoppedBy: stop ? CARDS[stop].name : H.shieldsOnly,
      orMove: kind === 'kinetic' && TUNING.moveDodge > 0 ? H.orMove : null,
    };
  });
}

/** The cards with a stat, in the game's card order. */
const cardsWith = (has: (c: (typeof CARDS)[CardId]) => boolean) => CARD_ORDER.filter((id) => has(CARDS[id]));

/** The steps a turn resolves in, in resolveTurn's order (src/rules/encounter.ts): the strip on the sheet. */
export const RESOLVE_STEPS = ['disengage', 'maneuvers', 'sensors', 'shields', 'weapons', 'hull'] as const;
export type ResolveStep = (typeof RESOLVE_STEPS)[number];

/**
 * The how-to-play panel's contents, a cheat sheet: its words, filled with tuning.ts's numbers, and
 * the numbers its glyphs show. cheatSheet.ts lays it out; with no Phaser, tests read it whole.
 */
export interface CheatSheet {
  turn: {
    /** Cards in a hand: the fan the draw step shows. */
    hand: number;
    /** Energy gained a turn, of the most you can hold: the draw step's pips. */
    energy: number;
    max: number;
    draw: string;
    commit: string;
    reveal: string;
    resolve: string;
    steps: { step: ResolveStep; label: string }[];
    /** What you commit besides cards: the fight's own buttons, with their keys. */
    buttons: string[];
    spendAll: string;
  };
  kinds: KindRow[];
  /** What your sensors show at each band they add something, and what a scan adds beyond the closest. */
  sensors: { band: RangeIndex; seen: string }[];
  scan: { card: string; seen: string } | null;
  /** What raises a shield: Brace and the shield cards, by name. */
  shields: { cards: string; note: string };
  screen: {
    /** A shot in flight at you: the first missile card's, at the band where it hits hardest. */
    shot: ShotView;
    incoming: string;
    dashed: string;
    danger: string;
    threat: string;
  };
  tackle: {
    /** The Tackle cards' names, and the bands they fire at. */
    cards: string;
    bands: RangeIndex[];
    hold: string;
    /** Tackle stops the target's moves from dodging kinetic shots, while that rule is on; else null. */
    pin: string | null;
    /** The card that breaks it, and what it does (TEXT.effects.free). */
    breaker: string;
    breaks: string;
  };
  /** The disengage row of the band table: the toll at each band, as a band label says it (null where you can't disengage), and what it does. */
  disengage: {
    name: string;
    tolls: { band: RangeIndex; toll: string | null }[];
    escape: string;
  };
  run: {
    noRepair: string;
    /** Each screen's name or button, beside what it means for the run. */
    steps: { name: string; text: string }[];
  };
}

export function cheatSheet(): CheatSheet {
  const t = TUNING;
  const reveal = t.reveal;
  const seenAt = (from: number, to: number) => joinCommas(F.reveals.slice(from, to));
  const sensors: CheatSheet['sensors'] = [];
  let seen = 0;
  for (const band of RANGES) {
    const level = Math.min(reveal.byRange[band], F.reveals.length);
    if (level > seen) sensors.push({ band, seen: seenAt(seen, level) });
    seen = Math.max(seen, level);
  }
  const scanner = cardsWith((c) => (c.scan ?? 0) > 0)[0];
  const scanTo = scanner ? Math.min(seen + (CARDS[scanner].scan ?? 0), F.reveals.length) : seen;
  const breaker = cardsWith((c) => (c.jam ?? 0) > 0)[0];
  const missile = cardsWith((c) => c.kind === 'missile')[0];
  const best = bestRange(CARDS[missile]);
  return {
    turn: {
      hand: t.handSize,
      energy: t.energyPerTurn,
      max: t.energyMax,
      draw: fill(H.draw, { hand: t.handSize, energy: t.energyPerTurn, max: t.energyMax }),
      commit: H.commit,
      reveal: H.reveal,
      resolve: H.resolve,
      steps: RESOLVE_STEPS.map((step) => ({ step, label: H.steps[step] })),
      buttons: [
        fill(F.out, { web: '' }),
        fill(F.in, { web: '' }),
        fill(F.brace, { shield: t.brace.shield }),
        fill(F.redraw, { pips: F.pip.repeat(t.redraw.cost) }),
        fill(F.disengage, { toll: F.inspector.key.n }),
        F.commit,
      ],
      spendAll: fill(H.spendAll, { max: t.energyMax }),
    },
    kinds: kindRows(),
    sensors,
    scan: scanner && scanTo > seen ? { card: CARDS[scanner].name, seen: seenAt(seen, scanTo) } : null,
    shields: {
      cards: joinCommas([TEXT.played.brace, ...cardsWith((c) => c.type === 'shield' && (c.shield ?? 0) > 0).map((id) => CARDS[id].name)]),
      note: H.shieldsNote,
    },
    screen: {
      shot: { card: missile, damage: damageAt(CARDS[missile], best), landsIn: flightOf(CARDS[missile], best) },
      incoming: fill(H.incoming, { damage: damageAt(CARDS[missile], best), turns: flightOf(CARDS[missile], best) }),
      dashed: H.dashed,
      danger: H.danger,
      threat: H.threat,
    },
    tackle: {
      cards: joinCommas(cardsWith((c) => c.type === 'tackle').map((id) => CARDS[id].name)),
      bands: [...t.tackle.ranges],
      hold: H.hold,
      pin: pinText(TEXT.tackle.their) ? capital(pinText(TEXT.tackle.their)) : null,
      breaker: breaker ? CARDS[breaker].name : '',
      breaks: TEXT.effects.free,
    },
    disengage: {
      name: F.plates.disengage,
      tolls: RANGES.map((band) => ({ band, toll: band <= t.disengage.closest ? fill(F.toll, { toll: t.disengage.toll[band] }) : null })),
      escape: H.escape,
    },
    run: {
      noRepair: H.noRepair,
      steps: [
        { name: TEXT.loot.title, text: H.loot },
        { name: TEXT.jump.fightOn, text: H.fightOn },
        { name: TEXT.jump.extract, text: H.extract },
        { name: TEXT.destroyed.title, text: H.destroyed },
      ],
    },
  };
}

/** The status line while a round resolves: the panel's names for the steps (help.steps), so both say the same. */
export function resolvingText(): string {
  const steps = RESOLVE_STEPS.slice(0, -1).map((step) => H.steps[step].toLowerCase());
  return fill(F.status.resolving, { steps: joinCommas(steps) });
}

/** The jump screen's note on the next encounter: the encounters where tougher enemies join (RUN.tiers). */
export function nextNoteText(): string {
  return fill(TEXT.jump.nextNote, { tiers: joinAnd(RUN.tiers.slice(1).map((t) => String(t.from))) });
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
