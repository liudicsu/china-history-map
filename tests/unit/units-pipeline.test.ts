import { readFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ASSIGN_BANNED_CHGIS_PATH_MARKERS,
  assertNotChgisGeometryPath,
  assignUnits,
  loadPatches,
  validatePatch,
} from '../../scripts/build/assign';
import { runChgisCompare } from '../../scripts/build/chgis-compare';
import { buildLineageClusters, applyClusterIds } from '../../scripts/build/clusters';
import {
  buildUnitVersions,
  buildRenameChanges,
  type TgazPlaceRecord,
  type TgazPrecByEdge,
  type TgazPartOfEdge,
} from '../../scripts/build/units';
import {
  clipToMvpRange,
  intersectsMvpRange,
  tgazClosedToHalfOpen,
  unitIdFromTgaz,
} from '../../scripts/build/units-lib';
import type { UnitExpectEntry } from '../../scripts/build/units-types';
import { MVP_RANGE } from '../../src/config';
import { ROOT_DIR } from '../../scripts/lib/io';

const workRoots: string[] = [];
afterEach(() => {
  while (workRoots.length > 0) {
    const root = workRoots.pop();
    if (root) rmSync(root, { recursive: true, force: true });
  }
});

function tempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'units-'));
  workRoots.push(root);
  return root;
}

function place(
  partial: Partial<TgazPlaceRecord> & Pick<TgazPlaceRecord, 'sysId' | 'name' | 'begYr' | 'endYr'>,
): TgazPlaceRecord {
  return {
    id: Number(partial.sysId.replace(/\D/g, '')) || 1,
    generic: '县',
    levRank: '6',
    lng: 120.0,
    lat: 30.0,
    presentText: '今浙江杭州',
    censoredEnd: partial.endYr === 1911,
    approxStart: false,
    approxEnd: false,
    ...partial,
  };
}

describe('units year helpers / MVP_RANGE', () => {
  it('MVP_RANGE is half-open [907, 1369)', () => {
    expect(MVP_RANGE).toEqual([907, 1369]);
  });

  it('tgazClosedToHalfOpen adds 1 to inclusive end', () => {
    expect(tgazClosedToHalfOpen(1129, 1277)).toEqual({ from: 1129, to: 1278 });
  });

  it('only keeps versions intersecting MVP_RANGE', () => {
    expect(intersectsMvpRange(621, 1912)).toBe(true);
    expect(intersectsMvpRange(200, 500)).toBe(false);
    expect(intersectsMvpRange(1400, 1500)).toBe(false);
    expect(clipToMvpRange(621, 1912)).toEqual({ from: 907, to: 1369 });
    expect(clipToMvpRange(1129, 1278)).toEqual({ from: 1129, to: 1278 });
    expect(clipToMvpRange(200, 500)).toBeNull();
  });
});

describe('buildUnitVersions MVP filter', () => {
  it('drops out-of-range places and clips in-range ones', () => {
    const places = [
      place({ sysId: 'hvd_1', name: '汉县', begYr: 100, endYr: 200 }),
      place({ sysId: 'hvd_40079', name: '钱塘县', begYr: 621, endYr: 1911 }),
      place({ sysId: 'hvd_9', name: '清县', begYr: 1400, endYr: 1911, generic: '县' }),
    ];
    const { versions, skippedOutsideMvp } = buildUnitVersions(places);
    expect(skippedOutsideMvp).toBe(2);
    expect(versions).toHaveLength(1);
    expect(versions[0]!.tgazId).toBe('hvd_40079');
    expect(versions[0]!.validFrom).toBe(907);
    expect(versions[0]!.validTo).toBe(1369);
    expect(versions[0]!.id).toBe('unit:hvd_40079');
  });
});

