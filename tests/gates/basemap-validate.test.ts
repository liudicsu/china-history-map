/**
 * NEGATIVE gate tests on purely synthetic fixtures: no real data,
 * each mutation of a valid fixture must produce an error naming the failure.
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { afterEach, describe, expect, it } from 'vitest';
import { area, bboxPolygon } from '@turf/turf';
import {
  BASEMAP_LAYERS,
  BORDER_GEOMETRY_SOURCE,
  ISLANDS_FILE,
  ZANGNAN_BATCH_SHA256,
  PRC_BASELINES_NOTE,
  FUJIAN_XZQH_NOTE,
  FUJIAN_MINOR_ISLAND_ANCHORS,
  type BasemapLayer,
  type BorderGeometrySection,
  type Dash9Feature,
  type BorderLineTypes,
  type BorderNames,
  type IslandEntry,
} from '../../scripts/lib/basemap';
import {
  type BaselineGroup,
  type BaselineDeclaration,
  type BaselinesFile,
} from '../../scripts/lib/baselines';
import { BASEMAP_SOURCE_IDS, mapAttribution } from '../../src/lib/attribution';
import {
  checkBasemap,
  checkGapsRestored,
  loadBasemapInput,
  polylineHausdorffKm,
  shouldSkip,
  type BasemapInput,
} from '../../scripts/validate/basemap';
import type { Issue } from '../../scripts/lib/issues';
import type {
  Feature as GeoJsonFeature,
  FeatureCollection as GeoJsonCollection,
  Geometry,
  LineString,
  Polygon,
} from 'geojson';

type Feature = GeoJsonFeature<Geometry | null>;
type FeatureCollection = GeoJsonCollection<Geometry | null>;

const roots: string[] = [];

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../..');
const tsxCli = createRequire(import.meta.url).resolve('tsx/cli');
const basemapGate = join(repo, 'scripts', 'validate', 'basemap.ts');

function makeRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'basemap-validate-'));
  roots.push(root);
  return root;
}

function runBasemapGate(root: string) {
  return spawnSync(process.execPath, [tsxCli, basemapGate], {
    cwd: repo,
    env: { ...process.env, VALIDATE_ROOT: root },
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
}

function ringOf(points: [number, number][]): [number, number][] {
  return [...points, points[0]];
}

function circlePoints(center: [number, number], radius: number, count: number): [number, number][] {
  return Array.from({ length: count }, (_, index) => {
    const angle = (2 * Math.PI * index) / count;
    return [center[0] + radius * Math.cos(angle), center[1] + radius * Math.sin(angle)];
  });
}

function polygonFeature(properties: Record<string, unknown>, ring: [number, number][]): Feature {
  return {
    type: 'Feature',
    properties,
    geometry: { type: 'Polygon', coordinates: [ringOf(ring)] },
  };
}

function lineFeature(
  properties: Record<string, unknown>,
  coordinates: [number, number][],
): Feature {
  return {
    type: 'Feature',
    properties,
    geometry: { type: 'LineString', coordinates } as LineString,
  };
}

function collection(features: Feature[]): FeatureCollection {
  return { type: 'FeatureCollection', features };
}

function countryRing(): [number, number][] {
  return [
    [70, 10],
    [80, 10],
    [90, 10],
    [100, 10],
    [140, 10],
    [140, 55],
    [70, 55],
  ];
}

function countryFeature(): Feature {
  return polygonFeature({ id: 'country:china', name_zh: '中国' }, countryRing());
}

function provinceFeatures(): Feature[] {
  // 34 个省面精确铺满国家矩形 [70,140]×[10,55]（同纬同行共享边界），因此
  // Σ area(province) 严格等于 area(country)（勾稽门 ≤ 1 km²）；有坐标断言的
  // 省份放在相应点所在的瓦片里：C3 代表点、LAND_POINTS（台北/金门）、就近
  // 断言（乌丘）与基线岛面。CN-FJ/CN-TW 是 L 形单多边形（省码不得重复）：
  // 马祖/金门/乌丘属 CN-FJ，澎湖/台北/钓鱼岛/赤尾屿/兰屿/绿岛属 CN-TW。
  const tiles: [string, number, number, number, number][] = [
    // lat 35–55
    ['CN-XZ', 70, 35, 78, 55],
    ['CN-QH', 78, 35, 86, 55],
    ['CN-GS', 86, 35, 94, 55],
    ['CN-NX', 94, 35, 102, 55],
    ['CN-SN', 102, 35, 110, 55],
    ['CN-SX', 110, 35, 118, 55],
    ['CN-HE', 118, 35, 126, 55],
    ['CN-HL', 126, 35, 133, 55],
    ['CN-JL', 133, 35, 140, 55],
    // lat 27–35
    ['CN-NM', 70, 27, 80, 35],
    ['CN-SC', 80, 27, 90, 35],
    ['CN-YN', 90, 27, 100, 35],
    ['CN-HB', 100, 27, 115, 35],
    ['CN-ZJ', 115, 27, 140, 35],
    // lat 10–21
    ['CN-GX', 70, 10, 85, 21],
    ['CN-GZ', 85, 10, 95, 21],
    ['CN-HN', 95, 10, 100, 21],
    ['CN-JS', 100, 10, 111, 21],
    ['CN-HI', 111, 10, 119, 21],
    ['CN-SD', 119, 10, 140, 21],
    // lat 21–23（119.4°E 以东属 CN-TW：兰屿、绿岛在此）
    ['CN-MO', 70, 21, 70.2, 23],
    ['CN-HK', 70.2, 21, 71.2, 23],
    ['CN-AH', 71.2, 21, 88.2, 23],
    ['CN-JX', 88.2, 21, 104, 23],
    ['CN-GD', 104, 21, 116, 23],
    ['CN-LN', 116, 21, 119.4, 23],
    // lat 23–27（105–126°E 由 CN-FJ/CN-TW 的 L 形铺满）
    ['CN-BJ', 70, 23, 84, 27],
    ['CN-CQ', 84, 23, 98, 27],
    ['CN-HA', 98, 23, 102, 27],
    ['CN-TJ', 102, 23, 105, 27],
    ['CN-XJ', 126, 23, 133, 27],
    ['CN-SH', 133, 23, 140, 27],
  ];
  const named: Record<string, string> = {
    'CN-TW': '台湾省',
    'CN-FJ': '福建省',
    'CN-HK': '香港特别行政区',
    'CN-MO': '澳门特别行政区',
  };
  const features = tiles.map(([code, west, south, east, north], index) =>
    polygonFeature({ code, name_zh: named[code] ?? `省${index}` }, [
      [west, south],
      [east, south],
      [east, north],
      [west, north],
    ]),
  );
  // CN-FJ L 形：lat 23–24.5 取 105–119.4（金门/烈屿），lat 24.5–27 取 105–121
  // （乌丘、南竿、北竿、东引、东莒、西莒）。
  features.push(
    polygonFeature({ code: 'CN-FJ', name_zh: '福建省' }, [
      [105, 23],
      [119.4, 23],
      [119.4, 24.5],
      [121, 24.5],
      [121, 27],
      [105, 27],
    ]),
  );
  // CN-TW L 形：lat 21–23 取 119.4–140（兰屿/绿岛），lat 23–24.5 取 119.4–126
  // （澎湖马公），lat 24.5–27 取 121–126（台北、钓鱼岛、赤尾屿）。
  features.push(
    polygonFeature({ code: 'CN-TW', name_zh: '台湾省' }, [
      [119.4, 21],
      [140, 21],
      [140, 23],
      [126, 23],
      [126, 27],
      [121, 27],
      [121, 24.5],
      [119.4, 24.5],
    ]),
  );
  return features;
}

function neighborFeature(ring: [number, number][]): Feature {
  return polygonFeature({ adm0_a3: 'MNG', name_zh: '蒙古' }, ring);
}

/** border 要素属性（BM-4）：kind 之外共享 true 的 lineTypeVerified 与来源审图号。 */
function borderProps(kind: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    kind,
    adm0_a3: 'MNG',
    lineTypeVerified: true,
    lineTypeSource: 'GS(2023)2767号',
    ...extra,
  };
}

function borderLineTypesFixture(): BorderLineTypes {
  return {
    source: {
      primary: 'GS(2023)2767号',
      crossCheck: 'GS(2020)4628号',
      review: 'docs/review/basemap.md#bm4',
      checkedOn: '2026-10-24',
    },
    maxSnapKm: 10,
    segments: [
      {
        id: 'pamir',
        adm0_a3: 'MNG',
        kind: 'undetermined-border',
        from: [100, 10],
        to: [140, 10],
        tracedFrom: '测试：邻国 MNG 南缘（端点恰为要素首尾顶点）',
      },
    ],
  };
}

const BM7_REVIEW = 'docs/review/basemap.md#bm7';

function borderGeometryFixture(): BorderGeometrySection[] {
  const base = {
    adm0_a3: 'MNG',
    source: BORDER_GEOMETRY_SOURCE,
    tracedFrom: 'GS(2023)2767号 fixture tracedFrom',
    crossCheck: 'GS(2020)4628号',
    reviewed: true,
    review: BM7_REVIEW,
    checkedOn: '2026-10-25',
  };
  return [
    {
      ...base,
      id: 'zangnan-east',
      province: 'CN-XZ',
      line: [
        [70, 10],
        [80, 10],
      ],
      replaces: [
        [70, 10],
        [75, 12],
        [80, 10],
      ],
    },
    {
      ...base,
      id: 'galwan',
      province: 'CN-XJ',
      line: [
        [80, 10],
        [90, 10],
      ],
      replaces: [
        [80, 10],
        [85, 12],
        [90, 10],
      ],
    },
    {
      ...base,
      id: 'chumar',
      province: 'CN-XZ',
      line: [
        [90, 10],
        [100, 10],
      ],
      replaces: [
        [90, 10],
        [95, 12],
        [100, 10],
      ],
    },
  ];
}

function borderGeometryProps(id: string): Record<string, unknown> {
  return borderProps('land-border', {
    geometrySegment: id,
    geometrySource: BORDER_GEOMETRY_SOURCE,
    geometryReview: BM7_REVIEW,
  });
}

/** border-names.yaml fixture: 民政部 6 批公告（counts 6/15/11/30/27/23）与加勒万/楚玛尔显示点。 */
function borderNamesFixture(): BorderNames {
  const source = (id: string, batch: number, count: number) => ({
    id,
    batch,
    notice: `民政部公告第${batch}号（fixture）`,
    title: `民政部关于增补藏南地区公开使用地名（第${batch}批）的公告（fixture）`,
    date: '2026-01-01',
    count,
    url: `https://www.fmprc.gov.cn/x/b${batch}.pdf`,
    retrieved: '2026-10-25',
    sha256: ZANGNAN_BATCH_SHA256[batch] ?? 'a'.repeat(64),
    method: 'fixture：测试用',
  });
  const named = (
    id: string,
    sourceId: string,
    seq: number,
    lonDMS: string,
    latDMS: string,
    lon: number,
    lat: number,
  ) => ({
    id,
    source: sourceId,
    seq,
    name: `藏南地名${seq}`,
    roman: `Zangnan ${seq}`,
    kind: null,
    county: null,
    lonDMS,
    latDMS,
    lon,
    lat,
  });
  const counts: Record<number, number> = { 1: 6, 2: 15, 3: 11, 4: 30, 5: 27, 6: 23 };
  const hand: BorderNames['zangnan'] = [
    named('mca-f1-1', 'mca-f1', 1, '74°30′00″', '45°06′36″', 74.5, 45.11),
    {
      id: 'mca-f1-2',
      source: 'mca-f1',
      seq: 2,
      name: '藏南河流',
      roman: 'Zangnan He',
      kind: '河流',
      county: null,
      lonDMS: null,
      latDMS: null,
      lon: null,
      lat: null,
      position: '具体位置见附图',
    },
    named('mca-f2-1', 'mca-f2', 1, '74°36′00″E', '45°12′00″N', 74.6, 45.2),
    named('mca-f2-2', 'mca-f2', 2, '74°42′00″', '45°18′00″', 74.7, 45.3),
    named('mca-f3-1', 'mca-f3', 1, '74°48′00″', '45°24′00″', 74.8, 45.4),
    named('mca-f4-1', 'mca-f4', 1, '74°54′00″', '45°30′00″', 74.9, 45.5),
  ];
  const used = new Set(hand.map((entry) => `${entry.source}:${entry.seq}`));
  const fillers = Object.entries(counts).flatMap(([batchKey, count]) => {
    const batch = Number(batchKey);
    const lonMin = batch * 6;
    const lonDMS = `76°${String(lonMin).padStart(2, '0')}′00″`;
    const lon = 76 + lonMin / 60;
    const entries: BorderNames['zangnan'] = [];
    for (let seq = 1; seq <= count; seq += 1) {
      if (used.has(`mca-f${batch}:${seq}`)) continue;
      entries.push(
        named(
          `mca-f${batch}-${seq}`,
          `mca-f${batch}`,
          seq,
          lonDMS,
          `46°${String(seq).padStart(2, '0')}′00″`,
          lon,
          46 + seq / 60,
        ),
      );
    }
    return entries;
  });
  return {
    sources: [
      source('mca-f1', 1, 6),
      source('mca-f2', 2, 15),
      source('mca-f3', 3, 11),
      source('mca-f4', 4, 30),
      source('mca-f5', 5, 27),
      source('mca-f6', 6, 23),
    ],
    zangnan: [...hand, ...fillers],
    westSector: [
      {
        id: 'galwan-w',
        name: '加勒万河谷',
        section: 'galwan',
        province: 'CN-XJ',
        sourceRef: 'Wikidata fixture P625，检索 2026-10-25：测试用',
        sourcePoint: [129.38, 25],
        point: [129.5, 25],
        moved: true,
        reason: '原点在重画国界外约 12 km，小于配准外推误差上限（fixture）',
      },
      {
        id: 'chumar-w',
        name: '楚玛尔',
        section: 'chumar',
        province: 'CN-XZ',
        sourceRef: 'Wikidata fixture P625，检索 2026-10-25：测试用',
        sourcePoint: [74.1, 44.05],
        point: [74.1, 44.05],
        moved: false,
        reason: '原点已在国家面内，不动（fixture）',
      },
    ],
    zangnanFrame: {
      bbox: [72, 40, 76, 44],
      chinaAreaKm2: area(bboxPolygon([72, 40, 76, 44] as [number, number, number, number])) / 1e6,
      toleranceKm2: 20,
      note: '藏南框（fixture）：框内中国面面积须等于本值 ± toleranceKm2',
    },
  };
}

