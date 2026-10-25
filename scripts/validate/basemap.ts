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
  bboxPolygon,
  booleanIntersects,
  booleanPointInPolygon,
  buffer,
  centroid,
  distance,
  intersect,
  lineString,
  point,
  pointOnFeature,
  pointToLineDistance,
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
  BORDER_GEOMETRY_FILE,
  BORDER_GEOMETRY_REQUIRED_IDS,
  BORDER_GEOMETRY_SOURCE,
  BORDER_KINDS,
  BORDER_LINETYPES_FILE,
  BORDER_NAMES_FILE,
  BORDER_NAME_MIN_INSIDE_KM,
  BORDER_NAME_SOURCE_HOSTS,
  BM7_GEOREF_MAX_KM,
  ZANGNAN_BATCH_COUNTS,
  ZANGNAN_BATCH_SHA256,
  ZANGNAN_REQUIRED_BATCHES,
  WEST_SECTOR_REQUIRED_SECTIONS,
  DASH10_FILE,
  DASH9_FILE,
  ISLANDS_FILE,
  NEIGHBOR_EXCLUDED_ADM0,
  PROVINCE_COUNT,
  PRC_BASELINES_NOTE,
  FUJIAN_XZQH_NOTE,
  GEOBOUNDARIES_ATTRIBUTION,
  GAP_EPSILON_M2,
  ISLAND_ASSERT_POINTS,
  ISLAND_NEAR_ASSERT_POINTS,
  FUJIAN_MINOR_ISLAND_ANCHORS,
  MINOR_ISLAND_ANCHOR_MAX_M,
  buildKindFromEnv,
  dash10Gate,
  dash9Gate,
  loadBorderGeometry,
  loadBorderLineTypes,
  loadBorderNames,
  loadDash10,
  loadDash9,
  loadIslands,
  islandRing,
  type BasemapLayer,
  type BorderGeometrySection,
  type BorderKind,
  type BorderLineTypes,
  type BorderNames,
  type BuildKind,
  type Dash10Feature,
  type Dash9Feature,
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
import {
  countInteriorHoles,
  makeValid,
  validityError,
  type ValidPolygonGeometry,
} from '../lib/basemap-valid';
import { isMain } from '../lib/cli';
import { ROOT_DIR, isRecord, parseDataFileResult } from '../lib/io';
import { reportIssues, type Issue } from '../lib/issues';
import {
  containsTaiwanCountryName,
  isSimplifiedZh,
  normalizeNameForMatch,
  toSimplifiedZh,
} from '../lib/zh';
import { BASEMAP_SOURCE_IDS, mapAttribution } from '../../src/lib/attribution';

const SIDECAR_FILE = 'public/data/core/basemap.sources.json';
const PMTILES_FILE = 'public/data/core/basemap.pmtiles';
const COUNTRY_ID = 'country:china';
const DASH10_ID = 'dash:10';
const TAIWAN_CODE = 'CN-TW';
const TAIWAN_NAME = '台湾省';
const SAR_CODES = ['CN-HK', 'CN-MO'] as const;
/** sidecar.sources 必须全部列出的数据源 id（DATA §1.3）。 */
const CORE_SOURCE_IDS = [
  'geoboundaries-chn-adm2',
  'naturalearth',
  'bzdt-gs2023-2767',
  'prc-baselines',
  'fujian-mzt-xzqh-2025',
] as const;
const REQUIRED_ATTRIBUTION_LINE = GEOBOUNDARIES_ATTRIBUTION;
const DATA_BUILD_HINT = '；干净检出后请先运行 npm run data:fetch && npm run data:build';
const PROVINCE_CODE_RE = /^CN-[A-Z]{2}$/;
/**
 * 恰为这 34 个省码。来源：Natural Earth 5.1.1 ne_10m_admin_1_states_provinces
 * iso_3166_2，取 adm0_a3=CHN 且匹配 ^CN-[A-Z]{2}$ 的代码，另加台湾、港、澳：
 * CN-TW、CN-HK、CN-MO。
 */
const PROVINCE_CODES = new Set<string>([
  'CN-AH',
  'CN-BJ',
  'CN-CQ',
  'CN-FJ',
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
  'CN-TW',
  'CN-HK',
  'CN-MO',
]);
const GAP_BUFFER_KM = 0.001;
const BASE_POINT_TOLERANCE_M = 50;
const GAPS_RESTORED_FILE = `${BASEMAP_BUILD_DIR}/gaps-restored.geojson`;
const GAPS_RESTORED_MAX_REPORTED = 20;
/** 自由文本字段（note/verifyNote）是叙述性引注，不参与国名扫描。 */
const FREE_TEXT_KEYS = new Set(['note', 'verifyNote']);
/**
 * 岛屿层（island_point、scs_islands）中，仅 id 为 taiwan-dao、penghu-liedao 的两个要素可含
 * 标准地名“台湾岛”（不得接“国”）与其 id/复核文件名中的 taiwan-dao 记号；去掉这两种记号后
 * 剩余文本仍须通过台湾国名扫描。其余层、其余要素不豁免。
 */
const TAIWAN_ISLAND_LAYERS = new Set<string>(['island_point', 'scs_islands']);
const TAIWAN_ISLAND_FEATURE_IDS = new Set<string>(['taiwan-dao', 'penghu-liedao']);
const TAIWAN_ISLAND_TOKENS = [/台湾岛(?!国)/g, /taiwan-dao/g];

function stripTaiwanIslandTokens(value: string): string {
  let text = normalizeNameForMatch(value);
  for (const token of TAIWAN_ISLAND_TOKENS) text = text.replace(token, ' ');
  return text;
}

const ISLAND_IDS = [
  'diaoyu-dao',
  'huangwei-yu',
  'chiwei-yu',
  'huangyan-dao',
  'xisha-qundao',
  'yongxing-dao',
  'zengmu-ansha',
  'dongsha-qundao',
  'nansha-qundao',
  'taiwan-dao',
  'penghu-liedao',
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
  dash9: Dash9Feature[];
  dash10: Dash10Feature;
  borderLineTypes: BorderLineTypes;
  borderGeometry: BorderGeometrySection[];
  borderGeometryReviews: Record<string, string | null>;
  borderNames: BorderNames;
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
  // “达旺”为我国通用汉语名：民政部第一至六批藏南公告无对应该地的标准名（docs/review/basemap.md §bm7-names）。
  { name: '达旺', lonLat: [91.86, 27.59], source: 'docs/DATA.md §1.3' },
  { name: '阿克赛钦', lonLat: [79.5, 35.3], source: 'docs/DATA.md §1.3' },
  {
    name: '普陀山',
    lonLat: [122.385, 30.009722222222],
    source: 'Wikidata Q716232 (普陀山) P625, revid 2555316230',
    province: 'CN-ZJ',
  },
];

/** 互斥省对：金门属福建、台北属台湾省，两点不得落在对岸省面内（DATA §1.3）。 */
export const EXCLUSIVE_PROVINCES: Readonly<Record<string, string>> = {
  'CN-FJ': TAIWAN_CODE,
  [TAIWAN_CODE]: 'CN-FJ',
};

/**
 * 中国面与邻国面交叠面积上限（m²）。1e-7° 坐标舍入的数值噪声由它吸收；
 * 超出即为真实交叠，必须为 0。
 */
export const OVERLAP_EPSILON_M2 = 1000;

/**
 * 陆地接边缝隙碎片面积上限（m²）——统一在 scripts/lib/basemap.ts 定义并在
 * 构建侧使用；此处 re-export 保持既有公共面（两侧共用同一个容差）。
 */
export { GAP_EPSILON_M2 };

/** sidecar gaps.islands 允许的整片判省方法（CONTRACT C2）。 */
const GAP_ISLAND_METHODS: readonly string[] = ['baseline-island', 'ne-admin1', 'nearest-province'];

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

/** Point 要素的有限 [lon, lat] 坐标；非 Point 或坐标畸形时返回 undefined。 */
function pointLonLat(feature: MapFeature): [number, number] | undefined {
  const geometry = feature.geometry;
  if (geometry?.type !== 'Point') return undefined;
  const coords = geometry.coordinates as unknown;
  if (
    !Array.isArray(coords) ||
    coords.length !== 2 ||
    !coords.every((value) => typeof value === 'number' && Number.isFinite(value))
  ) {
    return undefined;
  }
  return [coords[0] as number, coords[1] as number];
}

/** 1e-7° 容差下的顶点相等（坐标舍入噪声以内）。 */
export const VERTEX_TOLERANCE_DEG = 1e-7;

/**
 * point 条目（如 dongsha-qundao）的 Point 要素坐标与 islands.yaml point 的
 * 一致容差（CONTRACT C1/C3 的 1e-6° 精度）。
 */
export const POINT_COORD_TOLERANCE_DEG = 1e-6;

