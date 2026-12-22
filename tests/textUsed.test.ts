/**
 * Every sentence in TEXT is read somewhere: a sentence no code reads is left behind by a change, and
 * would go on being reworded for nothing. This reads the code in src (but the dev panel, which lists
 * every sentence), scripts and promo as syntax trees, follows each name given to a part of TEXT
 * (`const J = TEXT.jump`), and counts what each access reaches: `J.nextNote` reads one sentence, and
 * `J.outcomes[kind]`, or a part handed on whole (`describe(J.outcomes)`), reads all of that part.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parseSync } from 'vite';
import { expect, it } from 'vitest';
import { TEXT } from '../src/data/text';
import { listTexts } from '../src/dev/texts';

const ROOTS = ['src', 'scripts', 'promo'];
const SKIP = ['src/data/text.ts', 'src/dev/'];

/** A syntax tree node, as the parser gives it. */
type Node = { type: string; [field: string]: unknown };
/** A part of TEXT, as the keys that lead to it from TEXT. */
type Path = string[];

const isNode = (v: unknown): v is Node => typeof v === 'object' && v !== null && typeof (v as Node).type === 'string';
const kids = (n: Node): [string, Node][] =>
  Object.entries(n).flatMap(([field, v]) => (Array.isArray(v) ? v : [v]).filter(isNode).map((kid): [string, Node] => [field, kid]));

const partAt = (path: Path): unknown => path.reduce<unknown>((part, key) => (part as Record<string, unknown> | undefined)?.[key], TEXT);
/** A part with keys of its own: a group of sentences, not one sentence or a list. */
const isGroup = (path: Path) => {
  const part = partAt(path);
  return typeof part === 'object' && part !== null && !Array.isArray(part);
};

function codeFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return codeFiles(path);
    return /\.(ts|mjs)$/.test(name) && !SKIP.some((s) => path.startsWith(s)) ? [path] : [];
  });
}

/** The names a file gives to parts of TEXT, each with every part it is given in the file. */
type Names = Map<string, Path[]>;

/** The parts of TEXT an expression stands for: TEXT, a name given to a part, or a key of one. */
function resolve(n: Node, names: Names): Path[] {
  if (n.type === 'Identifier') return n.name === 'TEXT' ? [[]] : (names.get(n.name as string) ?? []);
  if (n.type !== 'MemberExpression') return [];
  const p = n.property as Node;
  const key = !n.computed ? (p.name as string) : p.type === 'Literal' ? String(p.value) : null;
  if (key === null) return [];
  return resolve(n.object as Node, names).flatMap((path) => (isGroup(path) && Object.hasOwn(partAt(path) as object, key) ? [[...path, key]] : []));
}

/** Adds the names given to parts of TEXT under `n` to `names`: `const J = TEXT.jump`, `const { help: H } = TEXT`. */
function learnNames(n: Node, names: Names) {
  if (n.type === 'VariableDeclarator' && isNode(n.init)) {
    const parts = resolve(n.init, names);
    const id = n.id as Node;
    if (id.type === 'Identifier') names.set(id.name as string, [...(names.get(id.name as string) ?? []), ...parts]);
    if (id.type === 'ObjectPattern') {
      for (const prop of id.properties as Node[]) {
        const value = prop.value as Node | undefined;
        if (prop.type === 'Property' && !prop.computed && value?.type === 'Identifier') {
          names.set(value.name as string, parts.map((path) => [...path, (prop.key as Node).name as string]));
        }
      }
    }
  }
  for (const [, kid] of kids(n)) learnNames(kid, names);
}

/** Code that names no part of TEXT: imports, types, keys, and the name a declaration gives. */
function namesNothing(n: Node, parent: Node | null, field: string): boolean {
  if (n.type === 'ImportDeclaration') return true;
  if (n.type.startsWith('TS') && !['TSAsExpression', 'TSNonNullExpression', 'TSSatisfiesExpression'].includes(n.type)) return true;
  const isKey = (parent?.type === 'MemberExpression' && field === 'property' && !parent.computed) || (parent?.type === 'Property' && field === 'key' && !parent.computed);
  return isKey || (parent?.type === 'VariableDeclarator' && field === 'id');
}

/**
 * Whether the member access around an expression reads further into its parts: a key of the part, or
 * a key a group lacks, which means the name stands for something else there (`F.gap` with `F = FACEOFF`).
 * A list's own keys (`.map`, `.length`) read the whole list.
 */
function goesDeeper(parts: Path[], parent: Node | null, field: string, names: Names): boolean {
  if (parent?.type !== 'MemberExpression' || field !== 'object') return false;
  if (resolve(parent, names).length) return true;
  return !parent.computed && parts.every(isGroup);
}

/** The parts of TEXT one file's code reads: each expression that stands for a part and goes no deeper into it reads all of it. */
function partsRead(file: string): Path[] {
  const program = parseSync(file, readFileSync(file, 'utf8')).program as unknown as Node;
  const names: Names = new Map();
  learnNames(program, names);
  const visit = (n: Node, parent: Node | null, field: string): Path[] => {
    if (namesNothing(n, parent, field)) return [];
    const parts = resolve(n, names);
    const declared = parent?.type === 'VariableDeclarator' && field === 'init';
    const here = parts.length && !declared && !goesDeeper(parts, parent, field, names) ? parts : [];
    return [...here, ...kids(n).flatMap(([f, kid]) => visit(kid, n, f))];
  };
  return visit(program, null, '');
}

it('reads every sentence in TEXT somewhere', () => {
  const read = ROOTS.flatMap(codeFiles).flatMap(partsRead).map((path) => path.join('.'));
  const isRead = (sentence: string) => read.some((part) => part === '' || sentence === part || sentence.startsWith(`${part}.`));
  const unread = listTexts()
    .map((s) => s.path.replace(/^TEXT\.?/, ''))
    .filter((sentence) => !isRead(sentence));
  expect(unread).toEqual([]);
});
