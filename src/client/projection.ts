/**
 * A hovered or focused card's effect, drawn on the viewport as its owner would play it now: one picture
 * per verb of cardEffects, from the band your draft would leave. Which shots it stops, where a move this
 * round takes the range, and which shots your draft dodges that it makes land, come from the forecast
 * with the card against the one without it. Their shots are drawn in danger red. An ability's the same
 * way, from the forecast with and without it.
 */
import * as Phaser from 'phaser';
import { TEXT } from '../data/text';
import { CARDS, RANGE_NAMES, TUNING, type CardId, type RangeIndex, type WeaponKind } from '../data/tuning';
import { clampRange } from '../rules/bands';
import { abilityEffects, cardEffects, firesAt, flightOf, launchDamage, type Ability, type CardEffect } from '../rules/cards';
import { effectLabel, stillText } from '../rules/describe';
import type { Forecast } from '../rules/forecast';
import type { Commit, Landing, PlayerView, ShotView, TackleEffect } from '../rules/types';
import { fill } from '../rules/words';
import { lostDodges, revealedBy } from './cardSpots';
import { redrawRefused } from './draft';
import { bend, toward, type Point, type Rect } from './geometry';
import { FONT, effectIcon } from './icons';
import { hex, P } from './palette';

type Container = Phaser.GameObjects.Container;
type Graphics = Phaser.GameObjects.Graphics;

/** Where things are on the viewport, from the scene. */
export interface Stage {
  view: PlayerView;
  /** Your draft as it stands. */
  draft: Commit;
  /** What your draft would do if the enemy holds still: the band every shot fires from, theirs too, and your Target Lock. */
  forecast: Forecast;
  /** The viewport: words stay inside it. */
  bounds: Rect;
  /** Where the enemy ship sits at a band, and its scale. */
  shipAt(r: RangeIndex): Point & { s: number };
  /** Half the enemy ship's size at full scale, as its shield draws it. */
  span: { rx: number; ry: number };
  /** A band's grid line: its height and half its width. */
  band(r: RangeIndex): { y: number; half: number };
  /** The middle of the grid. */
  cx: number;
  /** Your ship: the middle of the canopy's bottom edge. */
  you: Point;
  /** Your shield's arc: center, radius and the angles it spans. */
  canopy: { x: number; y: number; r: number; from: number; to: number };
  /** Where your weapon of a kind fires from. */
  launcher(kind: WeaponKind): Point;
  /** Where a shot fired now would wait on the grid, `flight` turns from landing, and its mark's scale. */
  waitAt(mine: boolean, flight: number): Point & { scale: number };
  /** The shot marks on the grid: each one's icon, and its shot. */
  marks: Mark[];
  /** Panels behind sensor static, with the reveal level that shows each. */
  hidden: (Rect & { level: number })[];
  /** Where your sensors' reveal level is written: a Jammer's projection rounds it. */
  sensors: Rect;
  /** Your hand's row of cards, under the viewport. */
  hand: Rect;
  /** A ghost of the enemy ship at (x, y), scale s. */
  ghostShip(into: Container, x: number, y: number, s: number): void;
  /** A shot's mark as the grid shows it, drawn from (0, 0) of `into` rightward, with what it does as it lands if that's known. */
  shotMark(into: Container, shot: ShotView, mine: boolean, landing: Landing | null): void;
}

/** A shot's mark on the grid: whose shot, where its icon is and its scale, and the shot. */
export interface Mark {
  mine: boolean;
  at: Point;
  scale: number;
  shot: ShotView;
}

/** The forecast without the card or ability and with it: what changes between them is what it does. */
export interface Play {
  base: Forecast;
  with: Forecast;
}

/** How faint a ghost is: the enemy ship at another band, a shield not yet raised. */
const GHOST = 0.35;

