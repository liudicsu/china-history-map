/**
 * @m1 acceptance over the REAL built outputs (CI runs data:fetch && data:build
 * first): the full basemap gate must pass, and TASKS 1.4's explicit
 * assertions are mirrored here so a reader sees them.
 */
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import {
  area,
  booleanPointInPolygon,
  featureCollection,
  intersect,
  pointOnFeature,
} from '@turf/turf';
import type { Feature as GeoJsonFeature, Geometry, Polygon } from 'geojson';
import { describe, expect, it } from 'vitest';
import { runBasemapBuild } from '../../scripts/build/basemap';
import { loadBaselines, missingBasePoints } from '../../scripts/lib/baselines';
import {
  checkBasemap,
  LAND_POINTS,
  loadBasemapInput,
  type BasemapInput,
} from '../../scripts/validate/basemap';
import {
  DASH10_FILE,
  DASH9_FILE,
  GAP_EPSILON_M2,
  ISLAND_ASSERT_POINTS,
  PRC_BASELINES_NOTE,
  FUJIAN_XZQH_NOTE,
  loadBorderNames,
  loadDash9,
} from '../../scripts/lib/basemap';
import { ROOT_DIR } from '../../scripts/lib/io';
import {
  checkIslandAuthority,
  checkIslandProvinceLocks,
  loadIslandSources,
} from '../../scripts/lib/island-sources';
import { checkNumbers } from '../../scripts/validate/numbers';
import { basemapStyle } from '../../src/map/style';

type Feature = GeoJsonFeature<Geometry | null>;

interface SidecarSource {
  id: string;
  note?: string;
}

const COUNTS = {
  'diaoyu-dao': 12,
  'chiwei-yu': 5,
  'huangyan-dao': 15,
  'xisha-qundao': 28,
} as const;

const GEOBOUNDARIES_LINE =
  'geoBoundaries（Runfola et al. 2020）；原始数据：国家测绘地理信息局 1:400 万基础地理数据';

async function loadBuilt(): Promise<BasemapInput> {
  const { input, issues } = await loadBasemapInput();
  expect(issues, issues.map((issue) => `${issue.file}: ${issue.message}`).join('\n')).toEqual([]);
  return input as BasemapInput;
}

function prop(feature: Feature, key: string): unknown {
  return (feature.properties as Record<string, unknown> | undefined)?.[key];
}

