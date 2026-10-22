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
});