describe('clusters lineage context', () => {
  it('links prec_by members into one cluster including out-of-range predecessor', () => {
    const earlier = place({
      sysId: 'hvd_44315',
      name: '浚仪县',
      begYr: 617,
      endYr: 1008,
      lng: 114.34,
      lat: 34.78,
      presentText: '今河南开封市',
    });
    const later = place({
      sysId: 'hvd_44316',
      name: '祥符县',
      begYr: 1009,
      endYr: 1911,
      lng: 114.34,
      lat: 34.78,
      presentText: '今河南开封',
    });
    const map = new Map([
      [earlier.sysId, earlier],
      [later.sysId, later],
    ]);
    const precBy: TgazPrecByEdge[] = [{ fromSysId: 'hvd_44316', precSysId: 'hvd_44315' }];
    const { versions } = buildUnitVersions([earlier, later]);
    const mvp = new Set(versions.map((v) => v.tgazId!));
    const { clusters, clusterIdBySysId } = buildLineageClusters(map, precBy, mvp);
    expect(clusters.length).toBeGreaterThanOrEqual(1);
    const cluster = clusters.find((c) => c.members.includes(unitIdFromTgaz('hvd_44316')));
    expect(cluster?.members).toEqual(
      expect.arrayContaining([unitIdFromTgaz('hvd_44315'), unitIdFromTgaz('hvd_44316')]),
    );
    applyClusterIds(versions, clusterIdBySysId);
    expect(versions.every((v) => v.clusterId === cluster!.id)).toBe(true);

    const renames = buildRenameChanges(precBy, map);
    expect(renames.some((c) => c.kind === 'rename')).toBe(true);
  });
});