function landFeatures(): Feature[] {
  // land = 夹具 country 减去四块基线岛面（洞）与东沙礁代表点（ne-reef 不要求陆地），
  // 另外为每个 ne-land 代表点加一小块 NE 岛屿陆地，保证 pointKind 门可通过。
  const holes = [
    ...ISLAND_GROUPS.map((island) => ringOf(circlePoints(island.center, 0.3, island.count))),
    ringOf(circlePoints([116.824787, 20.695042], 0.05, 12)),
  ];
  const main: Feature = {
    type: 'Feature',
    properties: { id: 'land:china', name_zh: '中国陆地' },
    geometry: { type: 'Polygon', coordinates: [ringOf(countryRing()), ...holes] } as Polygon,
  };
  const islandPatches = islandsFixture()
    .filter((entry) => entry.pointKind === 'ne-land' && entry.point)
    .map((entry) =>
      polygonFeature(
        { id: `land:island:${entry.id}`, name_zh: entry.name },
        circlePoints(entry.point as [number, number], 0.01, 8),
      ),
    );
  return [main, ...islandPatches];
}

function dash9Fixture(): Dash9Feature[] {
  return Array.from({ length: 9 }, (_, index) => {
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
        id: `dash:${seq}` as Dash9Feature['properties']['id'],
        seq,
        method: 'hand-drawn',
        reviewed: true,
        tracedFrom: 'fixture GS(2023)2767号 traced source',
        review: 'docs/review/basemap.md',
        confidence: 'medium',
      },
    };
  });
}

function dashFeatures(): Feature[] {
  const nine = dash9Fixture().map((feature) => ({
    type: 'Feature' as const,
    properties: { ...feature.properties, source: 'dash9' },
    geometry: feature.geometry,
  }));
  const tenth: Feature = {
    type: 'Feature',
    geometry: null,
    properties: {
      id: 'dash:10',
      seq: 10,
      source: 'dash10',
      method: 'hand-drawn',
      reviewed: false,
    },
  };
  return [...nine, tenth];
}

function islandsFixture(): IslandEntry[] {
  return [
    {
      id: 'diaoyu-dao',
      name: '钓鱼岛',
      province: 'CN-TW',
      geometry: 'baseline-polygon',
      verified: true,
      baselines: { declaration: 'prc-2012-diaoyu-baselines', group: 'diaoyu' },
      point: [123.528412, 25.765712],
      pointKind: 'ne-land',
      pointSource: 'Natural Earth 5.1.1 ne_10m_minor_islands 第 1440 号要素：测试用',
    },
    {
      id: 'huangwei-yu',
      name: '黄尾屿',
      province: 'CN-TW',
      geometry: 'point',
      point: groupPoints(ISLAND_GROUPS[0])[7],
      pointKind: 'announcement',
      pointName: '黄尾屿',
      pointRef: {
        source: 'prc-2012-diaoyu-baselines',
        group: 'diaoyu',
        seq: 8,
        name: '黄尾屿',
      },
      pointSource: '2012 年钓鱼岛基线声明基点 黄尾屿：测试用',
      verified: true,
    },
    {
      id: 'chiwei-yu',
      name: '赤尾屿',
      province: 'CN-TW',
      geometry: 'baseline-polygon',
      verified: true,
      baselines: { declaration: 'prc-2012-diaoyu-baselines', group: 'chiwei' },
      point: [124.567068, 25.89643],
      pointKind: 'ne-land',
      pointSource: 'Natural Earth 5.1.1 ne_10m_minor_islands 第 1446 号要素：测试用',
    },
    {
      id: 'huangyan-dao',
      name: '黄岩岛',
      province: 'CN-HI',
      geometry: 'baseline-polygon',
      verified: true,
      baselines: { declaration: 'prc-2024-huangyan-baselines', group: 'huangyan' },
      point: [117.753774, 15.152226],
      pointKind: 'ne-land',
      pointSource: 'Natural Earth 5.1.1 ne_10m_minor_islands 第 886 号要素：测试用',
    },
    {
      id: 'xisha-qundao',
      name: '西沙群岛',
      province: 'CN-HI',
      geometry: 'baseline-polygon',
      verified: true,
      baselines: { declaration: 'prc-1996-baselines', group: 'xisha' },
      point: [112.331594, 16.831326],
      pointKind: 'ne-land',
      pointSource: 'Natural Earth 5.1.1 ne_10m_admin_0_countries_chn CHN 第 62 个部件：测试用',
    },
    {
      id: 'yongxing-dao',
      name: '永兴岛',
      province: 'CN-HI',
      geometry: 'none',
      feature: 'yongxing-dao',
      verified: false,
      verifyNote: '未核实：测试用',
    },
    {
      id: 'zengmu-ansha',
      name: '曾母暗沙',
      province: 'CN-HI',
      geometry: 'none',
      feature: 'zengmu-ansha',
      verified: false,
      verifyNote: '未核实：测试用',
    },
    {
      id: 'dongsha-qundao',
      name: '东沙群岛（代表点）',
      province: 'CN-GD',
      geometry: 'point',
      point: [116.824787, 20.695042],
      pointKind: 'ne-reef',
      pointSource: 'Natural Earth 5.1.1 ne_10m_reefs 外包框中心：测试用',
      verified: false,
      verifyNote: '代表点：测试用',
    },
    {
      id: 'nansha-qundao',
      name: '南沙群岛',
      province: 'CN-HI',
      geometry: 'point',
      point: [114.363007, 10.373216],
      pointKind: 'ne-land',
      pointSource: 'Natural Earth 5.1.1 ne_10m_admin_0_countries_chn CHN 第 54 个部件：测试用',
      verified: false,
      verifyNote: '代表点：测试用',
    },
    {
      id: 'taiwan-dao',
      name: '台湾岛',
      province: 'CN-TW',
      geometry: 'point',
      point: [120.9572, 23.7631],
      pointKind: 'standard-map',
      pointName: '台湾岛',
      pointRef: { source: 'bzdt-gs2023-2767-taiwan', name: '台湾岛' },
      pointSource:
        '标准地图主图注记“台湾岛”读数（docs/review/islands-taiwan-dao-gs2023-2767.json）：测试用',
      verified: false,
      verifyNote: '待核：测试用',
    },
    {
      id: 'penghu-liedao',
      name: '澎湖列岛',
      province: 'CN-TW',
      geometry: 'point',
      point: [119.5872, 23.5814],
      pointKind: 'standard-map',
      pointName: '澎湖列岛',
      pointRef: { source: 'bzdt-gs2023-2767-taiwan', name: '澎湖列岛' },
      pointSource:
        '标准地图主图注记“澎湖列岛”读数（docs/review/islands-taiwan-dao-gs2023-2767.json）：测试用',
      verified: false,
      verifyNote: '待核：测试用',
    },
  ];
}

function islandPointFeatures(): Feature[] {
  return islandsFixture()
    .filter((entry) => entry.point)
    .map((entry) => ({
      type: 'Feature' as const,
      properties: {
        id: entry.id,
        name_zh: entry.name,
        province: entry.province,
        kind: entry.pointKind,
      },
      geometry: { type: 'Point' as const, coordinates: entry.point as [number, number] },
    }));
}

const ISLAND_GROUPS: {
  id: string;
  declaration: string;
  group: string;
  center: [number, number];
  count: number;
}[] = [
  {
    id: 'diaoyu-dao',
    declaration: 'prc-2012-diaoyu-baselines',
    group: 'diaoyu',
    center: [123.5, 25.75],
    count: 12,
  },
  {
    id: 'chiwei-yu',
    declaration: 'prc-2012-diaoyu-baselines',
    group: 'chiwei',
    center: [124.55, 25.95],
    count: 5,
  },
  {
    id: 'huangyan-dao',
    declaration: 'prc-2024-huangyan-baselines',
    group: 'huangyan',
    center: [117.75, 15.15],
    count: 15,
  },
  {
    id: 'xisha-qundao',
    declaration: 'prc-1996-baselines',
    group: 'xisha',
    center: [112.35, 16.8],
    count: 28,
  },
];

function groupPoints(island: (typeof ISLAND_GROUPS)[number]): [number, number][] {
  return circlePoints(island.center, 0.3, island.count);
}

function baselineDeclaration(id: string, groups: BaselineGroup[]): BaselineDeclaration {
  return {
    id,
    title: id,
    date: '2000-01-01',
    url: 'https://www.fmprc.gov.cn/x',
    sha256: '0'.repeat(64),
    groups,
  };
}

function baselineGroup(id: string, points: [number, number][]): BaselineGroup {
  return {
    id,
    name: id,
    pointCount: points.length,
    closed: true,
    points: points.map(([lon, lat], index) => ({
      seq: index + 1,
      name: `p${index + 1}`,
      latDM: '',
      lonDM: '',
      lat,
      lon,
      raw: '',
    })),
  };
}

function baselinesFixture(): BaselinesFile {
  const group = (island: (typeof ISLAND_GROUPS)[number]) =>
    baselineGroup(island.group, groupPoints(island));
  return {
    declarations: [
      baselineDeclaration('prc-2012-diaoyu-baselines', [
        group(ISLAND_GROUPS[0]),
        group(ISLAND_GROUPS[1]),
      ]),
      baselineDeclaration('prc-2024-huangyan-baselines', [group(ISLAND_GROUPS[2])]),
      baselineDeclaration('prc-1996-baselines', [group(ISLAND_GROUPS[3])]),
    ],
    features: [
      { id: 'yongxing-dao', name: '永兴岛', baselinePoint: false, verified: false },
      { id: 'zengmu-ansha', name: '曾母暗沙', baselinePoint: false, verified: false },
    ],
  };
}

function scsIslandFeatures(): Feature[] {
  const provinceById: Record<string, string> = {
    'diaoyu-dao': 'CN-TW',
    'huangwei-yu': 'CN-TW',
    'chiwei-yu': 'CN-TW',
    'huangyan-dao': 'CN-HI',
    'xisha-qundao': 'CN-HI',
    'yongxing-dao': 'CN-HI',
    'zengmu-ansha': 'CN-HI',
    'dongsha-qundao': 'CN-GD',
    'nansha-qundao': 'CN-HI',
    'taiwan-dao': 'CN-TW',
    'penghu-liedao': 'CN-TW',
  };
  const polygons = ISLAND_GROUPS.map((island) => {
    const points = groupPoints(island);
    return polygonFeature(
      {
        id: island.id,
        name_zh: island.id,
        province: provinceById[island.id],
        verified: true,
        declaration: island.declaration,
        group: island.group,
        pointCount: island.count,
      },
      points,
    );
  });
  const existenceOnly = ['yongxing-dao', 'zengmu-ansha'].map((id) => ({
    type: 'Feature' as const,
    geometry: null,
    properties: {
      id,
      name_zh: id,
      province: provinceById[id],
      verified: false,
      verifyNote: '未核实：测试用',
    },
  }));
  const pointEntries = [
    'huangwei-yu',
    'dongsha-qundao',
    'nansha-qundao',
    'taiwan-dao',
    'penghu-liedao',
  ].map((id) => {
    const entry = islandsFixture().find((item) => item.id === id)!;
    return {
      type: 'Feature' as const,
      geometry: {
        type: 'Point' as const,
        coordinates: entry.point as [number, number],
      },
      properties: {
        id,
        name_zh: id,
        province: provinceById[id],
        verified: entry.verified,
        ...(entry.verifyNote !== undefined ? { verifyNote: entry.verifyNote } : {}),
      },
    };
  });
  return [...polygons, ...existenceOnly, ...pointEntries] as Feature[];
}

