/**
 * Basemap gate (DATA §1.3, DESIGN §17 C2): 台湾画法、岛屿与基线断言、重叠与
 * 接边缝隙零容差、断续线与 sidecar。checkBasemap 是已装载数据之上的纯函数，
 * 测试可用 synthetic fixtures 驱动；loadBasemapInput 从构建产物装载真实数据，
 * main() 则是 data:validate 逐文件进程的入口。
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  area,
  bbox,
  booleanIntersects,
  booleanPointInPolygon,
  buffer,
  centroid,
  intersect,
  union,
} from '@turf/turf';
import type {
  BBox,
  Feature as GeoJsonFeature,
  FeatureCollection as GeoJsonCollection,
  Geometry,
  MultiPolygon,
  Polygon,
} from 'geojson';
import { PMTiles, type Source } from 'pmtiles';
import {
  BASEMAP_BUILD_DIR,
  BASEMAP_LAYERS,
  DASH10_FILE,
  ISLANDS_FILE,
  NEIGHBOR_EXCLUDED_ADM0,
  PROVINCE_COUNT,
  loadDash10,
  loadIslands,
  type BasemapLayer,
  type Dash10Feature,
  type IslandEntry,
} from '../lib/basemap';
import {
  EXPECTED_POINT_COUNTS,
  loadBaselines,
  missingBasePoints,
  polygonContains,
  type BaselineGroup,
  type BaselinesFile,
} from '../lib/baselines';
import { isMain } from '../lib/cli';
import { ROOT_DIR, isRecord, parseDataFileResult } from '../lib/io';
import { reportIssues, type Issue } from '../lib/issues';
import { BASEMAP_SOURCE_IDS, mapAttribution } from '../../src/lib/attribution';

const SIDECAR_FILE = 'public/data/core/basemap.sources.json';
const PMTILES_FILE = 'public/data/core/basemap.pmtiles';
const COUNTRY_ID = 'country:china';
const DASH10_ID = 'dash:10';
const TAIWAN_CODE = 'CN-TW';
const TAIWAN_NAME = '台湾省';
const SAR_CODES = ['CN-HK', 'CN-MO'] as const;
const CORE_SOURCE_IDS = ['geoboundaries-chn-adm2', 'naturalearth'] as const;
const REQUIRED_ATTRIBUTION_LINES = [
  'geoBoundaries (CC BY 4.0, Runfola et al. 2020)',
  '原始数据：国家测绘地理信息局 1:400 万基础地理数据',
] as const;
const DATA_BUILD_HINT = '；干净检出后请先运行 npm run data:fetch && npm run data:build';
const TAIWAN_NAME_RE = /台湾|taiwan|TWN/i;
const PROVINCE_CODE_RE = /^CN-[A-Z]{2}$/;
const GAP_BUFFER_KM = 0.001;
const BASE_POINT_TOLERANCE_M = 50;
/** 自由文本字段（note/verifyNote）是叙述性引注，不参与国名扫描。 */
const FREE_TEXT_KEYS = new Set(['note', 'verifyNote']);

const ISLAND_IDS = [
  'diaoyu-dao',
  'chiwei-yu',
  'huangyan-dao',
  'xisha-qundao',
  'yongxing-dao',
  'zengmu-ansha',
] as const;

type MapFeature = GeoJsonFeature<Geometry | null>;
type MapCollection = GeoJsonCollection<Geometry | null>;
type PolygonFeature = GeoJsonFeature<Polygon | MultiPolygon>;
type Fail = (file: string, path: string, message: string) => void;

export interface BasemapInput {
  layers: Record<BasemapLayer, MapCollection>;
  sidecar: unknown;
  islands: IslandEntry[];
  baselines: BaselinesFile;
  dash10: Dash10Feature;
  pmtilesLayerNames?: string[];
}

export interface LandPoint {
  name: string;
  lonLat: [number, number];
  source: string;
  province?: string;
}