interface Ctx {
  scene: Phaser.Scene;
  into: Container;
  g: Graphics;
  st: Stage;
  play: Play;
  /** The card projected; null for an ability, which fires no shot. */
  card: CardId | null;
  mine: boolean;
  /** The color of the card's owner. */
  side: string;
  /** The band the card acts at: for a card that fires, the one your draft would launch from; else the one the ships are in. */
  band: RangeIndex;
  /** The enemy ship at that band. */
  them: Point & { s: number };
  /** Where words about the enemy ship go (above it), and about yours and its sensors (under the Close line). */
  themTag: Point;
  youTag: Point;
  /** Where clamps and lock-on corners on your ship go: the strip under the Close line. */
  youAt: Point;
  tags: Tags;
}

/** What a projection draws with, for `card` (null for an ability) acting at `band`. */
function context(scene: Phaser.Scene, into: Container, card: CardId | null, mine: boolean, st: Stage, play: Play, band: RangeIndex): Ctx {
  const g = scene.add.graphics();
  into.add(g);
  const them = st.shipAt(band);
  const themTag = { x: them.x, y: them.y - st.span.ry * them.s - 14 };
  // Your ship is below the viewport: what acts on it is drawn in the clear strip under the Close line.
  const youTag = { x: st.you.x, y: st.band(2).y + 22 };
  const youAt = { x: st.you.x, y: st.band(2).y + 40 };
  const side = mine ? P.you : P.enemy;
  return { scene, into, g, st, play, card, mine, side, band, them, themTag, youTag, youAt, tags: new Tags(scene, into, st.bounds) };
}

/** Draws `card`'s projection as its owner, you (`mine`) or the enemy, would play it now. */
export function drawProjection(scene: Phaser.Scene, into: Container, card: CardId, mine: boolean, st: Stage, play: Play) {
  const c = CARDS[card];
  const now = st.view.range;
  const band = c.type === 'weapon' || c.type === 'tackle' ? st.forecast.range : now;
  const x = context(scene, into, card, mine, st, play, band);
  const effects = cardEffects(c);
  // A card the rules would refuse with the rest of the commit does nothing: say why, at its owner.
  const refused = mine ? (play.base.refused ? null : play.with.refused) : play.with.theirsRefused;
  if (refused) {
    x.tags.add(ownerTag(x), effects[0] ?? null, TEXT.rejects[refused], P.off);
    return;
  }
  if (band !== now) {
    const words = stillText(band, st.forecast.why ?? 'move');
    shift(x, st.shipAt(now), band, P.range, false, { verb: 'move', bands: band - now, next: false }, words);
  }
  // Tackle out of reach does nothing at this band: say so at its target.
  if (c.type === 'tackle' && !firesAt(c, band)) {
    x.tags.add(targetTag(x), effects[0], fill(TEXT.projection.cantReach, { band: RANGE_NAMES[band] }), P.off);
    return;
  }
  for (const e of effects) VERBS[e.verb](x, e as never);
  lostDodge(x, lostDodges(play.base, play.with));
}

/** Draws your ability `a`'s projection, from the forecast without it and with it (`play`), as a card's. */
export function drawAbilityProjection(scene: Phaser.Scene, into: Container, a: Ability, st: Stage, play: Play) {
  const x = context(scene, into, null, true, st, play, st.view.range);
  const effects = abilityEffects(a);
  // An ability the rules would refuse does nothing: say why, at your ship. A Redraw is refused before any commit.
  const refused = a === 'redraw' ? redrawRefused(st.view, st.draft) : play.with.refused && !play.base.refused ? TEXT.rejects[play.with.refused] : '';
  if (refused) {
    x.tags.add(x.youTag, effects[0], refused, P.off);
    return;
  }
  for (const e of effects) VERBS[e.verb](x, e as never);
  // From your draft as it stands, not the forecast without the ability: Thrust replaces a Thrust the other way.
  lostDodge(x, lostDodges(st.forecast, play.with));
}

/** The ship a card acts on, and the ship that plays it; and where words about each go. */
const target = (x: Ctx): Point => (x.mine ? x.them : x.youAt);
const owner = (x: Ctx): Point => (x.mine ? x.youAt : x.them);
const targetTag = (x: Ctx): Point => (x.mine ? x.themTag : x.youTag);
const ownerTag = (x: Ctx): Point => (x.mine ? x.youTag : x.themTag);

