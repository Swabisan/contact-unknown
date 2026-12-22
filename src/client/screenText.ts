/**
 * The screens' words: text.ts's sentences filled with tuning.ts's numbers, so they follow any change
 * to the numbers. No Phaser, so tests can read them.
 */
import {
  CARDS,
  CARD_ORDER,
  HULLS,
  RANGE_NAMES,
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
import { bestRange, counterCard, damageAt, flightOf, type Ability } from '../rules/cards';
import { describePilot, landsIn, pinText } from '../rules/describe';
import { commitCost, validateCommit } from '../rules/encounter';
import type { Forecast } from '../rules/forecast';
import { sum } from '../rules/math';
import { countCards } from '../rules/view';
import { aCard, capital, fill, joinAnd, joinCommas } from '../rules/words';
import type { Run, RunOutcome } from '../rules/run';
import { other, type Commit, type Pilot, type PlayerView, type ShotView, type TackleEffect } from '../rules/types';
import { keyless } from './touch';

/** One weapon kind's row of the how-to-play table. */
export interface KindRow {
  kind: WeaponKind;
  /** Its share of a card's damage at Long, Medium and Close: full, a half, a quarter, or none. */
  shares: string[];
  /** The bands where it deals full damage. */
  full: RangeIndex[];
  /** Turns from launch until it lands, fired from Long, Medium and Close: 0 lands the turn it fires. */
  flight: number[];
  /** Whether its flight depends on the band it fires from, so the table shows each. */
  byBand: boolean;
  /** When it lands, short (landsIn), where it is the same from every band it fires from. */
  lands: string;
  /** The card that stops it as it lands, or TEXT.help.shieldsOnly. */
  stoppedBy: string;
  /** TEXT.help.orMove when your own move dodges it too, else null. */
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

/** The steps a turn resolves in, in resolveTurn's order (tests/resolveSteps.test.ts holds them to it). */
export const RESOLVE_STEPS = ['disengage', 'maneuvers', 'sensors', 'shields', 'weapons', 'hull'] as const;
export type ResolveStep = (typeof RESOLVE_STEPS)[number];

/** The how-to-play panel's contents: its words and the numbers its glyphs show. cheatSheet.ts lays it out. */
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
  /** The band table's disengage row: the toll at each band (null where you can't disengage), and what it does. */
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

/** The sheet's contents; on a `touch` screen, its buttons without their keys, and a tap where a mouse would hover. */
export function cheatSheet(o: { touch: boolean } = { touch: false }): CheatSheet {
  const t = TUNING;
  const button = o.touch ? keyless : (label: string) => label;
  const reveal = t.reveal;
  const sensors: CheatSheet['sensors'] = [];
  let seen = 0;
  for (const band of RANGES) {
    const level = Math.min(reveal.byRange[band], reveal.max);
    if (level > seen) sensors.push({ band, seen: revealsText(seen, level) });
    seen = Math.max(seen, level);
  }
  const scanner = cardsWith((c) => (c.scan ?? 0) > 0)[0];
  const scanTo = scanner ? Math.min(seen + (CARDS[scanner].scan ?? 0), reveal.max) : seen;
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
      ].map(button),
      spendAll: fill(H.spendAll, { max: t.energyMax }),
    },
    kinds: kindRows(),
    sensors,
    scan: scanner && scanTo > seen ? { card: CARDS[scanner].name, seen: revealsText(seen, scanTo) } : null,
    shields: {
      cards: joinCommas([TEXT.played.brace, ...cardsWith((c) => c.type === 'shield' && (c.shield ?? 0) > 0).map((id) => CARDS[id].name)]),
      note: H.shieldsNote,
    },
    screen: {
      shot: { card: missile, damage: damageAt(CARDS[missile], best), landsIn: flightOf(CARDS[missile], best) },
      incoming: fill(H.incoming, { damage: damageAt(CARDS[missile], best), turns: flightOf(CARDS[missile], best) }),
      dashed: H.dashed,
      danger: o.touch ? H.dangerTouch : H.danger,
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
      ].map((step) => ({ ...step, name: button(step.name) })),
    },
  };
}

/** The status line while a round resolves, in the how-to-play panel's names for the steps. */
export function resolvingText(): string {
  const steps = RESOLVE_STEPS.slice(0, -1).map((step) => H.steps[step].toLowerCase());
  return fill(F.status.resolving, { steps: joinCommas(steps) });
}

/** The jump screen's note on encounter `next`: whether tougher enemies join there (a later tier of RUN.tiers starts at it). */
export function nextNoteText(next: number): string {
  return RUN.tiers.slice(1).some((t) => t.from === next) ? TEXT.jump.nextTier : TEXT.jump.nextNote;
}

