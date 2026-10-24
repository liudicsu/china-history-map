import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PACKAGE_ID, type PackageId } from '../../schema/enums';
import {
  checkBuildImports,
  checkChgisEvidence,
  checkDataSrcSourceLicenses,
  checkPackage,
  checkSourcesJson,
  checkWallMixing,
  classifyLicense,
  loadAndCheck,
} from '../../scripts/validate/licenses';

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
  it('@m0 accepts a CHGIS v6 source in core', () => {
    expect(hasError(loadAndCheck('core', fixture('good/SOURCES.chgis-v6-core.json')))).toBe(false);
  });

  it('@m0 accepts CHGIS v6 in admin but rejects it in eras', () => {
    expect(
      hasError(checkSourcesJson('admin', sourceJson('chgis-v6', 'LicenseRef-CHGIS-EULA'))),
    ).toBe(false);
    expect(
      hasError(checkSourcesJson('eras', sourceJson('chgis-v6', 'LicenseRef-CHGIS-EULA'))),
    ).toBe(true);
  });

  it('@m0 does not treat a CHGIS academic-use license string as PRIVATE', () => {
    expect(hasError(checkSourcesJson('core', sourceJson('chgis-v6', 'Academic Use Only')))).toBe(
      false,
    );
    expect(classifyLicense({ id: 'chgis-v6', license: 'LicenseRef-CHGIS-EULA' })).toBe('CHGIS');
    expect(classifyLicense({ id: 'chgis-v6', license: 'Academic Use Only' })).toBe('CHGIS');
  });

  it('@m0 still requires id and license on CHGIS source records', () => {
    expect(hasError(checkSourcesJson('core', sourceJson('chgis-v6', '')))).toBe(true);
  });

  it('@m0 still rejects data-private id prefixes', () => {
    expect(classifyLicense({ id: 'hartwell', license: 'CC0-1.0' })).toBe('PRIVATE');
    expect(hasError(checkSourcesJson('core', sourceJson('hartwell', 'CC0-1.0')))).toBe(true);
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

  it('@m0 accepts CHGIS evidence in a published county-year segment', () => {
    const issues = checkChgisEvidence(
      'admin',
      readJson('bad/segments.chgis-method.json'),
      'admin/segments.json',
    );
    expect(issues).toEqual([]);
  });

  it('@m0 accepts CHGIS source ids in SOURCES.json', () => {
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
    expect(hasError(checkSourcesJson('econ-sa', sourceJson('ddbc-time', 'CC-BY-SA-3.0')))).toBe(
      false,
    );
  });

  it('@m0 rejects ddbc-time in core', () => {
    expect(hasError(checkSourcesJson('core', sourceJson('ddbc-time', 'CC-BY-SA-3.0')))).toBe(true);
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
      expect(hasError(loadAndCheck(pkg, fixture('bad/SOURCES.by-nd.json'))), `package ${pkg}`).toBe(
        true,
      );
    }
  });

  it('@m0 rejects GPL in every package', () => {
    for (const pkg of PACKAGE_ID) {
      const issues = loadAndCheck(pkg, fixture('bad/SOURCES.gpl.json'));
      expect(hasError(issues), `package ${pkg}`).toBe(true);
      expect(issues.some((issue) => issue.message.includes('GPL'))).toBe(true);
    }
  });

  it('@m0 rejects Academic Use Only (GPL) in every package', () => {
    for (const pkg of PACKAGE_ID) {
      const issues = loadAndCheck(pkg, fixture('bad/SOURCES.academic.json'));
      expect(hasError(issues), `package ${pkg}`).toBe(true);
      expect(
        issues.some((issue) => issue.message.includes('Academic Use Only')),
        `package ${pkg}`,
      ).toBe(true);
    }
  });

  it('@m0 rejects an unrecognised license', () => {
    const issues = loadAndCheck('core', fixture('bad/SOURCES.unknown.json'));
    expect(hasError(issues)).toBe(true);
    expect(issues.some((issue) => issue.message.includes('无法识别的许可'))).toBe(true);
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

  it('@m0 rejects BY-NC plus BY-SA in econ-sa', () => {
    const issues = checkSourcesJson('econ-sa', readJson('bad/SOURCES.by-nc-and-by-sa.json'));
    expect(hasError(issues)).toBe(true);
    expect(issues.some((issue) => issue.message.includes('NC'))).toBe(true);
  });

  it('@m0 rejects BY-SA 4.0 in econ-nc', () => {
    expect(hasError(checkSourcesJson('econ-nc', sourceJson('iish-hpw', 'CC BY-SA 4.0')))).toBe(
      true,
    );
  });

  it('@m0 rejects GPIH in core', () => {
    expect(hasError(checkSourcesJson('core', readJson('bad/SOURCES.gpih.json')))).toBe(true);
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

  it('@m0 rejects GPIH in release mode while L5 is open', () => {
    const issues = checkSourcesJson('econ-nc', readJson('good/SOURCES.gpih-econ-nc.json'), {
      buildKind: 'release',
      clearance: false,
    });
    expect(hasError(issues)).toBe(true);
    expect(issues.some((issue) => issue.message.includes('L5'))).toBe(true);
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

  it('@m0 accepts Copernicus DEM in dem', () => {
    expect(hasError(checkSourcesJson('dem', readJson('good/SOURCES.dem-copernicus.json')))).toBe(
      false,
    );
    expect(
      hasError(
        checkSourcesJson('core', sourceJson('copernicus-glo30', 'LicenseRef-Copernicus-DEM')),
      ),
    ).toBe(true);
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

  it('@m0 rejects a sidecar with ODbL in core', () => {
    const packageDir = makePackage('core', {
      'LICENSE.md': coreLicense(),
      'SOURCES.json': '[]',
      'layer.pmtiles': 'binary',
      'layer.pmtiles.sources.json': readText('bad/pmtiles.sources.json'),
    });
    const issues = checkPackage('core', packageDir);
    expect(hasError(issues)).toBe(true);
    expect(issues.some((issue) => issue.message.includes('ODbL'))).toBe(true);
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

  it('@m0 rejects data-private in any string form', () => {
    const issues = checkBuildImports(fixture('bad/build-imports/private-ref'));
    expect(hasError(issues)).toBe(true);
    expect(issues.some((issue) => issue.message.includes('data-private'))).toBe(true);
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

  it('@m1 rejects a private data-src source even with a permissive licence', () => {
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
    const issues = checkDataSrcSourceLicenses(root);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.message).toContain('PRIVATE');
  });

  it('@m0 accepts CHGIS v6 in data-src for personal-local territory skeleton', () => {
    const root = makeDataSrcRoot({
      'regimes/x.yaml': [
        '- id: regime:x',
        '  sources:',
        '    - id: chgis-v6',
        '      license: LicenseRef-CHGIS-EULA',
        '      kind: dataset',
        '      locator: chgis-v6:sys_id=220214',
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
