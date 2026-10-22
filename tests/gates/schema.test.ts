import { describe, expect, it } from 'vitest';
import { validateEntity } from '../../scripts/validate/schema';

function entity(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'regime:test',
    type: 'regime',
    name: '测试',
    confidence: 'low',
    sources: [{ id: 'songshi', license: 'PD' }],
    aiGenerated: true,
    ...overrides,
  };
}

describe('schema gate', () => {
  it('@m0 accepts a valid minimal EntityBase', () => {
    expect(validateEntity(entity(), 'EntityBase')).toHaveLength(0);
  });

  it('@m0 rejects an entity missing sources', () => {
    const withoutSources = entity();
    delete withoutSources.sources;
    expect(validateEntity(withoutSources, 'EntityBase').some((issue) => issue.level === 'error')).toBe(
      true,
    );
  });

  it('@m0 rejects an unknown confidence value', () => {
    expect(
      validateEntity(entity({ confidence: 'certain' }), 'EntityBase').some(
        (issue) => issue.level === 'error',
      ),
    ).toBe(true);
  });
});
