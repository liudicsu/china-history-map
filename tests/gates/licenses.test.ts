import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PACKAGE_ID, type PackageId } from '../../schema/enums';
import {
  checkBuildImports,
  checkDataSrcSourceLicenses,
  checkPackage,
  checkSourcesJson,
  checkChgisEvidence,
  checkWallMixing,
  classifyLicense,
  loadAndCheck,
} from '../../scripts/validate/licenses';
import { collectSourcesFromData, upsertBundleSourcesRecord } from '../../scripts/lib/sources-json';
import { runCoreSourcesSync } from '../../scripts/build/sources';

const here = import.meta.dirname;
const roots: string[] = [];

function fixture(path: string): string {
  return resolve(here, '../fixtures', path);
}

function readText(path: string): string {
  return readFileSync(fixture(path), 'utf8');
}

function readJson(path: string): unknown {
  return JSON.parse(readText(path)) as unknown;
}

function sourceJson(id: string, license: string): unknown {
  return { sources: [{ id, license }] };
}

function hasError(issues: ReturnType<typeof loadAndCheck>): boolean {
  return issues.some((issue) => issue.level === 'error');
}

function makePackage(pkg: PackageId, files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'china-history-map-license-'));
  roots.push(root);
  const packageDir = join(root, 'public', 'data', pkg);
  mkdirSync(packageDir, { recursive: true });

  for (const [name, content] of Object.entries(files)) {
    const target = join(packageDir, name);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content, 'utf8');
  }

  return packageDir;
}

function coreLicense(): string {
  return readText('good/LICENSE.core.md');
}

function coreSources(ids: string[] = []): string {
  return JSON.stringify([
    {
      file: 'entities.json',
      sources: ids.map((id) => ({ id, license: 'PD' })),
      builtAt: '2026-10-22',
      script: 'tests',
    },
  ]);
}

