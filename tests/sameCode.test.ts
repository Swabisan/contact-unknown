/** The comments-only check behind `npm run same-code`: comments and layout pass, any change to the code fails. */
import { describe, expect, it } from 'vitest';
import { sameCode } from '../scripts/same-code-tree';

const BEFORE = `/** Adds. */
export function add(a: number, b: number): number {
  return a + b; // the sum
}
const name = 'one';
`;

describe('same code', () => {
  it('passes a change to comments, blank lines and indentation', () => {
    const after = `/**
 * Adds two numbers.
 */
export function add(a: number, b: number): number {

    return a + b;
}
// A name.
const name = 'one';
`;
    expect(sameCode('add.ts', BEFORE, after)).toBe(true);
  });

  it('fails a changed string, operator, type or name', () => {
    const changes = [
      ["'one'", "'two'"],
      ['a + b', 'a - b'],
      ['b: number', 'b: string'],
      ['function add', 'function plus'],
    ];
    for (const [from, to] of changes) expect(sameCode('add.ts', BEFORE, BEFORE.replace(from, to)), to).toBe(false);
  });

  it('reads .mjs as JavaScript, and throws on what does not parse', () => {
    expect(sameCode('run.mjs', 'const a = 1; // one', '// one\nconst a = 1;')).toBe(true);
    expect(() => sameCode('run.mjs', 'const a = 1;', 'const = 1;')).toThrow();
  });
});
