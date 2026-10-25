import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { stringify } from 'yaml';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadBaselines, type BaselineGroup, type BaselinesFile } from '../../scripts/lib/baselines';
import {
  assertDash10Releasable,
  assertDash9Releasable,
  buildKindFromEnv,
  DASH10_FILE,
  DASH9_FILE,
  dash10Gate,
  dash9Gate,
  ISLANDS_FILE,
  islandRing,
  loadDash10,
  loadDash9,
  loadIslands,
  type Dash10Feature,
  type Dash9Feature,
  type IslandEntry,
} from '../../scripts/lib/basemap';
import { ROOT_DIR } from '../../scripts/lib/io';

const roots: string[] = [];

function makeRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'basemap-lib-'));
  roots.push(root);
  return root;
}

function writeIslandData(root: string, data: unknown): void {
  const file = join(root, ISLANDS_FILE);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, typeof data === 'string' ? data : stringify(data), 'utf8');
}

function writeDash10(root: string, data: unknown): void {
  const file = join(root, DASH10_FILE);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(data), 'utf8');
}

function writeDash9(root: string, data: unknown): void {
  const file = join(root, DASH9_FILE);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(data), 'utf8');
}

function writeReviewFile(root: string): void {
  const file = join(root, 'docs', 'review', 'basemap.md');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, '# fixture review\n', 'utf8');
}

function dash9Fixture(reviewed = true): {
  type: 'FeatureCollection';
  features: {
    type: 'Feature';
    geometry: { type: 'LineString'; coordinates: number[][] };
    properties: Record<string, unknown>;
  }[];
} {
  return {
    type: 'FeatureCollection',
    features: Array.from({ length: 9 }, (_, index) => {
      const seq = index + 1;
      return {
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: [
            [110 + index, 8],
            [111 + index, 9],
          ],
        },
        properties: {
          id: `dash:${seq}`,
          seq,
          method: 'hand-drawn',
          reviewed,
          confidence: 'medium',
          ...(reviewed
            ? { tracedFrom: 'fixture GS(2023)2767号', review: 'docs/review/basemap.md' }
            : {}),
        },
      };
    }),
  };
}

function dash9Feature(seq: number, reviewed: boolean): Dash9Feature {
  return {
    type: 'Feature',
    geometry: {
      type: 'LineString',
      coordinates: [
        [110 + seq, 8],
        [111 + seq, 9],
      ],
    },
    properties: {
      id: `dash:${seq}` as Dash9Feature['properties']['id'],
      seq,
      method: 'hand-drawn',
      reviewed,
      confidence: 'medium',
    },
  };
}

function polygonEntry(): Record<string, unknown> {
  return {
    id: 'fixture-polygon',
    name: '测试岛',
    province: 'CN-TW',
    geometry: 'baseline-polygon',
    baselines: { declaration: 'fixture-declaration', group: 'fixture-group' },
    point: [123.528412, 25.765712],
    pointKind: 'ne-land',
    pointSource: 'fixture: Natural Earth derived pointOnFeature',
    verified: true,
  };
}

function noneEntry(): Record<string, unknown> {
  return {
    id: 'fixture-none',
    name: '测试点',
    province: 'CN-HI',
    geometry: 'none',
    feature: 'fixture-feature',
    verified: false,
    verifyNote: '未核实：测试用',
  };
}

function pointEntry(): Record<string, unknown> {
  return {
    id: 'fixture-point',
    name: '测试代表点',
    province: 'CN-GD',
    geometry: 'point',
    pointKind: 'ne-reef',
    point: [116.824787, 20.695042],
    pointSource: 'fixture: Natural Earth ne_10m_reefs bbox center',
    verified: false,
    verifyNote: '代表点：测试用',
  };
}

function expectIslandsError(root: string, pattern: RegExp): void {
  expect(() => loadIslands(root)).toThrow(/islands\.yaml/);
  expect(() => loadIslands(root)).toThrow(pattern);
}

function basePoint(seq: number, lon: number, lat: number) {
  return {
    seq,
    name: `p${seq}`,
    latDM: '北纬0°00.0′',
    lonDM: '东经0°00.0′',
    lat,
    lon,
    raw: '',
  };
}

function fixtureGroup(closed: boolean): BaselineGroup {
  return {
    id: 'fixture-group',
    name: '测试组',
    pointCount: 3,
    closed,
    points: [basePoint(3, 3, 3), basePoint(1, 1, 1), basePoint(2, 2, 2)],
  };
}

function fixtureBaselines(groups: BaselineGroup[]): BaselinesFile {
  return {
    declarations: [
      {
        id: 'fixture-declaration',
        title: '测试声明',
        date: '2026-10-23',
        url: 'https://example.test/',
        sha256: '0'.repeat(64),
        groups,
      },
    ],
    features: [],
  };
}

