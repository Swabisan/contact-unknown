/** The dev panel can save every sentence it shows, saving rewrites only those sentences, and it keeps their slots. */
import { describe, expect, it } from 'vitest';
import source from '../src/data/text.ts?raw';
import { listTexts } from '../src/dev/texts';
import { applyEdits, findStringLiterals, quoted } from '../src/dev/textSource';
import { slotChange, slotsOf } from '../src/rules/slots';

describe('dev words', () => {
  it('finds every sentence the panel shows in text.ts, with the same words', () => {
    const literals = findStringLiterals(source);
    const texts = listTexts();
    expect(texts.length).toBeGreaterThan(300);
    for (const t of texts) expect(literals.get(t.path)?.value, t.path).toBe(t.value);
  });

  it('rewrites only the named sentences, any quote mark, line break or backslash kept, and keeps everything else', () => {
    const edits = [
      { path: 'TEXT.title.start', value: 'LAUNCH  Space' },
      { path: 'TEXT.fight.cant', value: 'You can\'t: {reason}, "so" there.' },
      { path: 'TEXT.callsign.first.0', value: 'Ash\\en' },
      { path: 'TEXT.credits.entries.0.lead', value: "It's\nmade by" },
    ];
    const out = applyEdits(source, edits);
    const before = findStringLiterals(source);
    const after = findStringLiterals(out);
    for (const e of edits) expect(after.get(e.path)?.value, e.path).toBe(e.value);
    for (const [path, lit] of before) {
      if (!edits.some((e) => e.path === path)) expect(after.get(path)?.value, path).toBe(lit.value);
    }
    const changedLines = out.split('\n').filter((line, n) => line !== source.split('\n')[n]);
    expect(changedLines).toHaveLength(edits.length);
  });

  it('leaves a sentence saved unchanged as it is written', () => {
    const path = 'TEXT.fight.result.noHaul';
    const value = findStringLiterals(source).get(path)!.value;
    expect(applyEdits(source, [{ path, value }])).toBe(source);
  });

  it('refuses an edit that drops or adds a slot, and a path with no sentence', () => {
    const path = 'TEXT.title.extracted';
    expect(slotsOf(findStringLiterals(source).get(path)!.value)).toEqual(['{encounters}', '{haul}', '{newBest}', '{s:encounters}']);
    expect(() => applyEdits(source, [{ path, value: 'Extracted: {haul} banked.{newBest}' }])).toThrow(/drops \{encounters\}, \{s:encounters\}/);
    expect(() => applyEdits(source, [{ path: 'TEXT.fight.cant', value: "Can't: {reason} {why}." }])).toThrow(/adds \{why\}/);
    expect(() => applyEdits(source, [{ path: 'TEXT.fight.nope', value: 'x' }])).toThrow(/no sentence/);
  });

  it('keeps the slots whatever their order', () => {
    expect(slotChange('{a} then {b}', '{b} after {a}')).toBeNull();
    expect(slotChange('{n} shot{s:n}', '{n} shots')).toEqual({ dropped: ['{s:n}'], added: [] });
  });

  it('writes a sentence in the quote mark that needs fewer escapes', () => {
    expect(quoted('plain')).toBe("'plain'");
    expect(quoted("it's")).toBe('"it\'s"');
    expect(quoted('say "hi", it\'s')).toBe("'say \"hi\", it\\'s'");
  });
});
