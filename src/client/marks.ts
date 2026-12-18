/**
 * Marks the fight draws that other screens draw too, the same way: a card's back, and a shot in
 * flight with its damage, its turns until impact and the card that stops it. The how-to-play
 * panel (cheatSheet.ts) draws them so a player knows them on sight in a fight.
 */
import type * as Phaser from 'phaser';
import { TEXT } from '../data/text';
import { CARDS, CARD_ORDER } from '../data/tuning';
import { counters } from '../rules/cards';
import type { Landing, ShotView } from '../rules/types';
import { fill } from '../rules/words';
import { bandBox, counterIcon, effectIcon, FONT, kindIcon, tackleIcon, timeBadge } from './icons';
import { hex, mix, P } from './palette';

const F = TEXT.fight;

/**
 * An incoming mark by turns until impact (this turn, next, the one after): its size, and how
 * bright its backing disc and its icon are. It grows and brightens as it nears.
 */
export const NEARING = [
  { scale: 1.3, disc: 0.3, icon: 1 },
  { scale: 1, disc: 0.18, icon: 0.9 },
  { scale: 0.8, disc: 0.1, icon: 0.75 },
] as const;

/**
 * A card's back, centered on (0, 0): edged in its side's color, hatched, with a "?" in a diamond.
 * Hatching and the mark carry it in the greybox palette, where the sides have no color.
 */
export function drawCardBack(scene: Phaser.Scene, into: Phaser.GameObjects.Container, w: number, h: number, color: string) {
  const g = scene.add.graphics();
  into.add(g);
  const x = -w / 2;
  const y = -h / 2;
  g.fillStyle(mix(P.card, color, 0.12));
  g.fillRect(x, y, w, h);
  g.lineStyle(2, hex(color));
  g.strokeRect(x, y, w, h);
  const inset = Math.min(6, h / 6);
  const iw = w - 2 * inset;
  const ih = h - 2 * inset;
  g.lineStyle(1, mix(P.card, color, 0.45));
  g.strokeRect(x + inset, y + inset, iw, ih);
  // Diagonal hatching inside the inner frame, each line clipped to it.
  g.lineStyle(1, mix(P.card, color, 0.25));
  for (let k = -ih; k < iw; k += 9) {
    const t0 = Math.max(0, -k);
    const t1 = Math.min(ih, iw - k);
    if (t1 > t0) g.lineBetween(x + inset + k + t0, y + inset + t0, x + inset + k + t1, y + inset + t1);
  }
  const r = Math.min(w, h) * 0.22;
  g.fillStyle(hex(P.card));
  g.lineStyle(2, hex(color));
  g.beginPath();
  g.moveTo(0, -r);
  g.lineTo(r, 0);
  g.lineTo(0, r);
  g.lineTo(-r, 0);
  g.closePath();
  g.fillPath();
  g.strokePath();
  const q = scene.add.text(0, 0, '?', { fontFamily: FONT, fontSize: `${Math.max(12, Math.round(r))}px`, color });
  q.setOrigin(0.5, 0.5);
  into.add(q);
}

/**
 * A shot in flight: its kind's icon pointing where it flies over a disc that brightens as it
 * nears, its damage, the turns until it lands in a ring (solid on its landing turn), and the icon
 * of the card that stops it, lit when the ship it flies at holds one. Drawn from (0, 0) rightward,
 * about SHOT.w wide. Returns the ring that pulses round a shot landing on you this turn, for
 * update() to beat, or null.
 *
 * `landing`: what your draft does to a shot landing on you this turn (forecast), in the one mark, a
 * dashed box, where the counter's icon goes. Stopped: the glyph of what stops it, a card's or your
 * move's, and its damage struck through. A shield: how much it takes off. Pinned: the Tackle that
 * stops your move from dodging it, in the enemy's color, with no box, since your draft changes nothing.
 */
export function drawShotMark(scene: Phaser.Scene, into: Phaser.GameObjects.Container, s: ShotView, mine: boolean, lit: boolean, landing: Landing | null = null) {
  const kind = CARDS[s.card].kind!;
  const color = P.kind[kind];
  const soon = Math.min(2, Math.max(0, s.landsIn));
  const stopped = !!landing?.stop;
  const urgent = soon === 0 && !mine && !stopped;
  const look = mine ? NEARING[1] : NEARING[soon];
  let halo: Phaser.GameObjects.Graphics | null = null;
  if (urgent) {
    halo = scene.add.graphics({ x: 8, y: 0 });
    halo.lineStyle(2, hex(P.bright));
    halo.strokeCircle(0, 0, 11);
    into.add(halo);
  }
  const g = scene.add.graphics();
  into.add(g);
  g.fillStyle(hex(color), stopped ? look.disc * 0.4 : look.disc);
  g.fillCircle(8, 0, 11);
  kindIcon(g, kind, 8, 0, 15, hex(color), stopped ? look.icon * 0.5 : look.icon, !mine);
  const t = scene.add.text(21, 0, String(s.damage), {
    fontFamily: FONT,
    fontSize: '15px',
    color: stopped ? P.dim : urgent ? P.bright : color,
    stroke: P.page,
    strokeThickness: 3,
  });
  t.setOrigin(0, 0.5);
  into.add(t);
  const ring = 21 + t.width + 11;
  timeBadge(scene, into, ring, 0, s.landsIn, urgent ? P.bright : stopped ? P.dim : color);
  let slot = ring + 20; // the middle of what comes after the ring: the counter's icon, or what your draft does
  const mark = (w: number) => bandBox(g, slot - 10, -10, w, 20, hex(P.bright), { dashed: true, width: 1.2, radius: 3 });
  if (landing?.stop) {
    const strike = scene.add.graphics(); // over the damage, not under its outline
    into.add(strike);
    strike.lineStyle(2, hex(P.you));
    strike.lineBetween(19, 0, 23 + t.width, 0);
    if (landing.stop === 'move') effectIcon(g, { verb: 'move', bands: 1, next: false }, slot, 0, 14, hex(P.you));
    else counterIcon(g, kind, slot, 0, 14, hex(P.you));
    mark(20);
    return halo;
  }
  if (landing?.blocked) {
    effectIcon(g, { verb: 'block', amount: landing.blocked }, slot - 2, 2, 12, hex(P.you));
    const less = scene.add.text(slot + 6, 0, fill(F.shieldOff, { blocked: landing.blocked }), { fontFamily: FONT, fontSize: '13px', color: P.you, stroke: P.page, strokeThickness: 3 });
    less.setOrigin(0, 0.5);
    into.add(less);
    mark(less.width + 22);
    slot += less.width + 22;
  } else if (CARD_ORDER.some((id) => counters(CARDS[id]) === kind)) {
    counterIcon(g, kind, slot, 0, 14, hex(lit ? (mine ? P.enemy : P.you) : P.off));
    slot += 20;
  }
  if (landing?.pinned) tackleIcon(g, slot, 0, 13, hex(P.enemy));
  return halo;
}
