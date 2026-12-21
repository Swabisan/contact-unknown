/**
 * Takes the next click on an element for the dev panel. Its press, release and click stop at the window,
 * before any other listener, so nothing on the page (the game) sees them. Esc gives up waiting, and is
 * kept from the game too. Moving the pointer still reaches the page, so what lies under it still lights up.
 */

const PRESSES = new Set(['pointerdown', 'mousedown', 'touchstart']);
/** The events a press brings after it: once a press is taken, these are taken too until the click. */
const AFTER = ['pointerup', 'mouseup', 'touchend', 'click'];
/** Capture runs first; not passive, so a touch can be stopped. */
const FIRST = { capture: true, passive: false } as const;

/** Where a press landed on the page. A browser without touch has no TouchEvent to test against, so this asks for touches. */
function pointOf(ev: Event): { x: number; y: number } {
  const p = 'touches' in ev ? (ev as TouchEvent).touches[0] : (ev as MouseEvent);
  return { x: p.clientX, y: p.clientY };
}

/**
 * Waits for the next press on `target`: hands `onClick` where it landed, then `onDone` once that click
 * has passed or the wait is given up (Esc). Returns a function that gives up the wait.
 */
export function takeNextClick(target: HTMLElement, onClick: (x: number, y: number) => void, onDone: () => void): () => void {
  let pressed = false;
  let done = false;
  const take = (ev: Event) => {
    ev.preventDefault();
    ev.stopImmediatePropagation();
  };
  const onPointer = (ev: Event) => {
    if (!pressed) {
      if (!PRESSES.has(ev.type) || !(ev.target instanceof Node && target.contains(ev.target))) return;
      take(ev);
      pressed = true;
      const { x, y } = pointOf(ev);
      onClick(x, y);
      return;
    }
    take(ev);
    if (ev.type === 'click') finish();
    // A release that ends off the target brings no click.
    else if (ev.type !== 'pointerdown' && ev.type !== 'mousedown' && ev.type !== 'touchstart') setTimeout(finish, 0);
  };
  const onKey = (ev: KeyboardEvent) => {
    if (ev.key !== 'Escape') return;
    take(ev);
    finish();
  };
  const types = [...PRESSES, ...AFTER];
  function finish() {
    if (done) return;
    done = true;
    for (const type of types) window.removeEventListener(type, onPointer, FIRST);
    window.removeEventListener('keydown', onKey, FIRST);
    onDone();
  }
  for (const type of types) window.addEventListener(type, onPointer, FIRST);
  window.addEventListener('keydown', onKey, FIRST);
  return finish;
}