/** What destroyed you, for the destroyed screen. */
export interface Cause {
  /** The card whose hit took your last hull, or null if unknown. */
  card: CardId | null;
  /** The enemy's hull class, or null if it was never seen. */
  hullClass: HullClassId | null;
  /** The enemy pilot, or null if it was never identified. */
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

/** What you did with the loot, after the outcome on the jump screen: the card you took, or null if you left it. */
export function lootText(taken: CardId | null): string {
  const J = TEXT.jump;
  return taken ? fill(J.lootTaken, { card: capital(aCard(taken)) }) : J.lootLeft;
}

/** An extraction, for the title: the run's length and its haul, and whether that is a new best. */
export function extractedText(encounters: number, haul: number, newBest: boolean): string {
  return fill(TEXT.title.extracted, { encounters, haul: amount(haul), newBest: newBest ? TEXT.title.newBest : '' });
}

/** A score or a haul: 1,230. */
export function amount(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

/** The jump's countdown on the navigation hologram: the whole seconds left until it arrives, as 00:08. */
export function arrivingText(seconds: number): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return fill(TEXT.hyperspace.arriving, { countdown: `${two(Math.floor(seconds / 60))}:${two(seconds % 60)}` });
}

// ── The fight screen ─────────────────────────────────────────────────

/** What reveal levels above `from` and up to `to` show of the enemy, in words. */
export function revealsText(from: number, to: number): string {
  const things = Object.keys(F.reveals) as (keyof typeof F.reveals)[];
  const levels: string[] = [];
  for (let level = from + 1; level <= to; level++) {
    const at = things.filter((k) => TUNING.reveal[k] === level).map((k) => F.reveals[k]);
    if (at.length) levels.push(joinAnd(at));
  }
  return joinCommas(levels);
}

/** The caption on the static over what your sensors don't show yet: the farthest band that shows it, or none where only a scan does. */
export function staticCaption(level: number): string | undefined {
  const band = RANGES.find((r) => TUNING.reveal.byRange[r] >= level);
  return band === undefined ? undefined : fill(F.needs, { band: RANGE_NAMES[band] });
}

/**
 * The status line over your hand. `draft`: the commit you're drafting while your prompt is up, null
 * otherwise; `forecast`: what it would do if the enemy holds still; `short`: leave out the instruction,
 * for a line whose warnings leave no room for it; `touch`: name the buttons to tap, not the keys.
 */
export function statusText(
  v: PlayerView,
  o: { watch: boolean; inRun: boolean; draft: Commit | null; forecast: Forecast | null; timedOut?: boolean; short?: boolean; touch?: boolean },
): string {
  const S = F.status;
  if (o.watch) return fill(S.watch, { turn: v.turn });
  if (v.result) return !o.inRun ? S.over : o.touch ? S.overContinueTouch : S.overContinue;
  if (!o.draft) {
    if (v.phase === 'commit') return o.timedOut ? S.timeUp : S.waiting;
    return resolvingText();
  }
  // What lands on you this turn, and what of it your draft lets through to the hull (forecast).
  const landing = v.incoming.flatMap((s, i) => (s.landsIn === 0 ? [{ damage: s.damage, hull: o.forecast?.incoming[i]?.hull ?? s.damage }] : []));
  const lands = sum(landing.map((s) => s.damage));
  const take = sum(landing.map((s) => s.hull));
  const warn = !landing.length ? '' : take === lands ? fill(S.landing, { damage: lands }) : fill(S.landingTake, { damage: lands, hull: take });
  if (o.draft.disengage) return fill(o.touch ? S.disengagingTouch : S.disengaging, { turn: v.turn, toll: v.disengage.toll });
  return fill(o.short ? S.turnShort : o.touch ? S.turnTouch : S.turn, { turn: v.turn, landing: warn, waste: wasteText(v, o.draft) });
}

/**
 * A warning when the draft leaves energy the cap will take next round while a hand card could spend it;
 * '' otherwise. Energy kept back under the cap is a choice, not waste.
 */
export function wasteText(v: PlayerView, draft: Commit): string {
  const me = v.me;
  const left = me.energy - commitCost(me.hand, draft, me.tackle);
  const lost = left + TUNING.energyPerTurn - TUNING.energyMax;
  if (lost <= 0) return '';
  const playable = me.hand.some((_, i) => !draft.cards.includes(i) && !validateCommit(me, { ...draft, cards: [...draft.cards, i] }, v.disengage.blocked));
  return playable ? fill(F.status.waste, { energy: lost }) : '';
}

/**
 * What Tackle is holding a ship with, or ''. A Scrambled ship can't move at all, so under a Scrambler
 * the Web's cost and the pin go unsaid.
 */
export function heldText(t: TackleEffect, whose: string): string {
  const H = F.held;
  const parts: string[] = [];
  if (t.web) parts.push(t.scramble ? H.web : fill(H.webCost, { web: t.web }));
  if (t.tractor) parts.push(fill(H.tractor, { bands: t.tractor }));
  if (t.scramble) parts.push(H.scrambler);
  else if (parts.length && pinText(whose)) parts.push(pinText(whose));
  return parts.join(' · ');
}

/** What a Tackle card does to the ship it lands on, in the banner's words (describe.ts words it for the log). */
export function tackleBannerEffect(id: CardId): string {
  const c = CARDS[id];
  if (c.scramble) return F.tackled.scrambler;
  if (c.tractor) return fill(F.tackled.tractor, { bands: c.tractor });
  return fill(F.tackled.web, { web: c.web ?? 0 });
}

/** What an ability does, in its details, as a card's text says it: Disengage's in the how-to-play panel's words. */
export function abilityAbout(a: Ability): string {
  const A = TEXT.abilities.about;
  switch (a) {
    case 'out':
    case 'in': {
      const dodge = TUNING.moveDodge ? fill(A.dodge, { count: TUNING.moveDodge }) : '';
      return fill(A[a], { bands: TUNING.thrust.move, dodge });
    }
    case 'brace':
      return fill(A.brace, { shield: TUNING.brace.shield });
    case 'redraw':
      return fill(A.redraw, { cost: TUNING.redraw.cost, hand: TUNING.handSize });
    case 'disengage':
      return TEXT.help.escape;
  }
}

/** The plates for a commit's base actions in the face-off, in the order they resolve; NOTHING for an empty commit. */
export function plateTexts(c: { cards: readonly unknown[]; thrust: -1 | 0 | 1; brace: boolean; disengage: boolean }, redrew: boolean): string[] {
  const W = F.plates;
  if (c.disengage) return [W.disengage];
  const out: string[] = [];
  if (redrew) out.push(W.redraw);
  if (c.thrust === 1) out.push(W.in);
  if (c.thrust === -1) out.push(W.out);
  if (c.brace) out.push(fill(W.brace, { shield: TUNING.brace.shield }));
  if (!out.length && !c.cards.length) out.push(W.nothing);
  return out;
}

/** Their deck list's lines, "Railgun ×2", in card order. */
export function deckLines(cards: readonly CardId[]): { id: CardId; line: string }[] {
  return countCards(cards).map(({ card, count }) => ({ id: card, line: fill(F.deckLine, { card: CARDS[card].name, count }) }));
}

/** The result box: its title, then what the fight did to you and the run. `lost`: your connection dropped. */
export function resultText(v: PlayerView, o: { run: Run | null; outcome: RunOutcome | null; watch: boolean; lost?: boolean }): { title: string; lines: string[] } {
  const r = v.result!;
  const me = v.side;
  const them = other(me);
  const R = F.result;
  let title: string;
  const lines: string[] = [];
  if (o.lost) {
    // Live PvP: your connection dropped, and the fight ended for you as a free disengage (lostEnd).
    title = R.connectionLost;
    lines.push(R.connectionLostLine);
  } else if (r.how === 'hull') {
    title = r.winner === null ? R.mutual : r.winner === me ? R.killed : R.lost;
    const won = o.outcome?.paid ? fill(R.winPaid, { paid: o.outcome.paid }) : R.win;
    if (r.winner === me) lines.push(won);
    else if (r.winner === null) lines.push(R.bothZero); // destroyed: the title says it
  } else if (r.how === 'disengage') {
    const leaver = r.winner === me ? them : me;
    title = leaver === me ? R.youRan : R.theyRan;
    const won = fill(R.theyPaid, { toll: r.toll[them], noHaul: o.run ? R.noHaul : '' });
    lines.push(leaver === me ? fill(R.youPaid, { toll: r.toll[me] }) : won);
  } else {
    title = R.bothRan;
    lines.push(fill(R.bothPaid, { toll: r.toll[me] }));
  }
  lines.push(v.enemy.pilot ? fill(R.pilot, { pilot: describePilot(v.enemy.pilot) }) : R.noPilot);
  if (o.run?.status === 'destroyed') {
    lines.push(fill(R.runOver, { haulLost: o.outcome?.lost ? fill(R.haulLost, { haul: o.outcome.lost }) : '' }));
  } else if (o.run?.loot) {
    lines.push(R.loot);
  } else if (o.watch) {
    lines.push(R.watchNext);
  }
  return { title, lines };
}
