/**
 * A file's code without its comments: its syntax tree with every position left out, so two versions
 * that differ only in comments, blank lines or indentation give the same tree. scripts/same-code.mjs runs it.
 */
import { parseAst } from 'vite';

/** The keys that say where a node sits in the text, not what it is. */
const POSITIONS = new Set(['start', 'end', 'range', 'loc']);

/** The parser's dialect for a file, by its extension. */
const langOf = (file: string) => (file.endsWith('.d.ts') ? 'dts' : /\.[cm]?ts$/.test(file) ? 'ts' : 'js');

/** `text`'s syntax tree as JSON, positions left out. Throws if it doesn't parse. */
export function codeTree(file: string, text: string): string {
  return JSON.stringify(parseAst(text, { lang: langOf(file) }), (key, value) => (POSITIONS.has(key) ? undefined : value));
}

/** Whether two versions of `file` hold the same code, whatever their comments and layout. */
export function sameCode(file: string, before: string, after: string): boolean {
  return codeTree(file, before) === codeTree(file, after);
}