const VERBS: { [V in CardEffect['verb']]: (x: Ctx, e: Extract<CardEffect, { verb: V }>) => void } = {
  hit(x, e) {
    const { g, st, mine, them } = x;
    const card = x.card!; // only a card's effects hit
    const c = CARDS[card];
    const color = mine ? P.kind[e.kind] : P.danger;
    const damage = launchDamage(c, x.band, mine ? st.forecast.lock : 0);
    const from = mine ? st.launcher(e.kind) : { x: them.x, y: them.y + 10 * them.s };
    const to = mine ? { x: them.x, y: them.y } : { x: x.youAt.x + 70, y: x.youAt.y };
    if (damage <= 0) {
      line(g, [from, toward(from, to, 0.5)], color, true);
      x.tags.add(toward(from, to, 0.5), e, fill(TEXT.projection.cantFire, { band: RANGE_NAMES[x.band] }), P.off);
      return;
    }
    const flight = flightOf(c, x.band);
    const shot: ShotView = { card, damage, landsIn: flight };
    const bow = e.kind === 'missile' ? 0.22 : 0;
    if (flight <= 0) {
      // A beam: it lands the turn it fires, as the forecast with the card says (a move may dodge it).
      g.lineStyle(9, hex(color), 0.18);
      g.lineBetween(from.x, from.y, to.x, to.y);
      line(g, [from, to], color, false, 3);
      arrowHead(g, from, to, color);
      const landing = x.play.with.atOnce.find((s) => s.mine === mine && s.card === card)?.landing ?? null;
      mark(x, toward(from, to, 0.5), 14, 1, shot, landing);
      return;
    }
    // Out to where the shot waits, then on to its target on the turn it lands.
    const wait = st.waitAt(mine, flight);
    const icon = { x: wait.x + 8 * wait.scale, y: wait.y };
    line(g, bowedPath(from, icon, bow, st.cx), color, false);
    const last = bowedPath(icon, to, bow, st.cx);
    line(g, last, color, true);
    arrowHead(g, last[last.length - 2], to, color);
    mark(x, wait, 0, wait.scale, shot);
  },

  move(x, e) {
    if (!e.next) return moveNow(x, e);
    // A Tractor's pull, which lands next round: from the band it fires at, by its own stats.
    const to = clampRange(x.band + e.bands);
    if (to === x.band) {
      x.tags.add(x.themTag, e, fill(TEXT.projection.already, { band: RANGE_NAMES[to] }), P.dim);
      return;
    }
    shift(x, x.them, to, x.side, e.next, e, fill(TEXT.projection.moveTo, { effect: effectLabel(e), band: RANGE_NAMES[to] }));
  },

  hold(x, e) {
    const { st, them } = x;
    const onThem = () => clamp(x.g, them, st.span.rx * them.s * 0.85, st.span.ry * them.s + 4, x.side);
    const onYou = () => clamp(x.g, x.youAt, 110, 7, x.side);
    if (e.on === 'both') {
      onThem();
      onYou();
      const band = st.band(x.band);
      x.g.lineStyle(5, hex(x.side), 0.25);
      x.g.lineBetween(st.cx - band.half, band.y, st.cx + band.half, band.y);
      x.tags.add(x.themTag, e, effectLabel(e), x.side);
      return;
    }
    if (x.mine) onThem();
    else onYou();
    x.tags.add(targetTag(x), e, effectLabel(e), x.side);
  },

  block(x, e) {
    const { g, st, them } = x;
    if (x.mine) {
      const k = st.canopy;
      for (const [w, a] of [
        [10, 0.15],
        [2.5, 0.9],
      ]) {
        g.lineStyle(w, hex(x.side), a);
        g.beginPath();
        g.arc(k.x, k.y, k.r, k.from, k.to);
        g.strokePath();
      }
      // What the shields meet: the shots landing on you that the rest of your draft doesn't stop (the forecast).
      const landing = st.view.incoming.reduce((n, s, i) => (x.play.with.incoming[i] && !x.play.with.incoming[i]!.stop ? n + s.damage : n), 0);
      x.tags.add(x.youTag, e, landing ? fill(TEXT.projection.landsOnYou, { effect: effectLabel(e), damage: landing }) : effectLabel(e), x.side);
      return;
    }
    g.lineStyle(8, hex(x.side), 0.15);
    g.strokeEllipse(them.x, them.y, 2 * st.span.rx * them.s, 2 * st.span.ry * them.s);
    g.lineStyle(2, hex(x.side), GHOST * 2.4);
    g.strokeEllipse(them.x, them.y, 2 * st.span.rx * them.s, 2 * st.span.ry * them.s);
    x.tags.add(x.themTag, e, effectLabel(e), x.side);
  },

  stop(x, e) {
    const { st, play } = x;
    // The shots of its kind that the forecast stops with the card and not without.
    const shots = x.mine ? st.view.incoming : st.view.outgoing;
    const by: Landing['stop'] = e.kind === 'missile' ? 'shotDown' : 'card';
    const stops = (f: Forecast, i: number) => landings(x, f)[i]?.stop === by;
    const stopped = marksAt(x, (i) => stops(play.with, i) && !stops(play.base, i));
    for (const m of stopped) ring(x, m, e, x.side);
    const where = x.mine ? TEXT.projection.you : TEXT.projection.them;
    // None to stop: none lands, or the rest of the commit stops every one that does.
    const lands = shots.some((s, i) => CARDS[s.card].kind === e.kind && landings(x, play.base)[i]);
    const none = lands ? TEXT.projection.nothingElseLands : TEXT.projection.nothingLands;
    const words = stopped.length ? effectLabel(e) : fill(none, { shot: TEXT.stopped[e.kind], where });
    x.tags.add(ownerTag(x), e, words, stopped.length ? x.side : P.dim);
  },

  see(x, e) {
    const { g, st } = x;
    sweep(g, owner(x), target(x), P.intel);
    if (!x.mine) {
      x.tags.add(x.youTag, e, effectLabel(e), P.intel);
      return;
    }
    const cleared = revealedBy(st.hidden, x.play);
    for (const h of cleared) {
      dashedRect(g, h, P.intel);
      x.tags.add({ x: h.x + h.w / 2, y: h.y + h.h / 2 }, null, TEXT.projection.nextTurn, P.intel);
    }
    x.tags.add(x.youTag, e, cleared.length ? effectLabel(e) : fill(TEXT.projection.nothingToSee, { effect: effectLabel(e) }), cleared.length ? P.intel : P.dim);
  },

  jam(x, e) {
    const { g, st } = x;
    zigzag(g, owner(x), target(x), P.intel);
    // Theirs jams your sensors: round the sensors line.
    if (!x.mine) dashedRect(g, st.sensors, P.intel);
    x.tags.add(targetTag(x), e, effectLabel(e), P.intel);
  },

  lock(x, e) {
    const { st, them } = x;
    if (x.mine) corners(x.g, them, st.span.rx * them.s + 6, st.span.ry * them.s + 6, x.side);
    else corners(x.g, x.youAt, 120, 12, x.side);
    x.tags.add(targetTag(x), e, effectLabel(e), x.side);
  },

  free(x, e) {
    const held = (t: TackleEffect) => t.web > 0 || t.tractor > 0 || t.scramble;
    if (!held(x.mine ? x.st.view.me.tackle : x.st.view.enemy.tackle)) return;
    x.tags.add(ownerTag(x), e, effectLabel(e), x.side);
  },

  redraw(x, e) {
    // The hand goes at once: round it, and what it costs.
    if (x.mine) dashedRect(x.g, x.st.hand, x.side);
    x.tags.add(ownerTag(x), e, fill(TEXT.projection.redraw, { cost: TUNING.redraw.cost, hand: TUNING.handSize }), x.side);
  },

  escape(x, e) {
    // The ship leaves before anything lands: every shot in flight at it is escaped, and it pays the toll.
    const shots = x.mine ? x.st.view.incoming : x.st.view.outgoing;
    for (const m of marksAt(x, () => true)) ring(x, m, e, x.side);
    const at = ownerTag(x);
    x.tags.add(at, e, fill(TEXT.projection.leave, { toll: x.st.view.disengage.toll }), x.side);
    if (shots.length) x.tags.add(at, null, fill(TEXT.projection.escape, { count: shots.length }), x.side);
  },
};