function sidecarFixture(): Record<string, unknown> {
  return {
    file: 'core/basemap.pmtiles',
    sources: [
      ...BASEMAP_SOURCE_IDS.map((id) => ({ id })),
      { id: 'bzdt-gs2023-2767' },
      { id: 'prc-baselines', note: PRC_BASELINES_NOTE },
      { id: 'fujian-mzt-xzqh-2025', note: FUJIAN_XZQH_NOTE },
    ],
    builtAt: '2026-10-23T00:00:00Z',
    script: 'scripts/build/basemap.ts',
    attribution: mapAttribution(BASEMAP_SOURCE_IDS),
    adm2Variant: 'full',
    adm2VariantReason: '测试用理由',
    layers: [...BASEMAP_LAYERS],
    dash9: { method: 'hand-drawn', reviewed: true },
    dash10: { method: 'hand-drawn', reviewed: false },
    validity: {
      method:
        'jsts 2.7.1 IsValidOp 校验；无效面 buffer(0) 修复（面积变化 ≤ max(1000 m², 1e-6)）；修复后国家面内环为被中国陆地围合的水域，按接触省份并入（跨省沿省界 Voronoi 切分）',
      repaired: [],
      countryHolesFilled: { count: 0, areaKm2: 0, holes: [] },
      countryHolesAfter: 0,
    },
    gaps: {
      method: '测试用缝隙计算方法',
      parts: 1,
      toNeighbours: { count: 0, areaKm2: 0 },
      coastalSplit: { count: 0, areaKm2ToChina: 0, areaKm2ToNeighbour: 0 },
      restored: { count: 0, areaKm2: 0, byProvince: {} },
      islands: [],
      dropped: { count: 0, areaM2: 0, maxAreaM2: 0 },
      holesFilled: {
        count: 0,
        areaM2: 0,
        inland: { count: 0, areaM2: 0, holes: [] },
        afterRestore: { count: 0, areaM2: 0, holes: [] },
      },
    },
    minorIslands: {
      method:
        'NE 5.1.1 ne_10m_minor_islands 中含 Wikidata P625 锚点（或 1000 m 内最近）的岛面，整体归 CN-FJ（连江县/金门县）',
      count: FUJIAN_MINOR_ISLAND_ANCHORS.length,
      areaKm2: 46.233,
      islands: FUJIAN_MINOR_ISLAND_ANCHORS.map((anchor, index) => ({
        anchor: anchor.name,
        wikidata: anchor.wikidata,
        county: anchor.county,
        code: 'CN-FJ',
        inside: index < 6,
        distanceM: index < 6 ? 0 : 709,
        areaKm2: 1,
      })),
    },
  };
}

function scsFeature(input: BasemapInput, id: string): Feature {
  return input.layers.scs_islands.features.find(
    (candidate) => candidate.properties?.id === id,
  ) as Feature;
}

function makeValidInput(): BasemapInput {
  const layers: Record<BasemapLayer, FeatureCollection> = {
    country: collection([countryFeature()]),
    land: collection(landFeatures()),
    province: collection(provinceFeatures()),
    sar: collection([
      polygonFeature({ code: 'CN-HK', name_zh: '香港' }, [
        [113.8, 22.1],
        [114.5, 22.1],
        [114.5, 22.6],
        [113.8, 22.6],
      ]),
      polygonFeature({ code: 'CN-MO', name_zh: '澳门' }, [
        [113.5, 22.1],
        [113.6, 22.1],
        [113.6, 22.2],
        [113.5, 22.2],
      ]),
    ]),
    neighbor: collection([
      neighborFeature([
        [60, -10],
        [140, -10],
        [140, 10],
        [100, 10],
        [90, 10],
        [80, 10],
        [70, 10],
        [60, 10],
      ]),
    ]),
    border: collection([
      lineFeature(borderGeometryProps('zangnan-east'), [
        [70, 10],
        [80, 10],
      ]),
      lineFeature(borderProps('undetermined-border', { lineTypeSegment: 'pamir' }), [
        [100, 10],
        [140, 10],
      ]),
      lineFeature(borderGeometryProps('galwan'), [
        [80, 10],
        [90, 10],
      ]),
      lineFeature(borderGeometryProps('chumar'), [
        [90, 10],
        [100, 10],
      ]),
    ]),
    dash: collection(dashFeatures()),
    scs_islands: collection(scsIslandFeatures()),
    island_point: collection(islandPointFeatures()),
    coast: collection([
      lineFeature({}, [
        [70, 3],
        [70, 4],
      ]),
    ]),
  };
  return {
    layers,
    sidecar: sidecarFixture(),
    islands: islandsFixture(),
    baselines: baselinesFixture(),
    dash9: dash9Fixture(),
    dash10: {
      type: 'Feature',
      geometry: null,
      properties: { id: 'dash:10', method: 'hand-drawn', reviewed: false },
    },
    borderLineTypes: borderLineTypesFixture(),
    borderGeometry: borderGeometryFixture(),
    borderGeometryReviews: {
      'docs/review/basemap.md': '# 底图终检\n\n## bm7：测试\n\nfixture review\n',
    },
    borderNames: borderNamesFixture(),
    pmtilesLayerNames: [...BASEMAP_LAYERS],
  };
}

/**
 * checkBasemap 是纯函数：一次 mutation 同时在默认（dev）与 preview 两种
 * buildKind 下各用一份克隆断言，保证 preview 只把 dash9/dash10 两道签核门
 * 降为 warn、不放宽其他门。
 */
function expectMutationError(substring: string, mutate: (input: BasemapInput) => void): void {
  const input = structuredClone(makeValidInput());
  mutate(input);
  const run = (label: string, issues: Issue[]) =>
    expect(
      issues.some((issue) => issue.level === 'error' && issue.message.includes(substring)),
      `${substring} — ${label}\n${issues.map((issue) => issue.message).join('\n')}`,
    ).toBe(true);
  run('默认（dev）', checkBasemap(input));
  run('preview', checkBasemap(structuredClone(input), { buildKind: 'preview' }));
}

/**
 * BM-7 门禁必须在 dev、preview、release 三种 buildKind 下都保持 error 级别；
 * 变体与 expectMutationError 相同，但额外断言 release。
 */