const polygonIsland: IslandEntry = {
  id: 'fixture-polygon',
  name: '测试岛',
  province: 'CN-TW',
  geometry: 'baseline-polygon',
  verified: true,
  baselines: { declaration: 'fixture-declaration', group: 'fixture-group' },
};

function dash10Fixture(properties: Record<string, unknown>, geometry: unknown = null): unknown {
  return {
    type: 'FeatureCollection',
    features: [{ type: 'Feature', geometry, properties }],
  };
}

function dash10Feature(reviewed: boolean, geometry?: Dash10Feature['geometry']): Dash10Feature {
  return {
    type: 'Feature',
    geometry:
      geometry !== undefined
        ? geometry
        : reviewed
          ? {
              type: 'LineString',
              coordinates: [
                [122.8, 24.6],
                [122.64, 23.54],
              ],
            }
          : null,
    properties: { id: 'dash:10', method: 'hand-drawn', reviewed },
  };
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('basemap lib', () => {
  it('@m1 loadIslands accepts a valid file', () => {
    const root = makeRoot();
    writeIslandData(root, { islands: [polygonEntry(), noneEntry()] });

    expect(loadIslands(root)).toEqual([
      {
        id: 'fixture-polygon',
        name: '测试岛',
        province: 'CN-TW',
        geometry: 'baseline-polygon',
        verified: true,
        baselines: { declaration: 'fixture-declaration', group: 'fixture-group' },
        point: [123.528412, 25.765712],
        pointKind: 'ne-land',
        pointSource: 'fixture: Natural Earth derived pointOnFeature',
      },
      {
        id: 'fixture-none',
        name: '测试点',
        province: 'CN-HI',
        geometry: 'none',
        verified: false,
        feature: 'fixture-feature',
        verifyNote: '未核实：测试用',
      },
    ]);
  });

  it('@m1 loadIslands rejects a top level without islands array', () => {
    const root = makeRoot();
    writeIslandData(root, { islands: {} });

    expectIslandsError(root, /顶层必须是/);
  });

  it('@m1 loadIslands rejects an entry without a string id', () => {
    const root = makeRoot();
    const entry = polygonEntry();
    delete entry.id;
    writeIslandData(root, { islands: [entry] });

    expectIslandsError(root, /islands\[0\].*字符串 id/);
  });

  it('@m1 loadIslands rejects an entry without a string name', () => {
    const root = makeRoot();
    const entry = polygonEntry();
    delete entry.name;
    writeIslandData(root, { islands: [entry] });

    expectIslandsError(root, /islands\[0\].*字符串 name/);
  });

  it('@m1 loadIslands rejects a duplicate id', () => {
    const root = makeRoot();
    writeIslandData(root, { islands: [polygonEntry(), polygonEntry()] });

    expectIslandsError(root, /islands\[1\].*id 重复/);
  });

  it('@m1 loadIslands rejects an invalid geometry', () => {
    const root = makeRoot();
    const entry = polygonEntry();
    entry.geometry = 'circle';
    writeIslandData(root, { islands: [entry] });

    expectIslandsError(root, /islands\[0\].*geometry/);
  });

  it('@m1 loadIslands rejects a non-boolean verified', () => {
    const root = makeRoot();
    const entry = polygonEntry();
    entry.verified = 'true';
    writeIslandData(root, { islands: [entry] });

    expectIslandsError(root, /islands\[0\].*verified/);
  });

  it('@m1 loadIslands rejects a baseline-polygon entry without baselines', () => {
    const root = makeRoot();
    const entry = polygonEntry();
    delete entry.baselines;
    writeIslandData(root, { islands: [entry] });

    expectIslandsError(root, /islands\[0\].*baselines\.declaration\/group/);
  });

  it('@m1 loadIslands rejects a baseline-polygon entry without a declaration string', () => {
    const root = makeRoot();
    const entry = polygonEntry();
    entry.baselines = { group: 'fixture-group' };
    writeIslandData(root, { islands: [entry] });

    expectIslandsError(root, /islands\[0\].*baselines\.declaration\/group/);
  });

  it('@m1 loadIslands rejects a baseline-polygon entry without a group string', () => {
    const root = makeRoot();
    const entry = polygonEntry();
    entry.baselines = { declaration: 'fixture-declaration' };
    writeIslandData(root, { islands: [entry] });

    expectIslandsError(root, /islands\[0\].*baselines\.declaration\/group/);
  });

  it('@m1 loadIslands rejects an unverified baseline-polygon entry', () => {
    const root = makeRoot();
    const entry = polygonEntry();
    entry.verified = false;
    writeIslandData(root, { islands: [entry] });

    expectIslandsError(root, /islands\[0\].*verified: true/);
  });

  it('@m1 loadIslands rejects a baseline-polygon entry without point', () => {
    const root = makeRoot();
    const entry = polygonEntry();
    delete entry.point;
    writeIslandData(root, { islands: [entry] });

    expectIslandsError(root, /islands\[0\].*point/);
  });

  it('@m1 loadIslands rejects a baseline-polygon entry without pointKind', () => {
    const root = makeRoot();
    const entry = polygonEntry();
    delete entry.pointKind;
    writeIslandData(root, { islands: [entry] });

    expectIslandsError(root, /islands\[0\].*pointKind/);
  });

  it('@m1 loadIslands rejects a baseline-polygon entry with an invalid pointKind', () => {
    const root = makeRoot();
    const entry = polygonEntry();
    entry.pointKind = 'ne-island';
    writeIslandData(root, { islands: [entry] });

    expectIslandsError(root, /islands\[0\].*pointKind/);
  });

  it('@m1 loadIslands rejects a none entry marked verified', () => {
    const root = makeRoot();
    const entry = noneEntry();
    entry.verified = true;
    writeIslandData(root, { islands: [entry] });

    expectIslandsError(root, /islands\[0\].*verified: false/);
  });

  it('@m1 loadIslands rejects a none entry without a verifyNote', () => {
    const root = makeRoot();
    const entry = noneEntry();
    delete entry.verifyNote;
    writeIslandData(root, { islands: [entry] });

    expectIslandsError(root, /islands\[0\].*verifyNote/);
  });

  it('@m1 loadIslands rejects a none entry without a feature string', () => {
    const root = makeRoot();
    const entry = noneEntry();
    delete entry.feature;
    writeIslandData(root, { islands: [entry] });

    expectIslandsError(root, /islands\[0\].*feature/);
  });

  it('@m1 loadIslands rejects a missing province', () => {
    const root = makeRoot();
    const entry = polygonEntry();
    delete entry.province;
    writeIslandData(root, { islands: [entry] });

    expectIslandsError(root, /islands\[0\].*province/);
  });

  it('@m1 loadIslands rejects a malformed province', () => {
    const root = makeRoot();
    const entry = polygonEntry();
    entry.province = 'TWN';
    writeIslandData(root, { islands: [entry] });

    expectIslandsError(root, /islands\[0\].*province/);
  });

  it('@m1 loadIslands rejects a point entry without pointSource', () => {
    const root = makeRoot();
    const entry = pointEntry();
    delete entry.pointSource;
    writeIslandData(root, { islands: [entry] });

    expectIslandsError(root, /islands\[0\].*pointSource/);
  });

  it('@m1 loadIslands rejects a point entry without pointKind', () => {
    const root = makeRoot();
    const entry = pointEntry();
    delete entry.pointKind;
    writeIslandData(root, { islands: [entry] });

    expectIslandsError(root, /islands\[0\].*pointKind/);
  });

  it('@m1 loadIslands rejects a none entry carrying point fields', () => {
    const root = makeRoot();
    const entry = noneEntry();
    entry.point = [1, 2];
    writeIslandData(root, { islands: [entry] });

    expectIslandsError(root, /islands\[0\].*point\/pointKind/);
  });

  it('@m1 loadIslands accepts a valid point entry', () => {
    const root = makeRoot();
    writeIslandData(root, { islands: [pointEntry()] });

    expect(loadIslands(root)).toEqual([
      {
        id: 'fixture-point',
        name: '测试代表点',
        province: 'CN-GD',
        geometry: 'point',
        pointKind: 'ne-reef',
        point: [116.824787, 20.695042],
        pointSource: 'fixture: Natural Earth ne_10m_reefs bbox center',
        verified: false,
        verifyNote: '代表点：测试用',
      },
    ]);
  });

  it('@m1 real islands.yaml loads with 11 entries including dongsha, nansha, taiwan and penghu points', () => {
    const islands = loadIslands();
    expect(islands).toHaveLength(11);
    for (const [id, name, point] of [
      ['yongxing-dao', '永兴岛', [112.3323, 16.7919]],
      ['zengmu-ansha', '曾母暗沙', [112.0718, 3.8148]],
      ['taiwan-dao', '台湾岛', [120.9572, 23.7631]],
      ['penghu-liedao', '澎湖列岛', [119.5872, 23.5814]],
    ] as const) {
      const entry = islands.find((item) => item.id === id);
      expect(entry?.geometry, id).toBe('point');
      expect(entry?.pointKind, id).toBe('standard-map');
      expect(entry?.pointName, id).toBe(name);
      expect(entry?.point, id).toEqual(point);
      expect(entry?.verified, id).toBe(false);
    }
    expect(islands.find((item) => item.id === 'taiwan-dao')?.province).toBe('CN-TW');
    expect(islands.find((item) => item.id === 'penghu-liedao')?.province).toBe('CN-TW');
    const huangwei = islands.find((entry) => entry.id === 'huangwei-yu');
    expect(huangwei?.geometry).toBe('point');
    expect(huangwei?.pointKind).toBe('announcement');
    expect(huangwei?.pointName).toBe('黄尾屿');
    const dongsha = islands.find((entry) => entry.id === 'dongsha-qundao');
    expect(dongsha?.geometry).toBe('point');
    expect(dongsha?.province).toBe('CN-GD');
    expect(dongsha?.point).toEqual([116.6813, 20.7529]);
    expect(dongsha?.pointKind).toBe('standard-map');
    expect(dongsha?.pointName).toBe('东沙岛');
    const nansha = islands.find((entry) => entry.id === 'nansha-qundao');
    expect(nansha?.geometry).toBe('point');
    expect(nansha?.province).toBe('CN-HI');
    expect(nansha?.point).toEqual([112.256667, 8.866667]);
    expect(nansha?.pointKind).toBe('announcement');
    expect(nansha?.pointName).toBe('西礁东岛');
  });

  it.each(['lat', 'lon', 'coordinates'])(
    '@m1 loadIslands rejects coordinates in an entry (%s)',
    (key) => {
      const root = makeRoot();
      const entry = polygonEntry();
      entry[key] = 123;
      writeIslandData(root, { islands: [entry] });

      expectIslandsError(root, new RegExp(`islands\\[0\\].*${key}`));
    },
  );

  it('@m1 loadIslands rejects an invalid archipelago', () => {
    const root = makeRoot();
    const entry = polygonEntry();
    entry.archipelago = '南沙群岛x';
    writeIslandData(root, { islands: [entry] });

    expectIslandsError(root, /archipelago/);
  });

  it('@m1 loadIslands rejects an announcement point without pointRef', () => {
    const root = makeRoot();
    const entry = pointEntry();
    entry.pointKind = 'announcement';
    entry.pointName = '钓鱼岛';
    entry.verified = true;
    delete entry.verifyNote;
    writeIslandData(root, { islands: [entry] });

    expectIslandsError(root, /pointRef/);
  });

  it('@m1 loadIslands rejects an announcement point marked verified false', () => {
    const root = makeRoot();
    const entry = pointEntry();
    entry.pointKind = 'announcement';
    entry.pointName = '钓鱼岛';
    entry.pointRef = {
      source: 'prc-2012-diaoyu-baselines',
      group: 'diaoyu',
      seq: 4,
      name: '钓鱼岛4',
    };
    writeIslandData(root, { islands: [entry] });

    expectIslandsError(root, /verified: true/);
  });

  it('@m1 loadIslands rejects a ne-* entry carrying pointRef', () => {
    const root = makeRoot();
    const entry = pointEntry();
    entry.pointRef = { source: 'fixture', seq: 1, name: 'fixture' };
    writeIslandData(root, { islands: [entry] });

    expectIslandsError(root, /pointRef/);
  });

  it('@m1 loadIslands rejects a none entry carrying pointName', () => {
    const root = makeRoot();
    const entry = noneEntry();
    entry.pointName = '钓鱼岛';
    writeIslandData(root, { islands: [entry] });

    expectIslandsError(root, /pointName/);
  });

  it('@m1 islandRing returns a closed ring in seq order', () => {
    expect(islandRing(polygonIsland, fixtureBaselines([fixtureGroup(true)]))).toEqual([
      [1, 1],
      [2, 2],
      [3, 3],
      [1, 1],
    ]);
  });

  it('@m1 islandRing throws for an open group', () => {
    expect(() => islandRing(polygonIsland, fixtureBaselines([fixtureGroup(false)]))).toThrow(
      /不是闭合组/,
    );
  });

  it('@m1 islandRing throws for a missing group', () => {
    expect(() => islandRing(polygonIsland, fixtureBaselines([]))).toThrow(/找不到基线组/);
  });

  it('@m1 loadDash10 rejects a feature without reviewed', () => {
    const root = makeRoot();
    writeDash10(root, dash10Fixture({ id: 'dash:10', method: 'hand-drawn' }));

    expect(() => loadDash10(root)).toThrow(/reviewed/);
  });

  it('@m1 loadDash10 accepts the real repo file', () => {
    const dash10 = loadDash10(ROOT_DIR);

    expect(dash10.properties.id).toBe('dash:10');
    expect(dash10.properties.method).toBe('hand-drawn');
    expect(dash10.geometry?.type).toBe('LineString');
    expect(dash10.properties.reviewed).toBe(true);
  });

  it('@m1 loadDash10 rejects reviewed=true with a null geometry', () => {
    const root = makeRoot();
    writeDash10(root, dash10Fixture({ id: 'dash:10', method: 'hand-drawn', reviewed: true }, null));

    expect(() => loadDash10(root)).toThrow(/reviewed=true 时 geometry 不能为 null/);
  });

  it('@m1 loadDash10 rejects reviewed=true without tracedFrom', () => {
    const root = makeRoot();
    writeDash10(
      root,
      dash10Fixture(
        {
          id: 'dash:10',
          method: 'hand-drawn',
          reviewed: true,
          review: 'docs/review/basemap.md',
        },
        {
          type: 'LineString',
          coordinates: [
            [122.8, 24.6],
            [122.64, 23.54],
          ],
        },
      ),
    );

    expect(() => loadDash10(root)).toThrow(/tracedFrom/);
  });

  it('@m1 loadDash10 rejects a review pointing at a missing file', () => {
    const root = makeRoot();
    writeDash10(
      root,
      dash10Fixture(
        {
          id: 'dash:10',
          method: 'hand-drawn',
          reviewed: true,
          tracedFrom: 'fixture traced source',
          review: 'docs/review/missing.md',
        },
        {
          type: 'LineString',
          coordinates: [
            [122.8, 24.6],
            [122.64, 23.54],
          ],
        },
      ),
    );

    expect(() => loadDash10(root)).toThrow(/review 指向的文件不存在：docs\/review\/missing\.md/);
  });

  it('@m1 loadDash10 rejects a coordinate outside DASH10_BOUNDS', () => {
    const root = makeRoot();
    writeDash10(
      root,
      dash10Fixture(
        { id: 'dash:10', method: 'hand-drawn', reviewed: false },
        {
          type: 'LineString',
          coordinates: [
            [121.5, 25.0],
            [122.64, 23.54],
          ],
        },
      ),
    );

    expect(() => loadDash10(root)).toThrow(/geometry 坐标须为 DASH10_BOUNDS 内/);
  });

  it('@m1 loadDash10 rejects a LineString with only one position', () => {
    const root = makeRoot();
    writeDash10(
      root,
      dash10Fixture(
        { id: 'dash:10', method: 'hand-drawn', reviewed: false },
        { type: 'LineString', coordinates: [[122.8, 24.6]] },
      ),
    );

    expect(() => loadDash10(root)).toThrow(/至少含 2 个坐标的 LineString/);
  });

  it('@m1 loadDash10 accepts the legacy reviewed=false + null geometry shape', () => {
    const root = makeRoot();
    writeDash10(root, dash10Fixture({ id: 'dash:10', method: 'hand-drawn', reviewed: false }));

    const dash10 = loadDash10(root);
    expect(dash10.geometry).toBeNull();
    expect(dash10.properties.reviewed).toBe(false);
  });

  it('@m1 loadDash10 accepts a reviewed=true fixture whose review file exists', () => {
    const root = makeRoot();
    const reviewFile = join(root, 'docs', 'review', 'basemap.md');
    mkdirSync(dirname(reviewFile), { recursive: true });
    writeFileSync(reviewFile, '# fixture review\n', 'utf8');
    writeDash10(
      root,
      dash10Fixture(
        {
          id: 'dash:10',
          method: 'hand-drawn',
          reviewed: true,
          tracedFrom: 'fixture traced source',
          review: 'docs/review/basemap.md',
        },
        {
          type: 'LineString',
          coordinates: [
            [122.8, 24.6],
            [122.64, 23.54],
          ],
        },
      ),
    );

    const dash10 = loadDash10(root);
    expect(dash10.geometry).toEqual({
      type: 'LineString',
      coordinates: [
        [122.8, 24.6],
        [122.64, 23.54],
      ],
    });
    expect(dash10.properties.reviewed).toBe(true);
  });

  it('@m1 loadDash9 accepts the real repo file with nine reviewed segments', () => {
    const dash9 = loadDash9(ROOT_DIR);

    expect(dash9).toHaveLength(9);
    expect(dash9.map((feature) => feature.properties.seq)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(dash9.map((feature) => feature.properties.id)).toEqual([
      'dash:1',
      'dash:2',
      'dash:3',
      'dash:4',
      'dash:5',
      'dash:6',
      'dash:7',
      'dash:8',
      'dash:9',
    ]);
    expect(dash9.every((feature) => feature.properties.reviewed)).toBe(true);
    expect(dash9.map((feature) => feature.properties.confidence)).toEqual([
      'low',
      'medium',
      'medium',
      'medium',
      'medium',
      'medium',
      'medium',
      'medium',
      'medium',
    ]);
    expect(
      dash9.every((feature) => feature.properties.tracedFrom?.includes('GS(2023)2767号')),
      '每段 tracedFrom 应注明 GS(2023)2767号',
    ).toBe(true);
  });

  it('@m1 loadDash9 rejects a FeatureCollection without exactly 9 features', () => {
    const root = makeRoot();
    const data = dash9Fixture(false);
    data.features.pop();
    writeDash9(root, data);

    expect(() => loadDash9(root)).toThrow(/必须恰好包含 9 个 Feature/);
  });

  it('@m1 loadDash9 rejects a duplicate seq', () => {
    const root = makeRoot();
    const data = dash9Fixture(false);
    data.features[1].properties.seq = 1;
    data.features[1].properties.id = 'dash:1';
    writeDash9(root, data);

    expect(() => loadDash9(root)).toThrow(/seq 重复：1/);
  });

  it('@m1 loadDash9 rejects an id that does not match seq', () => {
    const root = makeRoot();
    const data = dash9Fixture(false);
    data.features[2].properties.id = 'dash:4';
    writeDash9(root, data);

    expect(() => loadDash9(root)).toThrow(/properties\.id 必须为 dash:3/);
  });

  it('@m1 loadDash9 rejects a wrong method', () => {
    const root = makeRoot();
    const data = dash9Fixture(false);
    data.features[0].properties.method = 'naturalearth';
    writeDash9(root, data);

    expect(() => loadDash9(root)).toThrow(/properties\.method 必须为 hand-drawn/);
  });

  it('@m1 loadDash9 rejects coordinates outside DASH9_BOUNDS', () => {
    const root = makeRoot();
    const data = dash9Fixture(false);
    data.features[0].geometry.coordinates[0] = [130, 8];
    writeDash9(root, data);

    expect(() => loadDash9(root)).toThrow(/geometry 坐标须为 DASH9_BOUNDS 内/);
  });

  it('@m1 loadDash9 rejects a non-FeatureCollection', () => {
    const root = makeRoot();
    writeDash9(root, { type: 'Feature', features: [] });

    expect(() => loadDash9(root)).toThrow(/必须是 FeatureCollection/);
  });

  it('@m1 loadDash9 rejects seq 0, 10 and 1.5', () => {
    for (const seq of [0, 10, 1.5]) {
      const root = makeRoot();
      const data = dash9Fixture(false);
      data.features[0].properties.seq = seq;
      writeDash9(root, data);

      expect(() => loadDash9(root)).toThrow(/properties\.seq 必须为 1\.\.9 的整数/);
    }
  });

  it('@m1 loadDash9 rejects a non-boolean reviewed', () => {
    const root = makeRoot();
    const data = dash9Fixture(false);
    data.features[0].properties.reviewed = 'true';
    writeDash9(root, data);

    expect(() => loadDash9(root)).toThrow(/properties\.reviewed 必须为布尔值/);
  });

  it('@m1 loadDash9 rejects a Point geometry', () => {
    const root = makeRoot();
    const data = dash9Fixture(false);
    data.features[0].geometry = { type: 'Point', coordinates: [110, 8] } as unknown as {
      type: 'LineString';
      coordinates: number[][];
    };
    writeDash9(root, data);

    expect(() => loadDash9(root)).toThrow(/geometry 须为至少含 2 个坐标的 LineString/);
  });

  it('@m1 loadDash9 rejects a LineString with only one coordinate', () => {
    const root = makeRoot();
    const data = dash9Fixture(false);
    data.features[0].geometry.coordinates = [[110, 8]];
    writeDash9(root, data);

    expect(() => loadDash9(root)).toThrow(/geometry 须为至少含 2 个坐标的 LineString/);
  });

  it('@m1 loadDash9 rejects a NaN coordinate', () => {
    const root = makeRoot();
    const data = dash9Fixture(false);
    data.features[0].geometry.coordinates[0] = [110, Number.NaN];
    writeDash9(root, data);

    expect(() => loadDash9(root)).toThrow(/geometry 坐标须为 \[lon, lat\] 有限数值对/);
  });

  it('@m1 loadDash9 rejects a three-component coordinate', () => {
    const root = makeRoot();
    const data = dash9Fixture(false);
    data.features[0].geometry.coordinates[0] = [110, 8, 0];
    writeDash9(root, data);

    expect(() => loadDash9(root)).toThrow(/geometry 坐标须为 \[lon, lat\] 有限数值对/);
  });

  it('@m1 loadDash9 rejects reviewed=true without review', () => {
    const root = makeRoot();
    const data = dash9Fixture(true);
    delete data.features[0].properties.review;
    writeDash9(root, data);

    expect(() => loadDash9(root)).toThrow(/properties\.review 须为非空文件路径/);
  });

  it('@m1 loadDash9 rejects an absolute review path', () => {
    const root = makeRoot();
    const data = dash9Fixture(true);
    data.features[0].properties.review = '/docs/review/basemap.md';
    writeDash9(root, data);

    expect(() => loadDash9(root)).toThrow(/properties\.review 须为相对路径/);
  });

  it('@m1 loadDash9 rejects a review path containing .. segments', () => {
    const root = makeRoot();
    const data = dash9Fixture(true);
    data.features[0].properties.review = 'docs/review/../basemap.md';
    writeDash9(root, data);

    expect(() => loadDash9(root)).toThrow(/properties\.review 不得包含 \.\. 段/);
  });

  it('@m1 loadDash9 rejects a review path outside docs/review/', () => {
    const root = makeRoot();
    const data = dash9Fixture(true);
    data.features[0].properties.review = 'docs/other/basemap.md';
    writeDash9(root, data);

    expect(() => loadDash9(root)).toThrow(/properties\.review 须位于 docs\/review\/ 下/);
  });

  it('@m1 loadDash9 rejects reviewed=true without tracedFrom', () => {
    const root = makeRoot();
    writeReviewFile(root);
    const data = dash9Fixture(true);
    delete data.features[0].properties.tracedFrom;
    writeDash9(root, data);

    expect(() => loadDash9(root)).toThrow(/tracedFrom/);
  });

  it('@m1 loadDash9 rejects a segment without confidence', () => {
    const root = makeRoot();
    const data = dash9Fixture(false);
    delete data.features[0].properties.confidence;
    writeDash9(root, data);

    expect(() => loadDash9(root)).toThrow(/properties\.confidence 必须为 high\/medium\/low 之一/);
  });

  it('@m1 loadDash9 rejects a segment whose confidence is "mid"', () => {
    const root = makeRoot();
    const data = dash9Fixture(false);
    data.features[0].properties.confidence = 'mid';
    writeDash9(root, data);

    expect(() => loadDash9(root)).toThrow(/properties\.confidence 必须为 high\/medium\/low 之一/);
  });

  it('@m1 loadDash9 rejects a segment whose confidence is a number', () => {
    const root = makeRoot();
    const data = dash9Fixture(false);
    data.features[0].properties.confidence = 1;
    writeDash9(root, data);

    expect(() => loadDash9(root)).toThrow(/properties\.confidence 必须为 high\/medium\/low 之一/);
  });

  it('@m1 loadDash9 rejects a reviewed segment whose tracedFrom lacks the standard map', () => {
    const root = makeRoot();
    writeReviewFile(root);
    const data = dash9Fixture(true);
    data.features[0].properties.tracedFrom = 'fixture naturalearth';
    writeDash9(root, data);

    expect(() => loadDash9(root)).toThrow(/须注明来源 GS\(2023\)2767号/);
  });

  it('@m1 loadDash9 rejects a review pointing at a missing file', () => {
    const root = makeRoot();
    const data = dash9Fixture(true);
    data.features[0].properties.review = 'docs/review/missing.md';
    writeDash9(root, data);

    expect(() => loadDash9(root)).toThrow(/review 指向的文件不存在：docs\/review\/missing\.md/);
  });

  it('@m1 dash9Gate returns null when every segment is reviewed', () => {
    const dash9 = Array.from({ length: 9 }, (_, index) => dash9Feature(index + 1, true));

    expect(dash9Gate(dash9, 'release')).toBeNull();
    expect(dash9Gate(dash9, 'preview')).toBeNull();
    expect(dash9Gate(dash9, 'dev')).toBeNull();
  });

  it('@m1 dash9Gate names unreviewed seqs and follows buildKind', () => {
    const dash9 = Array.from({ length: 9 }, (_, index) =>
      dash9Feature(index + 1, index + 1 !== 2 && index + 1 !== 9),
    );

    const release = dash9Gate(dash9, 'release');
    expect(release?.level).toBe('error');
    expect(release?.message).toContain('第 2、9 段');
    expect(release?.message).toContain('DATA §1.3');

    const preview = dash9Gate(dash9, 'preview');
    expect(preview?.level).toBe('warn');
    expect(preview?.message).toContain('第 2、9 段');
    expect(preview?.message).toContain('preview 构建仅警告');

    expect(dash9Gate(dash9, 'dev')).toBeNull();
  });

  it('@m1 assertDash9Releasable throws on release and warns on preview', () => {
    const dash9 = [
      dash9Feature(1, false),
      ...[2, 3, 4, 5, 6, 7, 8, 9].map((seq) => dash9Feature(seq, true)),
    ];
    expect(() => assertDash9Releasable(dash9, 'release')).toThrow(
      /dash9\.reviewed=false：release 构建失败/,
    );
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      expect(() => assertDash9Releasable(dash9, 'preview')).not.toThrow();
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('dash9.reviewed=false：preview 构建仅警告'),
      );
    } finally {
      warn.mockRestore();
    }
    expect(() => assertDash9Releasable(dash9, 'dev')).not.toThrow();
  });

  it('@m1 assertDash10Releasable throws for an unreviewed release build', () => {
    expect(() => assertDash10Releasable(dash10Feature(false), 'release')).toThrow(
      'dash10.reviewed=false：release 构建失败（第 10 段断续线未签核，DATA §1.3）',
    );
  });

  it('@m1 assertDash10Releasable accepts a reviewed release build', () => {
    expect(() => assertDash10Releasable(dash10Feature(true), 'release')).not.toThrow();
  });

  it('@m1 dash10Gate classifies every buildKind × reviewed combination', () => {
    const release = {
      level: 'error' as const,
      message: 'dash10.reviewed=false：release 构建失败（第 10 段断续线未签核，DATA §1.3）',
    };
    const preview = {
      level: 'warn' as const,
      message:
        'dash10.reviewed=false：preview 构建仅警告（第 10 段断续线未签核，v* release 构建会失败，DATA §1.3）',
    };
    expect(dash10Gate(dash10Feature(true), 'release')).toBeNull();
    expect(dash10Gate(dash10Feature(true), 'preview')).toBeNull();
    expect(dash10Gate(dash10Feature(true), 'dev')).toBeNull();
    expect(dash10Gate(dash10Feature(false), 'dev')).toBeNull();
    expect(dash10Gate(dash10Feature(false), 'release')).toEqual(release);
    expect(dash10Gate(dash10Feature(false), 'preview')).toEqual(preview);
  });

  it('@m1 dash10Gate treats reviewed=true with null geometry like unreviewed', () => {
    expect(dash10Gate(dash10Feature(true, null), 'release')).toEqual({
      level: 'error',
      message: 'dash10.geometry=null：release 构建失败（第 10 段断续线无几何，DATA §1.3）',
    });
    expect(dash10Gate(dash10Feature(true, null), 'preview')).toEqual({
      level: 'warn',
      message: 'dash10.geometry=null：preview 构建仅警告（第 10 段断续线无几何，DATA §1.3）',
    });
    expect(dash10Gate(dash10Feature(true, null), 'dev')).toBeNull();
  });

  it('@m1 assertDash10Releasable warns (exit 0) on an unreviewed preview build', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      expect(() => assertDash10Releasable(dash10Feature(false), 'preview')).not.toThrow();
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('dash10.reviewed=false：preview 构建仅警告'),
      );
    } finally {
      warn.mockRestore();
    }
  });

  it('@m1 assertDash10Releasable prints nothing about dash10 on a dev build', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      expect(() => assertDash10Releasable(dash10Feature(false), 'dev')).not.toThrow();
      expect(warn).not.toHaveBeenCalledWith(expect.stringContaining('dash10'));
    } finally {
      warn.mockRestore();
    }
  });

  it('@m1 buildKindFromEnv maps BUILD_KIND to release/preview, else dev', () => {
    expect(buildKindFromEnv({ BUILD_KIND: 'release' })).toBe('release');
    expect(buildKindFromEnv({ BUILD_KIND: 'preview' })).toBe('preview');
    expect(buildKindFromEnv({})).toBe('dev');
    expect(buildKindFromEnv({ BUILD_KIND: 'production' })).toBe('dev');
  });

  it('@m1 the real islands produce all four baseline rings', () => {
    const islands = loadIslands();
    const { data: baselines, issues } = loadBaselines();
    expect(issues).toEqual([]);
    if (!baselines) throw new Error('baselines.yaml 无法解析');

    const polygonEntries = islands.filter((entry) => entry.geometry === 'baseline-polygon');
    expect(polygonEntries).toHaveLength(4);

    const expected: Record<string, number> = {
      'diaoyu-dao': 12,
      'chiwei-yu': 5,
      'huangyan-dao': 15,
      'xisha-qundao': 28,
    };

    for (const entry of polygonEntries) {
      const ring = islandRing(entry, baselines);
      const distinct = new Set(ring.map(([lon, lat]) => `${lon},${lat}`));
      const count = expected[entry.id];
      expect(count, entry.id).toBeDefined();
      expect(distinct.size, entry.id).toBe(count);
      expect(ring.length, entry.id).toBe((count ?? 0) + 1);
      expect(ring.at(-1), entry.id).toEqual(ring[0]);
    }
  });
});