/** 陆地点位断言（DATA §1.3 / DESIGN §17 C2）；每个坐标都写明出处。 */
export const LAND_POINTS: readonly LandPoint[] = [
  {
    name: '台北',
    lonLat: [121.559, 25.0904],
    source:
      'Natural Earth 5.1.1 ne_10m_admin_1_states_provinces 要素 TW-TPE（ne_id 1159310405）label point（PD）',
    province: TAIWAN_CODE,
  },
  {
    name: '金门',
    lonLat: [118.368, 24.454],
    source:
      'Natural Earth 5.1.1 ne_10m_admin_1_states_provinces 要素 TW-KIN（ne_id 1159315205）label point（PD）',
    province: 'CN-FJ',
  },
  { name: '达旺', lonLat: [91.86, 27.59], source: 'docs/DATA.md §1.3' },
  { name: '阿克赛钦', lonLat: [79.5, 35.3], source: 'docs/DATA.md §1.3' },
];

/**
 * 中国面与邻国面交叠面积上限（m²）。1e-7° 坐标舍入的数值噪声由它吸收；
 * 超出即为真实交叠，必须为 0。
 */
export const OVERLAP_EPSILON_M2 = 1000;

/**
 * 陆地接边缝隙（union 产生的洞）面积上限（m²）。真缝隙必须为 0；
 * 该容差只用于吸收 1e-7° 坐标舍入与布尔运算的浮点误差。
 */
export const GAP_EPSILON_M2 = 1000;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function layerFile(layer: BasemapLayer): string {
  return `${BASEMAP_BUILD_DIR}/${layer}.geojson`;
}

function propsOf(feature: MapFeature): Record<string, unknown> {
  return isRecord(feature.properties) ? feature.properties : {};
}

function polygonFeatures(fc: MapCollection): PolygonFeature[] {
  return fc.features.filter((feature): feature is PolygonFeature => {
    const type = feature.geometry?.type;
    return type === 'Polygon' || type === 'MultiPolygon';
  });
}

function polygonParts(feature: PolygonFeature): [number, number][][][] {
  const { geometry } = feature;
  if (geometry.type === 'Polygon') {
    return [geometry.coordinates as [number, number][][]];
  }
  return geometry.coordinates as [number, number][][][];
}

function interiorRings(feature: PolygonFeature): [number, number][][] {
  return polygonParts(feature).flatMap((part) => part.slice(1));
}

function vertKey([lon, lat]: [number, number]): string {
  return `${lon.toFixed(7)},${lat.toFixed(7)}`;
}

function ringKey(ring: [number, number][]): string {
  return ring.map(vertKey).sort().join('|');
}

function holeFeature(ring: [number, number][]): PolygonFeature {
  return {
    type: 'Feature',
    properties: {},
    geometry: { type: 'Polygon', coordinates: [ring] },
  };
}

function polygonCollection(features: PolygonFeature[]): GeoJsonCollection<Polygon | MultiPolygon> {
  return { type: 'FeatureCollection', features };
}

function lineVertices(feature: MapFeature): [number, number][] {
  const geometry = feature.geometry;
  if (geometry?.type === 'LineString') return geometry.coordinates as [number, number][];
  if (geometry?.type === 'MultiLineString') {
    return geometry.coordinates.flat() as [number, number][];
  }
  return [];
}

function bboxesIntersect(a: BBox, b: BBox): boolean {
  return a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];
}

function isFeatureCollection(value: unknown): value is MapCollection {
  return isRecord(value) && value.type === 'FeatureCollection' && Array.isArray(value.features);
}

function baselineGroupOf(baselines: BaselinesFile, entry: IslandEntry): BaselineGroup | undefined {
  const declaration = baselines.declarations.find(
    (item) => item.id === entry.baselines?.declaration,
  );
  return declaration?.groups.find((item) => item.id === entry.baselines?.group);
}

function checkCountryLayer(
  layers: Record<BasemapLayer, MapCollection>,
  fail: Fail,
): PolygonFeature | undefined {
  const candidates = polygonFeatures(layers.country);
  if (candidates.length !== 1) {
    fail(
      layerFile('country'),
      '$',
      `country 须恰好 1 个 (Multi)Polygon 要素，实际 ${candidates.length}`,
    );
    return undefined;
  }
  const feature = candidates[0];
  if (propsOf(feature).id !== COUNTRY_ID) {
    fail(
      layerFile('country'),
      '$.features[0].id',
      `country 要素 id 须为 ${COUNTRY_ID}，实际 ${JSON.stringify(propsOf(feature).id)}`,
    );
  }
  return feature;
}

