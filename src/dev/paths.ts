/**
 * Values deep in the game's data objects, addressed by a path from the object's name: CARDS.laser.damage,
 * TEXT.callsign.first.0. The dev panel's tabs find, read and change values through these.
 */

export interface Leaf<T> {
  path: string;
  value: T;
}

/** Every value in `roots` that `is` accepts, by path, in the objects' own order, leaving out keys in `skip`. */
export function leaves<T>(roots: Record<string, unknown>, is: (v: unknown) => v is T, skip: ReadonlySet<string> = new Set()): Leaf<T>[] {
  const out: Leaf<T>[] = [];
  const walk = (v: unknown, path: string) => {
    if (is(v)) out.push({ path, value: v });
    else if (v && typeof v === 'object') {
      for (const [key, child] of Object.entries(v)) if (!skip.has(key)) walk(child, `${path}.${key}`);
    }
  };
  for (const [name, root] of Object.entries(roots)) walk(root, name);
  return out;
}

/** The object holding the value at `path`, and its key there. Throws if there is none. */
export function parentAt(roots: Record<string, unknown>, path: string): [Record<string, unknown>, string] {
  const [root, ...keys] = path.split('.');
  const last = keys.pop();
  let obj: unknown = roots[root];
  for (const k of keys) obj = (obj as Record<string, unknown> | undefined)?.[k];
  if (!obj || typeof obj !== 'object' || last === undefined) throw new Error(`nothing at ${path}`);
  return [obj as Record<string, unknown>, last];
}
