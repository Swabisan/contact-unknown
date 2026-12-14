/**
 * Finds and rewrites number literals in the source of src/data/tuning.ts by their
 * config path (for example CARDS.laser.damage), leaving comments and layout alone.
 * Plain string work: the dev server uses it to save the dev panel's changes.
 *
 * It reads only what tuning.ts uses: `const NAME = { ... }` with nested objects and
 * arrays, number literals (a leading minus included), strings and comments.
 * `export const A = B;` makes B's numbers show up under A, as CARDS = CARD_TABLE does.
 */

export interface NumberLiteral {
  start: number;
  end: number;
  value: number;
}

interface Frame {
  path: string[] | null; // null: not inside a const's value (an interface body, say)
  isArray: boolean;
  index: number; // arrays: the element being read
  key: string | null; // objects: the key being read
}

export function findNumberLiterals(src: string): Map<string, NumberLiteral> {
  const aliases = new Map<string, string>();
  for (const m of src.matchAll(/export const (\w+)\b[^=;]*=\s*(\w+)\s*;/g)) aliases.set(m[2], m[1]);

  const found = new Map<string, NumberLiteral>();
  const repeated = new Set<string>();
  const stack: Frame[] = [];
  let root: string | null = null;
  let lastWord = '';
  let lastSignificant = ''; // the last character that was not space or a comment
  let i = 0;

  const nextChar = (from: number) => {
    while (from < src.length && /\s/.test(src[from])) from++;
    return src[from] ?? '';
  };
  const childPath = (): string[] | null => {
    const top = stack[stack.length - 1];
    if (!top) return root ? [aliases.get(root) ?? root] : null;
    const key = top.isArray ? String(top.index) : top.key;
    return top.path && key !== null ? [...top.path, key] : null;
  };

  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (src.startsWith('//', i)) {
      i = src.indexOf('\n', i) === -1 ? src.length : src.indexOf('\n', i);
      continue;
    }
    if (src.startsWith('/*', i)) {
      i = src.indexOf('*/', i) === -1 ? src.length : src.indexOf('*/', i) + 2;
      continue;
    }
    const top = stack[stack.length - 1];
    if (ch === "'" || ch === '"' || ch === '`') {
      let j = i + 1;
      while (j < src.length && src[j] !== ch) j += src[j] === '\\' ? 2 : 1;
      if (top && !top.isArray && nextChar(j + 1) === ':') top.key = src.slice(i + 1, j);
      i = j + 1;
      lastSignificant = ch;
      continue;
    }
    const word = /^[A-Za-z_$][\w$]*/.exec(src.slice(i, i + 80));
    if (word) {
      const w = word[0];
      if (stack.length === 0) {
        if (lastWord === 'const') root = w;
        if (['interface', 'type', 'function', 'class', 'enum'].includes(w)) root = null;
      } else if (!top.isArray && nextChar(i + w.length) === ':') {
        top.key = w;
      }
      lastWord = w;
      i += w.length;
      lastSignificant = 'a';
      continue;
    }
    const num = /^\d+(\.\d+)?([eE][-+]?\d+)?/.exec(src.slice(i, i + 40));
    if (num) {
      let start = i;
      if (lastSignificant === '-') {
        start = src.lastIndexOf('-', i);
      }
      const path = childPath();
      if (stack.length > 0 && path) {
        const id = path.join('.');
        if (found.has(id)) repeated.add(id);
        found.set(id, { start, end: i + num[0].length, value: Number(src.slice(start, i + num[0].length).replace(/\s/g, '')) });
      }
      i += num[0].length;
      lastSignificant = '0';
      continue;
    }
    if (ch === '{' || ch === '[') {
      stack.push({ path: childPath(), isArray: ch === '[', index: 0, key: null });
    } else if (ch === '}' || ch === ']') {
      stack.pop();
    } else if (ch === ',' && top) {
      if (top.isArray) top.index++;
      else top.key = null;
    } else if (ch === ';' && stack.length === 0) {
      root = null;
    }
    lastSignificant = ch;
    i++;
  }
  for (const id of repeated) found.delete(id); // ambiguous: never rewrite a guess
  return found;
}

/** Up to 4 decimals, so 0.1 + 0.2 is written as 0.3. */
export function formatNumber(v: number): string {
  return String(Number(v.toFixed(4)));
}

export function applyEdits(src: string, edits: { path: string; value: number }[]): string {
  const literals = findNumberLiterals(src);
  const byPath = new Map(edits.map((e) => [e.path, e.value]));
  const spans = [...byPath].map(([path, value]) => {
    const lit = literals.get(path);
    if (!lit) throw new Error(`tuning.ts has no single number at ${path}`);
    if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`${path}: ${value} is not a number`);
    return { ...lit, text: formatNumber(value) };
  });
  spans.sort((a, b) => b.start - a.start);
  let out = src;
  for (const s of spans) out = out.slice(0, s.start) + s.text + out.slice(s.end);
  return out;
}
