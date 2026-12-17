/**
 * WIKI.md is generated from tuning.ts (scripts/wiki-page.ts), and its card text carries the Tackle
 * pin sentence from src/data/text.ts; this fails when it falls behind.
 */
import { describe, expect, it } from 'vitest';
import source from '../src/data/tuning.ts?raw';
import page from '../WIKI.md?raw';
import { wiki } from '../scripts/wiki-page';

describe('wiki', () => {
  it('WIKI.md matches tuning.ts and text.ts (run npm run wiki after changing either)', () => {
    expect(page === wiki(source), 'WIKI.md is out of date: run npm run wiki').toBe(true);
  });
});
