import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkSourcesJson, loadAndCheck } from '../../scripts/validate/licenses';

const here = import.meta.dirname;

function fixture(path: string): string {
  return resolve(here, '../fixtures', path);
}

function sourceJson(id: string, license: string): unknown {
  return { sources: [{ id, license }] };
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

  it('@m0 rejects TGAZ in core', () => {
    expect(hasError(checkSourcesJson('core', sourceJson('tgaz', 'CC-BY-NC-4.0')))).toBe(true);
  });

  it('@m0 accepts TGAZ in admin', () => {
    expect(hasError(checkSourcesJson('admin', sourceJson('tgaz', 'CC-BY-NC-4.0')))).toBe(false);
  });

  it('@m0 accepts CBDB in econ-nc', () => {
    expect(hasError(checkSourcesJson('econ-nc', sourceJson('cbdb', 'CC-BY-NC-SA-4.0')))).toBe(
      false,
    );
  });

  it('@m0 accepts ddbc-time in econ-sa', () => {
    expect(
      hasError(checkSourcesJson('econ-sa', sourceJson('ddbc-time', 'CC-BY-SA-3.0'))),
    ).toBe(false);
  });

  it('@m0 rejects ddbc-time in core', () => {
    expect(hasError(checkSourcesJson('core', sourceJson('ddbc-time', 'CC-BY-SA-3.0')))).toBe(
      true,
    );
  });
});