function checkLandPoints(
  layers: Record<BasemapLayer, MapCollection>,
  country: PolygonFeature | undefined,
  fail: Fail,
): void {
  if (!country) return;
  for (const point of LAND_POINTS) {
    const coords = point.lonLat.join(', ');
    if (!booleanPointInPolygon(point.lonLat, country)) {
      fail(
        layerFile('country'),
        `$.land:${point.name}`,
        `${point.name} [${coords}] 不在中国面内（来源：${point.source}）`,
      );
    }
    if (!point.province) continue;
    const province = polygonFeatures(layers.province).find(
      (feature) => propsOf(feature).code === point.province,
    );
    const at = `$.code:${point.province}`;
    if (!province) {
      fail(layerFile('province'), at, `缺少省面 ${point.province}，无法断言 ${point.name}`);
    } else if (!booleanPointInPolygon(point.lonLat, province)) {
      fail(layerFile('province'), at, `${point.name} [${coords}] 不在省面 ${point.province} 内`);
    }
  }
}

function checkProvinceLayer(layers: Record<BasemapLayer, MapCollection>, fail: Fail): void {
  const file = layerFile('province');
  const features = layers.province.features;
  if (features.length !== PROVINCE_COUNT) {
    fail(file, '$', `province 须恰好 ${PROVINCE_COUNT} 个要素，实际 ${features.length}`);
  }
  const counts = new Map<string, number>();
  for (const feature of features) {
    const code = propsOf(feature).code;
    if (typeof code !== 'string' || !PROVINCE_CODE_RE.test(code)) {
      fail(file, '$.code', `province 存在非法 code：${JSON.stringify(code)}`);
      continue;
    }
    counts.set(code, (counts.get(code) ?? 0) + 1);
  }
  for (const [code, count] of counts) {
    if (count > 1) {
      fail(file, `$.code:${code}`, `province code 重复：${code} 出现 ${count} 次`);
    }
  }
  const taiwan = features.find((feature) => propsOf(feature).code === TAIWAN_CODE);
  if (!taiwan) {
    fail(file, `$.code:${TAIWAN_CODE}`, `province 缺少 ${TAIWAN_CODE}`);
  } else if (propsOf(taiwan).name_zh !== TAIWAN_NAME) {
    fail(
      file,
      `$.code:${TAIWAN_CODE}.name_zh`,
      `${TAIWAN_CODE} name_zh 须为 ${TAIWAN_NAME}，实际 ${JSON.stringify(propsOf(taiwan).name_zh)}`,
    );
  }
  for (const code of SAR_CODES) {
    if (!features.some((feature) => propsOf(feature).code === code)) {
      fail(file, `$.code:${code}`, `province 缺少 ${code}`);
    }
  }
}

function checkSarLayer(layers: Record<BasemapLayer, MapCollection>, fail: Fail): void {
  const file = layerFile('sar');
  const codes = layers.sar.features
    .map((feature) => propsOf(feature).code)
    .filter((code): code is string => typeof code === 'string')
    .sort();
  if (codes.length !== SAR_CODES.length || codes.join() !== SAR_CODES.join()) {
    fail(file, '$', `sar 须恰好包含 ${SAR_CODES.join('、')}，实际 ${JSON.stringify(codes)}`);
  }
}

