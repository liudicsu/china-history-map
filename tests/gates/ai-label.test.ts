import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkAiLabel } from '../../scripts/validate/ai-label';

const here = import.meta.dirname;

function load(path: string): Record<string, unknown> {
  return JSON.parse(readFileSync(resolve(here, '../fixtures', path), 'utf8')) as Record<
    string,
    unknown
  >;
}

describe('ai-label gate', () => {
  it('@m0 rejects a content entity without aiGenerated', () => {
    expect(
      checkAiLabel(load('bad/entity-missing-ai.json')).some((issue) => issue.level === 'error'),
    ).toBe(true);
  });

  it('@m0 accepts a content entity with aiGenerated true', () => {
    expect(checkAiLabel(load('good/entity-ai.json'))).toHaveLength(0);
  });
});