/**
 * A move this round, Thrust's or a card's: the range moving from where the rest of the commit leaves it
 * (a ghost there and an arrow), and the kinetic shots landing on the mover that the move would dodge, or
 * that Tackle keeps it from dodging, all from the forecast.
 */
function moveNow(x: Ctx, e: Extract<CardEffect, { verb: 'move' }>) {
  const { st, play } = x;
  const now = st.view.range;
  const from = play.base.range;
  const to = play.with.range;
  if (from !== now) shift(x, st.shipAt(now), from, P.range, false, { verb: 'move', bands: from - now, next: false }, stillText(from, play.base.why ?? 'move'));
  if (to !== from) {
    shift(x, st.shipAt(from), to, x.side, false, e, fill(TEXT.projection.moveTo, { effect: effectLabel(e), band: RANGE_NAMES[to] }));
  } else if (play.with.held) {
    const hold: CardEffect = { verb: 'hold', on: 'both', next: false };
    x.tags.add(x.themTag, hold, effectLabel(hold), P.dim);
  } else {
    x.tags.add(x.themTag, e, fill(TEXT.projection.already, { band: RANGE_NAMES[to] }), P.dim);
  }
  const dodges = (f: Forecast, i: number) => landings(x, f)[i]?.stop === 'move';
  const dodged = marksAt(x, (i) => dodges(play.with, i) && !dodges(play.base, i));
  for (const m of dodged) ring(x, m, e, x.side);
  if (dodged.length) x.tags.add(ownerTag(x), e, effectLabel({ verb: 'stop', kind: 'kinetic', count: dodged.length }), x.side);
  // The Tackle holding the mover is the other ship's, in its color.
  const pinned = marksAt(x, (i) => !!landings(x, play.with)[i]?.pinned && !landings(x, play.base)[i]?.pinned);
  const held: CardEffect = { verb: 'hold', on: 'enemy', next: false };
  const holder = x.mine ? P.enemy : P.you;
  for (const m of pinned) ring(x, m, held, holder);
  if (pinned.length) x.tags.add(ownerTag(x), held, fill(TEXT.tackle.pin, { whose: x.mine ? TEXT.tackle.your : TEXT.tackle.their }), holder);
}

