/**
 * The text file (src/data/text.ts): every sentence's slots are well formed, and none can reach the
 * screen raw. A slot a sentence uses but its caller doesn't fill is a type error (fill's types read
 * the slots from the sentence itself), so the last test runs the typecheck over the whole project:
 * add a slot to a sentence without filling it, and `npm test` fails here, naming the caller.
 */
import { describe, expect, it } from 'vitest';
import { TEXT } from '../src/data/text';
import { CARDS } from '../src/data/tuning';
import { cardText } from '../src/rules/describe';
import { fill, joinAnd, joinOr } from '../src/rules/words';

/** Every sentence in the text file, by its path ("jump.outcomes.kill"). */
function sentences(node: unknown, path = ''): [string, string][] {
  if (typeof node === 'string') return [[path, node]];
  return Object.entries(node as Record<string, unknown>).flatMap(([key, value]) => sentences(value, path ? `${path}.${key}` : key));
}

const SLOT = /\{(s:)?(\w+)\}/g;

/** The one Node call this file makes, typed here: the project carries no Node types. */
interface ChildProcess {
  execFileSync(file: string, args: string[], options: { encoding: 'utf8'; stdio: 'pipe' }): string;
}
const CHILD_PROCESS = 'node:child_process';
const { execFileSync } = (await import(/* @vite-ignore */ CHILD_PROCESS)) as ChildProcess;
const node = (globalThis as unknown as { process: { execPath: string } }).process.execPath;

/** The whole project's type errors, or '' if it typechecks. */
function typeErrors(): string {
  try {
    execFileSync(node, ['node_modules/typescript/bin/tsc', '--noEmit', '--pretty', 'false'], { encoding: 'utf8', stdio: 'pipe' });
    return '';
  } catch (err) {
    const out = err as { stdout?: string; stderr?: string; message: string };
    return `${out.stdout ?? ''}${out.stderr ?? ''}`.trim() || out.message;
  }
}

describe('the text file', () => {
  const all = sentences(TEXT);

  it('holds the sentences, as plain text', () => {
    expect(all.length).toBeGreaterThan(200);
  });

  it('writes each slot as {name} or {s:name}, and no other braces', () => {
    for (const [path, s] of all) expect(s.replace(SLOT, ''), path).not.toMatch(/[{}]/);
  });

  it('fills every slot a sentence uses, and adds an s unless the number is 1', () => {
    for (const [path, s] of all) {
      const values = Object.fromEntries([...s.matchAll(SLOT)].map((m) => [m[2], 2]));
      expect(fill(s as string, values), path).not.toMatch(SLOT);
    }
    expect(fill('{n} shot{s:n}', { n: 1 })).toBe('1 shot');
    expect(fill('{n} shot{s:n}', { n: 3 })).toBe('3 shots');
  });

  it('refuses a slot left unfilled, at compile time and at run time', () => {
    // Each call below is a type error, which the typecheck (the last test) expects: if fill's types
    // stopped catching a slot left unfilled, the directive would go unused and the typecheck fail.
    // @ts-expect-error: the sentence's {paid} is left unfilled
    expect(() => fill(TEXT.jump.outcomes.kill, {})).toThrow('{paid}');
    // @ts-expect-error: a sentence with a slot needs its values
    expect(() => fill(TEXT.fight.hp)).toThrow('{hp}');
    // @ts-expect-error: either sentence may be shown, so both slots are needed
    expect(() => fill(Math.random() < 2 ? TEXT.log.shieldsUp : TEXT.log.redraw, { drawn: 5 })).toThrow('{shield}');
    // A value a sentence doesn't use may come along, so a sentence can drop a slot.
    expect(fill(TEXT.fight.hull, { hp: 3 })).toBe(TEXT.fight.hull);
  });

  it("fills each card's text from its stats (tuning.ts)", () => {
    for (const c of Object.values(CARDS)) expect(cardText(c), c.name).not.toMatch(/[{}]/);
  });

  it('joins lists with its own words', () => {
    expect(joinAnd(['a'])).toBe('a');
    expect(joinAnd(['a', 'b', 'c'])).toBe(`a${TEXT.list.comma}b${TEXT.list.and}c`);
    expect(joinOr(['a', 'b'])).toBe(`a${TEXT.list.or}b`);
  });

  it('leaves no slot unfilled anywhere: the project typechecks', () => {
    expect(typeErrors()).toBe('');
  });
});
