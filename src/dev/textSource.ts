/**
 * Finds and rewrites the sentences in the source of src/data/text.ts by their path in TEXT (for
 * example TEXT.fight.cant), from its syntax tree, leaving comments and layout alone. The dev server
 * saves the dev panel's words with it, and refuses an edit that changes a sentence's slots.
 */
import { parseAst } from 'vite';
import { describeSlotChange, slotChange } from '../rules/slots';

/** A string literal in the source: where it sits, and the string it makes. */
export interface StringLiteral {
  start: number;
  end: number;
  value: string;
}

/** The parts of a syntax tree node this reads. */
interface Node {
  type: string;
  start: number;
  end: number;
  [field: string]: unknown;
}

/** Every string literal in the file's top-level constants, by path: TEXT.title.pitch, TEXT.callsign.first.0. */
export function findStringLiterals(src: string): Map<string, StringLiteral> {
  const found = new Map<string, StringLiteral>();
  const walk = (node: Node | null, path: string) => {
    if (!node) return;
    if (node.type === 'TSAsExpression' || node.type === 'TSSatisfiesExpression') return walk(node.expression as Node, path);
    if (node.type === 'Literal' && typeof node.value === 'string') found.set(path, { start: node.start, end: node.end, value: node.value });
    if (node.type === 'ArrayExpression') (node.elements as (Node | null)[]).forEach((el, i) => walk(el, `${path}.${i}`));
    if (node.type === 'ObjectExpression') {
      for (const prop of node.properties as Node[]) {
        const key = prop.key as Node;
        const name = key.type === 'Identifier' ? key.name : key.value;
        if (prop.type === 'Property' && !prop.computed) walk(prop.value as Node, `${path}.${String(name)}`);
      }
    }
  };
  for (const statement of parseAst(src, { lang: 'ts' }).body as unknown as Node[]) {
    const declaration = (statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement) as Node | null;
    if (declaration?.type !== 'VariableDeclaration') continue;
    for (const d of declaration.declarations as Node[]) {
      const id = d.id as Node;
      if (id.type === 'Identifier') walk(d.init as Node | null, String(id.name));
    }
  }
  return found;
}

/** `value` as a string literal, in the quote mark that needs fewer escapes (single on a tie). */
export function quoted(value: string): string {
  const count = (mark: string) => value.split(mark).length - 1;
  const mark = count("'") > count('"') ? '"' : "'";
  const escaped = value
    .replace(/\\/g, '\\\\')
    .replaceAll(mark, `\\${mark}`)
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t');
  return `${mark}${escaped}${mark}`;
}

/** The source with each edit's sentence replaced. Throws on a path with no sentence, or an edit that changes a sentence's slots. */
export function applyEdits(src: string, edits: { path: string; value: string }[]): string {
  const literals = findStringLiterals(src);
  const byPath = new Map(edits.map((e) => [e.path, e.value]));
  const spans = [...byPath].map(([path, value]) => {
    const lit = literals.get(path);
    if (!lit) throw new Error(`text.ts has no sentence at ${path}`);
    if (typeof value !== 'string') throw new Error(`${path}: ${String(value)} is not a sentence`);
    const change = slotChange(lit.value, value);
    if (change) throw new Error(`${path}: keep its slots: this ${describeSlotChange(change)}`);
    return { ...lit, text: value === lit.value ? src.slice(lit.start, lit.end) : quoted(value) };
  });
  spans.sort((a, b) => b.start - a.start);
  let out = src;
  for (const s of spans) out = out.slice(0, s.start) + s.text + out.slice(s.end);
  return out;
}