function checkNoTaiwanCountry(layers: Record<BasemapLayer, MapCollection>, fail: Fail): void {
  for (const layer of BASEMAP_LAYERS) {
    if (layer === 'province') continue;
    const file = layerFile(layer);
    layers[layer].features.forEach((feature, index) => {
      const props = propsOf(feature);
      const at = `$.features[${index}]`;
      if (typeof props.adm0_a3 === 'string' && props.adm0_a3.toUpperCase() === 'TWN') {
        fail(file, at, `${layer} 存在 adm0_a3 为 TWN 的要素（台湾是中国的一个省，不是国家）`);
      }
      for (const [key, value] of Object.entries(props)) {
        if (typeof value === 'string' && !FREE_TEXT_KEYS.has(key) && TAIWAN_NAME_RE.test(value)) {
          fail(
            file,
            `${at}.${key}`,
            `${layer} 要素含台湾国名表述（${key}: ${value}）；台湾省不是国家`,
          );
          break;
        }
      }
      if (
        layer === 'neighbor' &&
        NEIGHBOR_EXCLUDED_ADM0.includes(props.adm0_a3 as (typeof NEIGHBOR_EXCLUDED_ADM0)[number])
      ) {
        fail(file, at, `neighbor 含被排除的 adm0_a3 ${String(props.adm0_a3)}`);
      }
    });
  }
}

function checkIslandIds(input: BasemapInput, fail: Fail): void {
  const ids = input.islands.map((entry) => entry.id);
  const extra = ids.filter((id) => !ISLAND_IDS.includes(id as (typeof ISLAND_IDS)[number]));
  const missing = ISLAND_IDS.filter((id) => !ids.includes(id));
  if (extra.length > 0 || missing.length > 0) {
    fail(
      layerFile('scs_islands'),
      '$',
      `islands 须恰好包含 ${ISLAND_IDS.join('、')}，实际 ${ids.join('、')}`,
    );
  }
}

function checkIslandBaselinePolygons(
  input: BasemapInput,
  countryParts: [number, number][][][],
  fail: Fail,
): void {
  const file = layerFile('scs_islands');
  const features = input.layers.scs_islands.features;
  for (const entry of input.islands) {
    if (entry.geometry !== 'baseline-polygon') continue;
    const at = `$.id:${entry.id}`;
    const matches = features.filter((feature) => propsOf(feature).id === entry.id);
    const polygonal = matches.filter((feature) => feature.geometry?.type === 'Polygon');
    if (matches.length !== 1 || polygonal.length !== 1) {
      fail(
        file,
        at,
        `${entry.id}：scs_islands 须恰好有 1 个 Polygon 要素（同 id ${matches.length} 个，其中 Polygon ${polygonal.length} 个）`,
      );
      continue;
    }
    const key = `${entry.baselines?.declaration}/${entry.baselines?.group}`;
    const group = baselineGroupOf(input.baselines, entry);
    if (!group) {
      fail(file, at, `${entry.id}：找不到基线组 ${key}`);
      continue;
    }
    const rings = (polygonal[0].geometry as Polygon).coordinates as [number, number][][];
    const missing = missingBasePoints(rings, group, BASE_POINT_TOLERANCE_M);
    if (missing.length > 0) {
      fail(file, at, `${entry.id}：岛面缺基点 seq ${missing.map((point) => point.seq).join('、')}`);
    }
    const expected = EXPECTED_POINT_COUNTS[key];
    if (expected === undefined) {
      fail(file, at, `${entry.id}：未知基线组 ${key}`);
    } else if (group.points.length !== expected) {
      fail(file, at, `${entry.id}：${key} 基点数 ${group.points.length}，原文为 ${expected}`);
    }
    const uncovered = group.points.filter(
      (point) =>
        !countryParts.some((part) =>
          polygonContains(part, [point.lon, point.lat], BASE_POINT_TOLERANCE_M),
        ),
    );
    if (uncovered.length > 0) {
      fail(
        file,
        at,
        `${entry.id}：基点 seq ${uncovered.map((point) => point.seq).join('、')} 不在中国面 ${BASE_POINT_TOLERANCE_M} m 内`,
      );
    }
  }
}

