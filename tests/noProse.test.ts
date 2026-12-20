/**
 * No sentence in a screen file: the words the player reads come from TEXT (src/data/text.ts) and
 * tuning.ts's names. This reads each file in src/client as a syntax tree and fails on a string that
 * reads as prose: two words in a row anywhere, or a word in capitals or with a capital ('HULL',
 * 'Ready') in a call that puts text on screen, where ids and states are written in lower case
 * ('btn:deck', 'idle'). Numbers, keys and symbols pass, and so do messages for developers (console, Error).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { parseSync } from 'vite';
import { describe, expect, it } from 'vitest';
import { FONT } from '../src/client/icons';

const CLIENT = 'src/client';

/** The calls that put text on screen: Phaser's, and the screens' own label and button. */
const SINKS = new Set(['text', 'setText', 'addText', 'label', 'button', 'drawButton']);

/** Key names a screen may write as they are. */
const KEYS = new Set(['Esc', 'Space', 'Enter', 'Tab']);

/** Strings in screen code that hold words but none for the player. */
const NOT_WORDS = new Set([FONT]);

/** Two words in a row: prose wherever it is. */
const PHRASE = /[A-Za-z]{2,} +[A-Za-z]{2,}/;
/** A word written for people: in capitals or with a capital. One letter alone is a key. */
const WORD = /\b[A-Z][A-Za-z]+/g;

/** A syntax tree node, as the parser gives it. */
type Node = { type: string; start: number; [field: string]: unknown };

/** A string in the code: a literal, or the fixed part of a template literal. */
interface Found {
  at: number;
  text: string;
  /** Whether it is in a call that puts text on screen (SINKS), outside any callback given to it. */
  onScreen: boolean;
}

const isNode = (v: unknown): v is Node => typeof v === 'object' && v !== null && typeof (v as Node).type === 'string';

const calleeName = (call: Node): string => {
  const c = call.callee as Node;
  if (c.type === 'Identifier') return c.name as string;
  return c.type === 'MemberExpression' && !c.computed ? ((c.property as Node).name as string) : '';
};

/** Code whose strings are not for the player: types, module paths, and messages for developers. */
function notForThePlayer(n: Node): boolean {
  if (n.type === 'TSLiteralType' || n.type === 'ImportDeclaration' || n.type === 'ImportExpression') return true;
  if (n.type === 'ExportNamedDeclaration' || n.type === 'ExportAllDeclaration') return !n.declaration;
  if (n.type === 'NewExpression') return /Error$/.test(calleeName(n));
  const callee = n.callee as Node | undefined;
  return n.type === 'CallExpression' && callee?.type === 'MemberExpression' && (callee.object as Node).name === 'console';
}

/** Every string under `n`, but object keys and what notForThePlayer skips. */
function strings(n: Node, onScreen = false): Found[] {
  if (notForThePlayer(n)) return [];
  if (n.type === 'Literal' && typeof n.value === 'string') return [{ at: n.start, text: n.value, onScreen }];
  if (n.type === 'TemplateElement') return [{ at: n.start, text: (n.value as { cooked: string }).cooked, onScreen }];
  const callback = n.type === 'ArrowFunctionExpression' || n.type === 'FunctionExpression';
  const screen = !callback && (onScreen || (n.type === 'CallExpression' && SINKS.has(calleeName(n))));
  return Object.entries(n).flatMap(([field, value]) => {
    if (n.type === 'Property' && field === 'key' && !n.computed) return [];
    return (Array.isArray(value) ? value : [value]).filter(isNode).flatMap((kid) => strings(kid, screen));
  });
}

/** Why a string reads as prose, or null if it doesn't. */
function prose(s: Found): string | null {
  if (NOT_WORDS.has(s.text)) return null;
  if (PHRASE.test(s.text)) return 'a phrase';
  const words = (s.text.match(WORD) ?? []).filter((w) => !KEYS.has(w));
  return s.onScreen && words.length ? 'a word on screen' : null;
}

/** The prose in one file's code, as "line: why: text". */
function proseIn(code: string, file = 'screen.ts'): string[] {
  const { program } = parseSync(file, code);
  const line = (at: number) => code.slice(0, at).split('\n').length;
  return strings(program as unknown as Node).flatMap((s) => {
    const why = prose(s);
    return why ? [`${line(s.at)}: ${why}: ${JSON.stringify(s.text)}`] : [];
  });
}

describe('no prose in a screen file', () => {
  const found = (code: string) => proseIn(code).map((f) => f.replace(/^\d+: /, ''));

  it('finds two words in a row anywhere, in a literal or a template', () => {
    expect(found("const note = 'Enemy destroyed.';")).toEqual(['a phrase: "Enemy destroyed."']);
    expect(found('jump(deck, `+${n} haul, and the ${name} joins your deck.`);')).toEqual([
      'a phrase: " haul, and the "',
      'a phrase: " joins your deck."',
    ]);
  });

  it('finds a word in capitals or with a capital in a call that puts text on screen', () => {
    expect(found("this.label(40, 20, 'HULL', 12);")).toEqual(['a word on screen: "HULL"']);
    expect(found('scene.add.text(0, 0, `${n} Hull:`);')).toEqual(['a word on screen: " Hull:"']);
    expect(found("count.setText(left ? String(left) : 'GO');")).toEqual(['a word on screen: "GO"']);
    expect(found("this.button('btn:go', 0, 0, 90, fill(TEXT.go, { card: 'Railgun' }), 'main', go);")).toEqual(['a word on screen: "Railgun"']);
  });

  it('passes numbers, keys, symbols, ids, states, styles and callbacks', () => {
    expect(found("this.label(0, 0, '12 × 3 →'); this.label(0, 0, 'Esc'); this.label(0, 0, 'I');")).toEqual([]);
    expect(found("this.button('btn:go', 0, 0, 90, TEXT.go, on ? 'main' : 'idle', () => this.open('Help'));")).toEqual([]);
    expect(found("scene.add.text(0, 0, String(n), { fontFamily: FONT, fontSize: '16px', color: `${P.ink}cc` });")).toEqual([]);
    expect(found(`const FONT = ${JSON.stringify(FONT)};`)).toEqual([]);
  });

  it('passes messages for developers, types and module paths', () => {
    expect(found("console.warn('The music did not load:', err);")).toEqual([]);
    expect(found('throw new Error(`cannot resolve during ${phase}`);')).toEqual([]);
    expect(found("type Look = 'very big' | 'small'; import { x } from './some file';")).toEqual([]);
  });

  it('finds none in src/client', () => {
    const files = readdirSync(CLIENT, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts'));
    expect(files.length).toBeGreaterThan(0);
    const left = files.flatMap((f) => proseIn(readFileSync(`${CLIENT}/${f}`, 'utf8'), f).map((p) => `${CLIENT}/${f}:${p}`));
    expect(left, 'put these words in src/data/text.ts and fill them from TEXT, or name a key in KEYS').toEqual([]);
  });
});