describe('assign.ts never reads CHGIS faces', () => {
  it('source text of assign.ts contains no CHGIS geometry loaders', () => {
    const src = readFileSync(join(ROOT_DIR, 'scripts/build/assign.ts'), 'utf8');
    // Allowed: documentation / ban-list mentioning CHGIS; banned: imports or path opens.
    expect(src).toMatch(/HARD RULE/);
    expect(src).not.toMatch(/from ['"].*chgis/i);
    expect(src).not.toMatch(/readFileSync\([^)]*chgis/i);
    expect(src).not.toMatch(/createReadStream\([^)]*chgis/i);
    expect(src).not.toMatch(/shapefile/i);
    expect(src).not.toMatch(/better-sqlite3/); // assign must not open CHGIS sqlite either
    // Ban-list may mention .shp as a forbidden marker; ensure no loader opens one.
    expect(src).not.toMatch(/readFileSync\([^)]*\.shp/);
    expect(src).not.toMatch(/createReadStream\([^)]*\.shp/);
    expect(ASSIGN_BANNED_CHGIS_PATH_MARKERS).toEqual(
      expect.arrayContaining(['chgis-v6', 'time_pref_pgn', 'v6_time_pref']),
    );
  });

  it('assertNotChgisGeometryPath rejects CHGIS face paths', () => {
    expect(() => assertNotChgisGeometryPath('data-raw/chgis-v6/foo.shp')).toThrow(/禁止读取 CHGIS/);
    expect(() => assertNotChgisGeometryPath('data-src/patches/kaifeng-parents.yaml')).not.toThrow();
  });

  it('within / parents come from part_of + patches only', () => {
    const child = place({
      sysId: 'hvd_40079',
      name: '钱塘县',
      begYr: 621,
      endYr: 1911,
    });
    const { versions } = buildUnitVersions([child]);
    const partOf: TgazPartOfEdge[] = [
      {
        childSysId: 'hvd_40079',
        parentSysId: 'hvd_32344',
        beginYear: 1129,
        endYear: 1277,
      },
    ];
    const placesBySysId = new Map([[child.sysId, child]]);
    const result = assignUnits({
      versions,
      changes: [],
      partOf,
      placesBySysId,
      patches: [],
    });
    const v = result.versions[0]!;
    expect(v.parents).toHaveLength(1);
    expect(v.parents[0]!.id).toBe('unit:hvd_32344');
    expect(v.parents[0]!.from).toBe(1129);
    expect(v.parents[0]!.to).toBe(1278);
    expect(result.segments[0]!.relation).toBe('seat');
  });
});

describe('patches require sources', () => {
  it('validatePatch fails without sources', () => {
    expect(() =>
      validatePatch(
        {
          id: 'patch:bad',
          childTgazId: 'hvd_44323',
          parentName: '开封府',
          from: 907,
          to: 1288,
          sources: [],
        },
        'test.yaml',
      ),
    ).toThrow(/无出处/);
  });

  it('loadPatches reads committed kaifeng patch with sources', () => {
    const patches = loadPatches(join(ROOT_DIR, 'data-src/patches'));
    expect(patches.length).toBeGreaterThanOrEqual(1);
    const k = patches.find((p) => p.childTgazId === 'hvd_44323');
    expect(k).toBeTruthy();
    expect(k!.sources.length).toBeGreaterThanOrEqual(1);
    expect(k!.from).toBe(907);
    expect(k!.to).toBe(1288);
    expect(k!.parentName).toBe('开封府');
    expect(k!.parentTgazId ?? null).toBeNull();
    // DATA §3.3: 后梁/后晋/后汉/后周/北宋/金 — do not stamp a single regime.
    expect(k!.regimeId).toBeUndefined();
  });
});

describe('assign does not paint a partial-span patch regime onto an unsplit version', () => {
  it('committed 开封县 patch leaves hvd_44323 as regime:unassigned', () => {
    const child = place({
      sysId: 'hvd_44323',
      name: '开封县',
      begYr: 712,
      endYr: 1367,
      lng: 114.34,
      lat: 34.78,
      presentText: '今河南开封',
    });
    const { versions } = buildUnitVersions([child]);
    expect(versions[0]!.validFrom).toBe(907);
    expect(versions[0]!.validTo).toBe(1368);
    expect(versions[0]!.regimeId).toBe('regime:unassigned');
    const patches = loadPatches(join(ROOT_DIR, 'data-src/patches'));
    const result = assignUnits({
      versions,
      changes: [],
      partOf: [],
      placesBySysId: new Map([[child.sysId, child]]),
      patches,
    });
    const kaifeng = result.versions.find((v) => v.tgazId === 'hvd_44323');
    expect(kaifeng?.regimeId).toBe('regime:unassigned');
    expect(kaifeng?.parents.some((p) => p.from === 907 && p.to === 1288)).toBe(true);
  });

  it('even a partial-span regimeId on [907, 1288) does not label [907, 1368)', () => {
    const child = place({
      sysId: 'hvd_44323',
      name: '开封县',
      begYr: 712,
      endYr: 1367,
    });
    const { versions } = buildUnitVersions([child]);
    const result = assignUnits({
      versions,
      changes: [],
      partOf: [],
      placesBySysId: new Map([[child.sysId, child]]),
      patches: [
        {
          id: 'patch:fixture-partial-regime',
          childTgazId: 'hvd_44323',
          parentName: '开封府',
          from: 907,
          to: 1288,
          regimeId: 'regime:northern-song',
          sources: [{ id: 'tgaz', locator: 'hvd_44323', license: 'CC-BY-NC-4.0', kind: 'dataset' }],
        },
      ],
    });
    expect(result.versions[0]!.regimeId).toBe('regime:unassigned');
  });
});

describe('units-expect.json sourced expectations', () => {
  it('every expect entry has sources and matches build clip math', () => {
    const raw = JSON.parse(
      readFileSync(join(ROOT_DIR, 'tests/fixtures/units-expect.json'), 'utf8'),
    ) as { entries: UnitExpectEntry[] };
    expect(raw.entries.length).toBeGreaterThanOrEqual(5);
    for (const entry of raw.entries) {
      expect(entry.sources?.length).toBeGreaterThanOrEqual(1);
      expect(entry.sources[0]!.id).toBeTruthy();
      expect(entry.from).toBeGreaterThanOrEqual(MVP_RANGE[0]);
      expect(entry.to).toBeLessThanOrEqual(MVP_RANGE[1]);
      expect(entry.from).toBeLessThan(entry.to);
    }
  });
});

describe('chgis-compare without local CHGIS', () => {
  it('skips clearly and writes stub report (no download)', () => {
    const root = tempRoot();
    const outPath = join(root, 'reports', 'chgis-compare.html');
    const result = runChgisCompare({
      outPath,
      candidates: [join(root, 'no-such-chgis')],
    });
    expect(result.status).toBe('skipped');
    expect(result.reason).toMatch(/未找到本地 CHGIS/);
    expect(existsSync(outPath)).toBe(true);
    const html = readFileSync(outPath, 'utf8');
    expect(html).toMatch(/已跳过/);
    expect(html).not.toMatch(/http:\/\/|https:\/\//); // no download URL action
  });

  it('fails when --require-chgis and missing', () => {
    const root = tempRoot();
    const result = runChgisCompare({
      outPath: join(root, 'x.html'),
      candidates: [join(root, 'missing')],
      requireChgis: true,
    });
    expect(result.status).toBe('failed');
  });
});

describe('default data:fetch order unchanged (tgaz/cbdb --only only)', () => {
  it('fetch index default pipeline excludes tgaz and cbdb', () => {
    const src = readFileSync(join(ROOT_DIR, 'scripts/fetch/index.ts'), 'utf8');
    // Extract the only === undefined block
    const m = src.match(/if \(only === undefined\) \{([\s\S]*?)return;\n {2}\}/);
    expect(m).toBeTruthy();
    const block = m![1]!;
    expect(block).toMatch(/runWikisourceFetch/);
    expect(block).toMatch(/runDdbcFetch/);
    expect(block).toMatch(/runNaturalEarthFetch/);
    expect(block).toMatch(/runGeoBoundariesFetch/);
    expect(block).toMatch(/runChgisFetch/);
    expect(block).not.toMatch(/runTgaz/);
    expect(block).not.toMatch(/runCbdb/);
    // Order: wikisource → ddbc → naturalearth → geoboundaries → chgis-v6
    const order = [
      'runWikisourceFetch',
      'runDdbcFetch',
      'runNaturalEarthFetch',
      'runGeoBoundariesFetch',
      'runChgisFetch',
    ];
    let last = -1;
    for (const name of order) {
      const idx = block.indexOf(name);
      expect(idx).toBeGreaterThan(last);
      last = idx;
    }
    expect(src).toMatch(/only === 'tgaz'/);
    expect(src).toMatch(/only === 'cbdb'/);
  });
});

describe('live TGAZ sqlite expectations (optional)', () => {
  const dbPath =
    process.env.TGAZ_SQLITE_PATH ??
    (existsSync(join(ROOT_DIR, 'data-raw/tgaz/tgaz.sqlite'))
      ? join(ROOT_DIR, 'data-raw/tgaz/tgaz.sqlite')
      : existsSync('/workspace/chm-tr148/data-raw/tgaz/tgaz.sqlite')
        ? '/workspace/chm-tr148/data-raw/tgaz/tgaz.sqlite'
        : join(ROOT_DIR, 'data-raw/tgaz/tgaz.sqlite'));
  const hasDb = existsSync(dbPath);

  it.runIf(hasDb)('matches units-expect.json against live dump', async () => {
    const { loadTgazSqlite, buildUnitsFromDb } = await import('../../scripts/build/units');
    const { loadPatches, assignUnits } = await import('../../scripts/build/assign');
    const db = loadTgazSqlite(dbPath);
    try {
      const built = buildUnitsFromDb(db);
      const expectRaw = JSON.parse(
        readFileSync(join(ROOT_DIR, 'tests/fixtures/units-expect.json'), 'utf8'),
      ) as { entries: UnitExpectEntry[] };
      for (const entry of expectRaw.entries) {
        const v = built.versions.find((x) => x.tgazId === entry.tgazId);
        expect(v, entry.tgazId).toBeTruthy();
        expect(v!.name).toBe(entry.name);
        expect(v!.validFrom).toBe(entry.from);
        expect(v!.validTo).toBe(entry.to);
        if (entry.level) expect(v!.level).toBe(entry.level);
        if (entry.generic) expect(v!.generic).toBe(entry.generic);
      }
      const patches = loadPatches(join(ROOT_DIR, 'data-src/patches'));
      const assigned = assignUnits({
        versions: built.versions,
        changes: built.changes,
        partOf: built.partOf,
        placesBySysId: built.placesBySysId,
        patches,
      });
      const kaifeng = assigned.versions.find((v) => v.tgazId === 'hvd_44323');
      expect(kaifeng?.parents.some((p) => p.from === 907 && p.to === 1288)).toBe(true);
      expect(kaifeng?.regimeId).toBe('regime:unassigned');
    } finally {
      db.close();
    }
  });
});
