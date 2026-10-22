import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkQuote, normalizeText } from '../../scripts/validate/quotes';

const rootDir = resolve(import.meta.dirname, '../fixtures/wikisource');
const location = { book: '左传', chapter: '哀公九年' };

describe('quotes gate', () => {
  it('@m0 normalizes traditional characters, whitespace, and punctuation', () => {
    expect(normalizeText('秋，吳城邗，溝通江淮。')).toBe('秋吴城邗沟通江淮');
  });

  it('@m0 finds a simplified quote in the traditional source text', () => {
    expect(checkQuote('吴城邗，沟通江淮', location, rootDir).ok).toBe(true);
  });

  it('@m0 rejects a quote altered by one character', () => {
    expect(checkQuote('吴城邗，沟通江河', location, rootDir).ok).toBe(false);
  });
});