function verticesEqual(a: [number, number], b: [number, number]): boolean {
  return (
    Math.abs(a[0] - b[0]) <= VERTEX_TOLERANCE_DEG && Math.abs(a[1] - b[1]) <= VERTEX_TOLERANCE_DEG
  );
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
  const file = layerFile('country');
  const features = layers.country.features;
  if (features.length !== 1) {
    fail(file, '$', `country 须恰好 1 个要素，实际 ${features.length}`);
    return undefined;
  }
  const feature = features[0];
  const type = feature.geometry?.type;
  if (type !== 'Polygon' && type !== 'MultiPolygon') {
    fail(
      file,
      '$.features[0]',
      `country 要素几何须为 (Multi)Polygon，实际 ${JSON.stringify(type)}`,
    );
    return undefined;
  }
  const props = propsOf(feature);
  if (props.id !== COUNTRY_ID) {
    fail(
      file,
      '$.features[0].id',
      `country 要素 id 须为 ${COUNTRY_ID}，实际 ${JSON.stringify(props.id)}`,
    );
  }
  if (props.name_zh !== '中国') {
    fail(
      file,
      '$.features[0].name_zh',
      `country name_zh 须为 中国，实际 ${JSON.stringify(props.name_zh)}`,
    );
  }
  return feature as PolygonFeature;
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
    const other = EXCLUSIVE_PROVINCES[point.province];
    if (other) {
      const otherProvince = polygonFeatures(layers.province).find(
        (feature) => propsOf(feature).code === other,
      );
      if (otherProvince && booleanPointInPolygon(point.lonLat, otherProvince)) {
        fail(
          layerFile('province'),
          `$.code:${other}`,
          `${point.name} [${coords}] 不得落在省面 ${other} 内（只应落在省面 ${point.province}）`,
        );
      }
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
  features.forEach((feature, index) => {
    const code = propsOf(feature).code;
    if (typeof code !== 'string' || !PROVINCE_CODE_RE.test(code)) {
      fail(file, '$.code', `province 存在非法 code：${JSON.stringify(code)}`);
      return;
    }
    counts.set(code, (counts.get(code) ?? 0) + 1);
    const type = feature.geometry?.type;
    if (type !== 'Polygon' && type !== 'MultiPolygon') {
      fail(
        file,
        `$.features[${index}]`,
        `province 要素 ${code} 几何须为 (Multi)Polygon，实际 ${JSON.stringify(type)}`,
      );
    }
  });
  for (const [code, count] of counts) {
    if (count > 1) {
      fail(file, `$.code:${code}`, `province code 重复：${code} 出现 ${count} 次`);
    }
  }
  const missing = [...PROVINCE_CODES].filter((code) => !counts.has(code));
  if (missing.length > 0) {
    fail(file, '$.code', `province 缺少省代码：${missing.join('、')}`);
  }
  const unexpected = [...counts.keys()].filter((code) => !PROVINCE_CODES.has(code));
  if (unexpected.length > 0) {
    fail(file, '$.code', `province 含意外省代码：${unexpected.join('、')}`);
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
  layers.sar.features.forEach((feature, index) => {
    const type = feature.geometry?.type;
    if (type !== 'Polygon' && type !== 'MultiPolygon') {
      fail(
        file,
        `$.features[${index}]`,
        `sar 要素 几何须为 (Multi)Polygon，实际 ${JSON.stringify(type)}`,
      );
    }
  });
}

function checkNoTaiwanCountry(layers: Record<BasemapLayer, MapCollection>, fail: Fail): void {
  for (const layer of BASEMAP_LAYERS) {
    const file = layerFile(layer);
    layers[layer].features.forEach((feature, index) => {
      const props = propsOf(feature);
      const at = `$.features[${index}]`;
      if (typeof props.adm0_a3 === 'string' && props.adm0_a3.toUpperCase() === 'TWN') {
        fail(file, at, `${layer} 存在 adm0_a3 为 TWN 的要素（台湾是中国的一个省，不是国家）`);
      }
      // 台湾省仅允许在 CN-TW 省要素上以 name_zh:'台湾省' 表述（省份层级，非国家）。
      const allowedTaiwanProvince = layer === 'province' && props.code === TAIWAN_CODE;
      const allowedTaiwanIsland =
        TAIWAN_ISLAND_LAYERS.has(layer) &&
        typeof props.id === 'string' &&
        TAIWAN_ISLAND_FEATURE_IDS.has(props.id);
      for (const [key, value] of Object.entries(props)) {
        if (typeof value !== 'string' || FREE_TEXT_KEYS.has(key)) continue;
        if (allowedTaiwanProvince && key === 'name_zh' && value === TAIWAN_NAME) continue;
        const scanned = allowedTaiwanIsland ? stripTaiwanIslandTokens(value) : value;
        if (containsTaiwanCountryName(scanned)) {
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

function checkSimplifiedNames(layers: Record<BasemapLayer, MapCollection>, fail: Fail): void {
  for (const layer of BASEMAP_LAYERS) {
    const file = layerFile(layer);
    layers[layer].features.forEach((feature, index) => {
      const value = propsOf(feature).name_zh;
      if (typeof value !== 'string' || isSimplifiedZh(value)) return;
      fail(
        file,
        `$.features[${index}].name_zh`,
        `${layer} name_zh 不是简体中文：${value}（应为 ${toSimplifiedZh(value)}）`,
      );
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
    if (rings.length !== 1) {
      fail(file, at, `${entry.id}：岛面不得有内环，实际 ${rings.length - 1} 个内环`);
    }
    const outer = rings[0] ?? [];
    let expectedRing: [number, number][];
    try {
      expectedRing = islandRing(entry, input.baselines);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      fail(file, at, `${entry.id}：无法由基线组生成岛面（${message}）`);
      continue;
    }
    let ringProblem: string;
    if (outer.length !== expectedRing.length) {
      ringProblem = `外环顶点数 ${outer.length}，islandRing 有 ${expectedRing.length} 个`;
    } else {
      const badIndex = outer.findIndex(
        (vertex, index) => !verticesEqual(vertex, expectedRing[index]),
      );
      ringProblem =
        badIndex < 0
          ? ''
          : `第 ${badIndex + 1} 顶点 [${outer[badIndex].join(', ')}] 与 islandRing [${expectedRing[badIndex].join(', ')}] 不一致`;
    }
    if (ringProblem) {
      fail(
        file,
        at,
        `${entry.id}：岛面必须只由基点连成（${ringProblem}；与 scripts/lib/basemap.ts islandRing 逐点比对，容差 ${VERTEX_TOLERANCE_DEG}°）`,
      );
    }
    const pointCount = propsOf(polygonal[0]).pointCount;
    if (pointCount !== group.points.length) {
      fail(
        file,
        `${at}.pointCount`,
        `${entry.id}：pointCount 须为 ${group.points.length}（基点数），实际 ${JSON.stringify(pointCount)}`,
      );
    }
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

/**
 * 存在性断言（只断言要素存在与所属省份，不断言几何位置）：`none` 条目
 * geometry 须为 null；`point` 条目 geometry 须为 Point。announcement 的
 * point 条目须 verified: true；其余条目仍须 verified: false 且非空 verifyNote。
 */
function checkIslandExistenceOnly(input: BasemapInput, fail: Fail): void {
  const file = layerFile('scs_islands');
  const features = input.layers.scs_islands.features;
  for (const entry of input.islands) {
    if (entry.geometry !== 'none' && entry.geometry !== 'point') continue;
    const at = `$.id:${entry.id}`;
    const matches = features.filter((feature) => propsOf(feature).id === entry.id);
    if (matches.length !== 1) {
      fail(file, at, `${entry.id}：scs_islands 须恰好有 1 个要素（实际 ${matches.length}）`);
      continue;
    }
    const feature = matches[0];
    if (entry.geometry === 'none') {
      if (feature.geometry !== null) {
        fail(file, `${at}.geometry`, `${entry.id}：geometry 须为 null`);
      }
    } else if (feature.geometry?.type !== 'Point') {
      fail(
        file,
        `${at}.geometry`,
        `${entry.id}：geometry 须为 Point，实际 ${JSON.stringify(feature.geometry?.type ?? null)}`,
      );
    } else if (entry.point) {
      const coords = feature.geometry.coordinates as unknown;
      if (
        !Array.isArray(coords) ||
        coords.length !== 2 ||
        !coords.every((value) => typeof value === 'number' && Number.isFinite(value))
      ) {
        fail(
          file,
          `${at}.geometry.coordinates`,
          `${entry.id}：Point 坐标须为有限的 [lon, lat]，实际 ${JSON.stringify(coords ?? null)}`,
        );
      } else {
        const [lon, lat] = coords as [number, number];
        const drift =
          Math.abs(lon - entry.point[0]) > POINT_COORD_TOLERANCE_DEG ||
          Math.abs(lat - entry.point[1]) > POINT_COORD_TOLERANCE_DEG;
        if (drift) {
          fail(
            file,
            `${at}.geometry.coordinates`,
            `${entry.id}：Point 坐标 [${lon}, ${lat}] 须与 islands.yaml point [${entry.point[0]}, ${entry.point[1]}] 一致（容差 ${POINT_COORD_TOLERANCE_DEG}°）`,
          );
        }
      }
    }
    if (entry.geometry === 'point' && entry.pointKind === 'announcement') {
      if (propsOf(feature).verified !== true) {
        fail(file, `${at}.verified`, `${entry.id}：verified 须为 true`);
      }
    } else {
      if (propsOf(feature).verified !== false) {
        fail(file, `${at}.verified`, `${entry.id}：verified 须为 false`);
      }
      const verifyNote = propsOf(feature).verifyNote;
      if (typeof verifyNote !== 'string' || verifyNote.length === 0) {
        fail(file, `${at}.verifyNote`, `${entry.id}：verifyNote 须非空`);
      }
    }
  }
}

/** scs 要素携带的 province 属性须与 islands.yaml 声明一致（含 point 条目）。 */
function checkIslandFeatureProvinces(input: BasemapInput, fail: Fail): void {
  const file = layerFile('scs_islands');
  const features = input.layers.scs_islands.features;
  for (const entry of input.islands) {
    const at = `$.id:${entry.id}`;
    const matches = features.filter((feature) => propsOf(feature).id === entry.id);
    if (matches.length !== 1) continue; // 数量门已在存在性检查处报
    const feature = matches[0];
    const province = propsOf(feature).province;
    if (province !== entry.province) {
      fail(
        file,
        `${at}.province`,
        `${entry.id}：scs 要素 province 须为 ${entry.province}，实际 ${JSON.stringify(province ?? null)}`,
      );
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

/** 国家多边形不得有内陆洞：填洞后的中国面必须没有内环。 */
function checkCountryHoles(country: PolygonFeature, fail: Fail): void {
  const rings = interiorRings(country);
  if (rings.length === 0) return;
  const scored = rings.map((ring) => {
    const hole = holeFeature(ring);
    return { areaM2: area(hole), center: centroid(hole).geometry.coordinates };
  });
  const worst = scored.reduce((max, item) => (item.areaM2 > max.areaM2 ? item : max));
  fail(
    layerFile('country'),
    '$',
    `国家多边形有内陆洞：${rings.length} 个（最大 ${worst.areaM2.toFixed(3)} m²，形心 [${worst.center.join(', ')}]）`,
  );
}

/**
 * 国家面与其省面互相覆盖（勾稽）：每块国家面的 pointOnFeature 必须恰好落进
 * 一个省面，且省面面积之和与国家面积相差 ≤ 1 km²（坐标舍入与浮点噪声余量）。
 */
function checkProvinceCoverage(
  country: PolygonFeature,
  provinces: PolygonFeature[],
  fail: Fail,
): void {
  const file = layerFile('country');
  polygonParts(country).forEach((part, index) => {
    const partFeature = {
      type: 'Feature' as const,
      properties: {},
      geometry: { type: 'Polygon' as const, coordinates: part },
    };
    const point = pointOnFeature(partFeature).geometry.coordinates as [number, number];
    const hits = provinces.filter((province) => booleanPointInPolygon(point, province));
    if (hits.length === 0 || hits.length > 1) {
      const center = centroid(partFeature).geometry.coordinates;
      const hint = hits
        .map((province) => JSON.stringify(propsOf(province).code ?? null))
        .join('、');
      fail(
        file,
        '$',
        hits.length === 0
          ? `国家第 ${index + 1} 块（形心 [${center.join(', ')}]）不属于任何省份`
          : `国家第 ${index + 1} 块（形心 [${center.join(', ')}]）属于多个省份：${hint}`,
      );
    }
  });
  const provinceKm2 = provinces.reduce((sum, province) => sum + area(province), 0) / 1e6;
  const countryKm2 = area(country) / 1e6;
  const diffKm2 = Math.abs(provinceKm2 - countryKm2);
  if (diffKm2 > 1) {
    fail(
      layerFile('province'),
      '$',
      `省份面积之和与国家面积相差 ${diffKm2.toFixed(1)} km²（容差 1 km²）`,
    );
  }
}

/**
 * 代表点门（CONTRACT C3，wikidata P625）：每个代表点都必须落在国家多边形内，
 * 且落在其归属省面内。
 */
function checkIslandAssertPoints(
  layers: Record<BasemapLayer, MapCollection>,
  country: PolygonFeature | undefined,
  fail: Fail,
): void {
  if (!country) return;
  const countryFile = layerFile('country');
  const provinceFile = layerFile('province');
  for (const assertPoint of ISLAND_ASSERT_POINTS) {
    const lonLat: [number, number] = [assertPoint.lon, assertPoint.lat];
    if (!booleanPointInPolygon(lonLat, country)) {
      fail(
        countryFile,
        '$',
        `代表点 ${assertPoint.name} 不在国家多边形内（[${lonLat.join(', ')}]；${assertPoint.source}）`,
      );
    }
    const containing = polygonFeatures(layers.province).filter((province) =>
      booleanPointInPolygon(lonLat, province),
    );
    if (!containing.some((province) => propsOf(province).code === assertPoint.province)) {
      const actual =
        containing
          .map((province) => String(propsOf(province).code ?? '(无 code)'))
          .sort()
          .join('、') || '无省面';
      fail(
        provinceFile,
        '$',
        `代表点 ${assertPoint.name} 不在 ${assertPoint.province} 内（实际 ${actual}）`,
      );
    }
  }
}

/**
 * 岛屿可渲染门（D2）：
 * 1. 对每个 geometry !== 'none' 的 islands.yaml 条目，island_point 层须有且仅有
 *    一个同 id 的 Point 要素且坐标与 entry.point 每维相差 ≤ 1e-6°；否则其代表点
 *    须落在 land 内（由陆地渲染）；两者皆无则岛屿不可渲染。
 * 2. island_point 层自身：每个要素须为 Point；id 须属于 islands.yaml 中带 point
 *    的条目且不得重复；Point 坐标须与 yaml 一致（1e-6°），每个不一致要素各报一条。
 */
function checkIslandPoints(input: BasemapInput, fail: Fail): void {
  const file = layerFile('island_point');
  const features = input.layers.island_point.features;
  const entriesWithPoint = new Map<string, IslandEntry>();
  for (const entry of input.islands) {
    if (entry.point) entriesWithPoint.set(entry.id, entry);
  }

  const seen = new Set<string>();
  features.forEach((feature, index) => {
    const at = `$.features[${index}]`;
    if (feature.geometry?.type !== 'Point') {
      fail(
        file,
        at,
        `island_point 要素须为 Point，实际 ${JSON.stringify(feature.geometry?.type ?? null)}`,
      );
    }
    const id = propsOf(feature).id;
    if (typeof id !== 'string') {
      fail(file, `${at}.id`, `island_point 要素 id 须为字符串，实际 ${JSON.stringify(id ?? null)}`);
      return;
    }
    if (seen.has(id)) {
      fail(file, `${at}.id`, `island_point 要素 id 重复：${id}`);
    }
    seen.add(id);
    const entry = entriesWithPoint.get(id);
    if (!entry) {
      fail(file, `${at}.id`, `island_point 要素 id ${id} 不是 islands.yaml 中带 point 的条目`);
      return;
    }
    if (feature.geometry?.type !== 'Point') return;
    const coords = pointLonLat(feature);
    if (!coords) {
      fail(
        file,
        `${at}.geometry.coordinates`,
        `island_point 要素 ${id} 的坐标须为有限 [lon, lat]，实际 ${JSON.stringify(feature.geometry.coordinates ?? null)}`,
      );
      return;
    }
    const expected = entry.point;
    if (
      expected &&
      (Math.abs(coords[0] - expected[0]) > POINT_COORD_TOLERANCE_DEG ||
        Math.abs(coords[1] - expected[1]) > POINT_COORD_TOLERANCE_DEG)
    ) {
      fail(
        file,
        `${at}.geometry.coordinates`,
        `island_point 要素 ${id} 坐标 [${coords.join(', ')}] 须与 islands.yaml point [${expected.join(', ')}] 一致（容差 ${POINT_COORD_TOLERANCE_DEG}°）`,
      );
    }
  });

  const landFeatures = polygonFeatures(input.layers.land);
  for (const entry of input.islands) {
    if (entry.geometry === 'none') continue;
    const expected = entry.point;
    if (!expected) {
      fail(file, '$', `岛屿 ${entry.id}（${entry.name}）缺少代表点，无法判断是否可渲染`);
      continue;
    }
    const matches = features.filter(
      (feature) => propsOf(feature).id === entry.id && feature.geometry?.type === 'Point',
    );
    if (matches.length === 1) {
      const coords = pointLonLat(matches[0]);
      if (
        coords &&
        Math.abs(coords[0] - expected[0]) <= POINT_COORD_TOLERANCE_DEG &&
        Math.abs(coords[1] - expected[1]) <= POINT_COORD_TOLERANCE_DEG
      ) {
        continue;
      }
    }
    const coveredByLand = landFeatures.some((land) => booleanPointInPolygon(expected, land));
    if (coveredByLand) continue;
    fail(
      file,
      '$',
      `岛屿 ${entry.id}（${entry.name}）既无 island_point 要素也无 land 覆盖其代表点：岛屿须可渲染`,
    );
  }
}

/**
 * 就近代表点门（CONTRACT C3）：锚点本身在所有省面之外（上游岛面为概化几何），
 * 断言 maxDistanceM 内最近的省面必须是指定省码，且没有别的省面更近。
 */
function checkNearAssertPoints(layers: Record<BasemapLayer, MapCollection>, fail: Fail): void {
  const provinceFile = layerFile('province');
  const provinces = polygonFeatures(layers.province);
  for (const nearPoint of ISLAND_NEAR_ASSERT_POINTS) {
    const lonLat: [number, number] = [nearPoint.lon, nearPoint.lat];
    const anchorPoint = point(lonLat);
    const scored = provinces
      .map((province) => ({
        code: String(propsOf(province).code ?? '(无 code)'),
        distanceM: booleanPointInPolygon(lonLat, province)
          ? 0
          : Math.min(
              ...polygonParts(province).flatMap((part) =>
                part.map((ring) =>
                  pointToLineDistance(anchorPoint, lineString(ring), { units: 'meters' }),
                ),
              ),
            ),
      }))
      .sort((a, b) => a.distanceM - b.distanceM);
    const nearest = scored[0];
    if (!nearest || nearest.distanceM > nearPoint.maxDistanceM) {
      fail(
        provinceFile,
        '$',
        `就近代表点 ${nearPoint.name} ${nearPoint.maxDistanceM} m 内没有省面（最近 ` +
          `${nearest ? `${nearest.code} ${Math.round(nearest.distanceM)} m` : '无省面'}；${nearPoint.source}）`,
      );
      continue;
    }
    if (nearest.code !== nearPoint.province) {
      fail(
        provinceFile,
        '$',
        `就近代表点 ${nearPoint.name} 最近省面为 ${nearest.code}（${Math.round(nearest.distanceM)} m），` +
          `应为 ${nearPoint.province}（${nearPoint.source}）`,
      );
    }
  }
}

/**
 * sidecar.minorIslands 形状门：method 非空、count 与清单互恰、每条都归
 * 硬编码的 CN-FJ（不读 sidecar 决定“应然”）、distanceM ≤ 1000、wikidata 为
 * Q 编号，且每个 FUJIAN_MINOR_ISLAND_ANCHORS 锚点名都在清单里。
 */
function checkMinorIslands(sidecar: unknown, fail: Fail): void {
  if (!isRecord(sidecar)) return; // sidecar 形状由 checkSidecar 负责
  const minorIslands = sidecar.minorIslands;
  if (!isRecord(minorIslands)) {
    fail(
      SIDECAR_FILE,
      '$.minorIslands',
      `sidecar minorIslands 须为对象，实际 ${JSON.stringify(minorIslands ?? null)}`,
    );
    return;
  }
  if (typeof minorIslands.method !== 'string' || minorIslands.method.trim() === '') {
    fail(SIDECAR_FILE, '$.minorIslands.method', 'minorIslands.method 须为非空字符串');
  }
  const islands = minorIslands.islands;
  if (!Array.isArray(islands)) {
    fail(
      SIDECAR_FILE,
      '$.minorIslands.islands',
      `minorIslands.islands 须为数组，实际 ${JSON.stringify(islands ?? null)}`,
    );
    return;
  }
  if (minorIslands.count !== islands.length) {
    fail(
      SIDECAR_FILE,
      '$.minorIslands.count',
      `minorIslands.count 须为 ${islands.length}，实际 ${JSON.stringify(minorIslands.count)}`,
    );
  }
  const names = new Set<string>();
  islands.forEach((entry, index) => {
    const at = `$.minorIslands.islands[${index}]`;
    if (!isRecord(entry)) {
      fail(
        SIDECAR_FILE,
        at,
        `minorIslands.islands[${index}] 须为对象，实际 ${JSON.stringify(entry)}`,
      );
      return;
    }
    if (typeof entry.anchor === 'string' && entry.anchor.length > 0) names.add(entry.anchor);
    if (entry.code !== 'CN-FJ') {
      fail(
        SIDECAR_FILE,
        `${at}.code`,
        `minorIslands.islands[${index}] code 须为 CN-FJ，实际 ${JSON.stringify(entry.code ?? null)}`,
      );
    }
    if (typeof entry.distanceM !== 'number' || !Number.isFinite(entry.distanceM)) {
      fail(
        SIDECAR_FILE,
        `${at}.distanceM`,
        `minorIslands.islands[${index}].distanceM 须为有限数，实际 ${JSON.stringify(entry.distanceM ?? null)}`,
      );
    } else if (entry.distanceM > MINOR_ISLAND_ANCHOR_MAX_M) {
      fail(
        SIDECAR_FILE,
        `${at}.distanceM`,
        `minorIslands.islands[${index}].distanceM ${entry.distanceM} 超过 ${MINOR_ISLAND_ANCHOR_MAX_M} m`,
      );
    }
    if (typeof entry.wikidata !== 'string' || !/^Q\d+$/.test(entry.wikidata)) {
      fail(
        SIDECAR_FILE,
        `${at}.wikidata`,
        `minorIslands.islands[${index}].wikidata 须为 Q 编号，实际 ${JSON.stringify(entry.wikidata ?? null)}`,
      );
    }
  });
  for (const anchor of FUJIAN_MINOR_ISLAND_ANCHORS) {
    if (!names.has(anchor.name)) {
      fail(
        SIDECAR_FILE,
        '$.minorIslands.islands',
        `minorIslands.islands 缺少锚点 ${anchor.name}（${anchor.wikidata}）`,
      );
    }
  }
}

/**
 * 岛屿省份门：基线岛面（Polygon）的 pointOnFeature 须落进其省份面内；
 * 东沙群岛只断言 province 为 CN-GD（存在性与 Point 形状在 existence 门）。
 */
function checkIslandProvinces(input: BasemapInput, fail: Fail): void {
  const file = layerFile('scs_islands');
  const features = input.layers.scs_islands.features;
  const provinces = polygonFeatures(input.layers.province);
  for (const entry of input.islands) {
    const at = `$.id:${entry.id}`;
    const matches = features.filter((feature) => propsOf(feature).id === entry.id);
    if (matches.length !== 1) continue; // 数量门在 checkIslandIds / existence 处已报
    const feature = matches[0];
    const geometry = feature.geometry;
    if (entry.geometry !== 'baseline-polygon' || geometry?.type !== 'Polygon') continue;
    const matchedProvinces = provinces.filter(
      (province) => propsOf(province).code === entry.province,
    );
    const point = pointOnFeature({
      type: 'Feature',
      properties: feature.properties,
      geometry,
    }).geometry.coordinates as [number, number];
    const inside = matchedProvinces.some((province) => booleanPointInPolygon(point, province));
    if (!inside) {
      fail(
        file,
        at,
        `${entry.id}：岛面 pointOnFeature [${point.join(', ')}] 不在省面 ${entry.province} 内`,
      );
    }
  }
  const dongsha = input.islands.find((entry) => entry.id === 'dongsha-qundao');
  if (dongsha && dongsha.province !== 'CN-GD') {
    fail(
      file,
      '$.id:dongsha-qundao.province',
      `dongsha-qundao province 须为 CN-GD，实际 ${JSON.stringify(dongsha.province)}`,
    );
  }
}

function finiteNonNegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

/** sidecar.gaps 的一个正数数值字段（CONTRACT C2）：有限且 ≥ 0。 */
function gapNumber(fail: Fail, holder: unknown, key: string, path: string): number | undefined {
  if (!isRecord(holder)) return undefined;
  const value = (holder as Record<string, unknown>)[key];
  if (!finiteNonNegative(value)) {
    fail(SIDECAR_FILE, path, `${path} 须为有限非负数，实际 ${JSON.stringify(value ?? null)}`);
    return undefined;
  }
  return value;
}

/** sidecar.gaps 的数值字段（CONTRACT C2）与 restored.byProvince 的省码键。 */
function checkGapNumberFields(fail: Fail, gaps: Record<string, unknown>): void {
  gapNumber(fail, gaps, 'parts', '$.gaps.parts');
  for (const [key, fields] of [
    ['toNeighbours', ['count', 'areaKm2']],
    ['coastalSplit', ['count', 'areaKm2ToChina', 'areaKm2ToNeighbour']],
    ['dropped', ['count', 'areaM2', 'maxAreaM2']],
    ['holesFilled', ['count', 'areaM2']],
  ] as const) {
    const holder = gaps[key];
    if (!isRecord(holder)) {
      fail(
        SIDECAR_FILE,
        `$.gaps.${key}`,
        `gaps.${key} 须为对象，实际 ${JSON.stringify(holder ?? null)}`,
      );
      continue;
    }
    for (const field of fields) gapNumber(fail, holder, field, `$.gaps.${key}.${field}`);
  }
  const restored = gaps.restored;
  if (!isRecord(restored)) {
    fail(
      SIDECAR_FILE,
      '$.gaps.restored',
      `gaps.restored 须为对象，实际 ${JSON.stringify(restored ?? null)}`,
    );
    return;
  }
  gapNumber(fail, restored, 'count', '$.gaps.restored.count');
  gapNumber(fail, restored, 'areaKm2', '$.gaps.restored.areaKm2');
  const byProvince = restored.byProvince;
  if (!isRecord(byProvince)) {
    fail(
      SIDECAR_FILE,
      '$.gaps.restored.byProvince',
      `gaps.restored.byProvince 须为对象，实际 ${JSON.stringify(byProvince ?? null)}`,
    );
    return;
  }
  for (const [key, value] of Object.entries(byProvince)) {
    if (!PROVINCE_CODE_RE.test(key)) {
      fail(
        SIDECAR_FILE,
        '$.gaps.restored.byProvince',
        `gaps.restored.byProvince 含非省码 key：${JSON.stringify(key)}`,
      );
    } else if (!finiteNonNegative(value)) {
      fail(
        SIDECAR_FILE,
        `$.gaps.restored.byProvince.${key}`,
        `gaps.restored.byProvince.${key} 须为有限非负数，实际 ${JSON.stringify(value)}`,
      );
    }
  }
}

/** sidecar.gaps 单个岛屿分片：centroid 须为 [lon, lat]，省码与 method 白名单。 */
function checkGapIslandEntry(fail: Fail, entry: unknown, index: number, codes: Set<string>): void {
  const at = `$.gaps.islands[${index}]`;
  if (!isRecord(entry)) {
    fail(SIDECAR_FILE, at, `gaps.islands[${index}] 须为对象，实际 ${JSON.stringify(entry)}`);
    return;
  }
  const centroidValue = entry.centroid;
  if (
    !Array.isArray(centroidValue) ||
    centroidValue.length !== 2 ||
    !centroidValue.every((value) => typeof value === 'number' && Number.isFinite(value))
  ) {
    fail(
      SIDECAR_FILE,
      `${at}.centroid`,
      `gaps.islands[${index}].centroid 须为 [lon, lat]，实际 ${JSON.stringify(centroidValue ?? null)}`,
    );
  }
  gapNumber(fail, entry, 'areaKm2', `${at}.areaKm2`);
  const province = entry.province;
  if (typeof province !== 'string' || !PROVINCE_CODE_RE.test(province)) {
    fail(
      SIDECAR_FILE,
      `${at}.province`,
      `gaps.islands[${index}].province 须为 CN-xx 省码，实际 ${JSON.stringify(province ?? null)}`,
    );
  } else if (!codes.has(province)) {
    fail(
      SIDECAR_FILE,
      `${at}.province`,
      `gaps.islands[${index}].province ${province} 不在 province 层省码中`,
    );
  }
  const method = entry.method;
  if (!GAP_ISLAND_METHODS.includes(method as string)) {
    fail(
      SIDECAR_FILE,
      `${at}.method`,
      `gaps.islands[${index}].method 须为 ${GAP_ISLAND_METHODS.join('、')} 之一，实际 ${JSON.stringify(method ?? null)}`,
    );
  }
}

/**
 * 跨省切分洞的 pieces 勾稽（SPEC-V2 §3）：每 piece 为 { code ∈ touchingCodes,
 * areaKm2 ≥ 0 }，互不相同，Σ areaKm2 与本洞 areaKm2 相差 ≤ 0.002 + 0.1%，
 * 本洞 code 须为最大 piece 的 code。
 */
function checkSplitHolePieces(
  fail: Fail,
  holeAt: string,
  index: number,
  code: string,
  touchingCodes: string[],
  pieces: unknown,
  areaKm2: number | undefined,
): void {
  if (!Array.isArray(pieces) || pieces.length === 0) {
    fail(
      SIDECAR_FILE,
      `${holeAt}.pieces`,
      `holes[${index}].pieces 须为非空数组：本洞 touchingCodes 命中 ${touchingCodes.join('、')} 两省以上，须沿 ADM2 线切分并给出 pieces，实际 ${JSON.stringify(pieces ?? null)}`,
    );
    return;
  }
  const seen = new Set<string>();
  let pieceSum = 0;
  let largest: { code: string; areaKm2: number } | undefined;
  for (const [pieceIndex, piece] of pieces.entries()) {
    const pieceAt = `${holeAt}.pieces[${pieceIndex}]`;
    if (!isRecord(piece)) {
      fail(
        SIDECAR_FILE,
        pieceAt,
        `holes[${index}].pieces[${pieceIndex}] 须为对象，实际 ${JSON.stringify(piece)}`,
      );
      return;
    }
    const pieceCode = piece.code;
    if (typeof pieceCode !== 'string' || !touchingCodes.includes(pieceCode)) {
      fail(
        SIDECAR_FILE,
        `${pieceAt}.code`,
        `holes[${index}].pieces[${pieceIndex}].code ${JSON.stringify(pieceCode ?? null)} 须在 touchingCodes ${JSON.stringify(touchingCodes)} 内`,
      );
      return;
    }
    const areaKm2OfPiece = gapNumber(fail, piece, 'areaKm2', `${pieceAt}.areaKm2`);
    if (areaKm2OfPiece === undefined) return;
    if (seen.has(pieceCode)) {
      fail(
        SIDECAR_FILE,
        `${pieceAt}.code`,
        `holes[${index}].pieces[${pieceIndex}].code ${pieceCode} 在 pieces 中重复`,
      );
      return;
    }
    seen.add(pieceCode);
    pieceSum += areaKm2OfPiece;
    if (!largest || areaKm2OfPiece > largest.areaKm2) {
      largest = { code: pieceCode, areaKm2: areaKm2OfPiece };
    }
  }
  if (areaKm2 !== undefined) {
    const toleranceKm2 = 0.002 + 0.001 * areaKm2;
    if (Math.abs(pieceSum - areaKm2) > toleranceKm2) {
      fail(
        SIDECAR_FILE,
        `${holeAt}.pieces`,
        `holes[${index}].pieces 面积之和 ${pieceSum.toFixed(3)} km² 与 areaKm2 ${areaKm2} km² 相差超出容差 ${toleranceKm2.toFixed(3)} km²`,
      );
    }
  }
  if (!largest || largest.code !== code) {
    fail(
      SIDECAR_FILE,
      `${holeAt}.code`,
      `holes[${index}].code 须为最大 piece 的 code，实际 ${JSON.stringify(code)}，最大 piece ${JSON.stringify(largest?.code ?? null)}`,
    );
  }
}

/** 单个已填洞条目（gaps.holesFilled 与 validity.countryHolesFilled 共用）。 */
function checkHoleEntry(fail: Fail, hole: unknown, at: string, index: number): void {
  const holeAt = `${at}[${index}]`;
  if (!isRecord(hole)) {
    fail(SIDECAR_FILE, holeAt, `holes[${index}] 须为对象，实际 ${JSON.stringify(hole)}`);
    return;
  }
  const holeCentroid = hole.centroid;
  if (
    !Array.isArray(holeCentroid) ||
    holeCentroid.length !== 2 ||
    !holeCentroid.every((value) => typeof value === 'number' && Number.isFinite(value))
  ) {
    fail(
      SIDECAR_FILE,
      `${holeAt}.centroid`,
      `holes[${index}].centroid 须为 [lon, lat]，实际 ${JSON.stringify(holeCentroid ?? null)}`,
    );
  }
  const areaKm2 = gapNumber(fail, hole, 'areaKm2', `${holeAt}.areaKm2`);
  const code = hole.code;
  if (typeof code !== 'string' || !PROVINCE_CODE_RE.test(code)) {
    fail(
      SIDECAR_FILE,
      `${holeAt}.code`,
      `holes[${index}].code 须为 CN-xx 省码，实际 ${JSON.stringify(code ?? null)}`,
    );
  }
  const touchingCodes = hole.touchingCodes;
  const touchingOk =
    Array.isArray(touchingCodes) &&
    touchingCodes.length > 0 &&
    touchingCodes.every((value) => typeof value === 'string' && PROVINCE_CODE_RE.test(value)) &&
    touchingCodes.join() === [...touchingCodes].sort().join() &&
    new Set(touchingCodes).size === touchingCodes.length;
  if (!touchingOk) {
    fail(
      SIDECAR_FILE,
      `${holeAt}.touchingCodes`,
      `holes[${index}].touchingCodes 须为非空、去重且按 code 排序的 CN-xx 省码数组，实际 ${JSON.stringify(touchingCodes ?? null)}`,
    );
    return;
  }
  const pieces = hole.pieces;
  if (touchingCodes.length === 1) {
    if (touchingCodes[0] !== code) {
      fail(
        SIDECAR_FILE,
        `${holeAt}.touchingCodes`,
        `holes[${index}].touchingCodes 单省切分仅 ${touchingCodes[0]} 时须等于本洞 code ${code}，实际 ${JSON.stringify(touchingCodes)}`,
      );
    }
    if (pieces !== undefined) {
      fail(
        SIDECAR_FILE,
        `${holeAt}.pieces`,
        `holes[${index}].pieces 须缺席：本洞 touchingCodes 只有 ${touchingCodes[0]} 一省，整洞并入一个单元，实际 ${JSON.stringify(pieces)}`,
      );
    }
    return;
  }
  checkSplitHolePieces(
    fail,
    holeAt,
    index,
    typeof code === 'string' ? code : '',
    touchingCodes as string[],
    pieces,
    areaKm2,
  );
}

/** sidecar.gaps.holesFilled 的单支（inland / afterRestore）：计数与洞清单互恰。 */
function checkGapHolesBranch(
  fail: Fail,
  branch: unknown,
  key: string,
): { count: number } | undefined {
  const at = `$.gaps.holesFilled.${key}`;
  if (!isRecord(branch)) {
    fail(
      SIDECAR_FILE,
      at,
      `gaps.holesFilled.${key} 须为对象，实际 ${JSON.stringify(branch ?? null)}`,
    );
    return undefined;
  }
  const count = gapNumber(fail, branch, 'count', `${at}.count`) ?? -1;
  gapNumber(fail, branch, 'areaM2', `${at}.areaM2`);
  const holes = branch.holes;
  const holeList = Array.isArray(holes) ? holes : undefined;
  if (!holeList) {
    fail(
      SIDECAR_FILE,
      `${at}.holes`,
      `gaps.holesFilled.${key}.holes 须为数组，实际 ${JSON.stringify(holes ?? null)}`,
    );
    return { count: Math.max(count, 0) };
  }
  holeList.forEach((hole, index) => checkHoleEntry(fail, hole, `${at}.holes`, index));
  if (count >= 0 && holeList.length !== count) {
    fail(
      SIDECAR_FILE,
      `${at}.count`,
      `gaps.holesFilled.${key}.count 须与 holes 数量一致（${holeList.length}），实际 ${count}`,
    );
  }
  return { count: Math.max(count, 0) };
}

/**
 * sidecar 缝隙勾稽总门（CONTRACT C2）：gaps 全字段形状、丢弃碎片最大面积
 * < GAP_EPSILON_M2、判省方法白名单、填洞计数与洞清单互恰。
 */
function checkGapSummary(sidecar: unknown, provinces: PolygonFeature[], fail: Fail): void {
  if (!isRecord(sidecar)) return; // sidecar 形状由 checkSidecar 负责
  const gaps = sidecar.gaps;
  if (!isRecord(gaps)) {
    fail(SIDECAR_FILE, '$.gaps', `sidecar gaps 须为对象，实际 ${JSON.stringify(gaps ?? null)}`);
    return;
  }
  if (typeof gaps.method !== 'string' || gaps.method.trim() === '') {
    fail(SIDECAR_FILE, '$.gaps.method', 'gaps.method 须为非空字符串');
  }
  const codes = new Set(provinces.map((province) => String(propsOf(province).code ?? '')));
  checkGapNumberFields(fail, gaps);

  const islands = gaps.islands;
  if (!Array.isArray(islands)) {
    fail(
      SIDECAR_FILE,
      '$.gaps.islands',
      `gaps.islands 须为数组，实际 ${JSON.stringify(islands ?? null)}`,
    );
  } else {
    islands.forEach((entry, index) => checkGapIslandEntry(fail, entry, index, codes));
  }

  const dropped = gaps.dropped;
  if (isRecord(dropped)) {
    const maxAreaM2 = finiteNonNegative(dropped.maxAreaM2) ? dropped.maxAreaM2 : undefined;
    if (maxAreaM2 !== undefined && maxAreaM2 >= GAP_EPSILON_M2) {
      fail(
        SIDECAR_FILE,
        '$.gaps.dropped.maxAreaM2',
        `缝隙碎片被丢弃：最大 ${maxAreaM2.toFixed(3)} m²（≥ ${GAP_EPSILON_M2} m²）`,
      );
    }
  }

  const holesFilled = gaps.holesFilled;
  if (isRecord(holesFilled)) {
    const total = gapNumber(fail, holesFilled, 'count', '$.gaps.holesFilled.count') ?? -1;
    gapNumber(fail, holesFilled, 'areaM2', '$.gaps.holesFilled.areaM2');
    const inland = checkGapHolesBranch(fail, holesFilled.inland, 'inland');
    const afterRestore = checkGapHolesBranch(fail, holesFilled.afterRestore, 'afterRestore');
    if (total >= 0 && inland !== undefined && afterRestore !== undefined) {
      const sum = inland.count + afterRestore.count;
      if (total !== sum) {
        fail(
          SIDECAR_FILE,
          '$.gaps.holesFilled.count',
          `gaps.holesFilled.count 须为 inland.count + afterRestore.count（${inland.count} + ${afterRestore.count}），实际 ${total}`,
        );
      }
    }
  }
}

/** isValid 门（SPEC-V2 §3）覆盖的多边形图层。 */
const VALIDITY_CHECK_LAYERS: readonly BasemapLayer[] = [
  'country',
  'province',
  'sar',
  'neighbor',
  'scs_islands',
];

/** 要素 id：code ?? id ?? adm0_a3，再退到序列下标。 */
function featureIdOf(feature: MapFeature, index: number): string {
  const props = propsOf(feature);
  for (const key of ['code', 'id', 'adm0_a3'] as const) {
    const value = props[key];
    if (typeof value === 'string' && value !== '') return value;
  }
  return `#${index}`;
}

/**
 * isValid 门（SPEC-V2 §3）：country/province/sar/neighbor/scs_islands 内每个
 * (Multi)Polygon 要素都必须通过 jsts 2.7.1 IsValidOp。
 */
function checkPolygonValidity(layers: Record<BasemapLayer, MapCollection>, fail: Fail): void {
  for (const layer of VALIDITY_CHECK_LAYERS) {
    polygonFeatures(layers[layer]).forEach((feature, index) => {
      const problem = validityError(feature.geometry as ValidPolygonGeometry);
      if (!problem) return;
      const coordinate = problem.coordinate.map((value) => Math.round(value * 1e4) / 1e4);
      fail(
        layerFile(layer),
        `$.features[${index}]`,
        `${layer} 要素 ${featureIdOf(feature, index)} 无效面：${problem.message} 于 [${coordinate.join(', ')}]`,
      );
    });
  }
}

/**
 * make_valid 后的内陆洞门（SPEC-V2 §3）：checkCountryHoles 只看原始几何；
 * 本门在 make_valid 的国家面上逐个内环报错（自相触环藏着的水会变成实洞）。
 */
function checkCountryHolesAfterMakeValid(country: PolygonFeature, fail: Fail): void {
  const file = layerFile('country');
  let valid: ValidPolygonGeometry;
  try {
    valid = makeValid(country.geometry, file);
  } catch (error) {
    fail(file, '$', `make_valid 后内陆洞门无法运行：${errorMessage(error)}`);
    return;
  }
  if (countInteriorHoles(valid) === 0) return;
  const validFeature = {
    type: 'Feature',
    properties: {},
    geometry: valid,
  } as PolygonFeature;
  for (const ring of interiorRings(validFeature)) {
    const hole = holeFeature(ring);
    const areaKm2 = area(hole) / 1e6;
    const center = centroid(hole).geometry.coordinates;
    fail(
      file,
      '$',
      `make_valid 后内陆洞 [${center[0].toFixed(4)}, ${center[1].toFixed(4)}] ${areaKm2.toFixed(3)} km²`,
    );
  }
}

/** sidecar.validity：方法、修复记录、国家内环填充与修复后的内环数。 */
function checkValiditySidecar(sidecar: unknown, fail: Fail): void {
  if (!isRecord(sidecar)) return; // sidecar 形状由 checkSidecar 负责
  const validity = sidecar.validity;
  if (!isRecord(validity)) {
    fail(
      SIDECAR_FILE,
      '$.validity',
      'sidecar validity 须为对象（含 method、countryHolesFilled 与 countryHolesAfter）',
    );
    return;
  }
  if (typeof validity.method !== 'string' || validity.method.trim() === '') {
    fail(SIDECAR_FILE, '$.validity.method', 'sidecar validity.method 须为非空字符串');
  }
  if (validity.countryHolesAfter !== 0) {
    fail(
      SIDECAR_FILE,
      '$.validity.countryHolesAfter',
      `sidecar validity.countryHolesAfter 须为 0，实际 ${JSON.stringify(validity.countryHolesAfter ?? null)}`,
    );
  }
  const filled = validity.countryHolesFilled;
  if (!isRecord(filled)) {
    fail(
      SIDECAR_FILE,
      '$.validity.countryHolesFilled',
      `sidecar validity.countryHolesFilled 须为对象，实际 ${JSON.stringify(filled ?? null)}`,
    );
    return;
  }
  const at = '$.validity.countryHolesFilled';
  const count = gapNumber(fail, filled, 'count', `${at}.count`) ?? -1;
  gapNumber(fail, filled, 'areaKm2', `${at}.areaKm2`);
  const holes = filled.holes;
  const holeList = Array.isArray(holes) ? holes : undefined;
  if (!holeList) {
    fail(
      SIDECAR_FILE,
      `${at}.holes`,
      `validity.countryHolesFilled.holes 须为数组，实际 ${JSON.stringify(holes ?? null)}`,
    );
    return;
  }
  holeList.forEach((hole, index) => checkHoleEntry(fail, hole, `${at}.holes`, index));
  if (count >= 0 && holeList.length !== count) {
    fail(
      SIDECAR_FILE,
      `${at}.count`,
      `validity.countryHolesFilled.count 须与 holes 数量一致（${holeList.length}），实际 ${count}`,
    );
  }
}

/** LineString 要素的有限 [lon, lat] 坐标；不是 LineString 或坐标畸形时返回 undefined。 */
function lineCoordinates(feature: MapFeature): [number, number][] | undefined {
  const geometry = feature.geometry;
  if (geometry?.type !== 'LineString') return undefined;
  const coordinates = geometry.coordinates as unknown;
  if (
    !Array.isArray(coordinates) ||
    coordinates.length < 2 ||
    !coordinates.every(
      (coordinate) =>
        Array.isArray(coordinate) &&
        coordinate.length === 2 &&
        coordinate.every((value) => typeof value === 'number' && Number.isFinite(value)),
    )
  ) {
    return undefined;
  }
  return coordinates as [number, number][];
}

/** 两个 [lon, lat] 的大圆距离（km），用于 undetermined 段端点核对。 */
function endpointDistanceKm(a: [number, number], b: [number, number]): number {
  return distance(point(a), point(b), { units: 'kilometers' });
}

/** 重绘国界与标准地图读数的最大允许偏离（km，BM-7）。 */
export const BORDER_GEOMETRY_TOLERANCE_KM = 0.05;

/** 旧线顶点须离新线超过此距离，才纳入“旧线回潮”检查（km）。 */
const OLD_BORDER_MIN_KM = 0.5;

/** 旧线顶点在 border 图层中重现的判定距离（km）。 */
const OLD_BORDER_MATCH_KM = 0.01;

const KM_PER_DEG_LON = 111.32;
const KM_PER_DEG_LAT = 110.574;

/** Local equirectangular projection around lat0, in km (BM-7 distance model). */
function projectKm([lon, lat]: [number, number], lat0: number): [number, number] {
  const cosLat = Math.cos((lat0 * Math.PI) / 180);
  return [lon * KM_PER_DEG_LON * cosLat, lat * KM_PER_DEG_LAT];
}

function referenceLat(lines: readonly (readonly [number, number][])[]): number {
  let sum = 0;
  let count = 0;
  for (const line of lines) {
    for (const [, lat] of line) {
      sum += lat;
      count += 1;
    }
  }
  return count === 0 ? 0 : sum / count;
}

/** Distance (km) from p to segment a–b under the local equirectangular model. */
function pointToSegmentKm(
  p: [number, number],
  a: [number, number],
  b: [number, number],
  lat0: number,
): number {
  const [px, py] = projectKm(p, lat0);
  const [ax, ay] = projectKm(a, lat0);
  const [bx, by] = projectKm(b, lat0);
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  let t = lengthSquared === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / lengthSquared;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Distance (km) from p to the nearest segment of a polyline. */
function pointToPolylineKm(
  p: [number, number],
  line: readonly [number, number][],
  lat0: number,
): number {
  if (line.length === 0) return Number.POSITIVE_INFINITY;
  if (line.length === 1) {
    const [px, py] = projectKm(p, lat0);
    const [qx, qy] = projectKm(line[0], lat0);
    return Math.hypot(px - qx, py - qy);
  }
  let best = Number.POSITIVE_INFINITY;
  for (let index = 0; index + 1 < line.length; index += 1) {
    best = Math.min(best, pointToSegmentKm(p, line[index], line[index + 1], lat0));
  }
  return best;
}

/** Distance (km) between two [lon, lat] points under the local model. */
function pointDistanceKm(a: [number, number], b: [number, number], lat0: number): number {
  const [ax, ay] = projectKm(a, lat0);
  const [bx, by] = projectKm(b, lat0);
  return Math.hypot(ax - bx, ay - by);
}

/**
 * Discrete, symmetric Hausdorff distance (km) between two polylines: every
 * vertex of either line is measured to the other line's segments with the
 * local equirectangular model (BM-7).
 */
export function polylineHausdorffKm(
  a: readonly [number, number][],
  b: readonly [number, number][],
): number {
  if (a.length === 0 || b.length === 0) return Number.POSITIVE_INFINITY;
  const lat0 = referenceLat([a, b]);
  let forward = 0;
  for (const vertex of a) {
    forward = Math.max(forward, pointToPolylineKm(vertex, b, lat0));
  }
  let backward = 0;
  for (const vertex of b) {
    backward = Math.max(backward, pointToPolylineKm(vertex, a, lat0));
  }
  return Math.max(forward, backward);
}

function featureGeometryVertices(feature: MapFeature): [number, number][] {
  const geometry = feature.geometry;
  if (geometry?.type === 'LineString') {
    return geometry.coordinates as [number, number][];
  }
  if (geometry?.type === 'MultiLineString') {
    return (geometry.coordinates as [number, number][][]).flat();
  }
  return [];
}

function reviewParts(review: string): { path: string; anchor: string } {
  const hash = review.indexOf('#');
  return hash < 0
    ? { path: review, anchor: '' }
    : { path: review.slice(0, hash), anchor: review.slice(hash + 1) };
}

function hasReviewAnchor(text: string, anchor: string): boolean {
  const heading = `## ${anchor}`;
  return text.split(/\r?\n/).some((line) => line === heading || line.startsWith(`${heading}：`));
}

/** BM-7 gate: required sections, provenance, review and border-layer redraw consistency. */
export function checkBorderGeometry(input: BasemapInput, fail: Fail): void {
  const sectionFile = BORDER_GEOMETRY_FILE;
  const borderFile = layerFile('border');
  const sectionsById = new Map(input.borderGeometry.map((section) => [section.id, section]));
  const borderVertices = input.layers.border.features.flatMap((feature) =>
    featureGeometryVertices(feature),
  );

  for (const id of BORDER_GEOMETRY_REQUIRED_IDS) {
    const section = sectionsById.get(id);
    if (!section) {
      fail(sectionFile, `$.features:${id}`, `BM-7 缺少国界段 ${id}`);
      continue;
    }
    const at = `$.features:${id}`;
    if (section.source !== BORDER_GEOMETRY_SOURCE) {
      fail(sectionFile, `${at}.source`, `BM-7 ${id} source 须为 ${BORDER_GEOMETRY_SOURCE}`);
    }
    if (section.reviewed !== true) {
      fail(sectionFile, `${at}.reviewed`, `BM-7 ${id} 未签核`);
    }
    const { path, anchor } = reviewParts(section.review);
    const text = input.borderGeometryReviews[path];
    if (text === undefined || text === null) {
      fail(sectionFile, `${at}.review`, `BM-7 ${id} review 文件不存在`);
    } else if (!hasReviewAnchor(text, anchor)) {
      fail(sectionFile, `${at}.review`, `BM-7 ${id} review 锚点不存在`);
    }
    if (!section.tracedFrom.includes('GS(2023)2767号')) {
      fail(sectionFile, `${at}.tracedFrom`, `BM-7 ${id} tracedFrom 须注明 GS(2023)2767号`);
    }

    const matches = input.layers.border.features.filter(
      (feature) => propsOf(feature).geometrySegment === id,
    );
    if (matches.length === 0) {
      fail(borderFile, `$.geometrySegment:${id}`, `BM-7 ${id} border 图层没有该段`);
      continue;
    }
    for (const [index, feature] of matches.entries()) {
      const props = propsOf(feature);
      const featureAt = `$.geometrySegment:${id}[${index}]`;
      if (props.geometrySource !== BORDER_GEOMETRY_SOURCE) {
        fail(borderFile, featureAt, `BM-7 ${id} geometrySource 错误`);
      }
      if (props.geometryReview !== section.review) {
        fail(borderFile, featureAt, `BM-7 ${id} geometryReview 错误`);
      }
      if (props.adm0_a3 !== section.adm0_a3) {
        fail(borderFile, featureAt, `BM-7 ${id} adm0_a3 错误`);
      }
    }

    const redrawn = matches.flatMap((feature) => featureGeometryVertices(feature));
    if (redrawn.length > 0) {
      const drift = polylineHausdorffKm(redrawn, section.line);
      if (drift > BORDER_GEOMETRY_TOLERANCE_KM) {
        fail(
          borderFile,
          `$.geometrySegment:${id}`,
          `BM-7 ${id} border 几何偏离标准地图读数 ${drift.toFixed(3)} km（容差 ${BORDER_GEOMETRY_TOLERANCE_KM} km）`,
        );
      }
    }

    const lat0 = referenceLat([section.line, section.replaces]);
    const stale = section.replaces.find(
      (vertex) =>
        pointToPolylineKm(vertex, section.line, lat0) > OLD_BORDER_MIN_KM &&
        borderVertices.some(
          (borderVertex) => pointDistanceKm(borderVertex, vertex, lat0) < OLD_BORDER_MATCH_KM,
        ),
    );
    if (stale) {
      fail(
        borderFile,
        `$.geometrySegment:${id}`,
        `BM-7 ${id} border 仍含被替换的旧国界顶点 [${stale[0]}, ${stale[1]}]`,
      );
    }
  }
}

/** 度分秒（°′″，可选 E/N 尾注）解析：返回十进制度，秒位照文照算（60 允许）。 */
function dmsToDegrees(dms: string): number | undefined {
  const match = /^(\d+)°(\d+)′(\d+)″([EN])?$/.exec(dms);
  if (!match) return undefined;
  return Number(match[1]) + Number(match[2]) / 60 + Number(match[3]) / 3600;
}

/** BM-7 地名门（border-names.yaml）：公告来源勾稽、度分秒换算核对、点位归属与藏南框面积。 */
export function checkBorderNames(input: BasemapInput, fail: Fail): void {
  const file = BORDER_NAMES_FILE;
  const names = input.borderNames;
  const sources = names.sources;
  const zangnan = names.zangnan;
  const westSector = names.westSector;
  const frame = names.zangnanFrame;

  for (const batch of ZANGNAN_REQUIRED_BATCHES) {
    const matches = sources.filter((source) => source.batch === batch);
    if (matches.length !== 1) {
      fail(file, `$.sources:${batch}`, `BM-7 地名 缺少民政部第${batch}批来源`);
    }
  }

  const sourceIds = new Set(sources.map((source) => source.id));
  for (const source of sources) {
    const at = `$.sources:${source.id}`;
    let parsed: URL | undefined;
    try {
      parsed = new URL(source.url);
    } catch {
      parsed = undefined;
    }
    if (
      !parsed ||
      parsed.protocol !== 'https:' ||
      !(BORDER_NAME_SOURCE_HOSTS as readonly string[]).includes(parsed.hostname)
    ) {
      fail(file, `${at}.url`, `BM-7 地名 ${source.id} url 须为外交部或民政部官网 https 链接`);
    }
    if (!/^[0-9a-f]{64}$/.test(source.sha256)) {
      fail(file, `${at}.sha256`, `BM-7 地名 ${source.id} sha256 格式错误`);
    } else if (
      ZANGNAN_BATCH_SHA256[source.batch] !== undefined &&
      source.sha256 !== ZANGNAN_BATCH_SHA256[source.batch]
    ) {
      fail(
        file,
        `${at}.sha256`,
        `BM-7 地名 ${source.id} 第${source.batch}批 sha256 与已核原件不符`,
      );
    }
    if (!(ZANGNAN_REQUIRED_BATCHES as readonly number[]).includes(source.batch)) {
      fail(file, at, `BM-7 地名 ${source.id} 第${source.batch}批不在已核批次清单内`);
    } else if (source.count !== ZANGNAN_BATCH_COUNTS[source.batch]) {
      fail(
        file,
        at,
        `BM-7 地名 ${source.id} 第${source.batch}批公告条数 ${source.count} 与已核 ${ZANGNAN_BATCH_COUNTS[source.batch]} 条不符`,
      );
    }
    const entries = zangnan.filter((entry) => entry.source === source.id);
    if (entries.length !== source.count) {
      fail(
        file,
        at,
        `BM-7 地名 ${source.id} 条目数 ${entries.length} 与公告 ${source.count} 条不符`,
      );
    }
    const seqs = entries.map((entry) => entry.seq).sort((a, b) => a - b);
    if (seqs.some((seq, index) => seq !== index + 1)) {
      fail(file, at, `BM-7 地名 ${source.id} 序号不连续`);
    }
  }

  const seenIds = new Set<string>();
  for (const entry of zangnan) {
    const at = `$.zangnan:${entry.id}`;
    if (seenIds.has(entry.id)) {
      fail(file, at, `BM-7 地名 ${entry.id} id 重复`);
    }
    seenIds.add(entry.id);
    if (!sourceIds.has(entry.source)) {
      fail(file, at, `BM-7 地名 ${entry.id} 来源不是民政部公告`);
    }
    if (entry.lonDMS === null) {
      if (
        entry.latDMS !== null ||
        entry.lon !== null ||
        entry.lat !== null ||
        entry.position !== '具体位置见附图'
      ) {
        fail(file, at, `BM-7 地名 ${entry.id} 无公布坐标却给了经纬度`);
      }
      continue;
    }
    if (entry.latDMS === null || entry.lon === null || entry.lat === null) {
      fail(file, at, `BM-7 地名 ${entry.id} 坐标不完整`);
      continue;
    }
    const lonDms = dmsToDegrees(entry.lonDMS);
    const latDms = dmsToDegrees(entry.latDMS);
    if (lonDms === undefined || latDms === undefined) {
      fail(file, at, `BM-7 地名 ${entry.id} 度分秒格式错误`);
      continue;
    }
    if (Math.abs(lonDms - entry.lon) > 1e-6 || Math.abs(latDms - entry.lat) > 1e-6) {
      fail(file, at, `BM-7 地名 ${entry.id} 经纬度与度分秒不符`);
    }
  }

  for (const section of WEST_SECTOR_REQUIRED_SECTIONS) {
    if (!westSector.some((entry) => entry.section === section)) {
      fail(file, `$.westSector:${section}`, `BM-7 地名 缺少 ${section} 显示点`);
    }
  }
  for (const entry of westSector) {
    const at = `$.westSector:${entry.id}`;
    const reasonFilled = entry.reason.trim() !== '';
    if (entry.sourceRef.trim() === '') {
      fail(file, at, `BM-7 地名 ${entry.id} 缺少 sourceRef`);
    }
    const shiftKm = pointDistanceKm(entry.sourcePoint, entry.point, entry.point[1]);
    if (shiftKm > BM7_GEOREF_MAX_KM) {
      fail(
        file,
        at,
        `BM-7 地名 ${entry.id} 移动 ${shiftKm.toFixed(2)} km，超过配准误差上限 ${BM7_GEOREF_MAX_KM} km`,
      );
    }
    const samePoint =
      entry.point[0] === entry.sourcePoint[0] && entry.point[1] === entry.sourcePoint[1];
    if (!entry.moved) {
      if (!samePoint) {
        fail(file, at, `BM-7 地名 ${entry.id} moved=false 但点位与原点不同`);
      }
      if (!reasonFilled) {
        fail(file, at, `BM-7 地名 ${entry.id} 移动点须写明原因`);
      }
    } else if (!reasonFilled || samePoint) {
      fail(file, at, `BM-7 地名 ${entry.id} 移动点须写明原因`);
    }
  }

  if (frame.toleranceKm2 <= 0 || frame.toleranceKm2 > 50) {
    fail(file, '$.zangnanFrame', 'BM-7 藏南框 toleranceKm2 须在 (0, 50] 内');
  }

  const country = polygonFeatures(input.layers.country)[0];
  if (!country) return;

  const rings = polygonParts(country).flat();
  const provinces = polygonFeatures(input.layers.province);
  const neighbors = polygonFeatures(input.layers.neighbor);
  const checkPlaced = (
    id: string,
    name: string,
    at: string,
    provinceCode: string,
    lonLat: [number, number],
  ): void => {
    if (!booleanPointInPolygon(lonLat, country)) {
      fail(file, at, `BM-7 地名 ${id} ${name} 不在中国面内`);
    } else {
      const insideKm = Math.min(...rings.map((ring) => pointToPolylineKm(lonLat, ring, lonLat[1])));
      if (insideKm < BORDER_NAME_MIN_INSIDE_KM) {
        fail(
          file,
          at,
          `BM-7 地名 ${id} ${name} 距国界 ${insideKm.toFixed(2)} km，须在内侧且 ≥ ${BORDER_NAME_MIN_INSIDE_KM} km`,
        );
      }
    }
    const province = provinces.find((candidate) => propsOf(candidate).code === provinceCode);
    if (!province || !booleanPointInPolygon(lonLat, province)) {
      fail(file, at, `BM-7 地名 ${id} ${name} 不在省面 ${provinceCode} 内`);
    }
    if (neighbors.some((neighbor) => booleanPointInPolygon(lonLat, neighbor))) {
      fail(file, at, `BM-7 地名 ${id} ${name} 落在邻国面内`);
    }
  };

  for (const entry of zangnan) {
    if (entry.lon === null || entry.lat === null) continue;
    checkPlaced(entry.id, entry.name, `$.zangnan:${entry.id}`, 'CN-XZ', [entry.lon, entry.lat]);
  }
  for (const entry of westSector) {
    checkPlaced(entry.id, entry.name, `$.westSector:${entry.id}`, entry.province, entry.point);
  }

  const frameBox = bboxPolygon(frame.bbox);
  const shared = intersect(polygonCollection([frameBox, country]));
  const frameAreaKm2 = shared ? area(shared) / 1e6 : 0;
  if (Math.abs(frameAreaKm2 - frame.chinaAreaKm2) > frame.toleranceKm2) {
    fail(
      file,
      '$.zangnanFrame',
      `BM-7 藏南框内中国面面积 ${frameAreaKm2.toFixed(1)} km² 与记录 ${frame.chinaAreaKm2} km² 相差超过 ${frame.toleranceKm2} km²`,
    );
  }
}

function checkBorderLayer(
  country: PolygonFeature | undefined,
  layers: Record<BasemapLayer, MapCollection>,
  borderLineTypes: BorderLineTypes,
  fail: Fail,
): void {
  const file = layerFile('border');
  const features = layers.border.features;
  if (features.length === 0) {
    fail(file, '$', 'border 要素为空：国界线只从中国面边界生成，至少需要 1 个要素');
  }
  if (!country) return;

  const countryKeys = new Set<string>();
  const adjacentPairs = new Set<string>();
  for (const part of polygonParts(country)) {
    for (const ring of part) {
      const keys = ring.map((vertex) => vertKey(vertex as [number, number]));
      for (const key of keys) countryKeys.add(key);
      for (let i = 0; i < keys.length; i += 1) {
        const keyA = keys[i];
        const keyB = keys[(i + 1) % keys.length];
        adjacentPairs.add(`${keyA}>${keyB}`);
        adjacentPairs.add(`${keyB}>${keyA}`);
      }
    }
  }

  const neighborKeys = new Map<string, Set<string>>();
  for (const neighbor of polygonFeatures(layers.neighbor)) {
    const adm0_a3 = propsOf(neighbor).adm0_a3;
    if (typeof adm0_a3 !== 'string') continue;
    const set = neighborKeys.get(adm0_a3) ?? new Set<string>();
    for (const part of polygonParts(neighbor)) {
      for (const ring of part) {
        for (const vertex of ring) set.add(vertKey(vertex));
      }
    }
    neighborKeys.set(adm0_a3, set);
  }

  const segmentsById = new Map(borderLineTypes.segments.map((segment) => [segment.id, segment]));

  features.forEach((feature, index) => {
    const props = propsOf(feature);
    const at = `$.features[${index}]`;
    const kind = props.kind;
    if (typeof kind !== 'string' || !BORDER_KINDS.includes(kind as BorderKind)) {
      fail(
        file,
        `${at}.kind`,
        `border kind 须为 ${BORDER_KINDS.join('、')} 之一，实际 ${JSON.stringify(kind)}`,
      );
    }
    if (props.lineTypeVerified !== true) {
      fail(
        file,
        `${at}.lineTypeVerified`,
        `border lineTypeVerified 须为 true，实际 ${JSON.stringify(props.lineTypeVerified)}`,
      );
    }
    if (props.lineTypeSource !== borderLineTypes.source.primary) {
      fail(
        file,
        `${at}.lineTypeSource`,
        `border lineTypeSource 须为 ${borderLineTypes.source.primary}，实际 ${JSON.stringify(
          props.lineTypeSource,
        )}`,
      );
    }
    if (kind === 'undetermined-border') {
      const segmentId = props.lineTypeSegment;
      const segment = typeof segmentId === 'string' ? segmentsById.get(segmentId) : undefined;
      if (!segment) {
        fail(
          file,
          `${at}.lineTypeSegment`,
          `undetermined-border 要素 lineTypeSegment 须对应配置中的 segment，实际 ${JSON.stringify(
            segmentId ?? null,
          )}`,
        );
      } else if (props.adm0_a3 !== segment.adm0_a3) {
        fail(
          file,
          `${at}.adm0_a3`,
          `undetermined-border 要素 ${segment.id} adm0_a3 须为 ${segment.adm0_a3}，实际 ${JSON.stringify(
            props.adm0_a3 ?? null,
          )}`,
        );
      } else {
        const coordinates = lineCoordinates(feature);
        if (coordinates) {
          const first = coordinates[0];
          const last = coordinates[coordinates.length - 1];
          // 首尾两个顶点分别落在 from/to 的 maxSnapKm 以内（首→from 且尾→to，或反向；
          // 两端不能都只靠近同一个端点）。
          const forward = Math.max(
            endpointDistanceKm(first, segment.from),
            endpointDistanceKm(last, segment.to),
          );
          const backward = Math.max(
            endpointDistanceKm(first, segment.to),
            endpointDistanceKm(last, segment.from),
          );
          const reversed = backward < forward;
          const firstKm = endpointDistanceKm(first, reversed ? segment.to : segment.from);
          const lastKm = endpointDistanceKm(last, reversed ? segment.from : segment.to);
          if (firstKm > borderLineTypes.maxSnapKm || lastKm > borderLineTypes.maxSnapKm) {
            fail(
              file,
              at,
              `undetermined-border 要素 ${segment.id} 首尾顶点偏离 segment from/to 超过 maxSnapKm ` +
                `${borderLineTypes.maxSnapKm} km（首端 ${firstKm.toFixed(3)} km，尾端 ${lastKm.toFixed(3)} km）`,
            );
          }
        }
      }
    } else if (kind === 'land-border' && props.lineTypeSegment !== undefined) {
      fail(
        file,
        `${at}.lineTypeSegment`,
        `land-border 要素不得携带 lineTypeSegment，实际 ${JSON.stringify(props.lineTypeSegment)}`,
      );
    }
    // 逐要素只报第一条问题（几何 → 出界 → 弦 → 邻国顶点）。
    const problem = borderFeatureProblem(feature, countryKeys, adjacentPairs, neighborKeys);
    if (problem !== undefined) {
      fail(file, at, problem);
    }
  });

  for (const segment of borderLineTypes.segments) {
    const matches = features.filter((feature) => propsOf(feature).lineTypeSegment === segment.id);
    if (matches.length !== 1) {
      fail(
        file,
        `$.lineTypeSegment:${segment.id}`,
        `config segment ${segment.id} 须恰好对应 1 个 border 要素，实际 ${matches.length}`,
      );
    }
  }
}

function borderFeatureProblem(
  feature: MapFeature,
  countryKeys: Set<string>,
  adjacentPairs: Set<string>,
  neighborKeys: Map<string, Set<string>>,
): string | undefined {
  const geometry = feature.geometry;
  let parts: [number, number][][];
  if (geometry?.type === 'LineString') {
    parts = [geometry.coordinates as [number, number][]];
  } else if (geometry?.type === 'MultiLineString') {
    parts = geometry.coordinates as [number, number][][];
  } else {
    parts = [];
  }
  if (parts.length === 0 || parts.some((part) => part.length < 2)) {
    return `border 几何须为 LineString/MultiLineString 且各段至少 2 个顶点，实际 ${JSON.stringify(
      geometry?.type ?? null,
    )}`;
  }
  for (const part of parts) {
    for (const vertex of part) {
      const key = vertKey(vertex);
      if (!countryKeys.has(key)) return `border 顶点 ${key} 不来自中国面边界`;
    }
  }
  const adm0_a3 = String(propsOf(feature).adm0_a3 ?? '');
  for (const part of parts) {
    for (let i = 0; i + 1 < part.length; i += 1) {
      const keyA = vertKey(part[i]);
      const keyB = vertKey(part[i + 1]);
      if (!adjacentPairs.has(`${keyA}>${keyB}`)) {
        return `border 段 ${keyA}→${keyB} 两端点须是中国面同一环上的相邻顶点，实际不相接（不得出现弦）`;
      }
    }
  }
  const keys = neighborKeys.get(adm0_a3);
  if (!keys) {
    return `border 顶点核对失败：邻国层缺少 adm0_a3 为 ${adm0_a3} 的要素`;
  }
  for (const part of parts) {
    for (const vertex of part) {
      const key = vertKey(vertex);
      if (!keys.has(key)) {
        return `border 顶点 ${key} 不在 adm0_a3 ${adm0_a3} 的邻国要素顶点中（${VERTEX_TOLERANCE_DEG}° 键）`;
      }
    }
  }
  return undefined;
}

function checkDashLayer(
  layer: MapCollection,
  dash9: readonly Dash9Feature[],
  dash10: Dash10Feature,
  fail: Fail,
): void {
  const file = layerFile('dash');
  const features = layer.features;
  if (features.length !== 10) {
    fail(file, '$', `dash 须恰好 10 个要素（9 段手描 + ${DASH10_ID}），实际 ${features.length}`);
  }
  features.forEach((feature, index) => {
    const props = propsOf(feature);
    const id = props.id;
    if ((typeof id === 'string' && id.startsWith('dash:ne-')) || props.source === 'naturalearth') {
      fail(
        file,
        `$.features[${index}]`,
        `dash 不得包含 Natural Earth 断续线要素（id ${JSON.stringify(id)}，source ${JSON.stringify(props.source)}）`,
      );
    }
  });
  for (let seq = 1; seq <= 9; seq += 1) {
    const id = `dash:${seq}`;
    const matches = features.filter((item) => propsOf(item).id === id);
    if (matches.length !== 1) {
      fail(file, '$', `dash 须恰好 1 个 ${id} 要素，实际 ${matches.length}`);
      continue;
    }
    const feature = matches[0];
    const props = propsOf(feature);
    const expected = dash9.find((item) => item.properties.seq === seq);
    if (!expected) {
      fail(file, `$.${id}`, `${id} 在 input.dash9 中没有对应的第 ${seq} 段`);
    } else {
      if (JSON.stringify(feature.geometry) !== JSON.stringify(expected.geometry)) {
        fail(file, `$.${id}`, `${id} geometry 须与 input.dash9 第 ${seq} 段一致`);
      }
      if (props.reviewed !== expected.properties.reviewed) {
        fail(
          file,
          `$.${id}.reviewed`,
          `${id} reviewed 须与 input.dash9 第 ${seq} 段一致（${JSON.stringify(
            expected.properties.reviewed,
          )}），实际 ${JSON.stringify(props.reviewed)}`,
        );
      }
      if (props.confidence !== expected.properties.confidence) {
        fail(
          file,
          `$.${id}.confidence`,
          `${id} confidence 须与 input.dash9 第 ${seq} 段一致（${JSON.stringify(
            expected.properties.confidence,
          )}），实际 ${JSON.stringify(props.confidence)}`,
        );
      }
    }
    if (props.source !== 'dash9') {
      fail(file, `$.${id}.source`, `${id} source 须为 dash9，实际 ${JSON.stringify(props.source)}`);
    }
    if (props.seq !== seq) {
      fail(file, `$.${id}.seq`, `${id} seq 须为 ${seq}，实际 ${JSON.stringify(props.seq)}`);
    }
    if (props.method !== 'hand-drawn') {
      fail(
        file,
        `$.${id}.method`,
        `${id} method 须为 hand-drawn，实际 ${JSON.stringify(props.method)}`,
      );
    }
    const type = feature.geometry?.type;
    if (type !== 'LineString') {
      fail(file, `$.${id}`, `${id} 几何须为 LineString，实际 ${JSON.stringify(type ?? null)}`);
    }
  }
  const tenths = features.filter((feature) => propsOf(feature).id === DASH10_ID);
  if (tenths.length !== 1) {
    fail(file, '$', `dash 须恰好 1 个 ${DASH10_ID} 要素，实际 ${tenths.length}`);
  } else {
    const feature = tenths[0];
    const props = propsOf(feature);
    if (JSON.stringify(feature.geometry) !== JSON.stringify(dash10.geometry)) {
      fail(file, `$.${DASH10_ID}`, `${DASH10_ID} geometry 须与 input.dash10.geometry 一致`);
    }
    if (props.source !== 'dash10') {
      fail(
        file,
        `$.${DASH10_ID}.source`,
        `${DASH10_ID} source 须为 dash10，实际 ${JSON.stringify(props.source)}`,
      );
    }
    if (props.seq !== 10) {
      fail(
        file,
        `$.${DASH10_ID}.seq`,
        `${DASH10_ID} seq 须为 10，实际 ${JSON.stringify(props.seq)}`,
      );
    }
    if (props.method !== 'hand-drawn') {
      fail(
        file,
        `$.${DASH10_ID}.method`,
        `${DASH10_ID} method 须为 hand-drawn，实际 ${JSON.stringify(props.method)}`,
      );
    }
    if (props.reviewed !== dash10.properties.reviewed) {
      fail(
        file,
        `$.${DASH10_ID}.reviewed`,
        `${DASH10_ID} reviewed 须与 input.dash10 一致（${JSON.stringify(
          dash10.properties.reviewed,
        )}），实际 ${JSON.stringify(props.reviewed)}`,
      );
    }
  }
  if (typeof dash10.properties.reviewed !== 'boolean') {
    fail(file, '$.dash10', 'dash10.reviewed 须为布尔值');
  }
}

function checkSidecar(
  sidecar: unknown,
  dash9: readonly Dash9Feature[],
  dash10: Dash10Feature,
  fail: Fail,
): void {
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
    for (const source of sidecar.sources) {
      if (!isRecord(source) || typeof source.id !== 'string') continue;
      if (source.id === 'prc-baselines' && source.note !== PRC_BASELINES_NOTE) {
        fail(SIDECAR_FILE, '$.sources', 'sidecar 来源 prc-baselines 缺少 PD 范围说明（note）');
      }
      if (source.id === 'fujian-mzt-xzqh-2025' && source.note !== FUJIAN_XZQH_NOTE) {
        fail(
          SIDECAR_FILE,
          '$.sources',
          'sidecar 来源 fujian-mzt-xzqh-2025 缺少 PD 范围说明（note）',
        );
      }
    }
  }
  if (typeof sidecar.builtAt !== 'string' || Number.isNaN(Date.parse(sidecar.builtAt))) {
    fail(
      SIDECAR_FILE,
      '$.builtAt',
      `sidecar builtAt 须为可解析的 ISO 时间字符串，实际 ${JSON.stringify(sidecar.builtAt)}`,
    );
  }
  if (sidecar.script !== 'scripts/build/basemap.ts') {
    fail(
      SIDECAR_FILE,
      '$.script',
      `sidecar script 须为 scripts/build/basemap.ts，实际 ${JSON.stringify(sidecar.script)}`,
    );
  }
  const dash9Sidecar = sidecar.dash9;
  const expectedDash9 = {
    method: 'hand-drawn',
    reviewed: dash9.every((feature) => feature.properties.reviewed === true),
  };
  if (
    !isRecord(dash9Sidecar) ||
    Object.keys(dash9Sidecar).length !== Object.keys(expectedDash9).length ||
    dash9Sidecar.method !== expectedDash9.method ||
    dash9Sidecar.reviewed !== expectedDash9.reviewed
  ) {
    fail(
      SIDECAR_FILE,
      '$.dash9',
      `sidecar dash9 须与 input.dash9 一致（${JSON.stringify(
        expectedDash9,
      )}），实际 ${JSON.stringify(dash9Sidecar)}`,
    );
  }
  const dash10Sidecar = sidecar.dash10;
  const expectedDash10 = { method: dash10.properties.method, reviewed: dash10.properties.reviewed };
  if (
    !isRecord(dash10Sidecar) ||
    Object.keys(dash10Sidecar).length !== Object.keys(expectedDash10).length ||
    dash10Sidecar.method !== expectedDash10.method ||
    dash10Sidecar.reviewed !== expectedDash10.reviewed
  ) {
    fail(
      SIDECAR_FILE,
      '$.dash10',
      `sidecar dash10 须与 input.dash10.properties 一致（${JSON.stringify(
        expectedDash10,
      )}），实际 ${JSON.stringify(dash10Sidecar)}`,
    );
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
    if (!lines.includes(REQUIRED_ATTRIBUTION_LINE)) {
      fail(SIDECAR_FILE, '$.attribution', `attribution 缺少署名行：“${REQUIRED_ATTRIBUTION_LINE}”`);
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

/** coast：NE 海岸线裁剪输出，非空且每要素为 (Multi)LineString。 */
function checkCoastLayer(layers: Record<BasemapLayer, MapCollection>, fail: Fail): void {
  const file = layerFile('coast');
  const features = layers.coast.features;
  if (features.length === 0) {
    fail(file, '$', 'coast 无要素：须为 NE 海岸线裁剪结果，不能为空');
  }
  features.forEach((feature, index) => {
    const type = feature.geometry?.type;
    if (type !== 'LineString' && type !== 'MultiLineString') {
      fail(
        file,
        `$.features[${index}]`,
        `coast 要素几何须为 LineString/MultiLineString，实际 ${JSON.stringify(type)}`,
      );
    }
  });
}

/**
 * 展示层 land 门（PR #17 复审）：
 * 1. land 非空且每要素为 (Multi)Polygon；
 * 2. 每块 ≥ 1 km² 的基线岛面（scs_islands 的 Polygon 要素）被 land 覆盖的
 *    面积比例 ≤ 5%——基线围成的海域不得作为陆地填色。面积 < 1 km² 的基线面
 *    不考察比例（赤尾屿基线面 ≈ 0.2 km²，钓鱼岛附近的真实 NE 岛片合计
 *    ≈ 0.23 km²，岛内陆地占比本就接近 100%；交叠面积恒 ≤ 基线面面积，此
 *    档无检查意义）；
 * 3. LAND_POINTS 每个点必须落在 land 内；
 * 4. area(land) < area(country)（country/province 含基线岛面，land 不含）；
 * 5. islands.yaml 中每个 pointKind === 'ne-land' 的代表点必须落在 land 内
 *    （NE 岛屿陆地已并入 land，代表点不得只在基线岛面内）。
 * 问题超过 20 处时只列前 20 处并给一条汇总（与其他门一致）。
 */
function checkLandLayer(input: BasemapInput, fail: Fail): void {
  const file = layerFile('land');
  const features = input.layers.land.features;
  if (features.length === 0) {
    fail(file, '$', 'land 无要素：陆地填色层不能为空');
    return;
  }
  const geometryErrors = features
    .map((feature, index) => ({ index, type: feature.geometry?.type }))
    .filter(({ type }) => type !== 'Polygon' && type !== 'MultiPolygon')
    .slice(0, 20);
  geometryErrors.forEach(({ index, type }) => {
    fail(
      file,
      `$.features[${index}]`,
      `land 要素几何须为 (Multi)Polygon，实际 ${JSON.stringify(type)}`,
    );
  });
  if (geometryErrors.length > 0) return;

  const problems: string[] = [];
  const landFeatures = polygonFeatures(input.layers.land);
  const baselines = input.layers.scs_islands.features.filter(
    (feature): feature is PolygonFeature => feature.geometry?.type === 'Polygon',
  );
  baselines.forEach((baseline, index) => {
    const baselineArea = area(baseline);
    if (baselineArea / 1e6 < 1) return;
    let sharedM2 = 0;
    for (const land of landFeatures) {
      const shared = intersect(polygonCollection([land, baseline]));
      if (shared) sharedM2 += area(shared);
    }
    const pct = (sharedM2 / baselineArea) * 100;
    if (pct <= 5) return;
    const id = `${propsOf(baseline).id ?? `#${index}`}`;
    problems.push(
      `land 覆盖基线岛面 ${id} 的 ${pct.toFixed(1)}%（> 5%）：领海基线围成的海域不得作为陆地填色`,
    );
  });
  for (const landPoint of LAND_POINTS) {
    const inside = landFeatures.some((land) => booleanPointInPolygon(landPoint.lonLat, land));
    if (!inside) {
      problems.push(
        `land 缺少陆地点 ${landPoint.name}（[${landPoint.lonLat.join(', ')}]；来源：${landPoint.source}）`,
      );
    }
  }
  for (const entry of input.islands) {
    if (entry.pointKind !== 'ne-land' || !entry.point) continue;
    const lonLat = entry.point;
    const inside = landFeatures.some((land) => booleanPointInPolygon(lonLat, land));
    if (!inside) {
      problems.push(
        `land 缺少岛屿代表点 ${entry.id}（[${lonLat.join(', ')}]；来源：${entry.pointSource ?? '(无)'}）`,
      );
    }
  }
  const landKm2 = landFeatures.reduce((sum, land) => sum + area(land), 0) / 1e6;
  const countryKm2 =
    polygonFeatures(input.layers.country).reduce((sum, country) => sum + area(country), 0) / 1e6;
  if (!(landKm2 < countryKm2)) {
    problems.push(
      `land 面积 ${landKm2.toFixed(1)} km² 不小于 country 面积 ${countryKm2.toFixed(1)} km²：land 不得包含领海基线围成的海域`,
    );
  }
  for (const message of problems.slice(0, 20)) fail(file, '$', message);
  if (problems.length > 20) {
    fail(file, '$', `land 共 ${problems.length} 处问题，仅列出前 20 处`);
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

export function checkBasemap(
  input: BasemapInput,
  options: { buildKind?: BuildKind } = {},
): Issue[] {
  const issues: Issue[] = [];
  const fail: Fail = (file, path, message) => {
    issues.push({ level: 'error', file, path, message });
  };

  const country = checkCountryLayer(input.layers, fail);
  const countryParts = country ? polygonParts(country) : [];

  checkLandPoints(input.layers, country, fail);
  checkPolygonValidity(input.layers, fail);
  checkLandLayer(input, fail);
  checkProvinceLayer(input.layers, fail);
  checkSarLayer(input.layers, fail);
  checkNoTaiwanCountry(input.layers, fail);
  checkSimplifiedNames(input.layers, fail);
  checkIslandIds(input, fail);
  checkIslandBaselinePolygons(input, countryParts, fail);
  checkIslandExistenceOnly(input, fail);
  checkIslandFeatureProvinces(input, fail);
  checkIslandProvinces(input, fail);
  checkIslandAssertPoints(input.layers, country, fail);
  checkIslandPoints(input, fail);
  checkNearAssertPoints(input.layers, fail);

  if (country) {
    checkCountryHoles(country, fail);
    checkCountryHolesAfterMakeValid(country, fail);
    const countryBBox = bbox(country);
    const neighbors = polygonFeatures(input.layers.neighbor).filter((neighbor) =>
      bboxesIntersect(bbox(neighbor), countryBBox),
    );
    checkOverlap(country, neighbors, fail);
    checkSeamGaps(country, neighbors, fail);
    checkProvinceCoverage(country, polygonFeatures(input.layers.province), fail);
  }
  checkBorderLayer(country, input.layers, input.borderLineTypes, fail);
  checkBorderGeometry(input, fail);
  checkBorderNames(input, fail);
  checkDashLayer(input.layers.dash, input.dash9, input.dash10, fail);
  checkSidecar(input.sidecar, input.dash9, input.dash10, fail);
  checkGapSummary(input.sidecar, polygonFeatures(input.layers.province), fail);
  checkValiditySidecar(input.sidecar, fail);
  checkMinorIslands(input.sidecar, fail);
  checkCoastLayer(input.layers, fail);
  checkPmtilesLayers(input.pmtilesLayerNames, fail);

  // dash9/dash10 签核门（BUILD_KIND 决定 error/warn/不检查；release/preview/dev）。
  const dash9GateResult = dash9Gate(input.dash9, options.buildKind ?? 'dev');
  if (dash9GateResult) {
    issues.push({
      level: dash9GateResult.level,
      file: DASH9_FILE,
      path: '$.features[*].properties.reviewed',
      message: dash9GateResult.message,
    });
  }
  const gate = dash10Gate(input.dash10, options.buildKind ?? 'dev');
  if (gate) {
    issues.push({
      level: gate.level,
      file: DASH10_FILE,
      path: '$.features[0].properties.reviewed',
      message: gate.message,
    });
  }

  return issues;
}

function missingFileIssue(file: string): Issue {
  return { level: 'error', file, path: '$', message: `缺少 ${file}${DATA_BUILD_HINT}` };
}

export function checkGapsRestored(root: string = ROOT_DIR): Issue[] {
  const filePath = join(root, GAPS_RESTORED_FILE);
  if (!existsSync(filePath)) return [];
  const parsed = parseDataFileResult(filePath, root);
  if (parsed.issue) return [parsed.issue];
  if (!isFeatureCollection(parsed.data)) {
    return [
      {
        level: 'error',
        file: GAPS_RESTORED_FILE,
        path: '$',
        message: `${GAPS_RESTORED_FILE} 必须是 GeoJSON FeatureCollection`,
      },
    ];
  }
  const invalid: Issue[] = [];
  parsed.data.features.forEach((feature, index) => {
    const type = feature.geometry?.type ?? null;
    if (type !== 'Polygon' && type !== 'MultiPolygon') {
      invalid.push({
        level: 'error',
        file: GAPS_RESTORED_FILE,
        path: `$.features[${index}]`,
        message: `gaps-restored.geojson 第 ${index + 1} 个要素几何类型必须是 Polygon/MultiPolygon（实际 ${type}）`,
      });
      return;
    }
    let problem: ReturnType<typeof validityError>;
    try {
      problem = validityError(feature.geometry as ValidPolygonGeometry);
    } catch (error) {
      invalid.push({
        level: 'error',
        file: GAPS_RESTORED_FILE,
        path: `$.features[${index}]`,
        message: `gaps-restored.geojson 第 ${index + 1} 个要素无法校验：${errorMessage(error)}`,
      });
      return;
    }
    if (!problem) return;
    invalid.push({
      level: 'error',
      file: GAPS_RESTORED_FILE,
      path: `$.features[${index}]`,
      message: `gaps-restored.geojson 第 ${index + 1} 个要素无效：${problem.message}`,
    });
  });
  if (invalid.length <= GAPS_RESTORED_MAX_REPORTED) return invalid;
  return [
    ...invalid.slice(0, GAPS_RESTORED_MAX_REPORTED),
    {
      level: 'error',
      file: GAPS_RESTORED_FILE,
      path: '$',
      message: `gaps-restored.geojson 无效要素共 ${invalid.length} 个，仅列出前 ${GAPS_RESTORED_MAX_REPORTED} 个`,
    },
  ];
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

  let dash9: Dash9Feature[] | undefined;
  try {
    dash9 = loadDash9(root);
  } catch (error) {
    issues.push({ level: 'error', file: DASH9_FILE, path: '$', message: errorMessage(error) });
  }

  let dash10: Dash10Feature | undefined;
  try {
    dash10 = loadDash10(root);
  } catch (error) {
    issues.push({ level: 'error', file: DASH10_FILE, path: '$', message: errorMessage(error) });
  }

  let borderLineTypes: BorderLineTypes | undefined;
  try {
    borderLineTypes = loadBorderLineTypes(root);
  } catch (error) {
    issues.push({
      level: 'error',
      file: BORDER_LINETYPES_FILE,
      path: '$',
      message: errorMessage(error),
    });
  }

  let borderGeometry: BorderGeometrySection[] | undefined;
  try {
    borderGeometry = loadBorderGeometry(root);
  } catch (error) {
    issues.push({
      level: 'error',
      file: BORDER_GEOMETRY_FILE,
      path: '$',
      message: errorMessage(error),
    });
  }

  let borderNames: BorderNames | undefined;
  try {
    borderNames = loadBorderNames(root);
  } catch (error) {
    issues.push({
      level: 'error',
      file: BORDER_NAMES_FILE,
      path: '$',
      message: errorMessage(error),
    });
  }

  const borderGeometryReviews: Record<string, string | null> = {};
  if (borderGeometry) {
    for (const section of borderGeometry) {
      const reviewFile = reviewParts(section.review).path;
      if (Object.prototype.hasOwnProperty.call(borderGeometryReviews, reviewFile)) continue;
      const filePath = join(root, reviewFile);
      borderGeometryReviews[reviewFile] = existsSync(filePath)
        ? readFileSync(filePath, 'utf8')
        : null;
    }
  }

  const sidecar = readDataFile(root, SIDECAR_FILE);
  if (sidecar.issue) issues.push(sidecar.issue);

  const pmtiles = await readPmtilesLayerNames(root);
  if (pmtiles.issue) issues.push(pmtiles.issue);

  if (issues.length > 0) return { issues };
  if (
    !baselines.data ||
    !dash9 ||
    !dash10 ||
    !borderLineTypes ||
    !borderGeometry ||
    !borderNames ||
    sidecar.data === undefined
  ) {
    return { issues };
  }
  return {
    input: {
      layers: layers as Record<BasemapLayer, MapCollection>,
      sidecar: sidecar.data,
      islands,
      baselines: baselines.data,
      dash9,
      dash10,
      borderLineTypes,
      borderGeometry,
      borderGeometryReviews,
      borderNames,
      pmtilesLayerNames: pmtiles.names,
    },
    issues,
  };
}

/**
 * 只在设置了 VALIDATE_ROOT 的 fixtures 场景（无 islands.yaml）跳过整道门；
 * 真实数据根（VALIDATE_ROOT 未设置）缺少 islands.yaml 是错误，必须继续装载
 * 并报错，不允许静默跳过。
 */
export function shouldSkip(root: string = ROOT_DIR, env: NodeJS.ProcessEnv = process.env): boolean {
  if (existsSync(join(root, ISLANDS_FILE))) return false;
  return Boolean(env.VALIDATE_ROOT);
}

export async function main(): Promise<void> {
  const gapsIssues = checkGapsRestored();
  if (shouldSkip()) {
    console.log(`basemap: 无底图源（缺少 ${ISLANDS_FILE}），跳过`);
    reportIssues('basemap', gapsIssues);
    return;
  }
  const { input, issues } = await loadBasemapInput();
  reportIssues('basemap', [
    ...(input ? checkBasemap(input, { buildKind: buildKindFromEnv() }) : issues),
    ...gapsIssues,
  ]);
}

if (isMain(import.meta.url)) void main();
