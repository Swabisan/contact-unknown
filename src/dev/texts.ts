/**
 * Every sentence in src/data/text.ts, addressed by its path in TEXT (for example TEXT.fight.cant).
 * The dev panel reads and changes them through these. Changing one changes the live TEXT object,
 * so each screen shows it the next time it draws it.
 */
import { TEXT } from '../data/text';
import { leaves, parentAt, type Leaf } from './paths';

const ROOTS = { TEXT };

export type Sentence = Leaf<string>;

export function listTexts(): Sentence[] {
  return leaves(ROOTS, (v): v is string => typeof v === 'string');
}

export function getText(path: string): string {
  const [obj, key] = parentAt(ROOTS, path);
  const v = obj[key];
  if (typeof v !== 'string') throw new Error(`no sentence at ${path}`);
  return v;
}

export function setText(path: string, value: string) {
  const [obj, key] = parentAt(ROOTS, path);
  if (typeof obj[key] !== 'string') throw new Error(`no sentence at ${path}`);
  obj[key] = value;
}
