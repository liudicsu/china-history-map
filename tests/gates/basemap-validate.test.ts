/**
 * NEGATIVE gate tests on purely synthetic fixtures: no real data,
 * each mutation of a valid fixture must produce an error naming the failure.
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { afterEach, describe, expect, it } from 'vitest';
import {
  BASEMAP_LAYERS,
  ISLANDS_FILE,
  PRC_BASELINES_NOTE,
  FUJIAN_XZQH_NOTE,
  type BasemapLayer,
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
  loadBasemapInput,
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
    [140, 10],
    [140, 55],
    [70, 55],
  ];
}

function countryFeature(): Feature {
  return polygonFeature({ id: 'country:china', name_zh: '中国' }, countryRing());
}

function provinceFeatures(): Feature[] {
  // 34 个省码中除 CN-TW、CN-FJ、CN-HK、CN-MO 外的其余 30 个。
  const others = [
    'CN-AH',
    'CN-BJ',
    'CN-CQ',
    'CN-GD',
    'CN-GS',
    'CN-GX',
    'CN-GZ',
    'CN-HA',
    'CN-HB',
    'CN-HE',
    'CN-HI',
    'CN-HL',
    'CN-HN',
    'CN-JL',
    'CN-JS',
    'CN-JX',
    'CN-LN',
    'CN-NM',
    'CN-NX',
    'CN-QH',
    'CN-SC',
    'CN-SD',
    'CN-SH',
    'CN-SN',
    'CN-SX',
    'CN-TJ',
    'CN-XJ',
    'CN-XZ',
    'CN-YN',
    'CN-ZJ',
  ];
  const taiwan = polygonFeature({ code: 'CN-TW', name_zh: '台湾省' }, [
    [119.5, 21],
    [122.5, 21],
    [122.5, 26],
    [119.5, 26],
  ]);
  const fujian = polygonFeature({ code: 'CN-FJ', name_zh: '福建省' }, [
    [116, 23],
    [120, 23],
    [120, 29],
    [116, 29],
  ]);
  const hongkong = polygonFeature({ code: 'CN-HK', name_zh: '香港特别行政区' }, [
    [113.8, 22.1],
    [114.5, 22.1],
    [114.5, 22.6],
    [113.8, 22.6],
  ]);
  const macau = polygonFeature({ code: 'CN-MO', name_zh: '澳门特别行政区' }, [
    [113.5, 22.1],
    [113.6, 22.1],
    [113.6, 22.2],
    [113.5, 22.2],
  ]);
  return [
    taiwan,
    fujian,
    hongkong,
    macau,
    ...others.map((code, index) =>
      polygonFeature({ code, name_zh: `省${index}` }, [
        [72 + index * 0.5, 11],
        [72.4 + index * 0.5, 11],
        [72.4 + index * 0.5, 11.4],
        [72 + index * 0.5, 11.4],
      ]),
    ),
  ];
}

function neighborFeature(ring: [number, number][]): Feature {
  return polygonFeature({ adm0_a3: 'MNG', name_zh: '蒙古' }, ring);
}

function dashFeatures(): Feature[] {
  const ne = Array.from({ length: 9 }, (_, index) =>
    lineFeature(
      {
        id: `dash:ne-${index + 1}`,
        seq: index + 1,
        source: 'naturalearth',
        method: 'naturalearth',
        reviewed: null,
      },
      [
        [110 + index * 2, 8],
        [111 + index * 2, 9],
      ],
    ),
  );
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
  return [...ne, tenth];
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
    },
    {
      id: 'chiwei-yu',
      name: '赤尾屿',
      province: 'CN-TW',
      geometry: 'baseline-polygon',
      verified: true,
      baselines: { declaration: 'prc-2012-diaoyu-baselines', group: 'chiwei' },
    },
    {
      id: 'huangyan-dao',
      name: '黄岩岛',
      province: 'CN-HI',
      geometry: 'baseline-polygon',
      verified: true,
      baselines: { declaration: 'prc-2024-huangyan-baselines', group: 'huangyan' },
    },
    {
      id: 'xisha-qundao',
      name: '西沙群岛',
      province: 'CN-HI',
      geometry: 'baseline-polygon',
      verified: true,
      baselines: { declaration: 'prc-1996-baselines', group: 'xisha' },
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
  ];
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
    'chiwei-yu': 'CN-TW',
    'huangyan-dao': 'CN-HI',
    'xisha-qundao': 'CN-HI',
    'yongxing-dao': 'CN-HI',
    'zengmu-ansha': 'CN-HI',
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
  return [...polygons, ...existenceOnly] as Feature[];
}

function sidecarFixture(): Record<string, unknown> {
  return {
    file: 'core/basemap.pmtiles',
    sources: [
      ...BASEMAP_SOURCE_IDS.map((id) => ({ id })),
      { id: 'prc-baselines', note: PRC_BASELINES_NOTE },
      { id: 'fujian-mzt-xzqh-2025', note: FUJIAN_XZQH_NOTE },
    ],
    builtAt: '2026-10-23T00:00:00Z',
    script: 'scripts/build/basemap.ts',
    attribution: mapAttribution(BASEMAP_SOURCE_IDS),
    adm2Variant: 'full',
    adm2VariantReason: '测试用理由',
    layers: [...BASEMAP_LAYERS],
    dash10: { method: 'hand-drawn', reviewed: false },
    gaps: {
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
        [70, 10],
        [60, 10],
      ]),
    ]),
    border: collection([
      lineFeature({ kind: 'land-border', adm0_a3: 'MNG', lineTypeVerified: false }, [
        [70, 10],
        [140, 10],
      ]),
    ]),
    dash: collection(dashFeatures()),
    scs_islands: collection(scsIslandFeatures()),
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
    dash10: {
      type: 'Feature',
      geometry: null,
      properties: { id: 'dash:10', method: 'hand-drawn', reviewed: false },
    },
    pmtilesLayerNames: [...BASEMAP_LAYERS],
  };
}

/**
 * checkBasemap 是纯函数：一次 mutation 同时在默认（dev）与 preview 两种
 * buildKind 下各用一份克隆断言，保证 preview 只放宽 dash10 门、不放宽其他门。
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

  it('@m1 a reviewed dash10 passes even a release build', () => {
    const input = structuredClone(makeValidInput());
    input.dash10.properties.reviewed = true;
    const tenth = input.layers.dash.features.find(
      (feature) => feature.properties?.id === 'dash:10',
    );
    (tenth!.properties as { reviewed?: unknown }).reviewed = true;
    (input.sidecar as { dash10: { reviewed: boolean } }).dash10.reviewed = true;
    expect(checkBasemap(input, { buildKind: 'release' })).toEqual([]);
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
      input.layers.border.features[0] = lineFeature(
        { kind: 'land-border', adm0_a3: 'MNG', lineTypeVerified: false },
        [
          [70, 10],
          [80, 12],
        ],
      ) as Feature;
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
      input.layers.border.features[0] = lineFeature(
        { kind: 'land-border', adm0_a3: 'MNG', lineTypeVerified: false },
        [
          [70, 10],
          [140, 55],
        ],
      ) as Feature;
    });
  });

  it('@m1 rejects a border vertex absent from the same-adm0_a3 neighbour', () => {
    expectMutationError('不在 adm0_a3 MNG 的邻国要素顶点中', (input) => {
      input.layers.border.features[0] = lineFeature(
        { kind: 'land-border', adm0_a3: 'MNG', lineTypeVerified: false },
        [
          [70, 10],
          [70, 55],
        ],
      ) as Feature;
    });
  });

  it('@m1 rejects an NE dash segment without method naturalearth', () => {
    expectMutationError('method 须为 naturalearth', (input) => {
      const feature = input.layers.dash.features.find(
        (candidate) => candidate.properties?.id === 'dash:ne-1',
      );
      delete (feature!.properties as { method?: unknown }).method;
    });
  });

  it('@m1 rejects an NE dash segment with a reviewed flag', () => {
    expectMutationError('reviewed 须为 null', (input) => {
      const feature = input.layers.dash.features.find(
        (candidate) => candidate.properties?.id === 'dash:ne-1',
      );
      (feature!.properties as { reviewed?: unknown }).reviewed = false;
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
});