function checkIslandExistenceOnly(
  input: BasemapInput,
  countryParts: [number, number][][][],
  fail: Fail,
): void {
  const file = layerFile('scs_islands');
  const features = input.layers.scs_islands.features;
  for (const entry of input.islands) {
    if (entry.geometry !== 'none') continue;
    const at = `$.id:${entry.id}`;
    const matches = features.filter((feature) => propsOf(feature).id === entry.id);
    if (matches.length !== 1) {
      fail(file, at, `${entry.id}：scs_islands 须恰好有 1 个要素（实际 ${matches.length}）`);
      continue;
    }
    const feature = matches[0];
    if (feature.geometry !== null) {
      fail(file, `${at}.geometry`, `${entry.id}：geometry 须为 null`);
    }
    if (propsOf(feature).verified !== false) {
      fail(file, `${at}.verified`, `${entry.id}：verified 须为 false`);
    }
    const verifyNote = propsOf(feature).verifyNote;
    if (typeof verifyNote !== 'string' || verifyNote.length === 0) {
      fail(file, `${at}.verifyNote`, `${entry.id}：verifyNote 须非空`);
    }
    if (entry.verified === true) {
      const positioned = entry as IslandEntry & { lon?: unknown; lat?: unknown; source?: unknown };
      if (
        typeof positioned.lon !== 'number' ||
        typeof positioned.lat !== 'number' ||
        typeof positioned.source !== 'string' ||
        positioned.source.length === 0
      ) {
        fail(file, at, `${entry.id}：只有附出处的坐标才能标 verified: true`);
        continue;
      }
      const point: [number, number] = [positioned.lon, positioned.lat];
      if (countryParts.some((part) => polygonContains(part, point, BASE_POINT_TOLERANCE_M))) {
        continue;
      }
      const nearIsland = features
        .filter((feature) => feature.geometry?.type === 'Polygon')
        .some((feature) =>
          polygonContains(
            (feature.geometry as Polygon).coordinates as [number, number][][],
            point,
            1000,
          ),
        );
      if (!nearIsland) {
        fail(
          file,
          at,
          `${entry.id}：verified 坐标 [${point.join(', ')}] 既不在中国面内，也没有距离 ≤ 1 km 的岛屿要素`,
        );
      }
    }
  }
}

function checkOverlap(country: PolygonFeature, neighbors: PolygonFeature[], fail: Fail): void {
  const pieces: { adm0_a3: string; areaM2: number }[] = [];
  let totalM2 = 0;
  for (const neighbor of neighbors) {
    const shared = intersect(polygonCollection([country, neighbor]));
    if (!shared) continue;
    const areaM2 = area(shared);
    if (areaM2 <= 0) continue;
    totalM2 += areaM2;
    pieces.push({ adm0_a3: String(propsOf(neighbor).adm0_a3 ?? '(无 adm0_a3)'), areaM2 });
  }
  if (totalM2 > OVERLAP_EPSILON_M2) {
    pieces.sort((a, b) => b.areaM2 - a.areaM2);
    const worst = pieces
      .slice(0, 5)
      .map((piece) => `${piece.adm0_a3} ${piece.areaM2.toFixed(3)} m²`)
      .join('；');
    fail(
      layerFile('country'),
      '$',
      `邻国面与中国面交叠 ${totalM2.toFixed(3)} m²，超过容差 ${OVERLAP_EPSILON_M2} m²（容差只吸收 1e-7° 坐标舍入噪声；最严重邻国：${worst}）`,
    );
  }
}

function checkSeamGaps(country: PolygonFeature, neighbors: PolygonFeature[], fail: Fail): void {
  if (neighbors.length === 0) return;
  const merged = union(polygonCollection([country, ...neighbors]));
  if (!merged) return;
  const countryHoleKeys = new Set(
    polygonParts(country).flatMap((part) => part.slice(1).map(ringKey)),
  );
  for (const ring of interiorRings(merged)) {
    if (countryHoleKeys.has(ringKey(ring))) continue;
    const hole = holeFeature(ring);
    const areaM2 = area(hole);
    if (areaM2 <= GAP_EPSILON_M2) continue;
    const framed = buffer(hole, GAP_BUFFER_KM);
    if (!framed) continue;
    const touchesCountry = booleanIntersects(framed, country);
    const touchesNeighbor = neighbors.some((neighbor) => booleanIntersects(framed, neighbor));
    if (!(touchesCountry && touchesNeighbor)) continue;
    const center = centroid(hole).geometry.coordinates;
    fail(
      layerFile('country'),
      '$',
      `陆上接边缝隙未闭：洞面积 ${areaM2.toFixed(3)} m²（> ${GAP_EPSILON_M2} m²），形心 [${center.join(', ')}]`,
    );
  }
}