function makeDataSrcRoot(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'china-history-map-licenses-datasrc-'));
  roots.push(root);
  for (const [name, content] of Object.entries(files)) {
    const target = join(root, 'data-src', name);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content, 'utf8');
  }
  return root;
}

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe('licenses gate', () => {
  it('@m0 accepts a CHGIS source in core', () => {
    expect(hasError(loadAndCheck('core', fixture('bad/SOURCES.chgis.json')))).toBe(false);
  });

  it('@m0 accepts ODbL sources outside the osm package', () => {
    expect(hasError(loadAndCheck('core', fixture('bad/SOURCES.osm-in-core.json')))).toBe(false);
  });

  it('@m0 accepts CBDB in the eras package', () => {
    expect(hasError(loadAndCheck('eras', fixture('bad/SOURCES.eras-plus-cbdb.json')))).toBe(false);
  });

  it('@m0 accepts tracedFrom osm outside the osm package', () => {
    expect(hasError(loadAndCheck('core', fixture('bad/SOURCES.osm-traced-core.json')))).toBe(false);
  });

  it('@m0 accepts a license-compatible core fixture', () => {
    expect(hasError(loadAndCheck('core', fixture('good/SOURCES.core.json')))).toBe(false);
  });

  it('@m0 accepts CHGIS evidence in a county-year segment', () => {
    expect(hasError(checkSourcesJson('admin', readJson('bad/segments.chgis-method.json')))).toBe(
      false,
    );
  });

  it('@m0 accepts CHGIS source ids in SOURCES.json', () => {
    expect(hasError(checkSourcesJson('core', readJson('bad/SOURCES.chgis.json')))).toBe(false);
  });

  it('@m0 checkChgisEvidence is a no-op under 2026-10-24 personal-local policy', () => {
    const issues = checkChgisEvidence(
      'admin',
      readJson('bad/segments.chgis-method.json'),
      'admin/segments.json',
    );
    expect(issues).toEqual([]);
  });

  it('@m0 checkChgisEvidence ignores CHGIS source ids in SOURCES.json', () => {
    const issues = checkChgisEvidence(
      'core',
      readJson('good/SOURCES.chgis-v6-core.json'),
      'core/SOURCES.json',
    );
    expect(issues).toEqual([]);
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
    expect(hasError(loadAndCheck('admin', fixture('good/SOURCES.admin-tgaz-cbdb.json')))).toBe(
      false,
    );
  });

  it('@m0 accepts TGAZ in core', () => {
    expect(hasError(checkSourcesJson('core', sourceJson('tgaz', 'CC-BY-NC-4.0')))).toBe(false);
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
    expect(hasError(checkSourcesJson('econ-sa', sourceJson('ddbc-time', 'CC-BY-SA-3.0')))).toBe(
      false,
    );
  });

  it('@m0 accepts ddbc-time in core', () => {
    expect(hasError(checkSourcesJson('core', sourceJson('ddbc-time', 'CC-BY-SA-3.0')))).toBe(false);
  });

  it('@m0 accepts a tgaz prefix in core even when the license says BY-NC', () => {
    expect(hasError(loadAndCheck('core', fixture('bad/SOURCES.tgaz-dump-in-core.json')))).toBe(
      false,
    );
  });

  it('@m0 lets the cbdb id prefix override a CC0 license in core', () => {
    expect(hasError(loadAndCheck('core', fixture('bad/SOURCES.cbdb-prefix-in-core.json')))).toBe(
      false,
    );
  });

  it('@m0 lets the ddbc id prefix override a CC BY license in core', () => {
    expect(hasError(loadAndCheck('core', fixture('bad/SOURCES.ddbc-prefix-in-core.json')))).toBe(
      false,
    );
  });

  it('@m0 accepts BY-NC-ND in core', () => {
    expect(hasError(loadAndCheck('core', fixture('bad/SOURCES.nd-in-core.json')))).toBe(false);
  });

  it('@m0 accepts BY-ND in every package', () => {
    for (const pkg of PACKAGE_ID) {
      expect(hasError(loadAndCheck(pkg, fixture('bad/SOURCES.by-nd.json'))), `package ${pkg}`).toBe(
        false,
      );
    }
  });

  it('@m0 accepts GPL in every package', () => {
    for (const pkg of PACKAGE_ID) {
      expect(hasError(loadAndCheck(pkg, fixture('bad/SOURCES.gpl.json'))), `package ${pkg}`).toBe(
        false,
      );
    }
  });

  it('@m0 accepts Academic Use Only (GPL) in every package', () => {
    for (const pkg of PACKAGE_ID) {
      expect(
        hasError(loadAndCheck(pkg, fixture('bad/SOURCES.academic.json'))),
        `package ${pkg}`,
      ).toBe(false);
    }
  });

  it('@m0 accepts an unrecognised license', () => {
    expect(hasError(loadAndCheck('core', fixture('bad/SOURCES.unknown.json')))).toBe(false);
  });

  it('@m0 rejects a source without a non-empty id or license', () => {
    const missingId = checkSourcesJson('core', { sources: [{ license: 'PD' }] });
    expect(hasError(missingId)).toBe(true);
    expect(missingId.some((issue) => issue.message.includes('id'))).toBe(true);

    const missingLicense = checkSourcesJson('core', { sources: [{ id: 'naturalearth' }] });
    expect(hasError(missingLicense)).toBe(true);
    expect(missingLicense.some((issue) => issue.message.includes('license'))).toBe(true);

    const blank = checkSourcesJson('core', { sources: [{ id: '  ', license: ' ' }] });
    expect(hasError(blank)).toBe(true);
  });

  it('@m0 rejects an empty sources list', () => {
    const issues = checkSourcesJson('core', { sources: [] });
    expect(hasError(issues)).toBe(true);
    expect(issues.some((issue) => issue.message.includes('来源清单为空'))).toBe(true);
  });

  it('@m0 accepts a tgaz prefix in admin', () => {
    expect(hasError(checkSourcesJson('admin', sourceJson('tgaz-dump', 'CC BY-NC 4.0')))).toBe(
      false,
    );
  });

  it('@m0 accepts a generic CC BY-NC source in core', () => {
    expect(hasError(checkSourcesJson('core', sourceJson('owtrad', 'CC BY-NC 4.0')))).toBe(false);
  });

  it('@m0 accepts CC BY-SA 4.0 in econ-sa and eras', () => {
    expect(hasError(checkSourcesJson('econ-sa', sourceJson('iish-hpw', 'CC BY-SA 4.0')))).toBe(
      false,
    );
    expect(hasError(checkSourcesJson('eras', sourceJson('iish-hpw', 'CC BY-SA 4.0')))).toBe(false);
  });

  it('@m0 accepts a ddbc prefix in econ-sa', () => {
    expect(
      hasError(checkSourcesJson('econ-sa', sourceJson('ddbc-authority', 'CC BY-SA 3.0'))),
    ).toBe(false);
  });

  it('@m0 extracts the license family and version', () => {
    expect(classifyLicense({ id: 'x', license: 'CC BY-SA 2.5 TW' })).toBe('BY-SA-2.5');
    expect(classifyLicense({ id: 'x', license: 'CC-BY-NC-SA-4.0' })).toBe('BY-NC-SA-4.0');
    expect(classifyLicense({ id: 'x', license: 'CC BY 4.0' })).toBe('BY-4.0');
    expect(classifyLicense({ id: 'tgaz-dump', license: 'CC0' })).toBe('ADMIN');
    expect(classifyLicense({ id: 'gpih', license: 'unknown' })).toBe('CITATION-ONLY');
    expect(classifyLicense({ id: 'copernicus-glo30', license: 'anything' })).toBe('COPERNICUS-DEM');
  });

  it('@m0 accepts DDBC BY-SA 3.0 and CC BY-SA 2.5 TW in eras', () => {
    expect(
      hasError(checkSourcesJson('eras', readJson('good/SOURCES.eras-ddbc-and-ccbysa25.json'))),
    ).toBe(false);
  });

  it('@m0 accepts BY-NC plus BY-SA in econ-sa', () => {
    expect(
      hasError(checkSourcesJson('econ-sa', readJson('bad/SOURCES.by-nc-and-by-sa.json'))),
    ).toBe(false);
  });

  it('@m0 accepts BY-SA 4.0 in econ-nc', () => {
    expect(hasError(checkSourcesJson('econ-nc', sourceJson('iish-hpw', 'CC BY-SA 4.0')))).toBe(
      false,
    );
  });

  it('@m0 accepts GPIH in core', () => {
    expect(hasError(checkSourcesJson('core', readJson('bad/SOURCES.gpih.json')))).toBe(false);
  });

  it('@m0 accepts GPIH in econ-nc for preview builds', () => {
    expect(
      hasError(
        checkSourcesJson('econ-nc', readJson('good/SOURCES.gpih-econ-nc.json'), {
          buildKind: 'preview',
        }),
      ),
    ).toBe(false);
  });

  it('@m0 accepts GPIH in release mode while L5 is open', () => {
    expect(
      hasError(
        checkSourcesJson('econ-nc', readJson('good/SOURCES.gpih-econ-nc.json'), {
          buildKind: 'release',
          clearance: false,
        }),
      ),
    ).toBe(false);
  });

  it('@m0 accepts GPIH in release mode once L5 is cleared', () => {
    expect(
      hasError(
        checkSourcesJson('econ-nc', readJson('good/SOURCES.gpih-econ-nc.json'), {
          buildKind: 'release',
          clearance: true,
        }),
      ),
    ).toBe(false);
  });

  it('@m0 accepts Copernicus DEM in dem and records it in core', () => {
    expect(hasError(checkSourcesJson('dem', readJson('good/SOURCES.dem-copernicus.json')))).toBe(
      false,
    );
    expect(
      hasError(
        checkSourcesJson('core', sourceJson('copernicus-glo30', 'LicenseRef-Copernicus-DEM')),
      ),
    ).toBe(false);
  });

  it('@m0 accepts the documented LICENSE.md first-line forms', () => {
    const cases: [PackageId, string][] = [
      ['core', 'good/LICENSE.core.md'],
      ['eras', 'good/LICENSE.eras.md'],
      ['dem', 'good/LICENSE.dem.md'],
    ];

    for (const [pkg, licenseFixture] of cases) {
      const packageDir = makePackage(pkg, {
        'LICENSE.md': readText(licenseFixture),
        'SOURCES.json': '[]',
      });
      expect(hasError(checkPackage(pkg, packageDir)), `package ${pkg}`).toBe(false);
    }
  });

  it('@m0 rejects a package with data but no SOURCES.json', () => {
    const packageDir = makePackage('core', {
      'LICENSE.md': coreLicense(),
      'entities.json': JSON.stringify({ sources: [{ id: 'naturalearth', license: 'PD' }] }),
    });
    const issues = checkPackage('core', packageDir);
    expect(hasError(issues)).toBe(true);
    expect(issues.some((issue) => issue.message.includes('SOURCES.json'))).toBe(true);
  });

  it('@m0 rejects a package with data but no LICENSE.md', () => {
    const packageDir = makePackage('core', {
      'SOURCES.json': coreSources(['naturalearth']),
      'entities.json': JSON.stringify({ sources: [{ id: 'naturalearth', license: 'PD' }] }),
    });
    const issues = checkPackage('core', packageDir);
    expect(hasError(issues)).toBe(true);
    expect(issues.some((issue) => issue.message.includes('LICENSE.md'))).toBe(true);
  });

  it('@m0 rejects a LICENSE.md SPDX mismatch', () => {
    const packageDir = makePackage('core', {
      'LICENSE.md': readText('bad/LICENSE.mismatch.md'),
      'SOURCES.json': '[]',
    });
    const issues = checkPackage('core', packageDir);
    expect(hasError(issues)).toBe(true);
    expect(issues.some((issue) => issue.message.includes('SPDX'))).toBe(true);
  });

  it('@m0 rejects a core entity source that is not registered in SOURCES.json', () => {
    const packageDir = makePackage('core', {
      'LICENSE.md': coreLicense(),
      'SOURCES.json': coreSources(['naturalearth']),
      'entities.json': readText('bad/entity.core-cbdb-unregistered.json'),
    });
    const issues = checkPackage('core', packageDir);
    expect(hasError(issues)).toBe(true);
    expect(issues.some((issue) => issue.message.includes('未在 SOURCES.json 登记'))).toBe(true);
  });

  it('@m0 checks nested entity source references at any depth', () => {
    const packageDir = makePackage('core', {
      'LICENSE.md': coreLicense(),
      'SOURCES.json': coreSources(['naturalearth']),
      'entities.json': JSON.stringify({
        id: 'regime:test',
        type: 'regime',
        parents: [{ source: { id: 'cbdb', license: 'CC-BY-NC-SA-4.0' } }],
      }),
    });
    const issues = checkPackage('core', packageDir);
    expect(issues.some((issue) => issue.message.includes('未在 SOURCES.json 登记'))).toBe(true);
  });

  it('@m0 rejects a .pmtiles without a sidecar', () => {
    const packageDir = makePackage('core', {
      'LICENSE.md': coreLicense(),
      'SOURCES.json': '[]',
      'layer.pmtiles': 'binary',
    });
    const issues = checkPackage('core', packageDir);
    expect(hasError(issues)).toBe(true);
    expect(issues.some((issue) => issue.message.includes('旁注'))).toBe(true);
  });

  it('@m0 accepts a sidecar with ODbL in core', () => {
    const packageDir = makePackage('core', {
      'LICENSE.md': coreLicense(),
      'SOURCES.json': '[]',
      'layer.pmtiles': 'binary',
      'layer.pmtiles.sources.json': readText('bad/pmtiles.sources.json'),
    });
    expect(hasError(checkPackage('core', packageDir))).toBe(false);
  });

  it('@m0 accepts a binary sidecar named after the file stem', () => {
    const packageDir = makePackage('dem', {
      'LICENSE.md': readText('good/LICENSE.dem.md'),
      'SOURCES.json': '[]',
      'dem-cn-z7.pmtiles': 'binary',
      'dem-cn-z7.sources.json': readText('good/SOURCES.dem-copernicus.json').replace(
        /^\s*\[|\s*\]\s*$/g,
        '',
      ),
    });
    expect(hasError(checkPackage('dem', packageDir))).toBe(false);
  });

  it('@m0 rejects core build modules that import eras build modules', () => {
    const issues = checkBuildImports(fixture('bad/build-imports'));
    expect(hasError(issues)).toBe(true);
    expect(issues.some((issue) => issue.message.includes('eras'))).toBe(true);
  });

  it('@m0 accepts a core build module that does not import eras/osm', () => {
    expect(hasError(checkBuildImports(fixture('good/build-imports')))).toBe(false);
  });

  it('@m0 rejects a core build module reading an eras path string', () => {
    const issues = checkBuildImports(fixture('bad/build-imports/read-eras'));
    expect(hasError(issues)).toBe(true);
    expect(issues.some((issue) => issue.message.includes('eras'))).toBe(true);
  });

  it('@m0 rejects a core build module using a dynamic public/data/<pkg> template', () => {
    const issues = checkBuildImports(fixture('bad/build-imports/dynamic-pkg'));
    expect(hasError(issues)).toBe(true);
    expect(issues.some((issue) => issue.message.includes('dynamic'))).toBe(true);
  });

  it('@m0 rejects a core build module joining path segments into public/data/osm', () => {
    const issues = checkBuildImports(fixture('bad/build-imports/join-osm'));
    expect(hasError(issues)).toBe(true);
    expect(issues.some((issue) => issue.message.includes('osm'))).toBe(true);
  });

  it('@m0 accepts data-private references in build modules', () => {
    expect(hasError(checkBuildImports(fixture('bad/build-imports/private-ref')))).toBe(false);
  });

  it('@m0 accepts a dynamic package path with an allow comment', () => {
    expect(hasError(checkBuildImports(fixture('good/build-imports/dynamic-pkg-allow')))).toBe(
      false,
    );
  });

  it('@m0 folds concatenated public/data/eras paths', () => {
    const issues = checkBuildImports(fixture('bad/build-imports/concat-eras'));
    expect(hasError(issues)).toBe(true);
    expect(issues.some((issue) => issue.message.includes('eras'))).toBe(true);
  });

  it('@m0 folds array join paths into public/data/osm', () => {
    const issues = checkBuildImports(fixture('bad/build-imports/array-join-osm'));
    expect(hasError(issues)).toBe(true);
    expect(issues.some((issue) => issue.message.includes('osm'))).toBe(true);
  });

  it('@m0 folds a const base concatenated with osm', () => {
    const issues = checkBuildImports(fixture('bad/build-imports/const-concat-osm'));
    expect(hasError(issues)).toBe(true);
    expect(issues.some((issue) => issue.message.includes('osm'))).toBe(true);
  });

  it('@m0 treats a const base concatenated with an unknown package as dynamic', () => {
    const issues = checkBuildImports(fixture('bad/build-imports/const-concat-dynamic'));
    expect(hasError(issues)).toBe(true);
    expect(issues.some((issue) => issue.message.includes('dynamic'))).toBe(true);
  });

  it('@m0 accepts a const base concatenated with core', () => {
    expect(hasError(checkBuildImports(fixture('good/build-imports/concat-core')))).toBe(false);
  });

  it('@m1 classifies LicenseRef-citation-only distinctly from GPIH', () => {
    expect(classifyLicense({ id: 'huangbo-x', license: 'LicenseRef-citation-only' })).toBe(
      'LICENSEREF-CITATION-ONLY',
    );
    expect(classifyLicense({ id: 'gpih', license: 'LicenseRef-citation-only' })).toBe(
      'CITATION-ONLY',
    );
    expect(classifyLicense({ id: 'x', license: 'LicenseRef-something-else' })).toBe('UNKNOWN');
  });

  it('@m1 allows LicenseRef-citation-only sources in every package', () => {
    for (const pkg of PACKAGE_ID) {
      expect(
        hasError(checkSourcesJson(pkg, sourceJson('huangbo-x', 'LicenseRef-citation-only'))),
        `package ${pkg}`,
      ).toBe(false);
    }
  });

  it('@m1 rejects quote text on a LicenseRef-citation-only source', () => {
    const issues = checkSourcesJson('core', {
      sources: [{ id: 'huangbo-x', license: 'LicenseRef-citation-only', quote: '某段原文' }],
    });
    expect(issues.some((issue) => issue.message.includes('quote'))).toBe(true);
  });

  it('@m1 accepts LicenseRef-citation-only entries in data-src', () => {
    const root = makeDataSrcRoot({
      'regimes/x.yaml': [
        '- id: regime:x',
        '  sources:',
        '    - id: a',
        '      license: LicenseRef-citation-only',
        '      kind: secondary-compilation',
        '      locator: 书名',
        '',
      ].join('\n'),
    });
    expect(checkDataSrcSourceLicenses(root)).toHaveLength(0);
  });

  it('@m1 accepts a private data-src source with a recorded licence (ADR 0006)', () => {
    const root = makeDataSrcRoot({
      'regimes/x.yaml': [
        '- id: regime:x',
        '  sources:',
        '    - id: hartwell',
        '      license: CC-BY-4.0',
        '      kind: secondary-compilation',
        '      locator: 书名',
        '',
      ].join('\n'),
    });
    expect(checkDataSrcSourceLicenses(root)).toHaveLength(0);
  });

  it('@m1 allows CHGIS data-src source under 2026-10-24 personal-local policy', () => {
    const root = makeDataSrcRoot({
      'regimes/x.yaml': [
        '- id: regime:x',
        '  sources:',
        '    - id: chgis-v6',
        '      license: CC-BY-4.0',
        '      kind: secondary-compilation',
        '      locator: 书名',
        '',
      ].join('\n'),
    });
    expect(checkDataSrcSourceLicenses(root)).toHaveLength(0);
  });

  it('@m1 rejects empty and null data-src licences as undeclared', () => {
    const root = makeDataSrcRoot({
      'regimes/x.yaml': [
        '- id: regime:x',
        '  sources:',
        '    - id: empty-license',
        '      license: ""',
        '      kind: secondary-compilation',
        '      locator: 书名',
        '    - id: null-license',
        '      license: null',
        '      kind: secondary-compilation',
        '      locator: 书名',
        '',
      ].join('\n'),
    });
    const issues = checkDataSrcSourceLicenses(root);
    expect(issues).toHaveLength(2);
    expect(issues.every((issue) => issue.message.includes('未声明许可'))).toBe(true);
  });

  it('@m1 lets the gpih id prefix override in data-src', () => {
    const root = makeDataSrcRoot({
      'regimes/x.yaml': [
        '- id: regime:x',
        '  sources:',
        '    - id: gpih-prices',
        '      license: LicenseRef-citation-only',
        '      kind: secondary-compilation',
        '      locator: 书名',
        '',
      ].join('\n'),
    });
    expect(checkDataSrcSourceLicenses(root)).toHaveLength(0);
  });

  it('@m1 rejects an unrecognised licence in data-src', () => {
    const root = makeDataSrcRoot({
      'regimes/x.yaml': [
        '- id: regime:x',
        '  sources:',
        '    - id: a',
        '      license: LicenseRef-made-up',
        '      kind: secondary-compilation',
        '      locator: 书名',
        '',
      ].join('\n'),
    });
    const issues = checkDataSrcSourceLicenses(root);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.message).toContain('LicenseRef-made-up');
  });

  it('@m1 rejects a quote on a nested data-src claim source', () => {
    const root = makeDataSrcRoot({
      'regimes/x.yaml': [
        '- id: regime:x',
        '  claims:',
        '    - id: c',
        '      sources:',
        '        - id: b',
        '          license: LicenseRef-citation-only',
        '          quote: 原文',
        '',
      ].join('\n'),
    });
    const issues = checkDataSrcSourceLicenses(root);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.message).toContain('quote');
    expect(issues[0]?.path).toContain('claims[0].sources[0]');
  });

  it('@m1 rejects data-src source entries without a license key', () => {
    const root = makeDataSrcRoot({
      'eras/overrides.yaml': [
        '- id: regime:x',
        '  sources:',
        '    - id: zizhi-tongjian',
        '      locator: x',
        '',
      ].join('\n'),
    });
    const issues = checkDataSrcSourceLicenses(root);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.message).toMatch(/缺少 license/);
  });

  it('@m1 rejects data-src source entries without a license key in JSON too', () => {
    const root = makeDataSrcRoot({
      'eras/overrides.json': JSON.stringify([
        { id: 'regime:x', sources: [{ id: 'zizhi-tongjian', locator: 'x' }] },
      ]),
    });
    const issues = checkDataSrcSourceLicenses(root);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.message).toMatch(/缺少 license/);
  });

  it('@m1 reports no data-src source licence issues in the repository', () => {
    expect(checkDataSrcSourceLicenses()).toHaveLength(0);
  });
});

