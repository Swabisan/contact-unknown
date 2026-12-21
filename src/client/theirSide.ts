/**
 * Their side of the fight's viewport: who they are, their hull, the threat and your sensors along the top,
 * their deck list down the left, their hand and energy along the bottom. What your sensors can't show yet
 * lies under static, captioned with the band that shows it; each of their cards shown hangs its details on
 * a spot. fightPanels.ts decides what is hidden and how the threat reads.
 */
import type * as Phaser from 'phaser';
import { TEXT } from '../data/text';
import { HULLS, RANGE_NAMES, TUNING, type CardId } from '../data/tuning';
import { pilotTag } from '../rules/describe';
import type { Forecast } from '../rules/forecast';
import type { PlayerView } from '../rules/types';
import { fill } from '../rules/words';
import { drawDeckLine, drawMiniCard } from './cardFace';
import { AREA, CONTACT, OMINOUS, ominousRoom, SENSORS, SENSOR_SCREENS, THEIR_ENERGY, THEIR_HAND, VIEW } from './fightLayout';
import { pipStates, threatShift } from './fightPanels';
import type { Rect } from './geometry';
import { bandBox } from './icons';
import { hex, mix, P } from './palette';
import { deckLines, heldText, revealsText, staticCaption } from './screenText';
import type { SensorStatic } from './sensorStatic';
import { addBar, addGraphics, addRect, addText, energyPips } from './ui';

const F = TEXT.fight;

/** What their side needs of the fight screen. */
export interface TheirSideHost {
  /** The patches of static over what your sensors can't show yet. */
  static: SensorStatic;
  /**
   * Variant B's line beside the contact (PVP.ominous, in a fight against another player), once it has started:
   * it takes the line drawn empty, and how many characters fit it, to type its words in.
   */
  ominous: ((line: Phaser.GameObjects.Text, room: number) => void) | null;
  /** One of their cards, shown here: it shows its details on hover, and focus reaches it. */
  spot(id: string, area: Rect, card: CardId): void;
}

/** One render of their side: where it draws, your view, and what your draft would do (the band their cards fire from, the threat). */
interface Ctx {
  scene: Phaser.Scene;
  layer: Phaser.GameObjects.Container;
  v: PlayerView;
  fc: Forecast;
  host: TheirSideHost;
}

/** Their side, into `layer`, for your view `v` and the forecast of your draft. */
export function drawTheirSide(scene: Phaser.Scene, layer: Phaser.GameObjects.Container, v: PlayerView, fc: Forecast, host: TheirSideHost) {
  const c = { scene, layer, v, fc, host };
  drawContact(c);
  drawDeckList(c);
  drawHand(c);
  drawEnergy(c);
}

const label = (c: Ctx, x: number, y: number, s: string, size: number, color: string = P.text, wrap?: number) =>
  addText(c.scene, c.layer, x, y, s, size, color, wrap);

/**
 * Along the top: who it is (and in variant B, against another player, a hunch about it typed in), its hull, the threat,
 * in the enemy's color from the first round; pink is for what sensors show.
 */
function drawContact(c: Ctx) {
  const { v } = c;
  const e = v.enemy;
  const hull = e.hullClass ? HULLS[e.hullClass] : null;
  const contact = { pilot: e.pilot ? pilotTag(e.pilot) : F.unknownPilot, hull: hull ? hull.name.toUpperCase() : F.unknownHull };
  const named = label(c, CONTACT.x, CONTACT.y, fill(F.contact, contact), CONTACT.size, P.enemy);
  if (c.host.ominous) {
    // Smaller, on the contact line's baseline, after a gap. A row of digits measures the font's characters at this
    // size, for the room up to their hull; then the line goes empty, for the cue to type its words in.
    const probe = '0'.repeat(10);
    const line = label(c, named.x + named.width + OMINOUS.gap, 0, probe, OMINOUS.size, P.enemy);
    const room = ominousRoom(line.x, line.width / probe.length);
    line.setY(named.y + named.height - line.height).setText('');
    c.host.ominous(line, room);
  }
  // Their hull is sensor information: static over the bar and its number until the sensors show it.
  const theirs = AREA.theirHull;
  label(c, theirs.x + 4, theirs.y + 6, F.hull, 13, P.dim);
  if (e.hp !== null && e.maxHp !== null) {
    addBar(c.scene, c.layer, theirs.x + 46, theirs.y + 6, 150, 14, e.hp, e.maxHp, P.enemy);
    label(c, theirs.x + 202, theirs.y + 5, fill(F.hp, { hp: e.hp, max: e.maxHp }), 13);
  } else c.host.static.add(c.layer, SENSOR_SCREENS.hull, staticCaption(TUNING.reveal.hull));
  drawThreat(c, e.threat, c.fc.threat ?? e.threat);
  const seen = revealsText(0, v.revealLevel);
  label(c, SENSORS.x, SENSORS.y, fill(F.sensors, { level: v.revealLevel, max: TUNING.reveal.max, band: RANGE_NAMES[v.range], seen }), 12, P.intel);
  const held = heldText(e.tackle, TEXT.tackle.their);
  if (held) label(c, AREA.onThem.x + 4, AREA.onThem.y + 4, fill(F.onThem, { tackle: held }), 12, P.you, AREA.onThem.w - 6);
}

