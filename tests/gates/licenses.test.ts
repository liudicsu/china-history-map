import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadAndCheck } from '../../scripts/validate/licenses';

const here = import.meta.dirname;

function fixture(path: string): string {
  return resolve(here, '../fixtures', path);
}

function hasError(issues: ReturnType<typeof loadAndCheck>): boolean {
  return issues.some((issue) => issue.level === 'error');
}

describe('licenses gate', () => {
  it('@m0 rejects a data-private CHGIS source in core', () => {
    expect(hasError(loadAndCheck('core', fixture('bad/SOURCES.chgis.json')))).toBe(true);
  });

  it('@m0 rejects ODbL sources outside the osm package', () => {
    expect(hasError(loadAndCheck('core', fixture('bad/SOURCES.osm-in-core.json')))).toBe(true);
  });

  it('@m0 rejects CBDB in the eras package', () => {
    expect(hasError(loadAndCheck('eras', fixture('bad/SOURCES.eras-plus-cbdb.json')))).toBe(true);
  });

  it('@m0 rejects tracedFrom osm outside the osm package', () => {
    expect(hasError(loadAndCheck('core', fixture('bad/SOURCES.osm-traced-core.json')))).toBe(true);
  });

  it('@m0 accepts a license-compatible core fixture', () => {
    expect(hasError(loadAndCheck('core', fixture('good/SOURCES.core.json')))).toBe(false);
  });
});
