/** Keyboard focus (src/client/focus.ts): Tab's order, and where an arrow goes under each screen's rule. */
import { describe, expect, it } from 'vitest';
import { FocusList, middleAhead, pastEdge, type Focusable } from '../src/client/focus';

const item = (id: string, x: number, y: number, w = 100, h = 40): Focusable => ({ id, x, y, w, h, act: () => {} });

function list(items: Focusable[], id: string | null): FocusList {
  const f = new FocusList();
  items.forEach((i) => f.add(i));
  f.id = id;
  return f;
}

describe('keyboard focus', () => {
  it('steps through the list in order, round past the ends', () => {
    const items = [item('a', 0, 0), item('b', 200, 0), item('c', 400, 0)];
    expect(list(items, 'c').step(1)?.id).toBe('a');
    expect(list(items, 'a').step(-1)?.id).toBe('c');
    expect(list(items, null).step(1)?.id).toBe('a');
    expect(list([], 'a').step(1)).toBeNull();
  });

  it('goes to the nearest item that way, counting a step off the line double', () => {
    const items = [item('here', 0, 100), item('ahead', 300, 100), item('nearer but off the line', 150, 250), item('behind', -300, 100)];
    expect(list(items, 'here').nearest(1, 0, pastEdge)?.id).toBe('ahead');
    expect(list(items, 'here').nearest(1, 0, middleAhead)?.id).toBe('ahead');
    expect(list(items, 'here').nearest(0, -1, pastEdge)).toBeNull();
  });

  it("reaches an item that overlaps the focused one's edge only on the screens around the fights", () => {
    const items = [item('here', 0, 100), item('overlapping', 60, 120)];
    expect(list(items, 'here').nearest(0, 1, middleAhead)?.id).toBe('overlapping');
    expect(list(items, 'here').nearest(0, 1, pastEdge)).toBeNull();
  });

  it('finds the focused item only while it is listed, and keeps its id across a redraw', () => {
    const f = list([item('a', 0, 0)], 'a');
    expect(f.current?.id).toBe('a');
    f.clear();
    expect(f.current).toBeUndefined();
    expect(f.id).toBe('a');
    f.reset();
    expect(f.id).toBeNull();
  });
});
