/**
 * Filling in the sentences of src/data/text.ts: `fill` puts values in a sentence's slots, and the
 * helpers join lists and pick "a" or "an" with the words the text file gives them. No Phaser, so
 * the rules, the screens and the tests share it.
 */
import { TEXT } from '../data/text';
import { CARDS, type CardId } from '../data/tuning';

/** A value for a slot: a number, or words. */
export type SlotValue = string | number;

type SlotName<S extends string> = S extends `s:${infer Name}` ? Name : S;
/** The slots a sentence uses: 'Grows by {paid}.' uses paid, and '{n} shot{s:n}' uses n. */
export type Slots<T extends string> = T extends `${string}{${infer Slot}}${infer Rest}` ? SlotName<Slot> | Slots<Rest> : never;
/**
 * A sentence's values: one for each slot it uses, so a slot its caller leaves unfilled is a type
 * error (tests/text.test.ts runs the typecheck). Values it doesn't use may come along, so a sentence
 * can drop a slot without a change to its caller. A sentence with no slots needs none.
 */
type Values<T extends string> = [Slots<T>] extends [never] ? [values?: Record<string, SlotValue>] : [values: { [K in Slots<T>]: SlotValue } & Record<string, SlotValue>];

/**
 * A sentence with its slots filled: `{name}` takes values.name, and `{s:name}` adds an s unless
 * values.name is 1. Throws on a slot it has no value for, rather than show it raw.
 */
export function fill<T extends string>(template: T, ...[values]: Values<T>): string {
  return template.replace(/\{(s:)?(\w+)\}/g, (_, plural: string | undefined, key: string) => {
    const v = values?.[key];
    if (v === undefined) throw new Error(`No value for {${key}} in "${template}"`);
    return plural ? (Number(v) === 1 ? '' : 's') : String(v);
  });
}

/** "a, b and c". */
export function joinAnd(items: readonly string[]): string {
  return joinLast(items, TEXT.list.and);
}

/** "a, b or c". */
export function joinOr(items: readonly string[]): string {
  return joinLast(items, TEXT.list.or);
}

function joinLast(items: readonly string[], last: string): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(TEXT.list.comma)}${last}${items[items.length - 1]}`;
}

/** Joined with commas alone: "a, b, c". */
export const joinCommas = (items: readonly string[]) => items.join(TEXT.list.comma);

/** The first letter in capitals. */
export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** A card's name with "a" or "an". */
export function aCard(id: CardId): string {
  const name = CARDS[id].name;
  return fill(/^[AEIOU]/.test(name) ? TEXT.article.an : TEXT.article.a, { name });
}
