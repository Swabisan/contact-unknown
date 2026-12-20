/**
 * The slots in text.ts's sentences: `{name}`, which `fill` fills with a value, and `{s:name}`, an s
 * unless that value is 1. Imports nothing, so the dev server can check a sentence without loading text.ts.
 */

/** A slot, as written in a sentence. */
export const SLOT = /\{(s:)?(\w+)\}/g;

/** The slots a sentence holds, each once, as written: ['{paid}', '{s:turns}']. */
export function slotsOf(sentence: string): string[] {
  return [...new Set(sentence.match(SLOT) ?? [])].sort();
}

/** How an edit changes a sentence's slots: those it drops and those it adds, or null if it keeps them all. */
export function slotChange(original: string, edited: string): { dropped: string[]; added: string[] } | null {
  const before = slotsOf(original);
  const after = slotsOf(edited);
  const dropped = before.filter((s) => !after.includes(s));
  const added = after.filter((s) => !before.includes(s));
  return dropped.length || added.length ? { dropped, added } : null;
}

/** A slot change in words, for the one who made it: "drops {paid}; adds {haul}". */
export function describeSlotChange({ dropped, added }: { dropped: string[]; added: string[] }): string {
  const parts = [dropped.length ? `drops ${dropped.join(', ')}` : '', added.length ? `adds ${added.join(', ')}` : ''];
  return parts.filter(Boolean).join('; ');
}