/** What the forecast `f` says of each shot flying at the projection's owner as it lands. */
const landings = (x: Ctx, f: Forecast) => (x.mine ? f.incoming : f.outgoing);

/** The marks of the shots flying at the projection's owner, or at you (`atYou`), that `pick` picks, by the shot's place in the view. */
function marksAt(x: Ctx, pick: (i: number) => boolean, atYou = x.mine): Mark[] {
  const shots = atYou ? x.st.view.incoming : x.st.view.outgoing;
  return x.st.marks.filter((m) => {
    const i = shots.indexOf(m.shot);
    return m.mine !== atYou && i >= 0 && pick(i);
  });
}

/**
 * The shots your draft dodges by moving that land with the card or ability (`lost`, by their place in
 * the view): each ringed in danger red, with words at your ship. A move dodges only kinetic shots.
 */
function lostDodge(x: Ctx, lost: number[]) {
  if (!lost.length) return;
  const hit: CardEffect = { verb: 'hit', kind: 'kinetic' };
  for (const m of marksAt(x, (i) => lost.includes(i), true)) ring(x, m, hit, P.danger);
  x.tags.add(x.youTag, hit, fill(TEXT.projection.lostDodge, { count: lost.length, shot: TEXT.stopped.kinetic }), P.danger);
}

/** A ring round a shot's mark, with the glyph of what the action does to it at its left. */
function ring(x: Ctx, m: Mark, e: CardEffect, color: string) {
  x.g.lineStyle(2.5, hex(color), 0.95);
  x.g.strokeCircle(m.at.x, m.at.y, 17 * m.scale);
  effectIcon(x.g, e, m.at.x - 26 * m.scale, m.at.y, 16, hex(color));
}

