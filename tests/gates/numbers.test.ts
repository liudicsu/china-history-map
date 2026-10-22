import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkNumbers } from '../../scripts/validate/numbers';

const here = import.meta.dirname;

function load(path: string): unknown {
  return JSON.parse(readFileSync(resolve(here, '../fixtures', path), 'utf8')) as unknown;
}

describe('numbers gate', () => {
  it('@m0 rejects an Observation without a locator', () => {
    const issues = checkNumbers(load('bad/observation-no-locator.json'), 'fixture.json');
    expect(issues.some((issue) => issue.level === 'error')).toBe(true);
  });

  it('@m0 accepts an Observation with a locator and method', () => {
    const issues = checkNumbers(load('good/observation-locator.json'), 'fixture.json');
    expect(issues.filter((issue) => issue.level === 'error')).toHaveLength(0);
  });

  it('@m1 accepts the structured { book, page, textBasis } locator that quotes.ts uses', () => {
    const claim = {
      value: 1,
      method: 'recorded',
      sources: [
        { id: 'fake', locator: { book: '合成书', page: '合成卷', textBasis: 'wikisource@1' } },
      ],
    };
    expect(checkNumbers(claim, 'fixture.json')).toEqual([]);
  });

  it('@m1 rejects a structured locator without a page or chapter', () => {
    const claim = {
      value: 1,
      method: 'recorded',
      sources: [{ id: 'fake', locator: { book: '合成书' } }],
    };
    expect(checkNumbers(claim, 'fixture.json').some((issue) => issue.level === 'error')).toBe(true);
  });
});
