/** The fight's keys (src/client/fightKeys.ts): what each key asks for, and where an arrow takes the focus. */
import { describe, expect, it } from 'vitest';
import { anyTimeKey, arrowTarget, playKey } from '../src/client/fightKeys';
import { FocusList, type Focusable } from '../src/client/focus';

const item = (id: string, x: number, y: number): Focusable => ({ id, x, y, w: 100, h: 40, act: () => {} });
const calm = { dev: false, inspecting: false };

describe('the keys that work at any time', () => {
  it('mute, open the inspector and help, in either case', () => {
    expect(anyTimeKey('m', calm)).toEqual({ do: 'mute' });
    expect(anyTimeKey('I', calm)).toEqual({ do: 'inspect' });
    expect(anyTimeKey('h', calm)).toEqual({ do: 'help' });
  });

  it('cycle the palette only under npm run dev', () => {
    expect(anyTimeKey('p', calm)).toBeNull();
    expect(anyTimeKey('p', { ...calm, dev: true })).toEqual({ do: 'palette' });
  });

  it('close the inspector on Escape, which otherwise goes on to the tutorial and the rest', () => {
    expect(anyTimeKey('Escape', { ...calm, inspecting: true })).toEqual({ do: 'inspect' });
    expect(anyTimeKey('Escape', calm)).toBeNull();
  });

  it('leave the playing keys alone', () => {
    for (const k of ['1', ' ', 'e', 'Tab', 'ArrowUp']) expect(anyTimeKey(k, calm)).toBeNull();
  });
});

describe('the keys that play', () => {
  it('pick the card at a number key', () => {
    expect(playKey('1', false)).toEqual({ do: 'pick', card: 0 });
    expect(playKey('9', false)).toEqual({ do: 'pick', card: 8 });
    expect(playKey('0', false)).toBeNull();
  });

  it('commit, act on the focus, and take each base action', () => {
    expect(playKey(' ', false)).toEqual({ do: 'commit' });
    expect(playKey('Enter', false)).toEqual({ do: 'enter' });
    expect(playKey('d', false)).toEqual({ do: 'disengage' });
    expect(playKey('R', false)).toEqual({ do: 'redraw' });
    expect(playKey('q', false)).toEqual({ do: 'thrust', dir: -1 });
    expect(playKey('e', false)).toEqual({ do: 'thrust', dir: 1 });
    expect(playKey('b', false)).toEqual({ do: 'brace' });
    expect(playKey('x', false)).toBeNull();
  });

  it('move the focus: Tab forward, Shift-Tab back, an arrow its way', () => {
    expect(playKey('Tab', false)).toEqual({ do: 'tab', step: 1 });
    expect(playKey('Tab', true)).toEqual({ do: 'tab', step: -1 });
    expect(playKey('ArrowLeft', false)).toEqual({ do: 'arrow', dx: -1, dy: 0 });
    expect(playKey('ArrowDown', false)).toEqual({ do: 'arrow', dx: 0, dy: 1 });
  });
});

describe('where an arrow takes the focus', () => {
  const list = (items: Focusable[], id: string | null) => {
    const f = new FocusList();
    items.forEach((i) => f.add(i));
    f.id = id;
    return f;
  };
  const items = [item('btn:deck', 700, 420), item('card:0', 20, 480), item('card:1', 200, 480)];

  it('is your first card while nothing is focused, or the first item with no card', () => {
    expect(arrowTarget(list(items, null), 1, 0)?.id).toBe('card:0');
    expect(arrowTarget(list([items[0]], null), 1, 0)?.id).toBe('btn:deck');
    expect(arrowTarget(list([], null), 1, 0)).toBeNull();
  });

  it('is the nearest item that way from the focused one', () => {
    expect(arrowTarget(list(items, 'card:0'), 1, 0)?.id).toBe('card:1');
    expect(arrowTarget(list(items, 'card:0'), -1, 0)).toBeNull();
  });
});
