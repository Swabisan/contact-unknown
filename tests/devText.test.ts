/** The dev panel can save every sentence it shows, saving rewrites only those sentences, and it keeps their slots. */
import { describe, expect, it } from 'vitest';
import source from '../src/data/text.ts?raw';
import { sentencesIn } from '../src/dev/sentenceMatch';
import { listTexts } from '../src/dev/texts';
import { applyEdits, findStringLiterals, quoted } from '../src/dev/textSource';
import { slotChange, slotsOf } from '../src/rules/slots';
import { TEXT } from '../src/data/text';
import { fill } from '../src/rules/words';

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

describe('picking a sentence from the screen', () => {
  const sentences = listTexts();
  const pick = (shown: string) => sentencesIn(shown, sentences);

  it('finds a filled sentence, capitalized and wrapped as screens draw it', () => {
    expect(pick(fill(TEXT.ship.panelHeader, { hull: 'Monitor', count: 2 }).toUpperCase())).toEqual(['TEXT.ship.panelHeader']);
    const wrapped = fill(TEXT.title.pitch).replace(/ (?=Destroy|Extract)/g, '\n');
    expect(pick(wrapped)).toEqual(['TEXT.title.pitch']);
  });

  it('finds each sentence of a line built from several, and one filled into another, in order', () => {
    const { turn, landing, waste } = TEXT.fight.status;
    const line = fill(turn, { turn: 3, landing: fill(landing, { damage: 13 }), waste: fill(waste, { energy: 2 }) });
    expect(pick(line)).toEqual(['TEXT.fight.status.turn', 'TEXT.fight.status.landing', 'TEXT.fight.status.waste']);
    const extracted = fill(TEXT.title.extracted, { encounters: 4, haul: '1,469', newBest: TEXT.title.newBest });
    expect(pick(extracted)).toEqual(['TEXT.title.extracted', 'TEXT.title.newBest']);
  });

  it('names every sentence with the same words, a short one only when it is all of them', () => {
    const twins = sentences.filter((s) => s.value === TEXT.title.start).map((s) => s.path);
    expect(twins.length).toBeGreaterThan(1);
    expect(pick(TEXT.title.start)).toEqual(twins);
    expect(pick(fill(TEXT.fight.hp, { hp: 12, max: 36 }))).toContain('TEXT.fight.hp');
    expect(pick('HAND')).toContain('TEXT.fight.hand');
    expect(pick(fill(TEXT.fight.status.waste, { energy: 2 }))).toEqual(['TEXT.fight.status.waste']);
  });

  it('finds nothing in words text.ts does not hold, such as a card name', () => {
    expect(pick('Pulse Laser')).toEqual([]);
    expect(pick('')).toEqual([]);
  });
});