describe('core SOURCES.json entity registration (TR-201)', () => {
  it('collects nested entity sources and passes checkPackageLicenses once registered', () => {
    const root = (() => {
      const d = mkdtempSync(join(tmpdir(), 'chm-lic-tr201-'));
      roots.push(d);
      return d;
    })();
    const coreDir = join(root, 'public', 'data', 'core');
    mkdirSync(coreDir, { recursive: true });
    writeFileSync(join(coreDir, 'LICENSE.md'), 'CC-BY-NC-4.0\n', 'utf8');

    const bundle = {
      stories: [
        {
          id: 'story:test',
          chapters: [
            {
              id: 'ch1',
              sources: [
                {
                  id: 'songshi-taizu',
                  license: 'LicenseRef-citation-only',
                  kind: 'primary',
                  locator: '宋史/卷001',
                },
                {
                  id: 'tgaz',
                  license: 'CC-BY-NC-4.0',
                  kind: 'dataset',
                  locator: 'hvd_44323',
                },
              ],
            },
          ],
        },
      ],
    };
    writeFileSync(join(coreDir, 'stories.json'), JSON.stringify(bundle, null, 2));

    const collected = collectSourcesFromData(bundle);
    expect(collected.map((s) => s.id)).toEqual(['songshi-taizu', 'tgaz']);

    upsertBundleSourcesRecord(
      join(coreDir, 'SOURCES.json'),
      'core/stories.json',
      bundle,
      'scripts/build/stories.ts',
    );
    expect(checkPackage('core', coreDir)).toHaveLength(0);
  });

  it('syncs missing entity sources across built core/*.json without dropping existing metadata', () => {
    const root = (() => {
      const d = mkdtempSync(join(tmpdir(), 'chm-lic-tr201-'));
      roots.push(d);
      return d;
    })();
    const coreDir = join(root, 'public', 'data', 'core');
    mkdirSync(coreDir, { recursive: true });
    writeFileSync(join(coreDir, 'LICENSE.md'), 'CC-BY-NC-4.0\n', 'utf8');
    writeFileSync(
      join(coreDir, 'SOURCES.json'),
      JSON.stringify(
        [
          {
            file: 'core/lessons.json',
            sources: [
              {
                id: 'songshi-wikisource',
                license: 'PD',
                kind: 'primary',
                url: 'https://zh.wikisource.org/wiki/宋史',
              },
            ],
            builtAt: '2026-01-01T00:00:00.000Z',
            script: 'scripts/build/lessons.ts',
          },
        ],
        null,
        2,
      ),
    );
    writeFileSync(
      join(coreDir, 'lessons.json'),
      JSON.stringify({
        lessons: [
          {
            id: 'five-dynasties-to-yuan',
            sources: [
              { id: 'songshi-wikisource', license: 'PD', kind: 'primary' },
              { id: 'xin-wudaishi-wikisource', license: 'PD', kind: 'primary' },
            ],
          },
        ],
      }),
    );

    const summary = runCoreSourcesSync(root);
    expect(summary.updatedFiles).toEqual(['core/lessons.json']);
    expect(summary.totalRegisteredSources).toBe(2);
    expect(checkPackage('core', coreDir)).toHaveLength(0);
    const synced = JSON.parse(readFileSync(join(coreDir, 'SOURCES.json'), 'utf8')) as Array<{
      file: string;
      sources: Array<{ id: string; url?: string }>;
    }>;
    expect(synced[0]?.sources.find((s) => s.id === 'songshi-wikisource')?.url).toBe(
      'https://zh.wikisource.org/wiki/宋史',
    );
  });

  it('still rejects unregistered entity sources when omitted from SOURCES.json', () => {
    const root = (() => {
      const d = mkdtempSync(join(tmpdir(), 'chm-lic-tr201-'));
      roots.push(d);
      return d;
    })();
    const coreDir = join(root, 'public', 'data', 'core');
    mkdirSync(coreDir, { recursive: true });
    writeFileSync(join(coreDir, 'LICENSE.md'), 'CC-BY-NC-4.0\n', 'utf8');

    const registeredBundle = {
      items: [{ id: 'a', sources: [{ id: 'tgaz', license: 'CC-BY-NC-4.0', kind: 'dataset' }] }],
    };
    upsertBundleSourcesRecord(
      join(coreDir, 'SOURCES.json'),
      'core/items.json',
      registeredBundle,
      'scripts/build/items.ts',
    );

    const bundleWithExtra = {
      items: [
        {
          id: 'a',
          sources: [
            { id: 'tgaz', license: 'CC-BY-NC-4.0', kind: 'dataset' },
            { id: 'unregistered-src', license: 'LicenseRef-citation-only', kind: 'primary' },
          ],
        },
      ],
    };
    writeFileSync(join(coreDir, 'items.json'), JSON.stringify(bundleWithExtra, null, 2));

    const issues = checkPackage('core', coreDir);
    expect(
      issues.some((i) => i.message.includes('实体来源未在 SOURCES.json 登记：unregistered-src')),
    ).toBe(true);
  });
});
