import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { lintFile, lintValue, loadTerms } from '../../scripts/validate/style-lint';

const here = import.meta.dirname;
const terms = loadTerms(resolve(here, '../../data-src/lint/terms.yaml'));
const badFixture = resolve(here, '../fixtures/bad/style.yaml');
const quoteFixture = resolve(here, '../fixtures/bad/style-quote.yaml');
const exemptFixture = resolve(here, '../fixtures/good/style-exempt.yaml');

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

  it('@m0 exempts attribution quotes, exonyms and unquoted attribution', () => {
    expect(lintFile(exemptFixture, terms)).toHaveLength(0);
  });

  it('@m0 reports plain exonym use in narrative as a warning', () => {
    const issues = lintValue('伪齐政权', '$.narrative', terms);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.level).toBe('warn');
  });
});