function checkBorderLayer(
  country: PolygonFeature | undefined,
  layers: Record<BasemapLayer, MapCollection>,
  fail: Fail,
): void {
  const file = layerFile('border');
  const features = layers.border.features;
  if (features.length === 0) {
    fail(file, '$', 'border 要素为空：国界线只从中国面边界生成，至少需要 1 个要素');
  }
  if (!country) return;
  const vertexKeys = new Set<string>();
  for (const part of polygonParts(country)) {
    for (const ring of part) {
      for (const vertex of ring) vertexKeys.add(vertKey(vertex as [number, number]));
    }
  }
  features.forEach((feature, index) => {
    const props = propsOf(feature);
    const at = `$.features[${index}]`;
    if (props.kind !== 'land-border') {
      fail(file, `${at}.kind`, `border kind 须为 land-border，实际 ${JSON.stringify(props.kind)}`);
    }
    if (props.lineTypeVerified !== false) {
      fail(
        file,
        `${at}.lineTypeVerified`,
        `border lineTypeVerified 须为 false，实际 ${JSON.stringify(props.lineTypeVerified)}`,
      );
    }
    for (const vertex of lineVertices(feature)) {
      const key = vertKey(vertex);
      if (!vertexKeys.has(key)) {
        fail(file, at, `border 顶点 ${key} 不来自中国面边界`);
      }
    }
  });
}

function checkDashLayer(layer: MapCollection, dash10: Dash10Feature, fail: Fail): void {
  const file = layerFile('dash');
  const features = layer.features;
  if (features.length !== 10) {
    fail(file, '$', `dash 须恰好 10 个要素（9 段 NE + ${DASH10_ID}），实际 ${features.length}`);
  }
  for (let seq = 1; seq <= 9; seq += 1) {
    const id = `dash:ne-${seq}`;
    const feature = features.find((item) => propsOf(item).id === id);
    if (!feature) {
      fail(file, '$', `dash 缺少 ${id}`);
      continue;
    }
    if (propsOf(feature).source !== 'naturalearth') {
      fail(
        file,
        `$.${id}.source`,
        `${id} source 须为 naturalearth，实际 ${JSON.stringify(propsOf(feature).source)}`,
      );
    }
    const type = feature.geometry?.type;
    if (type !== 'LineString' && type !== 'MultiLineString') {
      fail(file, `$.${id}`, `${id} 几何须为 LineString/MultiLineString`);
    }
  }
  const tenths = features.filter((feature) => propsOf(feature).id === DASH10_ID);
  if (tenths.length !== 1) {
    fail(file, '$', `dash 须恰好 1 个 ${DASH10_ID} 要素，实际 ${tenths.length}`);
  } else {
    const feature = tenths[0];
    if (feature.geometry !== null) {
      fail(
        file,
        `$.${DASH10_ID}`,
        `${DASH10_ID} geometry 须为 null（第 10 段几何待 M-C C.1 签核，M1 只要求要素存在）`,
      );
    }
    const props = propsOf(feature);
    if (props.method !== 'hand-drawn') {
      fail(
        file,
        `$.${DASH10_ID}.method`,
        `${DASH10_ID} method 须为 hand-drawn，实际 ${JSON.stringify(props.method)}`,
      );
    }
    if (typeof props.reviewed !== 'boolean') {
      fail(
        file,
        `$.${DASH10_ID}.reviewed`,
        `${DASH10_ID} reviewed 须为布尔值，实际 ${JSON.stringify(props.reviewed)}`,
      );
    }
  }
  if (typeof dash10.properties.reviewed !== 'boolean') {
    fail(file, '$.dash10', 'dash10.reviewed 须为布尔值');
  }
}