function expectBm7Error(substring: string, mutate: (input: BasemapInput) => void): void {
  const input = structuredClone(makeValidInput());
  mutate(input);
  const run = (label: string, issues: Issue[]) =>
    expect(
      issues.some((issue) => issue.level === 'error' && issue.message.includes(substring)),
      `${substring} — ${label}\n${issues.map((issue) => issue.message).join('\n')}`,
    ).toBe(true);
  for (const buildKind of ['dev', 'preview', 'release'] as const) {
    run(buildKind, checkBasemap(structuredClone(input), { buildKind }));
  }
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('basemap gate fixtures', () => {
  it('@m1 the valid synthetic fixture yields no errors', () => {
    expect(checkBasemap(makeValidInput())).toEqual([]);
  });

  it('@m1 release build fails on the unreviewed dash10 fixture with exactly one error', () => {
    const issues = checkBasemap(makeValidInput(), { buildKind: 'release' });
    const errors = issues.filter((issue) => issue.level === 'error');
    expect(errors).toHaveLength(1);
    expect(errors[0].message).toBe(
      'dash10.reviewed=false：release 构建失败（第 10 段断续线未签核，DATA §1.3）',
    );
    expect(errors[0].file).toBe('data-src/basemap/dash10.geojson');
    expect(errors[0].path).toBe('$.features[0].properties.reviewed');
  });

  it('@m1 preview build reports 0 errors and exactly one dash10 warn', () => {
    const issues = checkBasemap(makeValidInput(), { buildKind: 'preview' });
    expect(issues.filter((issue) => issue.level === 'error')).toEqual([]);
    const warns = issues.filter((issue) => issue.level === 'warn');
    expect(warns).toHaveLength(1);
    expect(warns[0].message).toContain('dash10.reviewed=false');
    expect(warns[0].message).toContain('preview 构建仅警告');
  });

  it('@m1 dev (or no option) reports 0 errors and 0 warnings about nothing', () => {
    expect(checkBasemap(makeValidInput(), { buildKind: 'dev' })).toEqual([]);
    expect(checkBasemap(makeValidInput())).toEqual([]);
  });

  function reviewedInput(geometry: LineString | null): BasemapInput {
    const input = structuredClone(makeValidInput());
    input.dash10.properties.reviewed = true;
    input.dash10.geometry = geometry;
    const tenth = input.layers.dash.features.find(
      (feature) => feature.properties?.id === 'dash:10',
    );
    (tenth!.properties as { reviewed?: unknown }).reviewed = true;
    tenth!.geometry = geometry === null ? null : structuredClone(geometry);
    (input.sidecar as { dash10: { reviewed: boolean } }).dash10.reviewed = true;
    return input;
  }

  const DASH10_LINE: LineString = {
    type: 'LineString',
    coordinates: [
      [122.808, 24.596],
      [122.639, 23.538],
    ],
  };

  it('@m1 a reviewed dash10 with geometry passes even a release build', () => {
    expect(checkBasemap(reviewedInput(DASH10_LINE), { buildKind: 'release' })).toEqual([]);
  });

  it('@m1 a reviewed dash10 without geometry still fails a release build', () => {
    const errors = checkBasemap(reviewedInput(null), { buildKind: 'release' }).filter(
      (issue) => issue.level === 'error',
    );
    expect(errors.map((issue) => issue.message)).toEqual([
      'dash10.geometry=null：release 构建失败（第 10 段断续线无几何，DATA §1.3）',
    ]);
  });

  it('@m1 rejects a built dash:10 whose geometry differs from dash10.geojson', () => {
    const input = reviewedInput(DASH10_LINE);
    const tenth = input.layers.dash.features.find(
      (feature) => feature.properties?.id === 'dash:10',
    );
    (tenth!.geometry as LineString).coordinates[0] = [122.5, 24.596];
    const issues = checkBasemap(input, { buildKind: 'release' });
    expect(
      issues.some(
        (issue) =>
          issue.level === 'error' &&
          issue.message === 'dash:10 geometry 须与 input.dash10.geometry 一致',
      ),
      issues.map((issue) => issue.message).join('\n'),
    ).toBe(true);
  });

  it('@m1 rejects a country that lost a land point (达旺)', () => {
    expectMutationError('达旺', (input) => {
      (input.layers.country.features[0].geometry as Polygon).coordinates = [
        [
          [70, 30],
          [140, 30],
          [140, 55],
          [70, 55],
        ],
      ];
    });
  });

  it('@m1 rejects a neighbour country named Taiwan (TWN)', () => {
    expectMutationError('TWN', (input) => {
      input.layers.neighbor.features.push(
        polygonFeature({ adm0_a3: 'TWN', name_zh: '台湾' }, [
          [50, 20],
          [55, 20],
          [55, 25],
          [50, 25],
        ]) as Feature,
      );
    });
  });

  it('@m1 rejects a base point moved 1 km outside its island polygon', () => {
    expectMutationError('缺基点', (input) => {
      input.baselines.declarations[0].groups[0].points[0].lat += 0.01;
    });
  });

  it('@m1 rejects a wrong baseline point count', () => {
    expectMutationError('基点数 11，原文为 12', (input) => {
      input.baselines.declarations[0].groups[0].points.pop();
    });
  });

  it('@m1 rejects a missing yongxing-dao entry', () => {
    expectMutationError('yongxing-dao', (input) => {
      input.islands = input.islands.filter((entry) => entry.id !== 'yongxing-dao');
    });
  });

  it('@m1 rejects an overlapping neighbour square (1°)', () => {
    expectMutationError('交叠', (input) => {
      input.layers.neighbor.features[0] = neighborFeature([
        [61, 10],
        [71, 10],
        [71, 55],
        [61, 55],
      ]) as Feature;
    });
  });

  it('@m1 rejects a seam gap (union hole touching country and neighbour)', () => {
    expectMutationError('接边缝隙', (input) => {
      input.layers.neighbor.features[0] = polygonFeature({ adm0_a3: 'MNG', name_zh: '蒙古' }, [
        [60, 9.9],
        [70, 9.9],
        [70, 10],
        [69.9, 10],
        [69.9, 55],
        [70.02, 55],
        [70.02, 57],
        [60, 57],
      ]) as Feature;
    });
  });

  it('@m1 rejects a border vertex not on the country polygon', () => {
    expectMutationError('不来自中国面边界', (input) => {
      input.layers.border.features[0] = lineFeature(borderProps('land-border'), [
        [70, 10],
        [80, 12],
      ]) as Feature;
    });
  });

  it('@m1 rejects a dash layer with only 9 features', () => {
    expectMutationError('10 个要素', (input) => {
      input.layers.dash.features = input.layers.dash.features.filter(
        (feature) => feature.properties?.id !== 'dash:10',
      );
    });
  });

  it('@m1 rejects dash10 without a reviewed flag', () => {
    expectMutationError('reviewed', (input) => {
      const tenth = input.layers.dash.features.find(
        (feature) => feature.properties?.id === 'dash:10',
      );
      delete (tenth!.properties as { reviewed?: unknown }).reviewed;
    });
  });

  it('@m1 rejects a sidecar missing the NASG attribution line', () => {
    expectMutationError('国家测绘地理信息局 1:400 万基础地理数据', (input) => {
      const sidecar = input.sidecar as { attribution: string[] };
      sidecar.attribution = sidecar.attribution.filter(
        (line) => !line.includes('国家测绘地理信息局'),
      );
    });
  });

  it('@m1 rejects pmtilesLayerNames missing the dash layer', () => {
    expectMutationError('dash', (input) => {
      input.pmtilesLayerNames = [...BASEMAP_LAYERS].filter((layer) => layer !== 'dash');
    });
  });

  it('@m1 rejects an island polygon with a foreign vertex', () => {
    expectMutationError('岛面必须只由基点连成', (input) => {
      const feature = scsFeature(input, 'diaoyu-dao');
      ((feature.geometry as Polygon).coordinates[0] as [number, number][])[1] = [123.9, 25.4];
    });
  });

  it('@m1 rejects an island polygon with an interior ring', () => {
    expectMutationError('岛面不得有内环', (input) => {
      const feature = scsFeature(input, 'diaoyu-dao');
      (feature.geometry as Polygon).coordinates.push([
        [115, 22],
        [115.1, 22],
        [115, 22.1],
      ]);
    });
  });

  it('@m1 rejects an island polygon with a wrong pointCount', () => {
    expectMutationError('pointCount 须为 12', (input) => {
      const feature = scsFeature(input, 'diaoyu-dao');
      (feature.properties as { pointCount: number }).pointCount = 11;
    });
  });

  it('@m1 reports an island whose baseline group cannot form a ring', () => {
    expectMutationError('无法由基线组生成岛面', (input) => {
      input.baselines.declarations[0].groups[0].closed = false;
    });
  });

  it('@m1 rejects a border feature without line geometry', () => {
    expectMutationError('border 几何须为 LineString/MultiLineString', (input) => {
      input.layers.border.features[0].geometry = null;
    });
  });

  it('@m1 rejects a border chord between two country vertices', () => {
    expectMutationError('相邻顶点', (input) => {
      input.layers.border.features[0] = lineFeature(borderProps('land-border'), [
        [70, 10],
        [140, 55],
      ]) as Feature;
    });
  });

  it('@m1 rejects a border vertex absent from the same-adm0_a3 neighbour', () => {
    expectMutationError('不在 adm0_a3 MNG 的邻国要素顶点中', (input) => {
      input.layers.border.features[0] = lineFeature(borderProps('land-border'), [
        [70, 10],
        [70, 55],
      ]) as Feature;
    });
  });

  it('@m1 rejects a border kind outside BORDER_KINDS', () => {
    expectMutationError('border kind 须为', (input) => {
      (input.layers.border.features[0].properties as { kind: string }).kind = 'dashed-border';
    });
  });

  it('@m1 rejects a border feature with lineTypeVerified false', () => {
    expectMutationError('lineTypeVerified 须为 true', (input) => {
      (
        input.layers.border.features[0].properties as { lineTypeVerified: boolean }
      ).lineTypeVerified = false;
    });
  });

  it('@m1 rejects a border feature whose lineTypeSource differs from the config source', () => {
    expectMutationError('lineTypeSource 须为 GS(2023)2767号', (input) => {
      (input.layers.border.features[0].properties as { lineTypeSource: string }).lineTypeSource =
        'GS(2020)4628号';
    });
  });

  it('@m1 rejects an undetermined-border feature with an unknown lineTypeSegment', () => {
    expectMutationError('lineTypeSegment 须对应配置中的 segment', (input) => {
      (input.layers.border.features[1].properties as { lineTypeSegment: string }).lineTypeSegment =
        'nope';
    });
  });

  it('@m1 rejects an undetermined-border feature whose adm0_a3 mismatches the segment', () => {
    expectMutationError('adm0_a3 须为 MNG', (input) => {
      (input.layers.border.features[1].properties as { adm0_a3: string }).adm0_a3 = 'AAA';
    });
  });

  it('@m1 rejects an undetermined-border endpoint beyond maxSnapKm', () => {
    expectMutationError('偏离 segment from/to', (input) => {
      input.borderLineTypes.segments[0].from = [104, 10];
    });
  });

  it('@m1 rejects an undetermined-border whose both ends sit near the same config endpoint', () => {
    expectMutationError('偏离 segment from/to', (input) => {
      (input.layers.border.features[1].geometry as LineString).coordinates = [
        [100, 10],
        [100.05, 10],
      ];
    });
  });

  it('@m1 rejects a config segment without a matching border feature', () => {
    expectMutationError('segment pamir 须恰好对应 1 个 border 要素', (input) => {
      delete (input.layers.border.features[1].properties as { lineTypeSegment?: string })
        .lineTypeSegment;
    });
  });

  it('@m1 rejects a land-border feature carrying lineTypeSegment', () => {
    expectMutationError('land-border 要素不得携带 lineTypeSegment', (input) => {
      (input.layers.border.features[0].properties as Record<string, unknown>).lineTypeSegment =
        'pamir';
    });
  });

  it('@m1 rejects an old replaced border line put back into the border layer', () => {
    const mutate = (input: BasemapInput) => {
      const section = input.borderGeometry.find((entry) => entry.id === 'zangnan-east')!;
      const feature = input.layers.border.features.find(
        (candidate) => candidate.properties?.geometrySegment === 'zangnan-east',
      )!;
      feature.geometry = { type: 'LineString', coordinates: structuredClone(section.replaces) };
    };
    expectMutationError('几何偏离', mutate);
    expectMutationError('仍含被替换的旧国界顶点', mutate);
    expectBm7Error('仍含被替换的旧国界顶点', mutate);
  });

  it('@m1 rejects a galwan border segment shifted 0.22 km north', () => {
    expectBm7Error('BM-7 galwan border 几何偏离标准地图读数', (input) => {
      const feature = input.layers.border.features.find(
        (candidate) => candidate.properties?.geometrySegment === 'galwan',
      )!;
      const geometry = feature.geometry as LineString;
      geometry.coordinates = geometry.coordinates.map(([lon, lat]) => [lon, lat + 0.002]);
    });
  });

  it('@m1 rejects a chumar border segment with one middle vertex shifted', () => {
    expectBm7Error('BM-7 chumar border 几何偏离', (input) => {
      const feature = input.layers.border.features.find(
        (candidate) => candidate.properties?.geometrySegment === 'chumar',
      )!;
      const geometry = feature.geometry as LineString;
      geometry.coordinates = [
        [90, 10],
        [95, 10],
        [100, 10],
      ];
      (geometry.coordinates[1] as [number, number])[1] = 10.001;
    });
  });

  it('@m1 rejects a zangnan-east border segment shortened to half its length', () => {
    expectBm7Error('几何偏离', (input) => {
      const feature = input.layers.border.features.find(
        (candidate) => candidate.properties?.geometrySegment === 'zangnan-east',
      )!;
      feature.geometry = {
        type: 'LineString',
        coordinates: [
          [70, 10],
          [75, 10],
        ],
      };
    });
  });

  it('@m1 rejects a BM-7 border feature with the wrong geometryReview', () => {
    expectBm7Error('BM-7 galwan geometryReview 错误', (input) => {
      const feature = input.layers.border.features.find(
        (candidate) => candidate.properties?.geometrySegment === 'galwan',
      )!;
      (feature.properties as Record<string, unknown>).geometryReview = 'docs/review/basemap.md#bm4';
    });
  });

  it('@m1 rejects a BM-7 border feature with the wrong adm0_a3', () => {
    expectBm7Error('BM-7 galwan adm0_a3 错误', (input) => {
      const feature = input.layers.border.features.find(
        (candidate) => candidate.properties?.geometrySegment === 'galwan',
      )!;
      (feature.properties as Record<string, unknown>).adm0_a3 = 'NPL';
    });
  });

  it('@m1 catches any old replaced border vertex, not just the first one', () => {
    expectBm7Error('仍含被替换的旧国界顶点 [75, 12]', (input) => {
      const section = input.borderGeometry.find((entry) => entry.id === 'zangnan-east')!;
      section.replaces = [
        [70, 10],
        [72, 12],
        [75, 12],
        [80, 10],
      ];
      const feature = input.layers.border.features.find(
        (candidate) => candidate.properties?.geometrySegment === 'zangnan-east',
      )!;
      feature.geometry = {
        type: 'LineString',
        coordinates: [
          [70, 10],
          [75, 12],
          [80, 10],
        ],
      };
    });
  });

  it('@m1 accepts a galwan border segment shifted less than the tolerance', () => {
    const input = structuredClone(makeValidInput());
    const feature = input.layers.border.features.find(
      (candidate) => candidate.properties?.geometrySegment === 'galwan',
    )!;
    const geometry = feature.geometry as LineString;
    geometry.coordinates = geometry.coordinates.map(([lon, lat]) => [lon, lat + 0.0003]);
    const bm7Errors = checkBasemap(input, { buildKind: 'release' }).filter(
      (issue) => issue.level === 'error' && issue.message.includes('BM-7'),
    );
    expect(bm7Errors).toEqual([]);
  });

  it('@m1 rejects an unsigned BM-7 section', () => {
    expectMutationError('BM-7 galwan 未签核', (input) => {
      input.borderGeometry.find((entry) => entry.id === 'galwan')!.reviewed = false;
    });
  });

  it('@m1 rejects a missing BM-7 review file', () => {
    expectMutationError('BM-7 zangnan-east review 文件不存在', (input) => {
      input.borderGeometryReviews = {};
    });
  });

  it('@m1 rejects a BM-7 review without the required anchor', () => {
    expectMutationError('BM-7 zangnan-east review 锚点不存在', (input) => {
      input.borderGeometryReviews = {
        'docs/review/basemap.md': '# 底图终检\n\n## bm4：别的锚点\n',
      };
    });
  });

  it('@m1 rejects a BM-7 section with the wrong source', () => {
    expectMutationError('BM-7 chumar source 须为 bzdt-gs2023-2767', (input) => {
      input.borderGeometry.find((entry) => entry.id === 'chumar')!.source = 'naturalearth';
    });
  });

  it('@m1 rejects a BM-7 border feature with the wrong geometrySource', () => {
    expectMutationError('BM-7 chumar geometrySource 错误', (input) => {
      const feature = input.layers.border.features.find(
        (candidate) => candidate.properties?.geometrySegment === 'chumar',
      )!;
      (feature.properties as Record<string, unknown>).geometrySource = 'naturalearth';
    });
  });

  it('@m1 rejects a BM-7 section whose tracedFrom lacks the map number', () => {
    expectMutationError('BM-7 galwan tracedFrom 须注明 GS(2023)2767号', (input) => {
      input.borderGeometry.find((entry) => entry.id === 'galwan')!.tracedFrom = 'fixture';
    });
  });

  it('@m1 rejects a missing required BM-7 section', () => {
    expectMutationError('BM-7 缺少国界段 galwan', (input) => {
      input.borderGeometry = input.borderGeometry.filter((entry) => entry.id !== 'galwan');
    });
  });

  it('@m1 rejects a BM-7 section absent from the border layer', () => {
    expectMutationError('BM-7 chumar border 图层没有该段', (input) => {
      const feature = input.layers.border.features.find(
        (candidate) => candidate.properties?.geometrySegment === 'chumar',
      )!;
      delete (feature.properties as Record<string, unknown>).geometrySegment;
    });
  });

  it('@m1 reports BM-7 errors on a release build as well', () => {
    const input = structuredClone(makeValidInput());
    input.borderGeometry.find((entry) => entry.id === 'zangnan-east')!.reviewed = false;
    const errors = checkBasemap(input, { buildKind: 'release' }).filter(
      (issue) => issue.level === 'error',
    );
    expect(errors.some((issue) => issue.message.includes('BM-7 zangnan-east 未签核'))).toBe(true);
  });

  it('@m1 measures the symmetric polyline Hausdorff distance in kilometres', () => {
    expect(
      polylineHausdorffKm(
        [
          [0, 0],
          [0.01, 0],
        ],
        [
          [0, 0],
          [0.01, 0],
        ],
      ),
    ).toBe(0);
    expect(
      polylineHausdorffKm(
        [
          [0, 0],
          [0.01, 0],
        ],
        [
          [0, 0.01],
          [0.01, 0.01],
        ],
      ),
    ).toBeCloseTo(1.10574, 3);
    expect(
      polylineHausdorffKm(
        [
          [0, 0.01],
          [0.01, 0.01],
        ],
        [
          [0, 0],
          [0.01, 0],
        ],
      ),
    ).toBeCloseTo(1.10574, 3);
  });

  it('@m1 rejects a dash layer missing dash:4', () => {
    expectMutationError('dash 须恰好 1 个 dash:4 要素，实际 0', (input) => {
      const index = input.layers.dash.features.findIndex(
        (candidate) => candidate.properties?.id === 'dash:4',
      );
      input.layers.dash.features.splice(index, 1);
    });
  });

  it('@m1 rejects a duplicated dash:2 feature', () => {
    expectMutationError('dash 须恰好 1 个 dash:2 要素，实际 2', (input) => {
      const feature = input.layers.dash.features.find(
        (candidate) => candidate.properties?.id === 'dash:2',
      );
      input.layers.dash.features.push(structuredClone(feature!));
    });
  });

  it('@m1 rejects dash:5 with a MultiLineString geometry', () => {
    expectMutationError('dash:5 几何须为 LineString，实际 "MultiLineString"', (input) => {
      const feature = input.layers.dash.features.find(
        (candidate) => candidate.properties?.id === 'dash:5',
      );
      feature!.geometry = {
        type: 'MultiLineString',
        coordinates: [
          [
            [115, 8],
            [116, 9],
          ],
        ],
      };
    });
  });

  it('@m1 rejects dash:6 with source dash10', () => {
    expectMutationError('dash:6 source 须为 dash9，实际 "dash10"', (input) => {
      const feature = input.layers.dash.features.find(
        (candidate) => candidate.properties?.id === 'dash:6',
      );
      (feature!.properties as { source?: unknown }).source = 'dash10';
    });
  });

  it('@m1 rejects dash:7 with a wrong seq', () => {
    expectMutationError('dash:7 seq 须为 7，实际 8', (input) => {
      const feature = input.layers.dash.features.find(
        (candidate) => candidate.properties?.id === 'dash:7',
      );
      (feature!.properties as { seq?: unknown }).seq = 8;
    });
  });

  it('@m1 rejects a sidecar dash9 with an extra key', () => {
    expectMutationError(
      'sidecar dash9 须与 input.dash9 一致（{"method":"hand-drawn","reviewed":true}），实际 {"method":"hand-drawn","reviewed":true,"extra":true}',
      (input) => {
        (input.sidecar as { dash9: Record<string, unknown> }).dash9.extra = true;
      },
    );
  });

  it('@m1 rejects a sidecar dash9 whose method is naturalearth', () => {
    expectMutationError(
      'sidecar dash9 须与 input.dash9 一致（{"method":"hand-drawn","reviewed":true}），实际 {"method":"naturalearth","reviewed":true}',
      (input) => {
        (input.sidecar as { dash9: { method: string; reviewed: boolean } }).dash9 = {
          method: 'naturalearth',
          reviewed: true,
        };
      },
    );
  });

  it('@m1 the dash9 gate errors on release and warns on preview when a segment is unreviewed', () => {
    const input = makeValidInput();
    const segment = input.dash9.find((feature) => feature.properties.seq === 3);
    segment!.properties.reviewed = false;
    const layerFeature = input.layers.dash.features.find(
      (candidate) => candidate.properties?.id === 'dash:3',
    );
    (layerFeature!.properties as { reviewed?: unknown }).reviewed = false;
    (input.sidecar as { dash9: { method: string; reviewed: boolean } }).dash9.reviewed = false;

    const release = checkBasemap(structuredClone(input), { buildKind: 'release' });
    const releaseErrors = release.filter(
      (issue) => issue.level === 'error' && issue.file === 'data-src/basemap/dash9.geojson',
    );
    expect(releaseErrors).toHaveLength(1);
    expect(releaseErrors[0].message).toBe(
      'dash9.reviewed=false：release 构建失败（第 3 段断续线未签核，DATA §1.3）',
    );
    expect(releaseErrors[0].path).toBe('$.features[*].properties.reviewed');

    const preview = checkBasemap(structuredClone(input), { buildKind: 'preview' });
    const previewDash9 = preview.filter((issue) => issue.file === 'data-src/basemap/dash9.geojson');
    expect(previewDash9).toHaveLength(1);
    expect(previewDash9[0].level).toBe('warn');
    expect(previewDash9[0].message).toBe(
      'dash9.reviewed=false：preview 构建仅警告（第 3 段断续线未签核，v* release 构建会失败，DATA §1.3）',
    );
    expect(preview.filter((issue) => issue.level === 'error')).toEqual([]);
  });

  it('@m1 rejects a dash9 segment without method hand-drawn', () => {
    expectMutationError('method 须为 hand-drawn', (input) => {
      const feature = input.layers.dash.features.find(
        (candidate) => candidate.properties?.id === 'dash:1',
      );
      delete (feature!.properties as { method?: unknown }).method;
    });
  });

  it('@m1 rejects a dash9 segment whose reviewed differs from input.dash9', () => {
    expectMutationError('须与 input.dash9 第 1 段一致', (input) => {
      const feature = input.layers.dash.features.find(
        (candidate) => candidate.properties?.id === 'dash:1',
      );
      (feature!.properties as { reviewed?: unknown }).reviewed = false;
    });
  });

  it('@m1 rejects dash:1 whose confidence differs from input.dash9', () => {
    expectMutationError(
      'dash:1 confidence 须与 input.dash9 第 1 段一致（"medium"），实际 "high"',
      (input) => {
        const feature = input.layers.dash.features.find(
          (candidate) => candidate.properties?.id === 'dash:1',
        );
        (feature!.properties as { confidence?: unknown }).confidence = 'high';
      },
    );
  });

  it('@m1 rejects dash:2 whose confidence is missing', () => {
    expectMutationError('dash:2 confidence 须与 input.dash9 第 2 段一致', (input) => {
      const feature = input.layers.dash.features.find(
        (candidate) => candidate.properties?.id === 'dash:2',
      );
      delete (feature!.properties as { confidence?: unknown }).confidence;
    });
  });

  it('@m1 rejects a dash9 segment whose geometry differs from input.dash9', () => {
    expectMutationError('geometry 须与 input.dash9 第 1 段一致', (input) => {
      const feature = input.layers.dash.features.find(
        (candidate) => candidate.properties?.id === 'dash:1',
      );
      (feature!.geometry as LineString).coordinates[0] = [110.5, 8.5];
    });
  });

  it('@m1 rejects a dash element with source naturalearth', () => {
    expectMutationError('不得包含 Natural Earth 断续线', (input) => {
      const feature = input.layers.dash.features.find(
        (candidate) => candidate.properties?.id === 'dash:1',
      );
      (feature!.properties as { source?: unknown }).source = 'naturalearth';
    });
  });

  it('@m1 rejects a dash element with a dash:ne- id', () => {
    expectMutationError('dash:ne-', (input) => {
      const feature = input.layers.dash.features.find(
        (candidate) => candidate.properties?.id === 'dash:3',
      );
      (feature!.properties as { id?: unknown }).id = 'dash:ne-3';
    });
  });

  it('@m1 rejects a missing sidecar dash9', () => {
    expectMutationError('sidecar dash9', (input) => {
      delete (input.sidecar as Record<string, unknown>).dash9;
    });
  });

  it('@m1 rejects a sidecar dash9 whose reviewed differs from input.dash9', () => {
    expectMutationError('sidecar dash9', (input) => {
      (input.sidecar as { dash9: { method: string; reviewed: boolean } }).dash9 = {
        method: 'hand-drawn',
        reviewed: false,
      };
    });
  });

  it('@m1 rejects dash:10 with a wrong source', () => {
    expectMutationError('source 须为 dash10', (input) => {
      const feature = input.layers.dash.features.find(
        (candidate) => candidate.properties?.id === 'dash:10',
      );
      (feature!.properties as { source?: unknown }).source = 'naturalearth';
    });
  });

  it('@m1 rejects dash:10 with a wrong seq', () => {
    expectMutationError('seq 须为 10', (input) => {
      const feature = input.layers.dash.features.find(
        (candidate) => candidate.properties?.id === 'dash:10',
      );
      (feature!.properties as { seq?: unknown }).seq = 9;
    });
  });

  it('@m1 rejects dash:10 when its reviewed differs from input.dash10', () => {
    expectMutationError('须与 input.dash10 一致', (input) => {
      const feature = input.layers.dash.features.find(
        (candidate) => candidate.properties?.id === 'dash:10',
      );
      (feature!.properties as { reviewed?: unknown }).reviewed = true;
    });
  });

  it('@m1 rejects a sidecar missing a required source id', () => {
    expectMutationError('sidecar sources 缺少', (input) => {
      const sidecar = input.sidecar as { sources: { id: string }[] };
      sidecar.sources = sidecar.sources.filter((source) => source.id !== 'prc-baselines');
    });
  });

  it('@m1 rejects a sidecar missing bzdt-gs2023-2767', () => {
    expectMutationError('sidecar sources 缺少 bzdt-gs2023-2767', (input) => {
      const sidecar = input.sidecar as { sources: { id: string }[] };
      sidecar.sources = sidecar.sources.filter((source) => source.id !== 'bzdt-gs2023-2767');
    });
  });

  it('@m1 rejects a sidecar with an unparseable builtAt', () => {
    expectMutationError('builtAt 须为可解析的 ISO', (input) => {
      (input.sidecar as { builtAt: string }).builtAt = '昨天';
    });
  });

  it('@m1 rejects a sidecar with a wrong script', () => {
    expectMutationError('script 须为 scripts/build/basemap.ts', (input) => {
      (input.sidecar as { script: string }).script = 'scripts/build/other.ts';
    });
  });

  it('@m1 rejects a sidecar dash10 that diverges from input.dash10', () => {
    expectMutationError('sidecar dash10', (input) => {
      (input.sidecar as { dash10: { method: string; reviewed: boolean } }).dash10 = {
        method: 'hand-drawn',
        reviewed: true,
      };
    });
  });

  it('@m1 shouldSkip skips a source-less fixture root only with VALIDATE_ROOT', () => {
    const root = makeRoot();
    expect(shouldSkip(root, { VALIDATE_ROOT: root })).toBe(true);
    expect(shouldSkip(root, {})).toBe(false);
    expect(shouldSkip(root, { VALIDATE_ROOT: '' })).toBe(false);
    expect(shouldSkip(repo, { VALIDATE_ROOT: root })).toBe(false);
  });

  it('@m1 rejects an unexpected province code', () => {
    expectMutationError('意外省代码', (input) => {
      const feature = input.layers.province.features.find(
        (candidate) => candidate.properties?.code === 'CN-AH',
      );
      (feature!.properties as { code: string }).code = 'CN-AA';
    });
  });

  it('@m1 rejects a missing province code', () => {
    expectMutationError('缺少省代码', (input) => {
      input.layers.province.features = input.layers.province.features.filter(
        (candidate) => candidate.properties?.code !== 'CN-QH',
      );
    });
  });

  it('@m1 rejects a province feature using a Taiwan country expression', () => {
    expectMutationError('台湾国名表述', (input) => {
      const feature = input.layers.province.features.find(
        (candidate) => candidate.properties?.code === 'CN-AH',
      );
      (feature!.properties as { name_zh: string }).name_zh = '台湾市';
    });
  });

  const taiwanNameVariants: { variant: string; key: string; value: string }[] = [
    { variant: '臺灣', key: 'name_zh', value: '臺灣' },
    { variant: '台灣', key: 'name_zh', value: '台灣' },
    { variant: '臺湾', key: 'name_zh', value: '臺湾' },
    { variant: '台湾', key: 'name_zh', value: '台湾' },
    { variant: '中华民国', key: 'name_zh', value: '中华民国' },
    { variant: '中華民國', key: 'name_zh', value: '中華民國' },
    { variant: '中华台北', key: 'name_zh', value: '中华台北' },
    { variant: '中華台北', key: 'name_zh', value: '中華台北' },
    { variant: 'ROC', key: 'name', value: 'ROC' },
    { variant: 'R.O.C.', key: 'name', value: 'R.O.C.' },
    { variant: 'TWN', key: 'name', value: 'TWN' },
    { variant: 'Republic of China', key: 'name', value: 'Republic of China' },
    { variant: 'Formosa', key: 'name', value: 'Formosa' },
    { variant: 'Chinese Taipei', key: 'name', value: 'Chinese Taipei' },
    { variant: 'Taiwan', key: 'name', value: 'Taiwan' },
    { variant: 'ＴＡＩＷＡＮ', key: 'name', value: 'ＴＡＩＷＡＮ' },
  ];

  it.each(taiwanNameVariants)(
    '@m1 rejects a neighbour feature carrying the Taiwan name variant $variant',
    ({ key, value }) => {
      expectMutationError('台湾国名表述', (input) => {
        const properties = input.layers.neighbor.features[0].properties as Record<string, unknown>;
        properties[key] = value;
      });
    },
  );

  it('@m1 allows the standard name 台湾岛 and the taiwan-dao token on the taiwan-dao/penghu-liedao island features only', () => {
    const input = structuredClone(makeValidInput());
    for (const layer of ['scs_islands', 'island_point'] as const) {
      for (const feature of input.layers[layer].features) {
        const props = feature.properties as Record<string, unknown>;
        if (props.id === 'taiwan-dao') props.name_zh = '台湾岛';
        if (props.id === 'penghu-liedao') {
          props.pointSource =
            '主图注记“澎湖列岛”（docs/review/islands-taiwan-dao-gs2023-2767.json）';
        }
      }
    }
    expect(checkBasemap(input)).toEqual([]);
  });

  it.each([
    ['taiwan-dao', 'name_zh', '台湾'],
    ['taiwan-dao', 'name_zh', '台湾岛国'],
    ['taiwan-dao', 'name_zh', '臺灣'],
    ['taiwan-dao', 'pointSource', '台湾岛（Taiwan）'],
    ['taiwan-dao', 'pointSource', '台湾岛 中华民国'],
    ['penghu-liedao', 'pointSource', '台湾澎湖'],
    ['nansha-qundao', 'pointSource', '台湾岛'],
    ['huangwei-yu', 'id', 'taiwan-dao-x'],
  ] as const)(
    '@m1 still rejects %s scs_islands %s %s (the 台湾岛 exemption is narrow)',
    (id, key, value) => {
      expectMutationError('台湾国名表述', (input) => {
        const feature = input.layers.scs_islands.features.find(
          (candidate) => candidate.properties?.id === id,
        );
        (feature!.properties as Record<string, unknown>)[key] = value;
      });
    },
  );

  it('@m1 rejects 台湾岛 outside the island layers (neighbour)', () => {
    expectMutationError('台湾国名表述', (input) => {
      (input.layers.neighbor.features[0].properties as Record<string, unknown>).name_zh = '台湾岛';
    });
  });

  it('@m1 rejects 臺灣省 on a non-CN-TW province name_zh', () => {
    expectMutationError('台湾国名表述', (input) => {
      const feature = input.layers.province.features.find(
        (candidate) => candidate.properties?.code === 'CN-AH',
      );
      (feature!.properties as { name_zh: string }).name_zh = '臺灣省';
    });
  });

  it('@m1 rejects a neighbour feature with adm0_a3 TWN', () => {
    expectMutationError('TWN', (input) => {
      (input.layers.neighbor.features[0].properties as { adm0_a3: string }).adm0_a3 = 'TWN';
    });
  });

  it('@m1 allows a neighbour named 摩洛哥 with name Morocco', () => {
    const input = structuredClone(makeValidInput());
    const properties = input.layers.neighbor.features[0].properties as Record<string, unknown>;
    properties.name_zh = '摩洛哥';
    properties.name = 'Morocco';
    expect(checkBasemap(input)).toEqual([]);
  });

  it('@m1 allows the CN-TW province named 台湾省', () => {
    const input = structuredClone(makeValidInput());
    const taiwan = input.layers.province.features.find(
      (candidate) => candidate.properties?.code === 'CN-TW',
    );
    expect(taiwan!.properties?.name_zh).toBe('台湾省');
    expect(checkBasemap(input)).toEqual([]);
  });

  it('@m1 rejects a neighbour name_zh 澳屬印度洋領地 that is not simplified', () => {
    expectMutationError('不是简体', (input) => {
      const properties = input.layers.neighbor.features[0].properties as Record<string, unknown>;
      properties.name_zh = '澳屬印度洋領地';
    });
  });

  it('@m1 rejects a province name_zh 廣東省 that is not simplified', () => {
    expectMutationError('不是简体', (input) => {
      const feature = input.layers.province.features.find(
        (candidate) => candidate.properties?.code === 'CN-AH',
      );
      (feature!.properties as { name_zh: string }).name_zh = '廣東省';
    });
  });

  it('@m1 rejects 金门 falling inside the Taiwan province face', () => {
    expectMutationError('金门', (input) => {
      const feature = input.layers.province.features.find(
        (candidate) => candidate.properties?.code === 'CN-TW',
      );
      (feature!.geometry as Polygon).coordinates = [
        [
          [118, 21],
          [122.5, 21],
          [122.5, 26],
          [118, 26],
          [118, 21],
        ],
      ];
    });
  });

  it('@m1 rejects 台北 falling inside the Fujian province face', () => {
    expectMutationError('台北', (input) => {
      const feature = input.layers.province.features.find(
        (candidate) => candidate.properties?.code === 'CN-FJ',
      );
      (feature!.geometry as Polygon).coordinates = [
        [
          [116, 23],
          [122.5, 23],
          [122.5, 29],
          [116, 29],
          [116, 23],
        ],
      ];
    });
  });

  it('@m1 rejects a country layer with more than one feature', () => {
    expectMutationError('country 须恰好 1 个要素，实际 2', (input) => {
      input.layers.country.features.push({
        type: 'Feature',
        properties: {},
        geometry: { type: 'Point', coordinates: [110, 30] },
      });
    });
  });

  it('@m1 rejects a country feature that is not named 中国', () => {
    expectMutationError('country name_zh 须为 中国', (input) => {
      (input.layers.country.features[0].properties as { name_zh: string }).name_zh = 'China';
    });
  });

  it('@m1 rejects a province feature without polygon geometry', () => {
    expectMutationError('province 要素 CN-AH 几何须为 (Multi)Polygon', (input) => {
      const feature = input.layers.province.features.find(
        (candidate) => candidate.properties?.code === 'CN-AH',
      );
      feature!.geometry = null;
    });
  });

  it('@m1 rejects a sar feature without polygon geometry', () => {
    expectMutationError('sar 要素 几何须为 (Multi)Polygon', (input) => {
      input.layers.sar.features[0].geometry = null;
    });
  });

  it('@m1 rejects an empty coast layer', () => {
    expectMutationError('coast 无要素', (input) => {
      input.layers.coast.features = [];
    });
  });

  it('@m1 rejects land covering the 西沙 baseline sea area', () => {
    expectMutationError('land 覆盖基线岛面 xisha-qundao', (input) => {
      (input.layers.land.features[0].geometry as Polygon).coordinates = [ringOf(countryRing())];
    });
  });

  it('@m1 rejects land missing the land point 台北', () => {
    expectMutationError('land 缺少陆地点 台北', (input) => {
      (input.layers.land.features[0].geometry as Polygon).coordinates.push(
        ringOf([
          [121.3, 24.9],
          [121.9, 24.9],
          [121.9, 25.3],
          [121.3, 25.3],
        ]),
      );
    });
  });

  it('@m1 rejects a land feature that is not a polygon', () => {
    expectMutationError('land 要素几何须为 (Multi)Polygon', (input) => {
      input.layers.land.features.push(
        lineFeature({}, [
          [110, 30],
          [112, 31],
        ]) as Feature,
      );
    });
  });

  it('@m1 rejects an empty land layer', () => {
    expectMutationError('land 无要素', (input) => {
      input.layers.land.features = [];
    });
  });

  it('@m1 reports an island with neither island_point nor land coverage', () => {
    expectMutationError('既无 island_point 要素也无 land 覆盖其代表点', (input) => {
      input.layers.island_point.features = input.layers.island_point.features.filter(
        (feature) => feature.properties?.id !== 'dongsha-qundao',
      );
    });
  });

  it('@m1 accepts an island rendered by land when its island_point is absent', () => {
    const input = structuredClone(makeValidInput());
    input.layers.island_point.features = input.layers.island_point.features.filter(
      (feature) => feature.properties?.id !== 'diaoyu-dao',
    );
    expect(checkBasemap(input)).toEqual([]);
  });

  it('@m1 rejects an island_point coordinate that drifts from islands.yaml', () => {
    expectMutationError('须与 islands.yaml point', (input) => {
      const feature = input.layers.island_point.features.find(
        (candidate) => candidate.properties?.id === 'diaoyu-dao',
      );
      feature!.geometry = { type: 'Point', coordinates: [123.6, 25.8] };
    });
  });

  it('@m1 rejects an island_point id absent from islands.yaml', () => {
    expectMutationError('不是 islands.yaml 中带 point 的条目', (input) => {
      input.layers.island_point.features.push({
        type: 'Feature',
        properties: { id: 'not-in-yaml' },
        geometry: { type: 'Point', coordinates: [110, 20] },
      });
    });
  });

  it('@m1 rejects a duplicated island_point id', () => {
    expectMutationError('id 重复：diaoyu-dao', (input) => {
      const feature = input.layers.island_point.features.find(
        (candidate) => candidate.properties?.id === 'diaoyu-dao',
      );
      input.layers.island_point.features.push(structuredClone(feature!));
    });
  });

  it('@m1 rejects a non-Point island_point feature', () => {
    expectMutationError('island_point 要素须为 Point', (input) => {
      const feature = input.layers.island_point.features.find(
        (candidate) => candidate.properties?.id === 'diaoyu-dao',
      );
      feature!.geometry = {
        type: 'LineString',
        coordinates: [
          [123.4, 25.7],
          [123.6, 25.8],
        ],
      };
    });
  });

  it('@m1 rejects land missing a ne-land island representative point', () => {
    expectMutationError('land 缺少岛屿代表点 xisha-qundao', (input) => {
      input.layers.land.features = input.layers.land.features.filter(
        (feature) => feature.properties?.id !== 'land:island:xisha-qundao',
      );
    });
  });

  it('@m1 rejects land missing 普陀山', () => {
    expectMutationError('land 缺少陆地点 普陀山', (input) => {
      (input.layers.land.features[0].geometry as Polygon).coordinates.push(
        ringOf(circlePoints([122.385, 30.009722222222], 0.1, 12)),
      );
    });
  });

  it('@m1 rejects non-line coast features', () => {
    expectMutationError('coast 要素几何须为 LineString/MultiLineString', (input) => {
      input.layers.coast.features = [
        {
          type: 'Feature',
          properties: {},
          geometry: { type: 'Point', coordinates: [70, 3] },
        },
      ];
    });
  });

  it('@m1 loadBasemapInput reports the fetch/build hint on a clean checkout', async () => {
    const root = makeRoot();
    const { issues } = await loadBasemapInput(root);
    expect(issues.length).toBeGreaterThan(0);
    expect(
      issues.some(
        (issue) =>
          issue.level === 'error' &&
          issue.message.includes('缺少 data-build/basemap/') &&
          issue.message.includes('npm run data:fetch && npm run data:build'),
      ),
      issues.map((issue) => issue.message).join('\n'),
    ).toBe(true);
  });

  it('@m1 gate skips (exit 0) when the root has no islands.yaml source', () => {
    const result = runBasemapGate(makeRoot());
    const output = `${result.stdout}${result.stderr}`;
    expect(result.status, output).toBe(0);
    expect(output).toContain('basemap: 无底图源（缺少 data-src/basemap/islands.yaml），跳过');
  });

  it('@m1 gate fails with the data-build hint when islands.yaml exists but nothing is built', () => {
    const root = makeRoot();
    mkdirSync(join(root, 'data-src', 'basemap'), { recursive: true });
    copyFileSync(join(repo, ISLANDS_FILE), join(root, ISLANDS_FILE));
    const result = runBasemapGate(root);
    const output = `${result.stdout}${result.stderr}`;
    expect(result.status, output).toBe(1);
    expect(output).toContain('npm run data:fetch && npm run data:build');
  });

  it('@m1 rejects a sidecar with missing prc-baselines note', () => {
    expectMutationError('sidecar 来源 prc-baselines 缺少 PD 范围说明', (input) => {
      const sidecar = input.sidecar as { sources: { id: string; note?: string }[] };
      const idx = sidecar.sources.findIndex((s) => s.id === 'prc-baselines');
      if (idx >= 0) sidecar.sources[idx] = { id: 'prc-baselines' };
    });
  });

  it('@m1 rejects a sidecar with wrong fujian-mzt-xzqh-2025 note', () => {
    expectMutationError('sidecar 来源 fujian-mzt-xzqh-2025 缺少 PD 范围说明', (input) => {
      const sidecar = input.sidecar as { sources: { id: string; note?: string }[] };
      const idx = sidecar.sources.findIndex((s) => s.id === 'fujian-mzt-xzqh-2025');
      if (idx >= 0) sidecar.sources[idx] = { id: 'fujian-mzt-xzqh-2025', note: 'wrong note' };
    });
  });

  it('@m1 rejects a sidecar with attribution line containing CC BY 4.0', () => {
    expectMutationError('attribution 缺少署名行', (input) => {
      const sidecar = input.sidecar as { attribution: string[] };
      sidecar.attribution = [
        'geoBoundaries (CC BY 4.0, Runfola et al. 2020)',
        '原始数据：国家测绘地理信息局 1:400 万基础地理数据',
        'Natural Earth（公有领域，v5.1.1）',
      ];
    });
  });

  it('@m1 rejects a country polygon with an interior hole', () => {
    expectMutationError('国家多边形有内陆洞', (input) => {
      (input.layers.country.features[0].geometry as Polygon).coordinates = [
        ringOf(countryRing()),
        [
          [104, 20],
          [105, 20],
          [105, 21],
          [104, 21],
        ],
      ];
    });
  });

  it('@m1 rejects a country part that lies in no province', () => {
    expectMutationError('不属于任何省份', (input) => {
      input.layers.country.features[0].geometry = {
        type: 'MultiPolygon',
        coordinates: [
          [ringOf(countryRing())],
          [
            ringOf([
              [70, 60],
              [71, 60],
              [71, 61],
              [70, 61],
            ]),
          ],
        ],
      };
    });
  });

  it('@m1 rejects province areas that drift away from the country area', () => {
    expectMutationError('省份面积之和与国家面积相差', (input) => {
      const feature = input.layers.province.features.find(
        (candidate) => candidate.properties?.code === 'CN-XZ',
      );
      (feature!.geometry as Polygon).coordinates = [
        ringOf([
          [70, 35],
          [72, 35],
          [72, 55],
          [70, 55],
        ]),
      ];
    });
  });

  it('@m1 rejects 太平岛 when its province face no longer contains it', () => {
    expectMutationError('代表点 太平岛 不在 CN-HI 内（实际', (input) => {
      const feature = input.layers.province.features.find(
        (candidate) => candidate.properties?.code === 'CN-HI',
      );
      (feature!.geometry as Polygon).coordinates = [
        ringOf([
          [111, 10],
          [113, 10],
          [113, 21],
          [111, 21],
        ]),
      ];
    });
  });

  it('@m1 rejects 澎湖马公 when the point stays in the country but lands in CN-FJ', () => {
    expectMutationError('代表点 澎湖马公 不在 CN-TW 内（实际 CN-FJ）', (input) => {
      const taiwan = input.layers.province.features.find(
        (candidate) => candidate.properties?.code === 'CN-TW',
      );
      (taiwan!.geometry as Polygon).coordinates = [
        ringOf([
          [119.8, 23],
          [126, 23],
          [126, 27],
          [119.8, 27],
        ]),
      ];
      const fujian = input.layers.province.features.find(
        (candidate) => candidate.properties?.code === 'CN-FJ',
      );
      (fujian!.geometry as Polygon).coordinates = [
        ringOf([
          [105, 23],
          [120.5, 23],
          [120.5, 27],
          [105, 27],
        ]),
      ];
    });
  });

  it('@m1 rejects the Fujian polygon relabelled as CN-TW (马祖 anchors)', () => {
    expectMutationError('代表点 南竿 不在 CN-FJ 内（实际 CN-TW）', (input) => {
      const fujian = input.layers.province.features.find(
        (candidate) => candidate.properties?.code === 'CN-FJ',
      );
      (fujian!.properties as { code: string }).code = 'CN-TW';
    });
  });

  it('@m1 rejects a minor island entry whose code is not CN-FJ', () => {
    expectMutationError('code 须为 CN-FJ', (input) => {
      const minorIslands = (input.sidecar as { minorIslands: { islands: { code: string }[] } })
        .minorIslands;
      minorIslands.islands[0].code = 'CN-TW';
    });
  });

  it('@m1 rejects a missing 东引岛 anchor in the sidecar list', () => {
    expectMutationError('缺少锚点 东引岛', (input) => {
      const minorIslands = (
        input.sidecar as {
          minorIslands: { islands: { anchor: string }[] };
        }
      ).minorIslands;
      minorIslands.islands = minorIslands.islands.filter((entry) => entry.anchor !== '东引岛');
    });
  });

  it('@m1 rejects 乌丘 when its containing province face is CN-TW', () => {
    expectMutationError('就近代表点 乌丘（大坵屿） 最近省面为 CN-TW', (input) => {
      const fujian = input.layers.province.features.find(
        (candidate) => candidate.properties?.code === 'CN-FJ',
      );
      (fujian!.geometry as Polygon).coordinates = [
        ringOf([
          [105, 23],
          [119.4, 23],
          [119.4, 24.5],
          [119.2, 24.5],
          [119.2, 27],
          [105, 27],
        ]),
      ];
      const taiwan = input.layers.province.features.find(
        (candidate) => candidate.properties?.code === 'CN-TW',
      );
      (taiwan!.geometry as Polygon).coordinates = [
        ringOf([
          [119.4, 21],
          [140, 21],
          [140, 23],
          [126, 23],
          [126, 27],
          [119.2, 27],
          [119.2, 24.5],
          [119.4, 24.5],
        ]),
      ];
    });
  });

  it('@m1 rejects a sidecar minorIslands missing entirely', () => {
    expectMutationError('sidecar minorIslands 须为对象', (input) => {
      delete (input.sidecar as Record<string, unknown>).minorIslands;
    });
  });

  it('@m1 rejects an island feature whose province diverges from islands.yaml', () => {
    expectMutationError('diaoyu-dao：scs 要素 province 须为 CN-TW', (input) => {
      (scsFeature(input, 'diaoyu-dao').properties as { province: string }).province = 'CN-FJ';
    });
  });

  it('@m1 rejects a dongsha-qundao island entry missing a scs feature', () => {
    expectMutationError('dongsha-qundao：scs_islands 须恰好有 1 个要素（实际 0）', (input) => {
      input.layers.scs_islands.features = input.layers.scs_islands.features.filter(
        (feature) => feature.properties?.id !== 'dongsha-qundao',
      );
    });
  });

  it('@m1 rejects a dongsha-qundao feature carrying a Polygon instead of a Point', () => {
    expectMutationError('dongsha-qundao：geometry 须为 Point，实际 "Polygon"', (input) => {
      scsFeature(input, 'dongsha-qundao').geometry = {
        type: 'Polygon',
        coordinates: [
          [
            [116.8, 20.6],
            [116.9, 20.6],
            [116.85, 20.75],
            [116.8, 20.6],
          ],
        ],
      };
    });
  });

  it('@m1 rejects an announcement point entry whose feature is verified false', () => {
    expectMutationError('verified 须为 true', (input) => {
      (scsFeature(input, 'huangwei-yu').properties as { verified: boolean }).verified = false;
    });
  });

  it('@m1 rejects a sidecar without the gaps summary', () => {
    expectMutationError('sidecar gaps 须为对象', (input) => {
      delete (input.sidecar as { gaps?: unknown }).gaps;
    });
  });

  it('@m1 rejects a sidecar whose gaps.method is deleted', () => {
    expectMutationError('gaps.method 须为非空字符串', (input) => {
      delete (input.sidecar as { gaps: { method?: unknown } }).gaps.method;
    });
  });

  it('@m1 rejects dropped gap pieces at or above the 1000 m² epsilon', () => {
    expectMutationError('缝隙碎片被丢弃：最大 1500.000', (input) => {
      (input.sidecar as { gaps: { dropped: { maxAreaM2: number } } }).gaps.dropped.maxAreaM2 = 1500;
    });
  });

  it('@m1 rejects an unknown gap island assignment method', () => {
    expectMutationError('gaps.islands[0].method', (input) => {
      (input.sidecar as { gaps: { islands: unknown[] } }).gaps.islands = [
        { centroid: [110, 20], areaKm2: 1, province: 'CN-GD', method: 'guess' },
      ];
    });
  });

  it('@m1 rejects a gap island province that is not a province code', () => {
    expectMutationError('gaps.islands[0].province 须为 CN-xx 省码', (input) => {
      (input.sidecar as { gaps: { islands: unknown[] } }).gaps.islands = [
        { centroid: [110, 20], areaKm2: 1, province: 'XQ', method: 'ne-admin1' },
      ];
    });
  });

  it('@m1 rejects a gap island province absent from the province layer', () => {
    expectMutationError('不在 province 层省码中', (input) => {
      (input.sidecar as { gaps: { islands: unknown[] } }).gaps.islands = [
        { centroid: [110, 20], areaKm2: 1, province: 'CN-QD', method: 'ne-admin1' },
      ];
    });
  });

  it('@m1 rejects a non-province-code key in gaps.restored.byProvince', () => {
    expectMutationError('含非省码 key', (input) => {
      (
        input.sidecar as { gaps: { restored: { byProvince: Record<string, number> } } }
      ).gaps.restored.byProvince['CN-1'] = 5;
    });
  });

  it('@m1 rejects holesFilled total that does not equal the two branches', () => {
    expectMutationError(
      'gaps.holesFilled.count 须为 inland.count + afterRestore.count',
      (input) => {
        (input.sidecar as { gaps: { holesFilled: { count: number } } }).gaps.holesFilled.count = 2;
      },
    );
  });

  it('@m1 rejects holesFilled.inland count that drifts from its holes list', () => {
    expectMutationError('gaps.holesFilled.inland.count 须与 holes 数量一致', (input) => {
      (
        input.sidecar as { gaps: { holesFilled: { inland: { count: number } } } }
      ).gaps.holesFilled.inland.count = 2;
    });
  });

  it('@m1 rejects a filled hole with a bad province code', () => {
    expectMutationError('holes[0].code 须为 CN-xx', (input) => {
      const sidecar = input.sidecar as {
        gaps: {
          holesFilled: {
            count: number;
            areaM2: number;
            inland: { count: number; areaM2: number; holes: unknown[] };
          };
        };
      };
      sidecar.gaps.holesFilled.inland = {
        count: 1,
        areaM2: 5000,
        holes: [{ centroid: [110, 20], areaKm2: 5, code: 'CN-A' }],
      };
      sidecar.gaps.holesFilled.count = 1;
      sidecar.gaps.holesFilled.areaM2 = 5000;
    });
  });

  it('@m1 rejects a hole list that is not an array in holesFilled.afterRestore', () => {
    expectMutationError('holes 须为数组', (input) => {
      (
        input.sidecar as { gaps: { holesFilled: { afterRestore: { holes: unknown } } } }
      ).gaps.holesFilled.afterRestore.holes = 3;
    });
  });

  it('@m1 rejects a cross-province filled hole without split pieces', () => {
    expectMutationError('pieces 须为非空数组', (input) => {
      const sidecar = input.sidecar as {
        gaps: {
          holesFilled: {
            count: number;
            areaM2: number;
            inland: { count: number; areaM2: number; holes: unknown[] };
          };
        };
      };
      sidecar.gaps.holesFilled.inland = {
        count: 1,
        areaM2: 5000,
        holes: [
          {
            centroid: [110, 20],
            areaKm2: 5,
            code: 'CN-FJ',
            touchingCodes: ['CN-FJ', 'CN-ZJ'],
          },
        ],
      };
      sidecar.gaps.holesFilled.count = 1;
      sidecar.gaps.holesFilled.areaM2 = 5000;
    });
  });

  it('@m1 rejects a filled hole whose touchingCodes disagree with its code', () => {
    expectMutationError('touchingCodes', (input) => {
      const sidecar = input.sidecar as {
        gaps: {
          holesFilled: {
            count: number;
            areaM2: number;
            inland: { count: number; areaM2: number; holes: unknown[] };
          };
        };
      };
      sidecar.gaps.holesFilled.inland = {
        count: 1,
        areaM2: 5000,
        holes: [
          {
            centroid: [110, 20],
            areaKm2: 5,
            code: 'CN-FJ',
            touchingCodes: ['CN-ZJ'],
          },
        ],
      };
      sidecar.gaps.holesFilled.count = 1;
      sidecar.gaps.holesFilled.areaM2 = 5000;
    });
  });

  it('@m1 rejects a filled hole missing touchingCodes', () => {
    expectMutationError('touchingCodes', (input) => {
      const sidecar = input.sidecar as {
        gaps: {
          holesFilled: {
            count: number;
            areaM2: number;
            inland: { count: number; areaM2: number; holes: unknown[] };
          };
        };
      };
      sidecar.gaps.holesFilled.inland = {
        count: 1,
        areaM2: 5000,
        holes: [{ centroid: [110, 20], areaKm2: 5, code: 'CN-FJ' }],
      };
      sidecar.gaps.holesFilled.count = 1;
      sidecar.gaps.holesFilled.areaM2 = 5000;
    });
  });

  it('@m1 rejects a gap island centroid that is not a [lon, lat] pair', () => {
    expectMutationError('gaps.islands[0].centroid 须为 [lon, lat]', (input) => {
      (input.sidecar as { gaps: { islands: unknown[] } }).gaps.islands = [
        { centroid: [110], areaKm2: 1, province: 'CN-GD', method: 'ne-admin1' },
      ];
    });
  });

  it('@m1 rejects a sidecar with gaps.dropped deleted', () => {
    expectMutationError('gaps.dropped 须为对象', (input) => {
      delete (input.sidecar as { gaps: { dropped?: unknown } }).gaps.dropped;
    });
  });

  it('@m1 rejects a sidecar with gaps.dropped nulled', () => {
    expectMutationError('gaps.dropped 须为对象', (input) => {
      (input.sidecar as { gaps: { dropped: unknown } }).gaps.dropped = null;
    });
  });

  it('@m1 rejects a sidecar with gaps.holesFilled deleted', () => {
    expectMutationError('gaps.holesFilled 须为对象', (input) => {
      delete (input.sidecar as { gaps: { holesFilled?: unknown } }).gaps.holesFilled;
    });
  });

  it('@m1 rejects a sidecar with gaps.toNeighbours deleted', () => {
    expectMutationError('gaps.toNeighbours 须为对象', (input) => {
      delete (input.sidecar as { gaps: { toNeighbours?: unknown } }).gaps.toNeighbours;
    });
  });

  it('@m1 rejects a sidecar with gaps.coastalSplit deleted', () => {
    expectMutationError('gaps.coastalSplit 须为对象', (input) => {
      delete (input.sidecar as { gaps: { coastalSplit?: unknown } }).gaps.coastalSplit;
    });
  });

  it('@m1 rejects a sidecar with gaps.restored deleted', () => {
    expectMutationError('gaps.restored 须为对象', (input) => {
      delete (input.sidecar as { gaps: { restored?: unknown } }).gaps.restored;
    });
  });

  it('@m1 rejects a sidecar with gaps.restored.byProvince deleted', () => {
    expectMutationError('gaps.restored.byProvince 须为对象', (input) => {
      const sidecar = input.sidecar as { gaps: { restored: { byProvince?: unknown } } };
      delete sidecar.gaps.restored.byProvince;
    });
  });

  it('@m1 rejects a sidecar gaps number that is negative', () => {
    expectMutationError('须为有限非负数', (input) => {
      (input.sidecar as { gaps: { parts: number } }).gaps.parts = -1;
    });
  });

  it('@m1 rejects a country point covered by two provinces at once', () => {
    expectMutationError('属于多个省份', (input) => {
      for (const code of ['CN-AH', 'CN-JX']) {
        const feature = input.layers.province.features.find(
          (candidate) => candidate.properties?.code === code,
        );
        (feature!.geometry as Polygon).coordinates = [ringOf(countryRing())];
      }
    });
  });

  it('@m1 rejects a representative point lying outside the country polygon', () => {
    expectMutationError('不在国家多边形内', (input) => {
      (input.layers.country.features[0].geometry as Polygon).coordinates = [
        ringOf([
          [70, 40],
          [140, 40],
          [140, 55],
          [70, 55],
        ]),
      ];
    });
  });

  it('@m1 rejects a baseline island whose pointOnFeature leaves its province', () => {
    expectMutationError('岛面 pointOnFeature', (input) => {
      (scsFeature(input, 'diaoyu-dao').geometry as Polygon).coordinates = [
        ringOf([
          [70, 12],
          [71, 12],
          [71, 13],
          [70, 13],
        ]),
      ];
    });
  });

  it('@m1 rejects a dongsha-qundao islands.yaml province that is not CN-GD', () => {
    expectMutationError('dongsha-qundao province 须为 CN-GD', (input) => {
      input.islands.find((entry) => entry.id === 'dongsha-qundao')!.province = 'CN-FJ';
    });
  });

  it('@m1 rejects a dongsha Point drifting from the islands.yaml point', () => {
    expectMutationError('Point 坐标', (input) => {
      scsFeature(input, 'dongsha-qundao').geometry = { type: 'Point', coordinates: [0, 0] };
    });
  });

  /** 自相触环：外环在一个顶点自触，内藏一格水域（makeValid 后成为内环）。 */
  function selfTouchingRing(): [number, number][] {
    return [
      [0, 0],
      [4, 0],
      [4, 4],
      [0, 4],
      [0, 0],
      [1, 1],
      [1, 2],
      [2, 2],
      [2, 1],
      [1, 1],
      [0, 0],
    ];
  }

  function setSplitHole(input: BasemapInput, hole: Record<string, unknown>): void {
    const sidecar = input.sidecar as {
      gaps: {
        holesFilled: {
          count: number;
          areaM2: number;
          inland: { count: number; areaM2: number; holes: unknown[] };
        };
      };
    };
    sidecar.gaps.holesFilled.inland = {
      count: 1,
      areaM2: 5000,
      holes: [hole],
    };
    sidecar.gaps.holesFilled.count = 1;
    sidecar.gaps.holesFilled.areaM2 = 5000;
  }

  it('@m1 rejects a province feature carrying a self-touching ring', () => {
    expectMutationError('无效面：Self-intersection', (input) => {
      const feature = input.layers.province.features.find(
        (candidate) => candidate.properties?.code === 'CN-AH',
      );
      (feature!.geometry as Polygon).coordinates = [selfTouchingRing()];
    });
  });

  it('@m1 rejects the country feature carrying a self-touching ring', () => {
    expectMutationError('无效面：Self-intersection', (input) => {
      (input.layers.country.features[0].geometry as Polygon).coordinates = [selfTouchingRing()];
    });
  });

  it('@m1 rejects a country whose self-touching ring hides an inner hole', () => {
    expectMutationError('make_valid 后内陆洞', (input) => {
      (input.layers.country.features[0].geometry as Polygon).coordinates = [selfTouchingRing()];
    });
  });

  it('@m1 rejects split pieces that do not sum to the hole area', () => {
    expectMutationError('pieces 面积之和', (input) => {
      setSplitHole(input, {
        centroid: [110, 20],
        areaKm2: 5,
        code: 'CN-FJ',
        touchingCodes: ['CN-FJ', 'CN-ZJ'],
        pieces: [
          { code: 'CN-FJ', areaKm2: 3 },
          { code: 'CN-ZJ', areaKm2: 1 },
        ],
      });
    });
  });

  it('@m1 rejects a single-code hole that still carries pieces', () => {
    expectMutationError('pieces 须缺席', (input) => {
      setSplitHole(input, {
        centroid: [110, 20],
        areaKm2: 5,
        code: 'CN-FJ',
        touchingCodes: ['CN-FJ'],
        pieces: [{ code: 'CN-FJ', areaKm2: 5 }],
      });
    });
  });

  it('@m1 rejects a sidecar without the validity section', () => {
    expectMutationError('sidecar validity 须为对象', (input) => {
      delete (input.sidecar as { validity?: unknown }).validity;
    });
  });

  it('@m1 rejects a sidecar validity.countryHolesAfter that is not 0', () => {
    expectMutationError('validity.countryHolesAfter 须为 0', (input) => {
      (input.sidecar as { validity: { countryHolesAfter: number } }).validity.countryHolesAfter = 1;
    });
  });
});

describe('BM-7 地名', () => {
  // 三种 buildKind（dev/preview/release）均须报 error：expectBm7Error。
  const zangnanEntry = (input: BasemapInput, id: string) =>
    input.borderNames.zangnan.find((entry) => entry.id === id)!;
  const westEntry = (input: BasemapInput, id: string) =>
    input.borderNames.westSector.find((entry) => entry.id === id)!;

  it('@m1 rejects a zangnan point moved outside the country face', () => {
    expectBm7Error('不在中国面内', (input) => {
      zangnanEntry(input, 'mca-f1-1').lon = 69;
    });
  });

  it('@m1 rejects a zangnan point closer than 1 km to the border', () => {
    expectBm7Error('须在内侧且', (input) => {
      zangnanEntry(input, 'mca-f1-1').lon = 70.004;
    });
  });

  it('@m1 rejects a zangnan point outside the CN-XZ province face', () => {
    expectBm7Error('不在省面 CN-XZ 内', (input) => {
      zangnanEntry(input, 'mca-f1-1').lon = 79.5;
    });
  });

  it('@m1 rejects a country cut along a McMahon-like line inside the zangnan frame', () => {
    expectBm7Error('藏南框内中国面面积', (input) => {
      (input.layers.country.features[0].geometry as Polygon).coordinates = [
        ringOf([
          [70, 10],
          [72, 10],
          [72, 42],
          [76, 42],
          [76, 10],
          [140, 10],
          [140, 55],
          [70, 55],
        ]),
      ];
    });
  });

  it('@m1 rejects a zangnanFrame tolerance outside (0, 50]', () => {
    expectBm7Error('toleranceKm2 须在 (0, 50] 内', (input) => {
      input.borderNames.zangnanFrame.toleranceKm2 = 1000;
    });
  });

  it('@m1 rejects a zangnan point whose lon drifts 0.01 from the published DMS', () => {
    expectBm7Error('经纬度与度分秒不符', (input) => {
      const entry = zangnanEntry(input, 'mca-f1-1');
      entry.lon = (entry.lon as number) + 0.01;
    });
  });

  it('@m1 rejects a source whose entry count no longer matches its公告 count', () => {
    expectBm7Error('条目数 29 与公告 30 条不符', (input) => {
      input.borderNames.zangnan = input.borderNames.zangnan.filter(
        (entry) => entry.id !== 'mca-f4-1',
      );
    });
  });

  it('@m1 rejects a source whose entry seqs leave a gap', () => {
    expectBm7Error('序号不连续', (input) => {
      zangnanEntry(input, 'mca-f4-1').seq = 2;
    });
  });

  it('@m1 rejects a missing batch-3 source', () => {
    expectBm7Error('缺少民政部第3批来源', (input) => {
      input.borderNames.sources = input.borderNames.sources.filter((source) => source.batch !== 3);
    });
  });

  it('@m1 rejects a missing batch-5 source', () => {
    expectBm7Error('缺少民政部第5批来源', (input) => {
      input.borderNames.sources = input.borderNames.sources.filter((source) => source.batch !== 5);
      input.borderNames.zangnan = input.borderNames.zangnan.filter(
        (entry) => entry.source !== 'mca-f5',
      );
    });
  });

  it('@m1 rejects a batch-6 source whose count differs from the verified 23', () => {
    expectBm7Error('第6批公告条数 22 与已核 23 条不符', (input) => {
      const source = input.borderNames.sources.find((candidate) => candidate.batch === 6)!;
      source.count = 22;
      const last = Math.max(
        ...input.borderNames.zangnan
          .filter((entry) => entry.source === source.id)
          .map((entry) => entry.seq),
      );
      input.borderNames.zangnan = input.borderNames.zangnan.filter(
        (entry) => !(entry.source === source.id && entry.seq === last),
      );
    });
  });

  it('@m1 rejects a batch-5 count/entries mismatch', () => {
    expectBm7Error('条目数 26 与公告 27 条不符', (input) => {
      input.borderNames.zangnan = input.borderNames.zangnan.filter(
        (entry) => entry.id !== 'mca-f5-27',
      );
    });
  });

  it('@m1 rejects an unlisted batch-7 source', () => {
    expectBm7Error('第7批不在已核批次清单内', (input) => {
      const extra = structuredClone(
        input.borderNames.sources.find((source) => source.batch === 6),
      )!;
      extra.id = 'mca-f7';
      extra.batch = 7;
      input.borderNames.sources.push(extra);
    });
  });

  it('@m1 rejects a batch-6 entry seq gap', () => {
    expectBm7Error('mca-f6 序号不连续', (input) => {
      zangnanEntry(input, 'mca-f6-23').seq = 24;
    });
  });

  it('@m1 rejects a source url that is not an official https link', () => {
    expectBm7Error('url 须为外交部或民政部官网', (input) => {
      input.borderNames.sources[0].url = 'http://www.fmprc.gov.cn/x/b1.pdf';
    });
    expectBm7Error('url 须为外交部或民政部官网', (input) => {
      input.borderNames.sources[1].url = 'https://en.wikipedia.org/wiki/Foo.pdf';
    });
  });

  it('@m1 rejects a source with a malformed sha256', () => {
    expectBm7Error('sha256 格式错误', (input) => {
      input.borderNames.sources[0].sha256 = 'deadbeef';
    });
  });

  it('@m1 rejects a well-formed sha256 that differs from the verified original', () => {
    expectBm7Error('第5批 sha256 与已核原件不符', (input) => {
      const source = input.borderNames.sources.find((candidate) => candidate.batch === 5)!;
      source.sha256 = source.sha256.slice(0, -1) + (source.sha256.endsWith('0') ? '1' : '0');
    });
  });

  it('@m1 rejects a zangnan entry sourced outside the MCA announcements', () => {
    expectBm7Error('来源不是民政部公告', (input) => {
      zangnanEntry(input, 'mca-f4-1').source = 'wikidata';
    });
  });

  it('@m1 rejects a no-coordinate entry that was given coordinates', () => {
    expectBm7Error('无公布坐标却给了经纬度', (input) => {
      zangnanEntry(input, 'mca-f1-2').lon = 74.5;
    });
  });

  it('@m1 rejects a westSector point moved beyond the georeferencing cap', () => {
    expectBm7Error('超过配准误差上限', (input) => {
      westEntry(input, 'galwan-w').point = [129.58, 25];
    });
  });

  it('@m1 rejects a westSector point left outside the country face', () => {
    expectBm7Error('不在中国面内', (input) => {
      westEntry(input, 'galwan-w').point = [69.9, 25];
    });
  });

  it('@m1 rejects a moved westSector point without a reason', () => {
    expectBm7Error('移动点须写明原因', (input) => {
      westEntry(input, 'galwan-w').reason = '  ';
    });
  });

  it('@m1 rejects an unmoved westSector point whose position drifted', () => {
    expectBm7Error('moved=false 但点位与原点不同', (input) => {
      westEntry(input, 'chumar-w').point = [74.2, 44.05];
    });
  });

  it('@m1 rejects a removed chumar display point', () => {
    expectBm7Error('缺少 chumar 显示点', (input) => {
      input.borderNames.westSector = input.borderNames.westSector.filter(
        (entry) => entry.section !== 'chumar',
      );
    });
  });

  it('@m1 rejects a zangnan point covered by a neighbour face', () => {
    expectBm7Error('落在邻国面内', (input) => {
      input.layers.neighbor.features.push(
        polygonFeature({ adm0_a3: 'IND', name_zh: '印度' }, [
          [74.4, 44.9],
          [74.6, 44.9],
          [74.6, 45.15],
          [74.4, 45.15],
        ]) as Feature,
      );
    });
  });
});

describe('basemap gaps-restored gate', () => {
  const gapsFile = 'data-build/basemap/gaps-restored.geojson';

  function writeGapsRestored(root: string, features: Feature[]): void {
    const filePath = join(root, gapsFile);
    mkdirSync(dirname(filePath), { recursive: true });
    writeFileSync(filePath, `${JSON.stringify({ type: 'FeatureCollection', features })}\n`);
  }

  function piece(ring: [number, number][]): Feature {
    return polygonFeature(
      { area_km2: 1, area_m2: 1e6, province: 'CN-FJ', method: 'adm2-touch', kind: 'touching' },
      ring,
    );
  }

  const bowTie: [number, number][] = [
    [0, 0],
    [4, 0],
    [0, 4],
    [4, 4],
  ];
  const square: [number, number][] = [
    [10, 10],
    [11, 10],
    [11, 11],
    [10, 11],
  ];

  it('@m1 reports an error for a self-intersecting (bow-tie) feature', () => {
    const root = makeRoot();
    writeGapsRestored(root, [piece(bowTie)]);
    const issues = checkGapsRestored(root);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({
      level: 'error',
      file: gapsFile,
      path: '$.features[0]',
    });
    expect(issues[0].message).toContain('gaps-restored.geojson 第 1 个要素无效：');
    expect(issues[0].message).toContain('Self-intersection');
  });

  it('@m1 reports nothing when every gaps-restored feature is valid', () => {
    const root = makeRoot();
    writeGapsRestored(root, [piece(square), piece(square)]);
    expect(checkGapsRestored(root)).toEqual([]);
  });

  it('@m1 reports an error for a feature with null geometry', () => {
    const root = makeRoot();
    writeGapsRestored(root, [{ type: 'Feature', properties: {}, geometry: null }]);
    const issues = checkGapsRestored(root);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({
      level: 'error',
      file: gapsFile,
      path: '$.features[0]',
      message: 'gaps-restored.geojson 第 1 个要素几何类型必须是 Polygon/MultiPolygon（实际 null）',
    });
  });

  it('@m1 reports an error for a Point feature', () => {
    const root = makeRoot();
    writeGapsRestored(root, [
      {
        type: 'Feature',
        properties: {},
        geometry: { type: 'Point', coordinates: [110, 30] },
      },
    ]);
    const issues = checkGapsRestored(root);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({
      level: 'error',
      file: gapsFile,
      path: '$.features[0]',
      message: 'gaps-restored.geojson 第 1 个要素几何类型必须是 Polygon/MultiPolygon（实际 Point）',
    });
  });

  it('@m1 reports nothing for an empty FeatureCollection', () => {
    const root = makeRoot();
    writeGapsRestored(root, []);
    expect(checkGapsRestored(root)).toEqual([]);
  });

  it('@m1 reports nothing when gaps-restored.geojson is absent', () => {
    expect(checkGapsRestored(makeRoot())).toEqual([]);
  });

  it('@m1 lists at most 20 invalid features and then a summary line', () => {
    const root = makeRoot();
    writeGapsRestored(
      root,
      Array.from({ length: 21 }, () => piece(bowTie)),
    );
    const issues = checkGapsRestored(root);
    expect(issues).toHaveLength(21);
    expect(issues[0].message).toContain('第 1 个要素无效：');
    expect(issues[19].message).toContain('第 20 个要素无效：');
    expect(issues[20].message).toBe('gaps-restored.geojson 无效要素共 21 个，仅列出前 20 个');
  });

  it('@m1 gate fails with the gaps-restored error on an otherwise source-less root', () => {
    const root = makeRoot();
    writeGapsRestored(root, [piece(bowTie)]);
    const result = runBasemapGate(root);
    const output = `${result.stdout}${result.stderr}`;
    expect(result.status, output).toBe(1);
    expect(output).toContain('ERROR data-build/basemap/gaps-restored.geojson:$.features[0]');
    expect(output).toContain('gaps-restored.geojson 第 1 个要素无效：');
  });
});
