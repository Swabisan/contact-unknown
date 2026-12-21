/**
 * The log, on the right: the fight's lines from the newest up, as many as fit, each in its side's color,
 * and every card a line names underlined faintly over a spot that shows its details. logSpots.ts lays
 * the lines and names out.
 */
import type * as Phaser from 'phaser';
import { TEXT } from '../data/text';
import type { CardId } from '../data/tuning';
import type { NamedCard, PlayerView, Side } from '../rules/types';
import { fill } from '../rules/words';
import { LOG } from './fightLayout';
import type { Rect } from './geometry';
import { lineTone, logIds, placeNames } from './logSpots';
import { hex, P, paletteName } from './palette';
import { sfx } from './sfx';
import { addGraphics, addRect, addText } from './ui';

type Container = Phaser.GameObjects.Container;

const F = TEXT.fight;

/** The lines: from `x`, wrapped at `wrap`, `gap` apart, the newest `bottom` above the column's bottom, none above `top`. */
const LINES = { x: LOG.x + 12, wrap: LOG.w - 22, gap: 3, bottom: 10, top: 44 };

/** What the log needs of the fight screen. */
export interface LogHost {
  /** A card a line names: it shows its details on hover, and `focus` lets the arrows and Tab reach it. */
  spot(id: string, area: Rect, card: CardId, owner: Side | null, focus: boolean): void;
}

/** The log column, into `layer`: its heading, the keys it reminds you of, and the lines of your view's log. */
export function drawLog(scene: Phaser.Scene, layer: Container, v: PlayerView, host: LogHost) {
  addRect(scene, layer, LOG.x, LOG.y, LOG.w, LOG.h, hex(P.panel), hex(P.edge));
  addText(scene, layer, LINES.x, 17, F.log, 15, P.bright);
  const sound = sfx.muted ? TEXT.keys.off : TEXT.keys.on;
  const keys = `${import.meta.env.DEV ? `P ${paletteName()}   ` : ''}${fill(F.logKeys, { sound })}`;
  const keyLine = addText(scene, layer, 0, 18, keys, 12, P.dim);
  keyLine.setX(LOG.x + LOG.w - 12 - keyLine.width);
  const ids = logIds(v.log);
  let y = LOG.y + LOG.h - LINES.bottom;
  for (let i = v.log.length - 1; i >= 0; i--) {
    const line = v.log[i];
    const { who, tone } = lineTone(line, v.side);
    const t = addText(scene, layer, LINES.x, 0, fill(F.logLine, { turn: line.turn, who, text: line.text }), 12, tone, LINES.wrap);
    y -= t.height + LINES.gap;
    if (y < LINES.top) {
      t.destroy();
      break;
    }
    t.setY(y);
    drawNames(scene, layer, t, line.cards, tone, ids[i], host);
  }
}

/** A spot and a faint underline under each card a line names, measured in the text's own font across its wrapping. */
function drawNames(scene: Phaser.Scene, layer: Container, t: Phaser.GameObjects.Text, named: NamedCard[], color: string, id: string, host: LogHost) {
  if (!named.length) return;
  const lines = t.getWrappedText();
  const placed = placeNames(t.text, lines, named);
  if (!placed) return;
  const lineH = t.height / lines.length;
  const width = (s: string) => t.context.measureText(s).width;
  const g = addGraphics(scene, layer);
  for (const { card, side, k, pieces } of placed) {
    pieces.forEach(({ line, from, to }, n) => {
      const text = lines[line];
      const r = { x: t.x + width(text.slice(0, from)), y: t.y + line * lineH, w: width(text.slice(from, to + 1).trimEnd()), h: lineH };
      g.lineStyle(1, hex(color), 0.45);
      g.lineBetween(r.x, r.y + r.h - 1, r.x + r.w, r.y + r.h - 1);
      host.spot(`${id}:${k}`, r, card, side, n === 0);
    });
  }
}