function checkSidecar(sidecar: unknown, fail: Fail): void {
  if (!isRecord(sidecar)) {
    fail(SIDECAR_FILE, '$', 'sidecar 须为对象');
    return;
  }
  if (sidecar.file !== 'core/basemap.pmtiles') {
    fail(
      SIDECAR_FILE,
      '$.file',
      `sidecar file 须为 core/basemap.pmtiles，实际 ${JSON.stringify(sidecar.file)}`,
    );
  }
  if (!Array.isArray(sidecar.sources)) {
    fail(SIDECAR_FILE, '$.sources', 'sidecar sources 须为数组');
  } else {
    const ids = sidecar.sources.flatMap((source) =>
      isRecord(source) && typeof source.id === 'string' ? [source.id] : [],
    );
    const missing = CORE_SOURCE_IDS.filter((id) => !ids.includes(id));
    if (missing.length > 0) {
      fail(SIDECAR_FILE, '$.sources', `sidecar sources 缺少 ${missing.join('、')}`);
    }
  }

  const expected = mapAttribution(BASEMAP_SOURCE_IDS);
  const attribution = sidecar.attribution;
  if (!Array.isArray(attribution) || !attribution.every((line) => typeof line === 'string')) {
    fail(SIDECAR_FILE, '$.attribution', 'sidecar attribution 须为字符串数组');
  } else {
    const lines = attribution as string[];
    if (JSON.stringify(lines) !== JSON.stringify(expected)) {
      fail(
        SIDECAR_FILE,
        '$.attribution',
        `sidecar attribution 与 mapAttribution(BASEMAP_SOURCE_IDS) 不一致（应为 ${JSON.stringify(expected)}，实际 ${JSON.stringify(lines)}）`,
      );
    }
    for (const line of REQUIRED_ATTRIBUTION_LINES) {
      if (!lines.includes(line)) {
        fail(SIDECAR_FILE, '$.attribution', `attribution 缺少署名行：“${line}”`);
      }
    }
  }

  if (sidecar.adm2Variant !== 'full') {
    fail(
      SIDECAR_FILE,
      '$.adm2Variant',
      `sidecar adm2Variant 须为 'full'，实际 ${JSON.stringify(sidecar.adm2Variant)}`,
    );
  }
  if (typeof sidecar.adm2VariantReason !== 'string' || sidecar.adm2VariantReason === '') {
    fail(SIDECAR_FILE, '$.adm2VariantReason', 'sidecar adm2VariantReason 须为非空字符串');
  }
  if (JSON.stringify(sidecar.layers) !== JSON.stringify(BASEMAP_LAYERS)) {
    fail(
      SIDECAR_FILE,
      '$.layers',
      `sidecar layers 须为 ${JSON.stringify(BASEMAP_LAYERS)}，实际 ${JSON.stringify(sidecar.layers)}`,
    );
  }
}

function checkPmtilesLayers(pmtilesLayerNames: string[] | undefined, fail: Fail): void {
  if (!pmtilesLayerNames) return;
  const missing = BASEMAP_LAYERS.filter((layer) => !pmtilesLayerNames.includes(layer));
  if (missing.length > 0) {
    fail(
      PMTILES_FILE,
      '$.vector_layers',
      `pmtiles 缺少图层 ${missing.join('、')}；须包含 ${BASEMAP_LAYERS.join('、')} 全部图层`,
    );
  }
}

export function checkBasemap(input: BasemapInput): Issue[] {
  const issues: Issue[] = [];
  const fail: Fail = (file, path, message) => {
    issues.push({ level: 'error', file, path, message });
  };

  const country = checkCountryLayer(input.layers, fail);
  const countryParts = country ? polygonParts(country) : [];

  checkLandPoints(input.layers, country, fail);
  checkProvinceLayer(input.layers, fail);
  checkSarLayer(input.layers, fail);
  checkNoTaiwanCountry(input.layers, fail);
  checkIslandIds(input, fail);
  checkIslandBaselinePolygons(input, countryParts, fail);
  checkIslandExistenceOnly(input, countryParts, fail);

  if (country) {
    const countryBBox = bbox(country);
    const neighbors = polygonFeatures(input.layers.neighbor).filter((neighbor) =>
      bboxesIntersect(bbox(neighbor), countryBBox),
    );
    checkOverlap(country, neighbors, fail);
    checkSeamGaps(country, neighbors, fail);
  }
  checkBorderLayer(country, input.layers, fail);
  checkDashLayer(input.layers.dash, input.dash10, fail);
  checkSidecar(input.sidecar, fail);
  checkPmtilesLayers(input.pmtilesLayerNames, fail);

  return issues;
}