/** The threat number, top right: '?' until their hand shows; when your draft changes it, "now → projected" in a dashed box. */
function drawThreat(c: Ctx, now: number | null, then: number | null) {
  const { x: left, y: top } = AREA.threat;
  const shift = threatShift(now, then);
  if (!shift) {
    label(c, left + 8, top + 8, F.threat, 13, P.dim);
    label(c, left + 68, top + 4, now === null ? F.unknownThreat : String(now), 20, now === null ? P.dim : P.enemy);
    return;
  }
  const was = label(c, 0, top + 8, String(shift.now), 14, P.dim);
  const arrow = label(c, 0, top + 7, F.threatTo, 14, P.dim);
  const is = label(c, 0, top + 4, String(shift.then), 20, P.enemy);
  const width = was.width + 6 + arrow.width + 10 + is.width + 4;
  const x = Math.min(left + 68, VIEW.x + VIEW.w - 12 - width);
  label(c, x - 60, top + 8, F.threat, 13, P.dim);
  was.setX(x);
  arrow.setX(x + was.width + 6);
  is.setX(arrow.x + arrow.width + 10);
  bandBox(addGraphics(c.scene, c.layer), is.x - 5, is.y - 1, is.width + 10, is.height + 2, hex(P.bright), { dashed: true, radius: 3 });
}

/**
 * Their deck list, left: framed in intel pink once the sensors show it. Their cards fire from the band
 * your draft would leave, as yours do: the band the forecast gives, marked when it moved.
 */
function drawDeckList(c: Ctx) {
  const list = c.v.enemy.deckList;
  const deck = AREA.theirDeck;
  addRect(c.scene, c.layer, deck.x, deck.y, deck.w, deck.h, hex(P.space), list ? mix(P.space, P.intel, 0.45) : hex(P.grid), 1, 0.85);
  label(c, deck.x + 8, deck.y + 6, F.deckList, 12, list ? P.intel : P.dim);
  if (!list) {
    c.host.static.add(c.layer, SENSOR_SCREENS.deckList, staticCaption(TUNING.reveal.deckList));
    return;
  }
  deckLines(list).forEach(({ id, line }, i) => {
    const cy = deck.y + 34 + i * 19;
    drawDeckLine(c.scene, c.layer, id, line, deck.x + 8, cy, deck.w - 16, c.fc.range, c.fc.why !== null);
    c.host.spot(`list:${i}`, { x: deck.x + 4, y: cy - 9, w: deck.w - 8, h: 18 }, id);
  });
}

/** Their hand along the bottom: each card once the sensors show them, static over each until then. */
function drawHand(c: Ctx) {
  const e = c.v.enemy;
  const hand = THEIR_HAND;
  label(c, hand.label.x, hand.label.y, F.hand, 12, e.hand ? P.intel : P.dim);
  for (let i = 0; i < e.handCount; i++) {
    const card = { x: hand.x + i * hand.step, y: hand.y, w: hand.w, h: hand.h };
    if (e.hand) {
      drawMiniCard(c.scene, c.layer, e.hand[i], card.x, card.y, card.w, card.h, c.fc.range, c.fc.why !== null);
      c.host.spot(`them:${i}`, card, e.hand[i]);
    } else c.host.static.add(c.layer, card, i === 0 ? staticCaption(TUNING.reveal.hand) : undefined);
  }
}

/** Their energy, right of their hand, once the sensors show it. */
function drawEnergy(c: Ctx) {
  const { energy } = c.v.enemy;
  const at = THEIR_ENERGY;
  label(c, at.x, at.y - 18, F.energy, 12, energy === null ? P.dim : P.intel);
  if (energy === null) c.host.static.add(c.layer, SENSOR_SCREENS.energy);
  else energyPips(addGraphics(c.scene, c.layer), at.x, at.y + 2, pipStates(energy), 6, P.enemy);
}
