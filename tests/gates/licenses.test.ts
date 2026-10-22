import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PACKAGE_ID } from '../../schema/enums';
import {
  checkChgisEvidence,
  checkSourcesJson,
  checkWallMixing,
  loadAndCheck,
} from '../../scripts/validate/licenses';

const here = import.meta.dirname;

function fixture(path: string): string {
  return resolve(here, '../fixtures', path);
}

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(fixture(path), 'utf8')) as unknown;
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


  it('@m0 rejects CHGIS evidence in a published county-year segment', () => {
    const issues = checkChgisEvidence(
      'admin',
      readJson('bad/segments.chgis-method.json'),
      'admin/segments.json',
    );
    expect(issues.some((issue) => issue.level === 'error')).toBe(true);
  });

  it('@m0 rejects CHGIS source ids in SOURCES.json', () => {
    const issues = checkChgisEvidence(
      'core',
      readJson('bad/SOURCES.chgis.json'),
      'core/SOURCES.json',
    );
    expect(issues.some((issue) => issue.level === 'error')).toBe(true);
  });

  it('@m0 rejects walls that mix osm and core in one period and 1° cell', () => {
    const issues = checkWallMixing(readJson('bad/walls.mixed.json'), 'osm/walls.json');
    expect(issues.some((issue) => issue.level === 'error')).toBe(true);
  });

  it('@m0 accepts walls that all come from osm in one period and 1° cell', () => {
    const walls = readJson('bad/walls.mixed.json') as Record<string, unknown>[];
    const consistent = walls.map((wall, index) => ({
      ...wall,
      geomRef: { pkg: 'osm', fid: index + 1 },
    }));
    expect(checkWallMixing(consistent, 'osm/walls.json')).toHaveLength(0);
  });

  it('@m0 accepts TGAZ BY-NC plus CBDB BY-NC-SA in admin', () => {
    expect(
      hasError(loadAndCheck('admin', fixture('good/SOURCES.admin-tgaz-cbdb.json'))),
    ).toBe(false);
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

  it('@m0 rejects a tgaz prefix in core even when the license says BY-NC', () => {
    const issues = loadAndCheck('core', fixture('bad/SOURCES.tgaz-dump-in-core.json'));
    expect(hasError(issues)).toBe(true);
  });

  it('@m0 lets the cbdb id prefix override a CC0 license in core', () => {
    expect(hasError(loadAndCheck('core', fixture('bad/SOURCES.cbdb-prefix-in-core.json')))).toBe(
      true,
    );
  });

  it('@m0 lets the ddbc id prefix override a CC BY license in core', () => {
    expect(hasError(loadAndCheck('core', fixture('bad/SOURCES.ddbc-prefix-in-core.json')))).toBe(
      true,
    );
  });

  it('@m0 rejects BY-NC-ND in core without falling back to BY-NC', () => {
    const issues = loadAndCheck('core', fixture('bad/SOURCES.nd-in-core.json'));
    expect(hasError(issues)).toBe(true);
    expect(issues.some((issue) => issue.message.includes('ND'))).toBe(true);
  });

  it('@m0 rejects BY-ND in every package', () => {
    for (const pkg of PACKAGE_ID) {
      expect(
        hasError(loadAndCheck(pkg, fixture('bad/SOURCES.by-nd.json'))),
        `package ${pkg}`,
      ).toBe(true);
    }
  });

  it('@m0 rejects GPL in every package', () => {
    const issues = loadAndCheck('admin', fixture('bad/SOURCES.gpl.json'));
    expect(hasError(issues)).toBe(true);
    expect(issues.some((issue) => issue.message.includes('GPL'))).toBe(true);
  });

  it('@m0 rejects an unrecognised license', () => {
    const issues = loadAndCheck('core', fixture('bad/SOURCES.unknown.json'));
    expect(hasError(issues)).toBe(true);
    expect(issues.some((issue) => issue.message.includes('未知许可'))).toBe(true);
  });

  it('@m0 accepts a tgaz prefix in admin', () => {
    expect(hasError(checkSourcesJson('admin', sourceJson('tgaz-dump', 'CC BY-NC 4.0')))).toBe(
      false,
    );
  });

  it('@m0 accepts a generic CC BY-NC source in core', () => {
    expect(hasError(checkSourcesJson('core', sourceJson('owtrad', 'CC BY-NC 4.0')))).toBe(
      false,
    );
  });

  it('@m0 accepts CC BY-SA 4.0 in econ-sa but not eras', () => {
    expect(hasError(checkSourcesJson('econ-sa', sourceJson('iish-hpw', 'CC BY-SA 4.0')))).toBe(
      false,
    );
    expect(hasError(checkSourcesJson('eras', sourceJson('iish-hpw', 'CC BY-SA 4.0')))).toBe(
      true,
    );
  });

  it('@m0 accepts a ddbc prefix in econ-sa', () => {
    expect(
      hasError(checkSourcesJson('econ-sa', sourceJson('ddbc-authority', 'CC BY-SA 3.0'))),
    ).toBe(false);
  });
});