function missingFileIssue(file: string): Issue {
  return { level: 'error', file, path: '$', message: `缺少 ${file}${DATA_BUILD_HINT}` };
}

function readDataFile(root: string, file: string): { data?: unknown; issue?: Issue } {
  const filePath = join(root, file);
  if (!existsSync(filePath)) return { issue: missingFileIssue(file) };
  const result = parseDataFileResult(filePath, root);
  if (result.issue) return { issue: result.issue };
  return { data: result.data };
}

async function readPmtilesLayerNames(root: string): Promise<{ names?: string[]; issue?: Issue }> {
  if (!existsSync(join(root, PMTILES_FILE))) return { issue: missingFileIssue(PMTILES_FILE) };
  const bytes = readFileSync(join(root, PMTILES_FILE));
  const source: Source = {
    getKey: () => PMTILES_FILE,
    getBytes: async (offset, length) => {
      const data = new ArrayBuffer(length);
      new Uint8Array(data).set(bytes.subarray(offset, offset + length));
      return { data };
    },
  };
  try {
    const metadata = await new PMTiles(source).getMetadata();
    if (!isRecord(metadata) || !Array.isArray(metadata.vector_layers)) return { names: [] };
    const names = (metadata.vector_layers as unknown[])
      .filter(isRecord)
      .map((layer) => layer.id)
      .filter((id): id is string => typeof id === 'string');
    return { names };
  } catch (error) {
    return {
      issue: {
        level: 'error',
        file: PMTILES_FILE,
        path: '$',
        message: `${PMTILES_FILE} 无法解析元数据：${errorMessage(error)}`,
      },
    };
  }
}

export async function loadBasemapInput(
  root: string = ROOT_DIR,
): Promise<{ input?: BasemapInput; issues: Issue[] }> {
  const issues: Issue[] = [];
  const layers: Partial<Record<BasemapLayer, MapCollection>> = {};
  for (const layer of BASEMAP_LAYERS) {
    const file = layerFile(layer);
    const read = readDataFile(root, file);
    if (read.issue) {
      issues.push(read.issue);
      continue;
    }
    if (!isFeatureCollection(read.data)) {
      issues.push({
        level: 'error',
        file,
        path: '$',
        message: `${file} 必须是 GeoJSON FeatureCollection`,
      });
      continue;
    }
    layers[layer] = read.data;
  }

  let islands: IslandEntry[] = [];
  try {
    islands = loadIslands(root);
  } catch (error) {
    issues.push({ level: 'error', file: ISLANDS_FILE, path: '$', message: errorMessage(error) });
  }

  const baselines = loadBaselines(root);
  issues.push(...baselines.issues);

  let dash10: Dash10Feature | undefined;
  try {
    dash10 = loadDash10(root);
  } catch (error) {
    issues.push({ level: 'error', file: DASH10_FILE, path: '$', message: errorMessage(error) });
  }

  const sidecar = readDataFile(root, SIDECAR_FILE);
  if (sidecar.issue) issues.push(sidecar.issue);

  const pmtiles = await readPmtilesLayerNames(root);
  if (pmtiles.issue) issues.push(pmtiles.issue);

  if (issues.length > 0) return { issues };
  if (!baselines.data || !dash10 || sidecar.data === undefined) return { issues };
  return {
    input: {
      layers: layers as Record<BasemapLayer, MapCollection>,
      sidecar: sidecar.data,
      islands,
      baselines: baselines.data,
      dash10,
      pmtilesLayerNames: pmtiles.names,
    },
    issues,
  };
}

export async function main(): Promise<void> {
  if (!existsSync(join(ROOT_DIR, ISLANDS_FILE))) {
    console.log(`basemap: 无底图源（缺少 ${ISLANDS_FILE}），跳过`);
    reportIssues('basemap', []);
    return;
  }
  const { input, issues } = await loadBasemapInput();
  reportIssues('basemap', input ? checkBasemap(input) : issues);
}

if (isMain(import.meta.url)) void main();
