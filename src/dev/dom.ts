/** What the dev panel's tabs build their pages from: elements, buttons, a status line, kept values and saves. */

type Child = Node | string;

/** A tab of the dev panel: the name on its button, and its page. */
export interface Tab {
  name: string;
  page: HTMLElement;
}

/** An element with its attributes and children. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...children: Child[]) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...children);
  return el;
}

/** A button that hands Space and Enter back to the game once clicked. */
export function button(label: string, act: () => unknown) {
  const b = h('button', { type: 'button' }, label);
  b.addEventListener('click', () => {
    b.blur();
    void act();
  });
  return b;
}

/** A line that says what the tab just did: the element, and the function that sets its words. */
export function statusLine() {
  const line = h('div', { class: 'status' });
  return { line, say: (text: string) => (line.textContent = text) };
}

/** A JSON object kept in localStorage under `key`, or an empty one. */
export function readStored<T>(key: string): Record<string, T> {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, T>;
  } catch {
    return {};
  }
}

/** Posts `edits` to the dev server's `route`, which writes them into a source file; resolves to how many it saved. */
export async function postEdits(route: string, edits: unknown[]): Promise<number> {
  const res = await fetch(route, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ edits }),
  });
  const body = (await res.json()) as { saved?: number; error?: string };
  if (!res.ok) throw new Error(body.error ?? res.statusText);
  return body.saved ?? 0;
}