/** The range changing to band `to`: a ghost of the enemy ship there and an arrow to it; `dashed` for next turn. */
function shift(x: Ctx, from: Point & { s: number }, to: RangeIndex, color: string, dashed: boolean, e: CardEffect, words: string) {
  const { g, st } = x;
  const ghost = st.shipAt(to);
  st.ghostShip(x.into, ghost.x, ghost.y, ghost.s);
  const band = st.band(to);
  g.lineStyle(6, hex(color), 0.2);
  g.lineBetween(st.cx - band.half, band.y, st.cx + band.half, band.y);
  g.lineStyle(2, hex(color), 0.9);
  g.lineBetween(st.cx - band.half, band.y, st.cx + band.half, band.y);
  const ax = from.x + st.span.rx * Math.max(from.s, ghost.s) + 16;
  const a = { x: ax, y: from.y };
  const b = { x: ax, y: ghost.y };
  line(g, [a, b], color, dashed, 2.5);
  arrowHead(g, a, b, color);
  x.tags.add({ x: ax + 6, y: toward(a, b, 0.5).y }, e, words, color, 'right');
}

/** A ghost of a shot's mark, with its left middle at `at` (`dx` further right), and what it does as it lands if that's known. */
function mark(x: Ctx, at: Point, dx: number, scale: number, shot: ShotView, landing: Landing | null = null) {
  const c = x.scene.add.container(at.x + dx, at.y).setScale(scale).setAlpha(0.9);
  x.into.add(c);
  x.st.shotMark(c, shot, x.mine, landing);
}

// ── Strokes ───────────────────────────────────────────────────────

/** Points from a to b: straight, or bowed by `bow` of its length away from the grid's middle line. */
function bowedPath(a: Point, b: Point, bow: number, cx: number): Point[] {
  if (!bow) return [a, b];
  const mid = toward(a, b, 0.5);
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  let nx = -(b.y - a.y) / len;
  let ny = (b.x - a.x) / len;
  if ((mid.x - cx) * nx < 0) [nx, ny] = [-nx, -ny];
  const ctrl = { x: mid.x + nx * len * bow, y: mid.y + ny * len * bow - len * bow * 0.5 };
  return Array.from({ length: 17 }, (_, i) => bend(a, ctrl, b, i / 16));
}

/** A line through `pts`, with a faint glow under it; `dashed` for what happens on a later turn. */
function line(g: Graphics, pts: Point[], color: string, dashed: boolean, width = 2) {
  const solid = () => {
    for (let i = 1; i < pts.length; i++) g.lineBetween(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y);
  };
  g.lineStyle(width + 5, hex(color), 0.12);
  solid();
  g.lineStyle(width, hex(color), 0.95);
  if (!dashed) {
    solid();
    return;
  }
  const dash = 9;
  const gap = 6;
  let on = true;
  let left = dash;
  for (let i = 1; i < pts.length; i++) {
    let a = pts[i - 1];
    const b = pts[i];
    let len = Math.hypot(b.x - a.x, b.y - a.y);
    while (len > 0) {
      const step = Math.min(left, len);
      const p = toward(a, b, step / len);
      if (on) g.lineBetween(a.x, a.y, p.x, p.y);
      a = p;
      len -= step;
      left -= step;
      if (left <= 0) {
        on = !on;
        left = on ? dash : gap;
      }
    }
  }
}

function arrowHead(g: Graphics, from: Point, to: Point, color: string) {
  const a = Math.atan2(to.y - from.y, to.x - from.x);
  const s = 11;
  g.fillStyle(hex(color), 0.95);
  g.fillTriangle(to.x, to.y, to.x - s * Math.cos(a - 0.45), to.y - s * Math.sin(a - 0.45), to.x - s * Math.cos(a + 0.45), to.y - s * Math.sin(a + 0.45));
}

/** Clamps above and below a ship: bars with their ends turned in, holding it in place. */
function clamp(g: Graphics, at: Point, halfW: number, halfH: number, color: string) {
  for (const dir of [-1, 1]) {
    const y = at.y + dir * halfH;
    g.lineStyle(7, hex(color), 0.15);
    g.lineBetween(at.x - halfW, y, at.x + halfW, y);
    g.lineStyle(2.5, hex(color), 0.95);
    g.lineBetween(at.x - halfW, y, at.x + halfW, y);
    g.lineBetween(at.x - halfW, y, at.x - halfW, y - dir * 8);
    g.lineBetween(at.x + halfW, y, at.x + halfW, y - dir * 8);
  }
}

