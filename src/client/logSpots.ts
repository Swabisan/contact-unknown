/**
 * The fight log as the screen lays it out: each line's focus id and tone, and where each card a line
 * names falls across its wrapping, so a spot under the name shows the card's details. No Phaser;
 * fightLog.ts draws it.
 */
import { TEXT } from '../data/text';
import { CARDS } from '../data/tuning';
import type { LogLine, NamedCard, Side } from '../rules/types';
import { P } from './palette';

const F = TEXT.fight;

/** Each line's id, by its round and its place in the round, so a name keeps its focus while the log grows. */
export function logIds(log: readonly LogLine[]): string[] {
  return log.map((l, i) => `log:${l.turn}:${log.slice(0, i).filter((o) => o.turn === l.turn).length}`);
}

/** Who a line is about, as its words name them (nobody for the range and the like), and its color: yours, theirs or dim. */
export function lineTone(line: LogLine, side: Side): { who: string; tone: string } {
  if (line.actor === null) return { who: '', tone: P.dim };
  return line.actor === side ? { who: F.logYou, tone: P.you } : { who: F.logEnemy, tone: P.enemy };
}

/** A piece of a card's name on one wrapped line: the line, and the first and last of its characters there. */
export interface NamePiece {
  line: number;
  from: number;
  to: number;
}

/** A card a log line names, its place `k` in the line's list of names, and the pieces of its name, one a wrapped line. */
export interface PlacedName extends NamedCard {
  k: number;
  pieces: NamePiece[];
}

/**
 * Where each card in `named` falls in `text`, wrapped into `lines`: each name found after the one before.
 * Null when wrapping did more than break lines, so the names stay plain.
 */
export function placeNames(text: string, lines: readonly string[], named: readonly NamedCard[]): PlacedName[] | null {
  if (lines.join('') !== text) return null;
  const where = lines.flatMap((l, li) => Array.from({ length: l.length }, (_, col) => [li, col] as const)); // each character's line and column
  const placed: PlacedName[] = [];
  let from = 0;
  named.forEach(({ card, side }, k) => {
    const name = CARDS[card].name;
    const at = text.indexOf(name, from);
    if (at < 0) return;
    from = at + name.length;
    const pieces = new Map<number, NamePiece>();
    for (let ci = at; ci < at + name.length; ci++) {
      const [line, col] = where[ci];
      pieces.set(line, { line, from: pieces.get(line)?.from ?? col, to: col });
    }
    placed.push({ card, side, k, pieces: [...pieces.values()] });
  });
  return placed;
}
