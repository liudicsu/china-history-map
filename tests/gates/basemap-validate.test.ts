/**
 * NEGATIVE gate tests on purely synthetic fixtures (SPEC-B): no real data,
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
  type BasemapLayer,
  type IslandEntry,
} from '../../scripts/lib/basemap';
import {
  type BaselineGroup,
  type BaselineDeclaration,
  type BaselinesFile,
} from '../../scripts/lib/baselines';
import { BASEMAP_SOURCE_IDS, mapAttribution } from '../../src/lib/attribution';
import { checkBasemap, loadBasemapInput, type BasemapInput } from '../../scripts/validate/basemap';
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
  const dummies = Array.from(
    { length: 30 },
    (_, i) =>
      `CN-${String.fromCharCode(65 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`,
  );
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
    ...dummies.map((code, index) =>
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
      geometry: 'baseline-polygon',
      verified: true,
      baselines: { declaration: 'prc-2012-diaoyu-baselines', group: 'diaoyu' },
    },
    {
      id: 'chiwei-yu',
      name: '赤尾屿',
      geometry: 'baseline-polygon',
      verified: true,
      baselines: { declaration: 'prc-2012-diaoyu-baselines', group: 'chiwei' },
    },
    {
      id: 'huangyan-dao',
      name: '黄岩岛',
      geometry: 'baseline-polygon',
      verified: true,
      baselines: { declaration: 'prc-2024-huangyan-baselines', group: 'huangyan' },
    },
    {
      id: 'xisha-qundao',
      name: '西沙群岛',
      geometry: 'baseline-polygon',
      verified: true,
      baselines: { declaration: 'prc-1996-baselines', group: 'xisha' },
    },
    {
      id: 'yongxing-dao',
      name: '永兴岛',
      geometry: 'none',
      feature: 'yongxing-dao',
      verified: false,
      verifyNote: '未核实：测试用',
    },
    {
      id: 'zengmu-ansha',
      name: '曾母暗沙',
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
  const polygons = ISLAND_GROUPS.map((island) => {
    const points = groupPoints(island);
    return polygonFeature(
      {
        id: island.id,
        name_zh: island.id,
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
    properties: { id, name_zh: id, verified: false, verifyNote: '未核实：测试用' },
  }));
  return [...polygons, ...existenceOnly] as Feature[];
}

function sidecarFixture(): Record<string, unknown> {
  return {
    file: 'core/basemap.pmtiles',
    sources: BASEMAP_SOURCE_IDS.map((id) => ({ id })),
    builtAt: '2026-10-23T00:00:00Z',
    script: 'scripts/build/basemap.ts',
    attribution: mapAttribution(BASEMAP_SOURCE_IDS),
    adm2Variant: 'full',
    adm2VariantReason: '测试用理由',
    layers: [...BASEMAP_LAYERS],
    dash10: { method: 'hand-drawn', reviewed: false },
  };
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
        [60, 10],
        [70, 10],
        [70, 55],
        [60, 55],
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
    coast: collection([]),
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

function mutationErrors(mutate: (input: BasemapInput) => void): Issue[] {
  const input = structuredClone(makeValidInput());
  mutate(input);
  return checkBasemap(input).filter((issue) => issue.level === 'error');
}

function expectMutationError(substring: string, mutate: (input: BasemapInput) => void): void {
  const issues = mutationErrors(mutate);
  expect(
    issues.some((issue) => issue.message.includes(substring)),
    `${substring}\n${issues.map((issue) => issue.message).join('\n')}`,
  ).toBe(true);
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('basemap gate fixtures', () => {
  it('@m1 the valid synthetic fixture yields no errors', () => {
    expect(checkBasemap(makeValidInput())).toEqual([]);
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

  it('@m1 rejects verified: true on a none entry without source', () => {
    expectMutationError('只有附出处的坐标', (input) => {
      const entry = input.islands.find((item) => item.id === 'yongxing-dao');
      expect(entry).toBeDefined();
      entry!.verified = true;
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
});