/** Lock-on corners round a box. */
function corners(g: Graphics, at: Point, halfW: number, halfH: number, color: string) {
  const l = Math.min(16, halfW * 0.4, halfH * 0.8 + 6);
  g.lineStyle(2.5, hex(color), 0.95);
  for (const [sx, sy] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    const x = at.x + sx * halfW;
    const y = at.y + sy * halfH;
    g.lineBetween(x, y, x - sx * l, y);
    g.lineBetween(x, y, x, y - sy * l);
  }
}

/** A sensor sweep: a faint wedge from one ship to the other. */
function sweep(g: Graphics, from: Point, to: Point, color: string) {
  const a = Math.atan2(to.y - from.y, to.x - from.x);
  const len = Math.hypot(to.x - from.x, to.y - from.y);
  const w = 0.16;
  g.fillStyle(hex(color), 0.1);
  g.fillTriangle(from.x, from.y, from.x + len * Math.cos(a - w), from.y + len * Math.sin(a - w), from.x + len * Math.cos(a + w), from.y + len * Math.sin(a + w));
}

/** Jamming: a jagged line from one ship to the other. */
function zigzag(g: Graphics, from: Point, to: Point, color: string) {
  const n = 14;
  const len = Math.hypot(to.x - from.x, to.y - from.y);
  const nx = -(to.y - from.y) / len;
  const ny = (to.x - from.x) / len;
  const pts = Array.from({ length: n + 1 }, (_, i) => {
    const p = toward(from, to, i / n);
    const off = i === 0 || i === n ? 0 : (i % 2 ? 1 : -1) * 7;
    return { x: p.x + nx * off, y: p.y + ny * off };
  });
  line(g, pts, color, false, 1.8);
}

function dashedRect(g: Graphics, r: Rect, color: string) {
  const pts = [
    { x: r.x - 3, y: r.y - 3 },
    { x: r.x + r.w + 3, y: r.y - 3 },
    { x: r.x + r.w + 3, y: r.y + r.h + 3 },
    { x: r.x - 3, y: r.y + r.h + 3 },
    { x: r.x - 3, y: r.y - 3 },
  ];
  line(g, pts, color, true, 1.8);
}

// ── Words ─────────────────────────────────────────────────────────

/** A projection's words: a verb's glyph and label at a point, kept inside the viewport, stacking upward. */
class Tags {
  private stacks = new Map<string, number>();
  constructor(
    private readonly scene: Phaser.Scene,
    private readonly into: Container,
    private readonly bounds: Rect,
  ) {}

  /** `align`: centered on the point, starting at it ('right'), or ending at it ('left'). */
  add(at: Point, e: CardEffect | null, words: string, color: string, align: 'center' | 'right' | 'left' = 'center') {
    const key = `${Math.round(at.x)},${Math.round(at.y)}`;
    const n = this.stacks.get(key) ?? 0;
    this.stacks.set(key, n + 1);
    const t = this.scene.add.text(0, 0, words, { fontFamily: FONT, fontSize: '13px', color, stroke: P.page, strokeThickness: 4 });
    t.setOrigin(0, 0.5);
    const glyph = e ? 20 : 0;
    const w = glyph + t.width;
    const b = this.bounds;
    const from = align === 'right' ? at.x : align === 'left' ? at.x - w : at.x - w / 2;
    const left = Math.max(b.x + 6, Math.min(b.x + b.w - 6 - w, from));
    const y = Math.max(b.y + 12, Math.min(b.y + b.h - 12, at.y - 4 - n * 22));
    t.setPosition(left + glyph, y);
    // A dark backing, so no line of the projection or the grid runs through the words.
    const g = this.scene.add.graphics();
    g.fillStyle(hex(P.page), 0.8);
    g.fillRoundedRect(left - 4, y - 10, w + 8, 20, 4);
    if (e) effectIcon(g, e, left + 8, y, 13, hex(color));
    this.into.add(g);
    this.into.add(t);
  }
}
