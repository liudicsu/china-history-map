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
    expect(
      validateEntity(withoutSources, 'EntityBase').some((issue) => issue.level === 'error'),
    ).toBe(true);
  });

  it('@m0 rejects an unknown confidence value', () => {
    expect(
      validateEntity(entity({ confidence: 'certain' }), 'EntityBase').some(
        (issue) => issue.level === 'error',
      ),
    ).toBe(true);
  });
});

describe('territory piece schema', () => {
  function piece(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      id: 'territory:test',
      type: 'territory-piece',
      regimeId: 'regime:test',
      vf: 960,
      vt: 1127,
      confidence: 'high',
      method: 'hand-drawn',
      source: 'hand-drawn',
      geomRef: { pkg: 'core', fid: 1 },
      sources: [{ id: 'naturalearth', license: 'PD', tracedFrom: 'naturalearth' }],
      aiGenerated: true,
      ...overrides,
    };
  }

  function errors(value: Record<string, unknown>) {
    return validateEntity(value).filter((issue) => issue.level === 'error');
  }

  it('@m0 accepts a valid hand-drawn territory piece', () => {
    expect(errors(piece())).toHaveLength(0);
  });

  it('@m0 rejects a territory piece missing sources or aiGenerated', () => {
    const missingSources = piece();
    delete missingSources.sources;
    expect(errors(missingSources).length).toBeGreaterThan(0);

    const missingAiLabel = piece();
    delete missingAiLabel.aiGenerated;
    expect(errors(missingAiLabel).length).toBeGreaterThan(0);
  });

  it('@m0 accepts chgis and tan-atlas tracedFrom in hand-drawn pieces', () => {
    for (const tracedFrom of ['chgis', 'tan-atlas']) {
      expect(
        errors(
          piece({
            sources: [{ id: tracedFrom, license: 'LicenseRef-CHGIS-EULA', tracedFrom }],
          }),
        ),
      ).toHaveLength(0);
    }
  });

  it('@m0 rejects a hand-drawn piece traced from osm', () => {
    expect(
      errors(piece({ sources: [{ id: 'osm', license: 'ODbL-1.0', tracedFrom: 'osm' }] })).length,
    ).toBeGreaterThan(0);
  });

  it('@m0 accepts the expanded hand-drawn tracedFrom allow-list', () => {
    for (const tracedFrom of ['tan-atlas', 'chgis', 'cliopatria', 'historical-basemaps']) {
      expect(
        errors(piece({ sources: [{ id: tracedFrom, license: 'PD', tracedFrom }] })),
        tracedFrom,
      ).toHaveLength(0);
    }
  });

  it('@m0 rejects vf===vt without subYear', () => {
    expect(errors(piece({ vf: 1207, vt: 1207 })).length).toBeGreaterThan(0);
    expect(errors(piece({ vf: 1207, vt: 1207, subYear: true }))).toHaveLength(0);
  });
});