describe('@m1 built basemap', () => {
  it('@m1 passes the full basemap gate on the real build', async () => {
    const input = await loadBuilt();
    const issues = checkBasemap(input);
    expect(
      issues,
      issues.map((issue) => `${issue.file}:${issue.path} ${issue.message}`).join('\n'),
    ).toEqual([]);
  });

  it('@m1 declares the gap method so the sidecar passes the numbers gate', async () => {
    const input = await loadBuilt();
    const issues = checkNumbers(input.sidecar, 'public/data/core/basemap.sources.json');
    expect(
      issues,
      issues.map((issue) => `${issue.file}:${issue.path} ${issue.message}`).join('\n'),
    ).toEqual([]);
  });

  it('@m1 places every LAND_POINTS point inside the country (DATA §1.3)', async () => {
    const input = await loadBuilt();
    for (const point of LAND_POINTS) {
      const inside = input.layers.country.features.some((feature) =>
        booleanPointInPolygon(point.lonLat, feature as unknown as GeoJsonFeature<Polygon>),
      );
      expect(inside, `${point.name} [${point.lonLat.join(', ')}] 应在中国面内`).toBe(true);
    }
  });

  it('@m1 contains all base points of every baseline island polygon (50 m) with counts 12/5/15/28', async () => {
    const input = await loadBuilt();
    const { data: baselines, issues } = loadBaselines();
    expect(issues).toEqual([]);
    for (const entry of input.islands) {
      if (entry.geometry !== 'baseline-polygon') continue;
      const feature = input.layers.scs_islands.features.find(
        (candidate) => prop(candidate, 'id') === entry.id,
      );
      expect(feature, `${entry.id} 要素应存在`).toBeDefined();
      const geometry = feature?.geometry;
      expect(geometry?.type, entry.id).toBe('Polygon');
      const ring = (geometry as Polygon).coordinates;
      const group = baselines?.declarations
        .find((declaration) => declaration.id === entry.baselines?.declaration)
        ?.groups.find((item) => item.id === entry.baselines?.group);
      expect(group, entry.id).toBeDefined();
      expect(
        missingBasePoints(ring as [number, number][][], group!),
        `${entry.id} 岛面应含全部基点（50 m）`,
      ).toEqual([]);
      expect(group!.points.length, entry.id).toBe(COUNTS[entry.id as keyof typeof COUNTS]);
    }
  });

  it('@m1 renders 永兴岛、曾母暗沙、台湾岛、澎湖列岛 as verified:false standard-map points (TR-18 ②③)', async () => {
    const input = await loadBuilt();
    for (const id of ['yongxing-dao', 'zengmu-ansha', 'taiwan-dao', 'penghu-liedao']) {
      const entry = input.islands.find((item) => item.id === id);
      expect(entry, id).toBeDefined();
      expect(entry!.geometry, id).toBe('point');
      expect(entry!.pointKind, id).toBe('standard-map');
      expect(entry!.verified, id).toBe(false);
      for (const layer of ['scs_islands', 'island_point'] as const) {
        const feature = input.layers[layer].features.find(
          (candidate) => prop(candidate, 'id') === id,
        );
        const props = (feature?.properties ?? {}) as Record<string, unknown>;
        expect(feature?.geometry?.type, `${layer} ${id}`).toBe('Point');
        expect((feature!.geometry as { coordinates: number[] }).coordinates, id).toEqual(
          entry!.point,
        );
        if (layer === 'scs_islands') {
          expect(props.verified, `${layer} ${id}`).toBe(false);
          expect(String(props.verifyNote ?? ''), id).not.toBe('');
        } else {
          expect(props.kind, `${layer} ${id}`).toBe('standard-map');
        }
      }
    }
  });

  it('@m1 keeps 台湾岛 and 澎湖列岛 inside the built CN-TW face and fails when moved (TR-18 ③)', async () => {
    const input = await loadBuilt();
    const province = input.layers.province.features as Parameters<
      typeof checkIslandProvinceLocks
    >[1];
    expect(checkIslandProvinceLocks(input.islands, province)).toEqual([]);
    const moved = (id: string, coordinates: [number, number]) => {
      const islands = structuredClone(input.islands);
      islands.find((entry) => entry.id === id)!.point = coordinates;
      return checkIslandProvinceLocks(islands, province).map((issue) => issue.message);
    };
    // 厦门本岛、金门（大金门）、台湾海峡中线附近海面、台湾以东海面。
    expect(moved('taiwan-dao', [118.1, 24.48])).toEqual(['代表点须在 CN-TW 面内（实际：CN-FJ）']);
    expect(moved('penghu-liedao', [118.35, 24.45])).toEqual([
      '代表点须在 CN-TW 面内（实际：CN-FJ）',
    ]);
    expect(moved('penghu-liedao', [119.0, 23.6])).toEqual(['代表点须在 CN-TW 面内（实际：无）']);
    expect(moved('taiwan-dao', [122.5, 23.5])).toEqual(['代表点须在 CN-TW 面内（实际：无）']);
  });

  it('@m1 has 9 hand-drawn dash segments plus a reviewed dash:10 LineString', async () => {
    const input = await loadBuilt();
    const dash9 = loadDash9();
    const features = input.layers.dash.features;
    expect(features, 'dash 应有 10 个要素').toHaveLength(10);
    const handDrawn = features.filter((feature) => prop(feature, 'source') === 'dash9');
    expect(handDrawn, '9 段应为 dash9').toHaveLength(9);
    expect(
      features.filter((feature) => prop(feature, 'source') === 'naturalearth'),
      '不得再有 Natural Earth 断续线',
    ).toHaveLength(0);
    expect(
      features.some((feature) => {
        const id = prop(feature, 'id');
        return typeof id === 'string' && id.startsWith('dash:ne-');
      }),
      '不得再有 dash:ne- id',
    ).toBe(false);
    for (let seq = 1; seq <= 9; seq += 1) {
      const feature = features.find((candidate) => prop(candidate, 'id') === `dash:${seq}`);
      expect(feature, `dash:${seq}`).toBeDefined();
      expect(feature?.geometry?.type, `dash:${seq} geometry`).toBe('LineString');
      const expected = dash9.find((item) => item.properties.seq === seq);
      expect(expected, `input.dash9 第 ${seq} 段`).toBeDefined();
      expect(feature?.geometry).toEqual(expected!.geometry);
      expect(prop(feature!, 'source')).toBe('dash9');
      expect(prop(feature!, 'seq')).toBe(seq);
      expect(prop(feature!, 'method')).toBe('hand-drawn');
      expect(prop(feature!, 'reviewed')).toBe(true);
      expect(prop(feature!, 'confidence')).toBe(expected!.properties.confidence);
    }
    const first = features.find((candidate) => prop(candidate, 'id') === 'dash:1');
    const second = features.find((candidate) => prop(candidate, 'id') === 'dash:2');
    expect(prop(first!, 'confidence')).toBe('low');
    expect(prop(second!, 'confidence')).toBe('medium');
    const tenth = features.find((feature) => prop(feature, 'id') === 'dash:10');
    expect(tenth?.geometry?.type, 'dash:10 geometry').toBe('LineString');
    expect(tenth?.geometry).toEqual(input.dash10.geometry);
    expect(prop(tenth!, 'method')).toBe('hand-drawn');
    expect(prop(tenth!, 'reviewed')).toBe(true);
    expect(input.dash10.properties.reviewed).toBe(true);
  });

  it('@m1 has no neighbour country for Taiwan (TWN)', async () => {
    const input = await loadBuilt();
    for (const feature of input.layers.neighbor.features) {
      expect(prop(feature, 'adm0_a3'), '台湾是中国的一个省').not.toBe('TWN');
    }
  });

  it('@m1 carries the geoBoundaries attribution line in the sidecar', async () => {
    const input = await loadBuilt();
    const attribution = (input.sidecar as { attribution: unknown }).attribution;
    expect(Array.isArray(attribution), 'attribution 应为字符串数组').toBe(true);
    expect(attribution, GEOBOUNDARIES_LINE).toContain(GEOBOUNDARIES_LINE);
  });

  it('@m1 sidecar prc-baselines source carries PRC_BASELINES_NOTE', async () => {
    const input = await loadBuilt();
    const sources = (input.sidecar as { sources: SidecarSource[] }).sources;
    const prcSource = sources.find((s) => s.id === 'prc-baselines');
    expect(prcSource, 'prc-baselines source 应存在').toBeDefined();
    expect(prcSource!.note).toBe(PRC_BASELINES_NOTE);
  });

  it('@m1 sidecar fujian-mzt-xzqh-2025 source carries FUJIAN_XZQH_NOTE', async () => {
    const input = await loadBuilt();
    const sources = (input.sidecar as { sources: SidecarSource[] }).sources;
    const fujianSource = sources.find((s) => s.id === 'fujian-mzt-xzqh-2025');
    expect(fujianSource, 'fujian-mzt-xzqh-2025 source 应存在').toBeDefined();
    expect(fujianSource!.note).toBe(FUJIAN_XZQH_NOTE);
  });

  it('@m1 release validation of the built basemap has no errors and no warnings', async () => {
    const input = await loadBuilt();
    const issues = checkBasemap(input, { buildKind: 'release' });
    expect(
      issues,
      issues.map((issue) => `${issue.file}:${issue.path} ${issue.message}`).join('\n'),
    ).toEqual([]);
  });

  it('@m1 release validation fails and preview warns when dash10 is unreviewed', async () => {
    const input = await loadBuilt();
    const clone = structuredClone(input);
    clone.dash10.properties.reviewed = false;
    for (const feature of clone.layers.dash.features) {
      if (prop(feature, 'id') === 'dash:10') {
        (feature.properties as Record<string, unknown>).reviewed = false;
      }
    }
    (clone.sidecar as { dash10: { reviewed: boolean } }).dash10.reviewed = false;

    const release = checkBasemap(clone, { buildKind: 'release' });
    expect(
      release.some(
        (issue) => issue.level === 'error' && issue.message.includes('dash10.reviewed=false'),
      ),
      release.map((issue) => `${issue.file}:${issue.path} ${issue.message}`).join('\n'),
    ).toBe(true);

    const preview = checkBasemap(clone, { buildKind: 'preview' });
    const warns = preview.filter((issue) => issue.level === 'warn');
    expect(warns, warns.map((issue) => issue.message).join('\n')).toHaveLength(1);
    expect(warns[0].message).toContain('preview 构建仅警告');
  });

  it('@m1 fails the release build while dash10 is unreviewed', async () => {
    const root = mkdtempSync(join(tmpdir(), 'basemap-accept-'));
    try {
      const review = loadDash9()[0].properties.review!.split('#')[0];
      for (const relative of [DASH9_FILE, review]) {
        mkdirSync(dirname(join(root, relative)), { recursive: true });
        copyFileSync(join(ROOT_DIR, relative), join(root, relative));
      }
      const file = join(root, DASH10_FILE);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(
        file,
        JSON.stringify({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              geometry: null,
              properties: { id: 'dash:10', method: 'hand-drawn', reviewed: false },
            },
          ],
        }),
        'utf8',
      );
      await expect(runBasemapBuild({ root, buildKind: 'release' })).rejects.toThrow(
        'dash10.reviewed=false',
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('@m1 reports the restored gaps with dropped pieces under the 1000 m² epsilon', async () => {
    const input = await loadBuilt();
    const sidecar = input.sidecar as {
      gaps: {
        dropped: { count: number; areaM2: number; maxAreaM2: number };
        restored: { count: number; areaKm2: number; byProvince: Record<string, number> };
        islands: { province: string; method: string }[];
      };
    };
    const codes = input.layers.province.features
      .map((feature) => (feature.properties as Record<string, unknown> | null)?.code)
      .filter((code): code is string => typeof code === 'string');
    expect(codes).toHaveLength(34);
    // 缝隙碎片按片都在容差内：最大一片 < GAP_EPSILON_M2，总量 < 10000 m²。
    expect(sidecar.gaps.dropped.maxAreaM2).toBeLessThan(GAP_EPSILON_M2);
    expect(sidecar.gaps.dropped.areaM2).toBeLessThan(10000);
    // 缝隙恢复勾稽：恢复面积断言与省份码都必须落在省层省码中。
    expect(sidecar.gaps.restored.areaKm2).toBeGreaterThan(15000);
    for (const key of Object.keys(sidecar.gaps.restored.byProvince)) {
      expect(key, 'byProvince key').toMatch(/^CN-[A-Z]{2}$/);
      expect(codes, `byProvince ${key}`).toContain(key);
    }
    for (const island of sidecar.gaps.islands) {
      expect(codes, `gaps.islands ${island.province}`).toContain(island.province);
      expect(['baseline-island', 'ne-admin1', 'nearest-province']).toContain(island.method);
    }
  });

  it('@m1 fills every inland hole so the country polygon has none left', async () => {
    const input = await loadBuilt();
    const geometry = input.layers.country.features[0].geometry;
    const parts =
      geometry?.type === 'Polygon'
        ? geometry.coordinates
        : geometry?.type === 'MultiPolygon'
          ? geometry.coordinates
          : [];
    const holeCount = parts.reduce((sum, part) => sum + Math.max(0, part.length - 1), 0);
    expect(holeCount, '国家多边形不得有内环').toBe(0);
  });

  it('@m1 places every C3 representative point in the country and its province', async () => {
    const input = await loadBuilt();
    for (const assertPoint of ISLAND_ASSERT_POINTS) {
      const lonLat = [assertPoint.lon, assertPoint.lat] as [number, number];
      const inCountry = input.layers.country.features.some((feature) =>
        booleanPointInPolygon(lonLat, feature as GeoJsonFeature<Polygon>),
      );
      expect(inCountry, `${assertPoint.name} 应在国家多边形内`).toBe(true);
      const inProvince = input.layers.province.features.some(
        (feature) =>
          (feature.properties as Record<string, unknown> | null)?.code === assertPoint.province &&
          booleanPointInPolygon(lonLat, feature as GeoJsonFeature<Polygon>),
      );
      expect(inProvince, `${assertPoint.name} 应在省面 ${assertPoint.province} 内`).toBe(true);
    }
  });

  it('@m1 land layer excludes baseline polygons and keeps LAND_POINTS', async () => {
    const input = await loadBuilt();
    const landFeatures = input.layers.land.features.filter(
      (feature): feature is GeoJsonFeature<Polygon> =>
        feature.geometry?.type === 'Polygon' || feature.geometry?.type === 'MultiPolygon',
    );
    expect(landFeatures, 'land 应至少 1 个 (Multi)Polygon 要素').toHaveLength(1);
    const baselines = input.layers.scs_islands.features.filter(
      (feature) => feature.geometry?.type === 'Polygon',
    );
    for (const id of ['xisha-qundao', 'diaoyu-dao', 'huangyan-dao']) {
      const baseline = baselines.find(
        (candidate) => (candidate.properties as Record<string, unknown> | null)?.id === id,
      );
      expect(baseline, `${id} 基线面应存在`).toBeDefined();
      const baselineFeature = baseline as GeoJsonFeature<Polygon>;
      let shared = 0;
      for (const land of landFeatures) {
        const piece = intersect(featureCollection([land, baselineFeature]));
        if (piece) shared += area(piece);
      }
      expect(shared / area(baselineFeature), `${id} 被 land 覆盖比例应 ≤ 5%`).toBeLessThanOrEqual(
        0.05,
      );
    }
    // 西沙基线 pointOnFeature：在 country 内（C3 保留基线岛面的原因），但
    // 不得在 land 内（基线海域不作陆地填色）。
    const xisha = baselines.find(
      (candidate) =>
        (candidate.properties as Record<string, unknown> | null)?.id === 'xisha-qundao',
    ) as GeoJsonFeature<Polygon>;
    const probe = pointOnFeature(xisha).geometry.coordinates as [number, number];
    const inLand = landFeatures.some((land) => booleanPointInPolygon(probe, land));
    expect(inLand, `西沙基线 pointOnFeature [${probe.join(', ')}] 不得在 land 内`).toBe(false);
    const inCountry = input.layers.country.features.some((feature) =>
      booleanPointInPolygon(probe, feature as GeoJsonFeature<Polygon>),
    );
    expect(inCountry, `西沙基线 pointOnFeature [${probe.join(', ')}] 应在 country 内`).toBe(true);
    for (const point of LAND_POINTS) {
      const inside = landFeatures.some((land) => booleanPointInPolygon(point.lonLat, land));
      expect(inside, `${point.name} [${point.lonLat.join(', ')}] 应在 land 内`).toBe(true);
    }
  });

  it('@m1 island_point ids equal the islands.yaml entries carrying a point', async () => {
    const input = await loadBuilt();
    const expected = input.islands
      .filter((entry) => entry.point)
      .map((entry) => entry.id)
      .sort();
    const actual = input.layers.island_point.features
      .map((feature) => prop(feature, 'id'))
      .filter((id): id is string => typeof id === 'string')
      .sort();
    expect(actual).toEqual(expected);
    for (const id of [
      'diaoyu-dao',
      'huangwei-yu',
      'chiwei-yu',
      'huangyan-dao',
      'xisha-qundao',
      'dongsha-qundao',
      'nansha-qundao',
    ]) {
      expect(actual, `island_point 应包含 ${id}`).toContain(id);
    }
  });

  it('@m1 passes the island authority gate against the built country face', async () => {
    const input = await loadBuilt();
    const country = input.layers.country.features.filter(
      (feature) =>
        feature.geometry?.type === 'Polygon' || feature.geometry?.type === 'MultiPolygon',
    ) as GeoJsonFeature<Polygon>[];
    const issues = checkIslandAuthority({
      islands: input.islands,
      baselines: input.baselines,
      sources: loadIslandSources(),
      dash9: input.dash9,
      country,
    });
    expect(
      issues,
      issues.map((issue) => `${issue.file}:${issue.path} ${issue.message}`).join('\n'),
    ).toEqual([]);
  });

  it('@m1 keeps every island_point coordinate equal to its islands.yaml point', async () => {
    const input = await loadBuilt();
    const byId = new Map(
      input.islands.filter((entry) => entry.point).map((entry) => [entry.id, entry]),
    );
    for (const feature of input.layers.island_point.features) {
      const id = prop(feature, 'id');
      expect(typeof id).toBe('string');
      const entry = byId.get(id as string);
      expect(entry, `${id} 应在 islands.yaml 中带 point`).toBeDefined();
      expect(feature.geometry?.type).toBe('Point');
      const coordinates = (feature.geometry as unknown as { coordinates: [number, number] })
        .coordinates;
      expect(coordinates[0]).toBeCloseTo(entry!.point![0], 9);
      expect(coordinates[1]).toBeCloseTo(entry!.point![1], 9);
    }
  });

  it('@m1 places every ne-land representative point on land inside its province', async () => {
    const input = await loadBuilt();
    const landFeatures = input.layers.land.features.filter(
      (feature) =>
        feature.geometry?.type === 'Polygon' || feature.geometry?.type === 'MultiPolygon',
    ) as GeoJsonFeature<Polygon>[];
    for (const entry of input.islands) {
      if (entry.pointKind !== 'ne-land' || !entry.point) continue;
      const lonLat = entry.point;
      expect(
        landFeatures.some((land) => booleanPointInPolygon(lonLat, land)),
        `${entry.id} 代表点应在 land 内`,
      ).toBe(true);
      const province = input.layers.province.features.find(
        (feature) => prop(feature, 'code') === entry.province,
      );
      expect(province, `${entry.id} 省面 ${entry.province} 应存在`).toBeDefined();
      expect(
        booleanPointInPolygon(lonLat, province as GeoJsonFeature<Polygon>),
        `${entry.id} 代表点应在省面 ${entry.province} 内`,
      ).toBe(true);
    }
  });

  it('@m1 puts 普陀山 on land inside CN-ZJ', async () => {
    const input = await loadBuilt();
    const putuo = LAND_POINTS.find((landPoint) => landPoint.name === '普陀山');
    expect(putuo, 'LAND_POINTS 应包含普陀山').toBeDefined();
    const lonLat = putuo!.lonLat;
    const inLand = input.layers.land.features.some(
      (feature) =>
        (feature.geometry?.type === 'Polygon' || feature.geometry?.type === 'MultiPolygon') &&
        booleanPointInPolygon(lonLat, feature as GeoJsonFeature<Polygon>),
    );
    expect(inLand, '普陀山应在 land 内').toBe(true);
    const zhejiang = input.layers.province.features.find(
      (feature) => prop(feature, 'code') === 'CN-ZJ',
    );
    expect(zhejiang, '省面 CN-ZJ 应存在').toBeDefined();
    expect(
      booleanPointInPolygon(lonLat, zhejiang as GeoJsonFeature<Polygon>),
      '普陀山应在省面 CN-ZJ 内',
    ).toBe(true);
  });

  it('@m1 keeps island land inside the three baseline faces without filling the sea', async () => {
    const input = await loadBuilt();
    const landFeatures = input.layers.land.features.filter(
      (feature) =>
        feature.geometry?.type === 'Polygon' || feature.geometry?.type === 'MultiPolygon',
    ) as GeoJsonFeature<Polygon>[];
    const baselines = input.layers.scs_islands.features.filter(
      (feature) => feature.geometry?.type === 'Polygon',
    );
    for (const id of ['diaoyu-dao', 'huangyan-dao', 'xisha-qundao']) {
      const baseline = baselines.find(
        (candidate) => prop(candidate, 'id') === id,
      ) as GeoJsonFeature<Polygon>;
      expect(baseline, `${id} 基线面应存在`).toBeDefined();
      let shared = 0;
      for (const land of landFeatures) {
        const piece = intersect(featureCollection([land, baseline]));
        if (piece) shared += area(piece);
      }
      expect(shared, `${id} 与 land 交叠面积应 > 0`).toBeGreaterThan(0);
      expect(shared / area(baseline), `${id} 被 land 覆盖比例应 ≤ 5%`).toBeLessThanOrEqual(0.05);
    }
  });
});

describe('@m1 border names (BM-7 地名)', () => {
  it('@m1 lists the six MCA zangnan batches with counts 6/15/11/30/27/23', () => {
    const names = loadBorderNames();
    expect(names.sources.map((source) => source.batch).sort(), '公告批次').toEqual([
      1, 2, 3, 4, 5, 6,
    ]);
    expect(
      [...names.sources].sort((a, b) => a.batch - b.batch).map((source) => source.count),
      '各公告条目数',
    ).toEqual([6, 15, 11, 30, 27, 23]);
  });

  it('@m1 has 112 zangnan names, 96 of them with published coordinates', () => {
    const names = loadBorderNames();
    expect(names.zangnan, '藏南地名总数').toHaveLength(112);
    expect(
      names.zangnan.filter((entry) => entry.lon !== null && entry.lat !== null),
      '公布经纬度的地名数',
    ).toHaveLength(96);
  });

  it('@m1 keeps 3 galwan and 1 chumar west-sector display points', () => {
    const names = loadBorderNames();
    const galwan = names.westSector.filter((entry) => entry.section === 'galwan');
    const chumar = names.westSector.filter((entry) => entry.section === 'chumar');
    expect(galwan, '加勒万显示点').toHaveLength(3);
    expect(chumar, '楚玛尔显示点').toHaveLength(1);
  });
});

describe('@m1 border line types (BM-4)', () => {
  it('@m1 marks every border feature as verified against the configured source', async () => {
    const input = await loadBuilt();
    const features = input.layers.border.features;
    expect(features.length).toBeGreaterThan(0);
    for (const feature of features) {
      expect(prop(feature, 'lineTypeVerified')).toBe(true);
      expect(prop(feature, 'lineTypeSource')).toBe(input.borderLineTypes.source.primary);
    }
  });

  it('@m1 only uses land-border and undetermined-border kinds', async () => {
    const input = await loadBuilt();
    for (const feature of input.layers.border.features) {
      expect(['land-border', 'undetermined-border']).toContain(prop(feature, 'kind'));
    }
  });

  it('@m1 cuts exactly one Pamir undetermined-border segment at the expected latitudes', async () => {
    const input = await loadBuilt();
    const undetermined = input.layers.border.features.filter(
      (feature) => prop(feature, 'kind') === 'undetermined-border',
    );
    expect(undetermined).toHaveLength(1);
    const feature = undetermined[0];
    expect(prop(feature, 'lineTypeSegment')).toBe('pamir');
    expect(prop(feature, 'adm0_a3')).toBe('TJK');
    const coordinates =
      feature.geometry?.type === 'LineString'
        ? feature.geometry.coordinates
        : feature.geometry?.type === 'MultiLineString'
          ? feature.geometry.coordinates.flat()
          : [];
    expect(coordinates.length).toBeGreaterThanOrEqual(2);
    const firstLat = coordinates[0][1];
    const lastLat = coordinates[coordinates.length - 1][1];
    expect(
      (firstLat > 38.4 && lastLat < 37.4) || (lastLat > 38.4 && firstLat < 37.4),
      `帕米尔段首尾纬度 ${firstLat}, ${lastLat}`,
    ).toBe(true);
  });

  it('@m1 keeps IND, BTN, NPL, PAK, AFG and MMR borders as solid land-border lines', async () => {
    const input = await loadBuilt();
    const codes = new Set(['IND', 'BTN', 'NPL', 'PAK', 'AFG', 'MMR']);
    const features = input.layers.border.features.filter((feature) =>
      codes.has(prop(feature, 'adm0_a3') as string),
    );
    expect(features.length).toBeGreaterThan(0);
    for (const feature of features) {
      expect(prop(feature, 'kind'), String(prop(feature, 'adm0_a3'))).toBe('land-border');
    }
  });

  it('@m1 styles the undetermined border as a dashed line and filters it out of border-line', () => {
    const style = basemapStyle('http://localhost/');
    const undetermined = style.layers.find((layer) => layer.id === 'border-undetermined-line') as
      { paint?: Record<string, unknown>; filter?: unknown } | undefined;
    const solid = style.layers.find((layer) => layer.id === 'border-line') as
      { paint?: Record<string, unknown>; filter?: unknown } | undefined;
    expect(undetermined).toBeDefined();
    expect(undetermined?.paint).toHaveProperty('line-dasharray');
    expect(undetermined?.filter).toEqual(['==', ['get', 'kind'], 'undetermined-border']);
    expect(solid).toBeDefined();
    expect(solid?.filter).toEqual(['!=', ['get', 'kind'], 'undetermined-border']);
  });
});
