import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { lintFile, loadTerms } from '../../scripts/validate/style-lint';

const here = import.meta.dirname;
const terms = loadTerms(resolve(here, '../../data-src/lint/terms.yaml'));
const badFixture = resolve(here, '../fixtures/bad/style.yaml');
const quoteFixture = resolve(here, '../fixtures/bad/style-quote.yaml');

describe('style-lint gate', () => {
  it('@m0 flags three errors in the narrative fixture', () => {
    const errors = lintFile(badFixture, terms).filter((issue) => issue.level === 'error');
    expect(errors).toHaveLength(3);
  });

  it('@m0 exempts quoted original text from the style rules', () => {
    const errors = lintFile(quoteFixture, terms).filter((issue) => issue.level === 'error');
    expect(errors).toHaveLength(2);
    expect(errors.some((issue) => issue.message.includes('抵御外族'))).toBe(false);
  });
});
