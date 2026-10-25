/**
 * Shared basemap helpers (DATA §1.3): island definitions, baseline rings and
 * the hand-drawn tenth dash-line. Used by the basemap build and gate.
 */
import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import type { LineString } from 'geojson';
import type { BaselinesFile } from './baselines';
import { ROOT_DIR, isRecord, parseDataFileResult } from './io';

/** Derived basemap layer directory, relative to ROOT_DIR. */
export const BASEMAP_BUILD_DIR = join('data-build', 'basemap');

/** Vector layers published in the core basemap package. */
export const BASEMAP_LAYERS = [
  'country',
  'land',
  'province',
  'sar',
  'neighbor',
  'border',
  'dash',
  'scs_islands',
  'island_point',
  'coast',
] as const;

/** Name of one published basemap layer. */
export type BasemapLayer = (typeof BASEMAP_LAYERS)[number];

/** Committed island definition file, relative to ROOT_DIR. */
export const ISLANDS_FILE = join('data-src', 'basemap', 'islands.yaml');

/** Committed first-to-ninth dash-line file, relative to ROOT_DIR. */
export const DASH9_FILE = join('data-src', 'basemap', 'dash9.geojson');

export const DASH9_CONFIDENCE_VALUES = ['high', 'medium', 'low'] as const;
export type Dash9Confidence = (typeof DASH9_CONFIDENCE_VALUES)[number];
export const DASH9_SOURCE_MAP = 'GS(2023)2767号';

/**
 * Sanity box for the first nine dash-lines（南海）. It only rejects gross
 * misplacements, not a precision claim.
 */
export const DASH9_BOUNDS = { minLon: 105.0, maxLon: 123.0, minLat: 2.0, maxLat: 23.0 };

/** Committed tenth dash-line file, relative to ROOT_DIR. */
export const DASH10_FILE = join('data-src', 'basemap', 'dash10.geojson');

/** Committed border line-type file (BM-4), relative to ROOT_DIR. */
export const BORDER_LINETYPES_FILE = join('data-src', 'basemap', 'border-linetypes.yaml');

/** Committed border geometry file (BM-7), relative to ROOT_DIR. */
export const BORDER_GEOMETRY_FILE = join('data-src', 'basemap', 'border-geometry.geojson');

/** Committed border names file (BM-7 地名), relative to ROOT_DIR. */
export const BORDER_NAMES_FILE = join('data-src', 'basemap', 'border-names.yaml');

/** 民政部藏南地名公告各批已核条数（第一至六批，以公告原件为准）。 */
export const ZANGNAN_BATCH_COUNTS: Readonly<Record<number, number>> = {
  1: 6,
  2: 15,
  3: 11,
  4: 30,
  5: 27,
  6: 23,
};
/** 民政部藏南地名公告各批原件 PDF 的已核 sha256（2026-10-25 从外交部网站重新下载核对，见 docs/review/basemap.md §bm7-names）。 */
export const ZANGNAN_BATCH_SHA256: Readonly<Record<number, string>> = {
  1: '472915e518dd88b3aff20032b3c03b4b6afdc707a9604c4f5dd23ebf74616bde',
  2: '3696a933e2fb62e527a50ca05bd9f55f996677403f76756f045cd5c8ad113fbe',
  3: '2364bd8704ef8f4ae3079db5d79b738f2fcf0bd4c6d9bd2e7619b0e85d789e68',
  4: 'b870f7dc5736cbb49e305c643e55e1fe01cfbee505bac7db7b2a38f23e5c11ca',
  5: 'eaf5c85867558e4eb53e9cb89c46923c7ffb2e967534e582cb9d19ae89678533',
  6: 'e4f0c32900be3cd38e6a067806eb0017fc6fc41ce2e4b730d1333985bf0c4c84',
};
/** 民政部藏南地名公告批次（第一至六批）都必须在场且恰各一份。 */
export const ZANGNAN_REQUIRED_BATCHES = [1, 2, 3, 4, 5, 6] as const;

/** 地名点距国界的最小内侧距离（km）。 */
export const BORDER_NAME_MIN_INSIDE_KM = 1;

/** Max georeferencing extrapolation error of the GS(2023)2767 fit at map place points. */
export const BM7_GEOREF_MAX_KM = 13.1;

/** 允许的公告原文挂在官网 https 链接的主机名（外交部或民政部）。 */
export const BORDER_NAME_SOURCE_HOSTS = [
  'www.fmprc.gov.cn',
  'www.mfa.gov.cn',
  'www.mca.gov.cn',
] as const;

/** westSector 各段必须至少有一个显示点。 */
export const WEST_SECTOR_REQUIRED_SECTIONS = ['galwan', 'chumar'] as const;

/** Source id for border geometry (BM-7). */
export const BORDER_GEOMETRY_SOURCE = 'bzdt-gs2023-2767';

/** Required border geometry section ids (BM-7). */
export const BORDER_GEOMETRY_REQUIRED_IDS = ['zangnan-east', 'galwan', 'chumar'] as const;

/** Border kinds: undetermined segments are cut out of land-border runs by config. */
export const BORDER_KINDS = ['land-border', 'undetermined-border'] as const;

/** Kind of one published border feature. */
export type BorderKind = (typeof BORDER_KINDS)[number];

/**
 * Sanity box for the tenth dash-line: east of Taiwan（第 10 段在台湾以东、
 * 与那国岛以西）. It only rejects gross misplacements, not a precision claim.
 */
export const DASH10_BOUNDS = { minLon: 122.0, maxLon: 123.0, minLat: 23.0, maxLat: 25.0 };

/** Natural Earth admin-0 codes never published as neighbours. */
export const NEIGHBOR_EXCLUDED_ADM0 = ['CHN', 'HKG', 'MAC', 'SCR'] as const;

/** Clipping bbox for neighbours and coastline: [west, south, east, north]. */
export const CLIP_BBOX: [number, number, number, number] = [60, -15, 150, 60];

/** Expected number of province features. */
export const PROVINCE_COUNT = 34;

/**
 * Maximum distance (km) from a NE island land part to the nearest Chinese
 * province face for it to still count as Chinese land (100 km ≈ 54 海里).
 */
export const NE_ISLAND_MAX_CHINA_KM = 100;

/**
 * Minimum distance (km) from a NE island land part to the nearest neighbour
 * face before it is merged into China: 12 海里（领海宽度）= 22.224 km.
 */
export const NE_ISLAND_MIN_NEIGHBOUR_KM = 22.224;

/**
 * Approved tolerance for residual land-border gap slivers, in square metres.
 * Exported for the basemap build and validator so both use the same epsilon.
 */
export const GAP_EPSILON_M2 = 1000;

/** Representative points asserted inside the final country/province (contract C3). */
export const ISLAND_ASSERT_POINTS = [
  {
    name: '澎湖马公',
    lon: 119.58638888888889,
    lat: 23.565277777777776,
    province: 'CN-TW',
    source: 'Wikidata Q701428 (马公市) P625',
  },
  {
    name: '太平岛',
    lon: 114.36333055555555,
    lat: 10.3749,
    province: 'CN-HI',
    source:
      'Wikidata Q101096642 (太平岛灯塔) P625, precision 1e-6°; Q701264 own P625 is 106 m off the NE island polygon, so the lighthouse point is used',
  },
  {
    name: '横琴',
    lon: 113.5101,
    lat: 22.12,
    province: 'CN-GD',
    source: 'Wikidata Q5117990 (横琴岛) P625',
  },
  {
    name: '嵊泗本岛（泗礁山）',
    lon: 122.45055555556,
    lat: 30.712222222222,
    province: 'CN-ZJ',
    source: 'Wikidata Q429807 (泗礁山) P625; 嵊泗县 Q1334553 属舟山市',
  },
  {
    name: '兰屿',
    lon: 121.53333333333,
    lat: 22.05,
    province: 'CN-TW',
    source: 'Wikidata Q701647 (兰屿) P625, revid 2555316212',
  },
  {
    name: '绿岛',
    lon: 121.49041,
    lat: 22.66208,
    province: 'CN-TW',
    source: 'Wikidata Q701689 (绿岛) P625, revid 2520134959；坐标精度 1e-5°',
  },
  {
    name: '钓鱼岛',
    lon: 123.474236,
    lat: 25.745444,
    province: 'CN-TW',
    source: 'Wikidata Q719187 (钓鱼岛) P625, revid 2528356996',
  },
  {
    name: '赤尾屿',
    lon: 124.557942,
    lat: 25.922158,
    province: 'CN-TW',
    source: 'Wikidata Q5354453 (赤尾屿) P625, revid 2456805339',
  },
  {
    name: '黄岩岛',
    lon: 117.76666666667,
    lat: 15.183333333333,
    province: 'CN-HI',
    source: 'Wikidata Q628716 (黄岩岛) P625, revid 2534021954',
  },
  {
    name: '永兴岛',
    lon: 112.3375,
    lat: 16.834166666667,
    province: 'CN-HI',
    source: 'Wikidata Q393044 (永兴岛) P625, revid 2550000386',
  },
  {
    name: '大金门',
    lon: 118.37611111111,
    lat: 24.445833333333,
    province: 'CN-FJ',
    source: 'Wikidata Q49673690 (金门岛) P625, revid 2511527668',
  },
  {
    name: '烈屿',
    lon: 118.24472222222,
    lat: 24.433055555556,
    province: 'CN-FJ',
    source: 'Wikidata Q34783768 (烈屿) P625, revid 2498173494',
  },
  {
    name: '南竿',
    lon: 119.93722222222,
    lat: 26.148888888889,
    province: 'CN-FJ',
    source: 'Wikidata Q49657546 (南竿岛) P625, revid 2555315428',
  },
  {
    name: '北竿',
    lon: 119.98916666667,
    lat: 26.223611111111,
    province: 'CN-FJ',
    source: 'Wikidata Q49632653 (北竿岛) P625, revid 2235150956',
  },
  {
    name: '东引',
    lon: 120.50666667,
    lat: 26.37666667,
    province: 'CN-FJ',
    source: 'Wikidata Q10870259 (东引岛) P625, revid 2466571885',
  },
  {
    name: '东莒',
    lon: 119.975,
    lat: 25.959444444444,
    province: 'CN-FJ',
    source: 'Wikidata Q49636852 (东莒岛) P625, revid 2483582767',
  },
  {
    name: '西莒',
    lon: 119.93568,
    lat: 25.97695,
    province: 'CN-FJ',
    source: 'Wikidata Q34783900 (西莒岛) P625, revid 2483582744',
  },
  {
    name: '普陀山',
    lon: 122.385,
    lat: 30.009722222222,
    province: 'CN-ZJ',
    source: 'Wikidata Q716232 (普陀山) P625, revid 2555316230',
  },
] as const;

/**
 * Near-assert points (contract C3): the anchor itself lies outside every
 * province polygon (its island geometry is generalized upstream), so the gate
 * checks that the nearest province polygon within `maxDistanceM` carries
 * `province` and that no other province polygon is nearer.
 */
export const ISLAND_NEAR_ASSERT_POINTS = [
  {
    name: '乌丘（大坵屿）',
    lon: 119.45333333333,
    lat: 24.991388888889,
    province: 'CN-FJ',
    maxDistanceM: 1000,
    source: 'Wikidata Q34783571 (大坵屿) P625, revid 2075245836',
  },
] as const;

/** One 福建沿海小岛（金门/马祖/乌丘）锚点：Wikidata P625 坐标与归属县。 */
export interface MinorIslandAnchor {
  name: string;
  wikidata: string;
  revid: number;
  lon: number;
  lat: number;
  county: '连江县' | '金门县';
  province: 'CN-FJ';
}

/**
 * Max boundary distance (metres) at which an NE minor-islands part may stand
 * in for an anchor that the part does not contain (lead decision 2026-10-23).
 */
export const MINOR_ISLAND_ANCHOR_MAX_M = 1000;

/**
 * 金门（烈屿）/马祖列岛/乌丘 anchors (Wikidata P625, revid in brackets). NE
 * 5.1.1 admin_0/admin_1 and geoBoundaries CHN ADM2 carry no land polygon for
 * them, so the build borrows the matching `ne_10m_minor_islands` parts and
 * assigns them to CN-FJ (连江县/金门县, lead decision 2026-10-23).
 */
export const FUJIAN_MINOR_ISLAND_ANCHORS: readonly MinorIslandAnchor[] = [
  {
    name: '烈屿（小金门）',
    wikidata: 'Q34783768',
    revid: 2498173494,
    lon: 118.24472222222,
    lat: 24.433055555556,
    county: '金门县',
    province: 'CN-FJ',
  },
  {
    name: '南竿岛',
    wikidata: 'Q49657546',
    revid: 2555315428,
    lon: 119.93722222222,
    lat: 26.148888888889,
    county: '连江县',
    province: 'CN-FJ',
  },
  {
    name: '北竿岛',
    wikidata: 'Q49632653',
    revid: 2235150956,
    lon: 119.98916666667,
    lat: 26.223611111111,
    county: '连江县',
    province: 'CN-FJ',
  },
  {
    name: '东引岛',
    wikidata: 'Q10870259',
    revid: 2466571885,
    lon: 120.50666667,
    lat: 26.37666667,
    county: '连江县',
    province: 'CN-FJ',
  },
  {
    name: '东莒岛',
    wikidata: 'Q49636852',
    revid: 2483582767,
    lon: 119.975,
    lat: 25.959444444444,
    county: '连江县',
    province: 'CN-FJ',
  },
  {
    name: '西莒岛',
    wikidata: 'Q34783900',
    revid: 2483582744,
    lon: 119.93568,
    lat: 25.97695,
    county: '连江县',
    province: 'CN-FJ',
  },
  {
    name: '乌丘 大坵屿',
    wikidata: 'Q34783571',
    revid: 2075245836,
    lon: 119.45333333333,
    lat: 24.991388888889,
    county: '金门县',
    province: 'CN-FJ',
  },
];

export const SCS_ARCHIPELAGOS = ['东沙群岛', '西沙群岛', '中沙群岛', '南沙群岛'] as const;
export type ScsArchipelago = (typeof SCS_ARCHIPELAGOS)[number];

/** Kind of source used for an island representative point. */
export type IslandPointKind = 'ne-land' | 'ne-reef' | 'announcement' | 'standard-map';

/** A reference to one published coordinate (baseline point or 2020 announcement row). */
export interface IslandPointRef {
  source: string;
  group?: string;
  seq?: number;
  name: string;
}

/** One committed island entry; coordinates come only from baselines.yaml, except point entries. */
export interface IslandEntry {
  id: string;
  name: string;
  province: string;
  verified: boolean;
  geometry: 'baseline-polygon' | 'none' | 'point';
  baselines?: { declaration: string; group: string };
  feature?: string;
  verifyNote?: string;
  point?: [number, number];
  pointSource?: string;
  pointKind?: IslandPointKind;
  archipelago?: ScsArchipelago;
  pointName?: string;
  pointRef?: IslandPointRef;
}

/** One hand-drawn dash-line feature (segments 1–9). */
export interface Dash9Feature {
  type: 'Feature';
  geometry: LineString;
  properties: {
    id: `dash:${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9}`;
    seq: number;
    method: 'hand-drawn';
    reviewed: boolean;
    tracedFrom?: string;
    review?: string;
    confidence: Dash9Confidence;
    note?: string;
  };
}

/** One dash-line feature; the tenth segment is hand-drawn and may be unreviewed. */
export interface Dash10Feature {
  type: 'Feature';
  geometry: LineString | null;
  properties: {
    id: 'dash:10';
    method: 'hand-drawn';
    reviewed: boolean;
    tracedFrom?: string;
    review?: string;
    confidence?: string;
    note?: string;
  };
}

function islandsError(index: number | undefined, message: string): Error {
  const at = index === undefined ? ISLANDS_FILE : `${ISLANDS_FILE}: islands[${index}]`;
  return new Error(`${at} ${message}`);
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function isPointKind(value: unknown): value is IslandPointKind {
  return (
    value === 'ne-land' ||
    value === 'ne-reef' ||
    value === 'announcement' ||
    value === 'standard-map'
  );
}

function isScsArchipelago(value: unknown): value is ScsArchipelago {
  return (SCS_ARCHIPELAGOS as readonly unknown[]).includes(value);
}

/** Parse and validate the optional archipelago / pointName / pointRef triple. */
function parsePointMetadata(
  raw: Record<string, unknown>,
  index: number,
  pointKind: IslandPointKind,
): { archipelago?: ScsArchipelago; pointName?: string; pointRef?: IslandPointRef } {
  const result: {
    archipelago?: ScsArchipelago;
    pointName?: string;
    pointRef?: IslandPointRef;
  } = {};

  if (Object.prototype.hasOwnProperty.call(raw, 'archipelago')) {
    if (!isScsArchipelago(raw.archipelago)) {
      throw islandsError(
        index,
        `archipelago 须为 ${SCS_ARCHIPELAGOS.join('、')} 之一，实际 ${JSON.stringify(raw.archipelago ?? null)}`,
      );
    }
    result.archipelago = raw.archipelago;
  }

  const hasPointName = Object.prototype.hasOwnProperty.call(raw, 'pointName');
  const hasPointRef = Object.prototype.hasOwnProperty.call(raw, 'pointRef');
  if (pointKind !== 'announcement' && pointKind !== 'standard-map') {
    if (hasPointName || hasPointRef) {
      throw islandsError(index, 'pointKind 为 ne-* 时不得有 pointName/pointRef');
    }
    return result;
  }

  if (!nonEmptyString(raw.pointName)) {
    throw islandsError(index, 'announcement/standard-map 条目须有非空字符串 pointName');
  }
  if (!isRecord(raw.pointRef)) {
    throw islandsError(index, 'announcement/standard-map 条目须有对象 pointRef');
  }
  const pointRef = raw.pointRef;
  if (!nonEmptyString(pointRef.source) || !nonEmptyString(pointRef.name)) {
    throw islandsError(index, 'pointRef 须有非空字符串 source/name');
  }
  if (Object.prototype.hasOwnProperty.call(pointRef, 'group') && !nonEmptyString(pointRef.group)) {
    throw islandsError(index, 'pointRef.group 若有须为非空字符串');
  }
  if (Object.prototype.hasOwnProperty.call(pointRef, 'seq')) {
    if (typeof pointRef.seq !== 'number' || !Number.isInteger(pointRef.seq) || pointRef.seq < 1) {
      throw islandsError(index, 'pointRef.seq 若有须为正整数');
    }
  }

  result.pointName = raw.pointName;
  result.pointRef = {
    source: pointRef.source,
    name: pointRef.name,
    ...(Object.prototype.hasOwnProperty.call(pointRef, 'group')
      ? { group: pointRef.group as string }
      : {}),
    ...(Object.prototype.hasOwnProperty.call(pointRef, 'seq')
      ? { seq: pointRef.seq as number }
      : {}),
  };
  return result;
}

/**
 * Parse the shared ``point``/``pointSource``/``pointKind`` triple used by both
 * baseline-polygon and point entries (the former carry an NE-derived
 * representative point for the island-point layer).
 */
function parseIslandPoint(
  raw: Record<string, unknown>,
  index: number,
): { point: [number, number]; pointSource: string; pointKind: IslandPointKind } {
  const point = raw.point;
  if (
    !Array.isArray(point) ||
    point.length !== 2 ||
    !point.every((value) => typeof value === 'number' && Number.isFinite(value))
  ) {
    throw islandsError(index, '须有有限 [lon, lat] point 坐标');
  }
  if (!nonEmptyString(raw.pointSource)) {
    throw islandsError(index, '须有非空 pointSource');
  }
  if (!isPointKind(raw.pointKind)) {
    throw islandsError(
      index,
      "pointKind 必须为 'ne-land'、'ne-reef'、'announcement' 或 'standard-map'",
    );
  }
  return {
    point: [point[0] as number, point[1] as number],
    pointSource: raw.pointSource,
    pointKind: raw.pointKind,
  };
}

/** Parse and structurally validate islands.yaml; throws on the first bad entry. */
export function loadIslands(root: string = ROOT_DIR): IslandEntry[] {
  const result = parseDataFileResult(join(root, ISLANDS_FILE), root);
  if (result.issue) throw new Error(`${ISLANDS_FILE}: ${result.issue.message}`);

  const data = result.data;
  if (!isRecord(data) || !Array.isArray(data.islands)) {
    throw new Error(`${ISLANDS_FILE}: 顶层必须是 { islands: [...] }`);
  }

  const seen = new Set<string>();
  return data.islands.map((raw, index) => {
    if (!isRecord(raw)) throw islandsError(index, '必须是对象');

    for (const key of ['lat', 'lon', 'coordinates']) {
      if (Object.prototype.hasOwnProperty.call(raw, key)) {
        throw islandsError(index, `禁止包含 ${key}；坐标只能来自 baselines.yaml`);
      }
    }

    const id = raw.id;
    const name = raw.name;
    if (!nonEmptyString(id)) throw islandsError(index, '缺少字符串 id');
    if (!nonEmptyString(name)) throw islandsError(index, '缺少字符串 name');
    if (seen.has(id)) throw islandsError(index, `id 重复：${id}`);
    seen.add(id);

    const province = raw.province;
    if (!nonEmptyString(province) || !/^CN-[A-Z]{2}$/.test(province)) {
      throw islandsError(index, 'province 必须为 CN-xx 形式');
    }

    const geometry = raw.geometry;
    if (geometry !== 'baseline-polygon' && geometry !== 'none' && geometry !== 'point') {
      throw islandsError(index, "geometry 必须为 'baseline-polygon'、'none' 或 'point'");
    }

    const verified = raw.verified;
    if (typeof verified !== 'boolean') throw islandsError(index, 'verified 必须为布尔值');

    if (geometry === 'baseline-polygon') {
      const baselines = raw.baselines;
      if (
        !isRecord(baselines) ||
        !nonEmptyString(baselines.declaration) ||
        !nonEmptyString(baselines.group)
      ) {
        throw islandsError(index, 'baseline-polygon 条目须有 baselines.declaration/group 字符串');
      }
      if (verified !== true) {
        throw islandsError(index, 'baseline-polygon 条目须 verified: true');
      }
      const { point, pointSource, pointKind } = parseIslandPoint(raw, index);
      const metadata = parsePointMetadata(raw, index, pointKind);
      return {
        id,
        name,
        province,
        verified,
        geometry,
        baselines: { declaration: baselines.declaration, group: baselines.group },
        point,
        pointSource,
        pointKind,
        ...metadata,
      };
    }

    if (geometry === 'point') {
      const { point, pointSource, pointKind } = parseIslandPoint(raw, index);
      const metadata = parsePointMetadata(raw, index, pointKind);
      if (pointKind === 'announcement') {
        if (verified !== true) {
          throw islandsError(index, 'announcement 的 point 条目须 verified: true');
        }
        if (
          Object.prototype.hasOwnProperty.call(raw, 'verifyNote') &&
          !nonEmptyString(raw.verifyNote)
        ) {
          throw islandsError(index, 'announcement 的 point 条目 verifyNote 若有须为非空字符串');
        }
      } else {
        if (verified !== false) throw islandsError(index, `${geometry} 条目须 verified: false`);
        if (!nonEmptyString(raw.verifyNote)) {
          throw islandsError(index, `${geometry} 条目须有非空 verifyNote`);
        }
      }
      return {
        id,
        name,
        province,
        verified,
        geometry,
        ...(Object.prototype.hasOwnProperty.call(raw, 'verifyNote')
          ? { verifyNote: raw.verifyNote as string }
          : {}),
        point,
        pointSource,
        pointKind,
        ...metadata,
      };
    }

    if (verified !== false) throw islandsError(index, `${geometry} 条目须 verified: false`);
    if (!nonEmptyString(raw.verifyNote)) {
      throw islandsError(index, `${geometry} 条目须有非空 verifyNote`);
    }

    if (
      Object.prototype.hasOwnProperty.call(raw, 'point') ||
      Object.prototype.hasOwnProperty.call(raw, 'pointKind')
    ) {
      throw islandsError(index, 'none 条目不得有 point/pointKind');
    }
    if (
      Object.prototype.hasOwnProperty.call(raw, 'pointRef') ||
      Object.prototype.hasOwnProperty.call(raw, 'pointName')
    ) {
      throw islandsError(index, 'none 条目不得有 pointRef/pointName');
    }
    const metadata = parsePointMetadata(raw, index, 'ne-land');
    if (!nonEmptyString(raw.feature)) {
      throw islandsError(index, 'none 条目须有字符串 feature');
    }
    return {
      id,
      name,
      province,
      verified,
      geometry,
      feature: raw.feature,
      verifyNote: raw.verifyNote,
      ...metadata,
    };
  });
}

/** Closed [lon, lat] ring of an island's baseline group, in seq order. */
export function islandRing(entry: IslandEntry, baselines: BaselinesFile): [number, number][] {
  const declarationId = entry.baselines?.declaration;
  const groupId = entry.baselines?.group;
  const declaration = baselines.declarations.find((item) => item.id === declarationId);
  const group = declaration?.groups.find((item) => item.id === groupId);
  if (!declaration || !group) {
    throw new Error(
      `${entry.id}: 找不到基线组 ${declarationId ?? '(缺少)'}/${groupId ?? '(缺少)'}`,
    );
  }
  if (group.closed !== true) {
    throw new Error(`${entry.id}: 基线组 ${declaration.id}/${group.id} 不是闭合组`);
  }
  if (group.points.length < 3) {
    throw new Error(`${entry.id}: 基线组 ${declaration.id}/${group.id} 少于 3 个基点`);
  }

  const points = [...group.points]
    .sort((a, b) => a.seq - b.seq)
    .map((point) => [point.lon, point.lat] as [number, number]);

  return [...points, points[0]];
}

/** Parse dash9.geojson and require the nine hand-drawn, seq-numbered features. */
export function loadDash9(root: string = ROOT_DIR): Dash9Feature[] {
  let data: unknown;
  try {
    data = JSON.parse(readFileSync(join(root, DASH9_FILE), 'utf8')) as unknown;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`${DASH9_FILE}: 无法读取或解析：${message}`, { cause: error });
  }

  if (!isRecord(data) || data.type !== 'FeatureCollection' || !Array.isArray(data.features)) {
    throw new Error(`${DASH9_FILE}: 必须是 FeatureCollection`);
  }
  if (data.features.length !== 9) {
    throw new Error(`${DASH9_FILE}: 必须恰好包含 9 个 Feature，实际 ${data.features.length} 个`);
  }

  const features = data.features.map((feature, index) => {
    const at = `${DASH9_FILE}: features[${index}]`;
    if (!isRecord(feature) || !isRecord(feature.properties)) {
      throw new Error(`${at}: Feature 缺少 properties`);
    }
    const properties = feature.properties;
    const seq = properties.seq;
    if (typeof seq !== 'number' || !Number.isInteger(seq) || seq < 1 || seq > 9) {
      throw new Error(`${at}: properties.seq 必须为 1..9 的整数`);
    }
    if (properties.id !== `dash:${seq}`) {
      throw new Error(`${at}: properties.id 必须为 dash:${seq}`);
    }
    if (properties.method !== 'hand-drawn') {
      throw new Error(`${at}: properties.method 必须为 hand-drawn`);
    }
    if (typeof properties.reviewed !== 'boolean') {
      throw new Error(`${at}: properties.reviewed 必须为布尔值`);
    }
    if (!(DASH9_CONFIDENCE_VALUES as readonly unknown[]).includes(properties.confidence)) {
      throw new Error(`${at}: properties.confidence 必须为 high/medium/low 之一（逐段填写）`);
    }

    const geometry = feature.geometry;
    if (
      !isRecord(geometry) ||
      geometry.type !== 'LineString' ||
      !Array.isArray(geometry.coordinates) ||
      geometry.coordinates.length < 2
    ) {
      throw new Error(`${at}: geometry 须为至少含 2 个坐标的 LineString`);
    }
    for (const coordinate of geometry.coordinates) {
      if (
        !Array.isArray(coordinate) ||
        coordinate.length !== 2 ||
        !coordinate.every((value) => typeof value === 'number' && Number.isFinite(value))
      ) {
        throw new Error(`${at}: geometry 坐标须为 [lon, lat] 有限数值对`);
      }
      if (
        coordinate[0] < DASH9_BOUNDS.minLon ||
        coordinate[0] > DASH9_BOUNDS.maxLon ||
        coordinate[1] < DASH9_BOUNDS.minLat ||
        coordinate[1] > DASH9_BOUNDS.maxLat
      ) {
        throw new Error(`${at}: geometry 坐标须为 DASH9_BOUNDS 内的 [lon, lat] 数对`);
      }
    }

    if (properties.reviewed === true) {
      if (!nonEmptyString(properties.tracedFrom)) {
        throw new Error(`${at}: reviewed=true 时 properties.tracedFrom 须为非空字符串`);
      }
      if (!String(properties.tracedFrom).includes(DASH9_SOURCE_MAP)) {
        throw new Error(
          `${at}: reviewed=true 时 properties.tracedFrom 须注明来源 ${DASH9_SOURCE_MAP}`,
        );
      }
      if (!nonEmptyString(properties.review)) {
        throw new Error(`${at}: reviewed=true 时 properties.review 须为非空文件路径`);
      }
      const reviewFile = properties.review.split('#')[0];
      if (isAbsolute(reviewFile)) {
        throw new Error(`${at}: reviewed=true 时 properties.review 须为相对路径`);
      }
      if (reviewFile.split(/[\\/]/).includes('..')) {
        throw new Error(`${at}: reviewed=true 时 properties.review 不得包含 .. 段`);
      }
      if (!reviewFile.startsWith('docs/review/')) {
        throw new Error(`${at}: reviewed=true 时 properties.review 须位于 docs/review/ 下`);
      }
      if (!existsSync(join(root, reviewFile))) {
        throw new Error(`${at}: review 指向的文件不存在：${reviewFile}`);
      }
    }

    return feature as unknown as Dash9Feature;
  });

  const seenSeq = new Set<number>();
  for (const feature of features) {
    const seq = feature.properties.seq;
    if (seenSeq.has(seq)) {
      throw new Error(`${DASH9_FILE}: seq 重复：${seq}`);
    }
    seenSeq.add(seq);
  }

  const sorted = [...features].sort((a, b) => a.properties.seq - b.properties.seq);
  sorted.forEach((feature, index) => {
    const expected = index + 1;
    if (feature.properties.seq !== expected) {
      throw new Error(
        `${DASH9_FILE}: 第 ${expected} 个（按 seq 排序后）seq 必须为 ${expected}，实际 ${feature.properties.seq}`,
      );
    }
    if (feature.properties.id !== `dash:${expected}`) {
      throw new Error(
        `${DASH9_FILE}: 第 ${expected} 个（按 seq 排序后）id 必须为 dash:${expected}，实际 ${JSON.stringify(feature.properties.id)}`,
      );
    }
  });

  return sorted;
}

/** Parse dash10.geojson and require the single hand-drawn feature. */
export function loadDash10(root: string = ROOT_DIR): Dash10Feature {
  let data: unknown;
  try {
    data = JSON.parse(readFileSync(join(root, DASH10_FILE), 'utf8')) as unknown;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`${DASH10_FILE}: 无法读取或解析：${message}`, { cause: error });
  }

  if (!isRecord(data) || data.type !== 'FeatureCollection' || !Array.isArray(data.features)) {
    throw new Error(`${DASH10_FILE}: 必须是 FeatureCollection`);
  }
  if (data.features.length !== 1) {
    throw new Error(`${DASH10_FILE}: 必须恰好包含一个 Feature`);
  }

  const feature = data.features[0];
  if (!isRecord(feature) || !isRecord(feature.properties)) {
    throw new Error(`${DASH10_FILE}: Feature 缺少 properties`);
  }
  const properties = feature.properties;
  if (properties.id !== 'dash:10') {
    throw new Error(`${DASH10_FILE}: properties.id 必须为 dash:10`);
  }
  if (properties.method !== 'hand-drawn') {
    throw new Error(`${DASH10_FILE}: properties.method 必须为 hand-drawn`);
  }
  if (typeof properties.reviewed !== 'boolean') {
    throw new Error(`${DASH10_FILE}: properties.reviewed 必须为布尔值`);
  }

  const geometry = feature.geometry;
  if (geometry !== null) {
    if (
      !isRecord(geometry) ||
      geometry.type !== 'LineString' ||
      !Array.isArray(geometry.coordinates) ||
      geometry.coordinates.length < 2
    ) {
      throw new Error(`${DASH10_FILE}: geometry 须为 null 或至少含 2 个坐标的 LineString`);
    }
    for (const coordinate of geometry.coordinates) {
      if (
        !Array.isArray(coordinate) ||
        coordinate.length !== 2 ||
        !coordinate.every((value) => typeof value === 'number' && Number.isFinite(value)) ||
        coordinate[0] < DASH10_BOUNDS.minLon ||
        coordinate[0] > DASH10_BOUNDS.maxLon ||
        coordinate[1] < DASH10_BOUNDS.minLat ||
        coordinate[1] > DASH10_BOUNDS.maxLat
      ) {
        throw new Error(`${DASH10_FILE}: geometry 坐标须为 DASH10_BOUNDS 内的 [lon, lat] 数对`);
      }
    }
  }

  if (properties.reviewed === true) {
    if (geometry === null) {
      throw new Error(`${DASH10_FILE}: reviewed=true 时 geometry 不能为 null`);
    }
    if (!nonEmptyString(properties.tracedFrom)) {
      throw new Error(`${DASH10_FILE}: reviewed=true 时 properties.tracedFrom 须为非空字符串`);
    }
    if (!nonEmptyString(properties.review)) {
      throw new Error(`${DASH10_FILE}: reviewed=true 时 properties.review 须为非空文件路径`);
    }
    const reviewFile = properties.review.split('#')[0];
    if (reviewFile.length === 0 || !existsSync(join(root, reviewFile))) {
      throw new Error(`${DASH10_FILE}: review 指向的文件不存在：${reviewFile}`);
    }
  }

  return feature as unknown as Dash10Feature;
}

/** One per-segment line-type override (BM-4); runs never listed default to land-border. */
export interface BorderLineTypeSegment {
  id: string;
  adm0_a3: string;
  kind: 'undetermined-border';
  from: [number, number];
  to: [number, number];
  tracedFrom: string;
}

/** Parsed border-linetypes.yaml: source provenance, snap tolerance and per-segment overrides. */
export interface BorderLineTypes {
  source: { primary: string; crossCheck: string; review: string; checkedOn: string };
  maxSnapKm: number;
  segments: BorderLineTypeSegment[];
}

function borderError(file: string, at: string, message: string): Error {
  const where = at === '' ? `${file}:` : `${file}: ${at}`;
  return new Error(`${where} ${message}`);
}

/** One finite in-bounds [lon, lat] coordinate of a line-type segment endpoint. */
function parseBorderPoint(value: unknown, file: string, path: string): [number, number] {
  if (
    !Array.isArray(value) ||
    value.length !== 2 ||
    !value.every((number) => typeof number === 'number' && Number.isFinite(number))
  ) {
    throw borderError(
      file,
      path,
      `须为有限的 [lon, lat] 坐标，实际 ${JSON.stringify(value ?? null)}`,
    );
  }
  const [lon, lat] = value as [number, number];
  if (lon < -180 || lon > 180 || lat < -90 || lat > 90) {
    throw borderError(file, path, `坐标越界：[${lon}, ${lat}]（经度 -180..180，纬度 -90..90）`);
  }
  return [lon, lat];
}

/** True when both positions have identical coordinates. */
function samePoint(a: [number, number], b: [number, number]): boolean {
  return a[0] === b[0] && a[1] === b[1];
}

/** Parse and structurally validate border-linetypes.yaml; throws on the first bad value. */
export function parseBorderLineTypes(data: unknown, file = BORDER_LINETYPES_FILE): BorderLineTypes {
  if (!isRecord(data)) throw borderError(file, '', '顶层必须是对象');

  const sourceRaw = data.source;
  if (!isRecord(sourceRaw)) throw borderError(file, 'source', '必须是对象');
  const source = {} as BorderLineTypes['source'];
  for (const key of ['primary', 'crossCheck', 'review', 'checkedOn'] as const) {
    if (!nonEmptyString(sourceRaw[key])) {
      throw borderError(file, `source.${key}`, '须为非空字符串');
    }
    source[key] = sourceRaw[key] as string;
  }

  if (
    typeof data.maxSnapKm !== 'number' ||
    !Number.isFinite(data.maxSnapKm) ||
    data.maxSnapKm <= 0
  ) {
    throw borderError(
      file,
      'maxSnapKm',
      `须为有限正数，实际 ${JSON.stringify(data.maxSnapKm ?? null)}`,
    );
  }

  if (!Array.isArray(data.segments) || data.segments.length === 0) {
    throw borderError(file, 'segments', '必须为非空数组');
  }

  const segments: BorderLineTypeSegment[] = [];
  const seen = new Set<string>();
  data.segments.forEach((raw, index) => {
    if (!isRecord(raw)) throw borderError(file, 'segments', `[${index}] 必须是对象`);
    if (!nonEmptyString(raw.id)) {
      throw borderError(file, 'segments', `[${index}] 须有非空 id`);
    }
    if (seen.has(raw.id)) {
      throw borderError(file, 'segments', `[${index}] id 重复：${raw.id}`);
    }
    seen.add(raw.id);
    if (typeof raw.adm0_a3 !== 'string' || !/^[A-Z]{3}$/.test(raw.adm0_a3)) {
      throw borderError(
        file,
        `segments[${index}].adm0_a3`,
        `必须为 3 个大写字母，实际 ${JSON.stringify(raw.adm0_a3 ?? null)}`,
      );
    }
    if (raw.kind !== 'undetermined-border') {
      throw borderError(
        file,
        `segments[${index}].kind`,
        `必须为 'undetermined-border'，实际 ${JSON.stringify(raw.kind ?? null)}`,
      );
    }
    if (!nonEmptyString(raw.tracedFrom)) {
      throw borderError(file, `segments[${index}]`, '须有非空 tracedFrom');
    }
    segments.push({
      id: raw.id,
      adm0_a3: raw.adm0_a3,
      kind: 'undetermined-border',
      from: parseBorderPoint(raw.from, file, `segments[${index}].from`),
      to: parseBorderPoint(raw.to, file, `segments[${index}].to`),
      tracedFrom: raw.tracedFrom,
    });
  });

  return { source, maxSnapKm: data.maxSnapKm, segments };
}

/** Read border-linetypes.yaml from a data root and validate it. */
export function loadBorderLineTypes(root: string = ROOT_DIR): BorderLineTypes {
  const result = parseDataFileResult(join(root, BORDER_LINETYPES_FILE), root);
  if (result.issue) throw new Error(`${BORDER_LINETYPES_FILE}: ${result.issue.message}`);
  return parseBorderLineTypes(result.data, BORDER_LINETYPES_FILE);
}

/** One border geometry section (BM-7): new line L and the old chain it replaces. */
export interface BorderGeometrySection {
  id: string;
  adm0_a3: string;
  province: string;
  source: string;
  tracedFrom: string;
  crossCheck: string;
  reviewed: boolean;
  review: string;
  checkedOn: string;
  replaces: [number, number][];
  line: [number, number][];
}

function borderGeometryError(file: string, path: string, message: string): Error {
  const where = path === '' ? `${file}:` : `${file}: ${path}`;
  return new Error(`${where} ${message}`);
}

/** Parse and structurally validate border-geometry.geojson; throws on the first bad value. */
export function parseBorderGeometry(
  data: unknown,
  root: string,
  file = BORDER_GEOMETRY_FILE,
): BorderGeometrySection[] {
  if (!isRecord(data)) throw borderGeometryError(file, '', '顶层必须是对象');
  if (data.type !== 'FeatureCollection')
    throw borderGeometryError(file, '', '必须是 FeatureCollection');
  if (!Array.isArray(data.features) || data.features.length === 0) {
    throw borderGeometryError(file, 'features', '必须为非空数组');
  }

  const sections: BorderGeometrySection[] = [];
  const seenIds = new Set<string>();

  data.features.forEach((feature, index) => {
    const at = `features[${index}]`;
    if (!isRecord(feature)) throw borderGeometryError(file, at, '必须是对象');
    if (!isRecord(feature.properties)) throw borderGeometryError(file, at, '缺少 properties');
    const properties = feature.properties;
    const geometry = feature.geometry;

    const id = properties.id;
    if (!nonEmptyString(id)) throw borderGeometryError(file, `${at}.id`, '须有非空字符串 id');
    if (seenIds.has(id)) throw borderGeometryError(file, `${at}.id`, `id 重复：${id}`);
    seenIds.add(id);

    const adm0_a3 = properties.adm0_a3;
    if (typeof adm0_a3 !== 'string' || !/^[A-Z]{3}$/.test(adm0_a3)) {
      throw borderGeometryError(
        file,
        `${at}.adm0_a3`,
        `必须为 3 个大写字母，实际 ${JSON.stringify(adm0_a3 ?? null)}`,
      );
    }

    const province = properties.province;
    if (typeof province !== 'string' || !/^CN-[A-Z]{2}$/.test(province)) {
      throw borderGeometryError(
        file,
        `${at}.province`,
        `必须为 CN-xx 形式，实际 ${JSON.stringify(province ?? null)}`,
      );
    }

    for (const key of ['source', 'tracedFrom', 'crossCheck', 'review', 'checkedOn'] as const) {
      if (!nonEmptyString(properties[key])) {
        throw borderGeometryError(file, `${at}.${key}`, '须为非空字符串');
      }
    }

    const reviewed = properties.reviewed;
    if (typeof reviewed !== 'boolean') {
      throw borderGeometryError(file, `${at}.reviewed`, '必须为布尔值');
    }

    if (
      !isRecord(geometry) ||
      geometry.type !== 'LineString' ||
      !Array.isArray(geometry.coordinates) ||
      geometry.coordinates.length < 2
    ) {
      throw borderGeometryError(file, `${at}.geometry`, '须为至少含 2 个坐标的 LineString');
    }
    const line: [number, number][] = [];
    geometry.coordinates.forEach((coord, coordIndex) => {
      if (
        !Array.isArray(coord) ||
        coord.length !== 2 ||
        !coord.every((value) => typeof value === 'number' && Number.isFinite(value))
      ) {
        throw borderGeometryError(
          file,
          `${at}.geometry.coordinates[${coordIndex}]`,
          '须为 [lon, lat] 有限数值对',
        );
      }
      const [lon, lat] = coord as [number, number];
      if (lon < -180 || lon > 180 || lat < -90 || lat > 90) {
        throw borderGeometryError(
          file,
          `${at}.geometry.coordinates[${coordIndex}]`,
          `坐标越界：[${lon}, ${lat}]（经度 -180..180，纬度 -90..90）`,
        );
      }
      line.push([lon, lat]);
    });

    const replaces = properties.replaces;
    if (!Array.isArray(replaces) || replaces.length < 2) {
      throw borderGeometryError(file, `${at}.replaces`, '须为至少含 2 个坐标的数组');
    }
    const replacesCoords: [number, number][] = [];
    replaces.forEach((coord, coordIndex) => {
      if (
        !Array.isArray(coord) ||
        coord.length !== 2 ||
        !coord.every((value) => typeof value === 'number' && Number.isFinite(value))
      ) {
        throw borderGeometryError(
          file,
          `${at}.replaces[${coordIndex}]`,
          '须为 [lon, lat] 有限数值对',
        );
      }
      const [lon, lat] = coord as [number, number];
      if (lon < -180 || lon > 180 || lat < -90 || lat > 90) {
        throw borderGeometryError(
          file,
          `${at}.replaces[${coordIndex}]`,
          `坐标越界：[${lon}, ${lat}]（经度 -180..180，纬度 -90..90）`,
        );
      }
      replacesCoords.push([lon, lat]);
    });

    if (!samePoint(line[0], replacesCoords[0])) {
      throw borderGeometryError(file, `${at}`, 'line 首点与 replaces 首点不一致（逐位相等）');
    }
    if (!samePoint(line[line.length - 1], replacesCoords[replacesCoords.length - 1])) {
      throw borderGeometryError(file, `${at}`, 'line 末点与 replaces 末点不一致（逐位相等）');
    }

    sections.push({
      id,
      adm0_a3,
      province,
      source: properties.source as string,
      tracedFrom: properties.tracedFrom as string,
      crossCheck: properties.crossCheck as string,
      reviewed,
      review: properties.review as string,
      checkedOn: properties.checkedOn as string,
      replaces: replacesCoords,
      line,
    });
  });

  return sections;
}

/** Read border-geometry.geojson from a data root and validate it. */
export function loadBorderGeometry(root: string = ROOT_DIR): BorderGeometrySection[] {
  const result = parseDataFileResult(join(root, BORDER_GEOMETRY_FILE), root);
  if (result.issue) throw new Error(`${BORDER_GEOMETRY_FILE}: ${result.issue.message}`);
  return parseBorderGeometry(result.data, root, BORDER_GEOMETRY_FILE);
}

/** One 民政部公告 source for 藏南 standard names (BM-7 地名). */
export interface BorderNameSource {
  id: string;
  batch: number;
  notice: string;
  title: string;
  date: string;
  count: number;
  url: string;
  retrieved: string;
  sha256: string;
  method: string;
}

/** One 藏南 standard name: published DMS/decimal coordinates, or 附图 only. */
export interface ZangnanName {
  id: string;
  source: string;
  seq: number;
  name: string;
  roman: string;
  kind: string | null;
  county: string | null;
  lonDMS: string | null;
  latDMS: string | null;
  lon: number | null;
  lat: number | null;
  position?: string;
}

/** One 加勒万/楚玛尔 display point with its foreign source point (BM-7). */
export interface WestSectorPoint {
  id: string;
  name: string;
  section: string;
  province: string;
  sourceRef: string;
  sourcePoint: [number, number];
  point: [number, number];
  moved: boolean;
  reason: string;
}

/** 藏南框面积锁定：框内中国面面积须等于 chinaAreaKm2 ± toleranceKm2（国界退回非法麦克马洪线一类改动会被拦下）。 */
export interface ZangnanFrame {
  bbox: [number, number, number, number];
  chinaAreaKm2: number;
  toleranceKm2: number;
  note: string;
}

/** Parsed border-names.yaml: sources, 藏南 names, west-sector points and the frame. */
export interface BorderNames {
  sources: BorderNameSource[];
  zangnan: ZangnanName[];
  westSector: WestSectorPoint[];
  zangnanFrame: ZangnanFrame;
}

function borderNamesError(file: string, path: string, message: string): Error {
  const where = path === '' ? `${file}:` : `${file}: ${path}`;
  return new Error(`${where} ${message}`);
}

function nameStringField(
  raw: Record<string, unknown>,
  key: string,
  file: string,
  path: string,
): string {
  const value = raw[key];
  if (typeof value !== 'string') {
    throw borderNamesError(
      file,
      `${path}.${key}`,
      `须为字符串，实际 ${JSON.stringify(value ?? null)}`,
    );
  }
  return value;
}

function nameNullableStringField(
  raw: Record<string, unknown>,
  key: string,
  file: string,
  path: string,
): string | null {
  const value = raw[key];
  if (value === null) return null;
  if (typeof value !== 'string') {
    throw borderNamesError(
      file,
      `${path}.${key}`,
      `须为字符串或 null，实际 ${JSON.stringify(value ?? null)}`,
    );
  }
  return value;
}

function nameNullableNumberField(
  raw: Record<string, unknown>,
  key: string,
  file: string,
  path: string,
): number | null {
  const value = raw[key];
  if (value === null) return null;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw borderNamesError(
      file,
      `${path}.${key}`,
      `须为有限数值或 null，实际 ${JSON.stringify(value ?? null)}`,
    );
  }
  return value;
}

function nameDateField(
  raw: Record<string, unknown>,
  key: string,
  file: string,
  path: string,
): string {
  const value = raw[key];
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  throw borderNamesError(
    file,
    `${path}.${key}`,
    `须为 YYYY-MM-DD 日期，实际 ${JSON.stringify(value ?? null)}`,
  );
}

function nameLonLatField(
  raw: Record<string, unknown>,
  key: string,
  file: string,
  path: string,
): [number, number] {
  const value = raw[key];
  if (
    !Array.isArray(value) ||
    value.length !== 2 ||
    !value.every((number) => typeof number === 'number' && Number.isFinite(number))
  ) {
    throw borderNamesError(
      file,
      `${path}.${key}`,
      `须为有限的 [lon, lat] 坐标，实际 ${JSON.stringify(value ?? null)}`,
    );
  }
  return [value[0] as number, value[1] as number];
}

/** Parse and structurally validate border-names.yaml; throws on the first bad value. */
export function parseBorderNames(data: unknown, file: string = BORDER_NAMES_FILE): BorderNames {
  if (!isRecord(data)) throw borderNamesError(file, '', '顶层必须是对象');
  if (!Array.isArray(data.sources)) throw borderNamesError(file, 'sources', '必须为数组');
  const sources = data.sources.map((raw, index) => {
    if (!isRecord(raw)) throw borderNamesError(file, `sources[${index}]`, '必须是对象');
    const path = `sources[${index}]`;
    const batch = raw.batch;
    if (typeof batch !== 'number' || !Number.isInteger(batch) || batch < 1) {
      throw borderNamesError(file, `${path}.batch`, '须为正整数');
    }
    const count = raw.count;
    if (typeof count !== 'number' || !Number.isInteger(count) || count < 0) {
      throw borderNamesError(file, `${path}.count`, '须为非负整数');
    }
    for (const key of ['notice', 'title', 'url', 'sha256', 'method'] as const) {
      nameStringField(raw, key, file, path);
    }
    return {
      id: nameStringField(raw, 'id', file, path),
      batch,
      notice: raw.notice as string,
      title: raw.title as string,
      date: nameDateField(raw, 'date', file, path),
      count,
      url: raw.url as string,
      retrieved: nameDateField(raw, 'retrieved', file, path),
      sha256: raw.sha256 as string,
      method: raw.method as string,
    } satisfies BorderNameSource;
  });

  if (!Array.isArray(data.zangnan)) throw borderNamesError(file, 'zangnan', '必须为数组');
  const zangnan = data.zangnan.map((raw, index) => {
    if (!isRecord(raw)) throw borderNamesError(file, `zangnan[${index}]`, '必须是对象');
    const path = `zangnan[${index}]`;
    const seq = raw.seq;
    if (typeof seq !== 'number' || !Number.isInteger(seq) || seq < 1) {
      throw borderNamesError(file, `${path}.seq`, '须为正整数序号');
    }
    const entry: ZangnanName = {
      id: nameStringField(raw, 'id', file, path),
      source: nameStringField(raw, 'source', file, path),
      seq,
      name: nameStringField(raw, 'name', file, path),
      roman: nameStringField(raw, 'roman', file, path),
      kind: nameNullableStringField(raw, 'kind', file, path),
      county: nameNullableStringField(raw, 'county', file, path),
      lonDMS: nameNullableStringField(raw, 'lonDMS', file, path),
      latDMS: nameNullableStringField(raw, 'latDMS', file, path),
      lon: nameNullableNumberField(raw, 'lon', file, path),
      lat: nameNullableNumberField(raw, 'lat', file, path),
    };
    if (raw.position !== undefined) {
      if (typeof raw.position !== 'string') {
        throw borderNamesError(file, `${path}.position`, '须为字符串');
      }
      entry.position = raw.position;
    }
    return entry;
  });

  if (!Array.isArray(data.westSector)) throw borderNamesError(file, 'westSector', '必须为数组');
  const westSector = data.westSector.map((raw, index) => {
    if (!isRecord(raw)) throw borderNamesError(file, `westSector[${index}]`, '必须是对象');
    const path = `westSector[${index}]`;
    for (const key of ['id', 'name', 'section', 'province', 'sourceRef', 'reason'] as const) {
      nameStringField(raw, key, file, path);
    }
    if (typeof raw.moved !== 'boolean') {
      throw borderNamesError(
        file,
        `${path}.moved`,
        `须为布尔值，实际 ${JSON.stringify(raw.moved ?? null)}`,
      );
    }
    return {
      id: raw.id as string,
      name: raw.name as string,
      section: raw.section as string,
      province: raw.province as string,
      sourceRef: raw.sourceRef as string,
      sourcePoint: nameLonLatField(raw, 'sourcePoint', file, path),
      point: nameLonLatField(raw, 'point', file, path),
      moved: raw.moved,
      reason: raw.reason as string,
    } satisfies WestSectorPoint;
  });

  const frameRaw = data.zangnanFrame;
  if (!isRecord(frameRaw)) throw borderNamesError(file, 'zangnanFrame', '必须是对象');
  const bboxValue = frameRaw.bbox;
  if (
    !Array.isArray(bboxValue) ||
    bboxValue.length !== 4 ||
    !bboxValue.every((number) => typeof number === 'number' && Number.isFinite(number))
  ) {
    throw borderNamesError(
      file,
      'zangnanFrame.bbox',
      `须为有限的 [w, s, e, n] 外包框，实际 ${JSON.stringify(bboxValue ?? null)}`,
    );
  }
  const [west, south, east, north] = bboxValue as [number, number, number, number];
  if (
    west < -180 ||
    west > 180 ||
    south < -90 ||
    south > 90 ||
    east < -180 ||
    east > 180 ||
    north < -90 ||
    north > 90
  ) {
    throw borderNamesError(
      file,
      'zangnanFrame.bbox',
      `坐标越界：[${west}, ${south}, ${east}, ${north}]（经度 -180..180，纬度 -90..90）`,
    );
  }
  const chinaAreaKm2 = frameRaw.chinaAreaKm2;
  if (typeof chinaAreaKm2 !== 'number' || !Number.isFinite(chinaAreaKm2) || chinaAreaKm2 < 0) {
    throw borderNamesError(
      file,
      'zangnanFrame.chinaAreaKm2',
      `须为有限非负数，实际 ${JSON.stringify(chinaAreaKm2 ?? null)}`,
    );
  }
  const toleranceKm2 = frameRaw.toleranceKm2;
  if (typeof toleranceKm2 !== 'number' || !Number.isFinite(toleranceKm2) || toleranceKm2 < 0) {
    throw borderNamesError(
      file,
      'zangnanFrame.toleranceKm2',
      `须为有限非负数，实际 ${JSON.stringify(toleranceKm2 ?? null)}`,
    );
  }
  nameStringField(frameRaw, 'note', file, 'zangnanFrame');

  const zangnanFrame: ZangnanFrame = {
    bbox: [west, south, east, north],
    chinaAreaKm2,
    toleranceKm2,
    note: frameRaw.note as string,
  };

  return { sources, zangnan, westSector, zangnanFrame };
}

/** Read border-names.yaml from a data root and validate it. */
export function loadBorderNames(root: string = ROOT_DIR): BorderNames {
  const result = parseDataFileResult(join(root, BORDER_NAMES_FILE), root);
  if (result.issue) throw new Error(`${BORDER_NAMES_FILE}: ${result.issue.message}`);
  return parseBorderNames(result.data, BORDER_NAMES_FILE);
}

/** How far the dash10 gate enforcement goes: release fails, preview warns, dev does nothing. */
export type BuildKind = 'release' | 'preview' | 'dev';

/**
 * dash10 (DATA §1.3) gate for each build kind: null when the build may include
 * a reviewed tenth dash-line with geometry, otherwise how loud to be about it.
 */
export function dash10Gate(
  dash10: Dash10Feature,
  buildKind: BuildKind,
): { level: 'error' | 'warn'; message: string } | null {
  if (dash10.properties.reviewed === true && dash10.geometry !== null) return null;
  if (buildKind === 'dev') return null;
  if (dash10.properties.reviewed === true) {
    if (buildKind === 'release') {
      return {
        level: 'error',
        message: 'dash10.geometry=null：release 构建失败（第 10 段断续线无几何，DATA §1.3）',
      };
    }
    return {
      level: 'warn',
      message: 'dash10.geometry=null：preview 构建仅警告（第 10 段断续线无几何，DATA §1.3）',
    };
  }
  if (buildKind === 'release') {
    return {
      level: 'error',
      message: 'dash10.reviewed=false：release 构建失败（第 10 段断续线未签核，DATA §1.3）',
    };
  }
  return {
    level: 'warn',
    message:
      'dash10.reviewed=false：preview 构建仅警告（第 10 段断续线未签核，v* release 构建会失败，DATA §1.3）',
  };
}

/** Fail release builds and warn on preview builds when dash10 is unreviewed. */
export function assertDash10Releasable(dash10: Dash10Feature, buildKind: BuildKind): void {
  const gate = dash10Gate(dash10, buildKind);
  if (!gate) return;
  if (gate.level === 'error') throw new Error(gate.message);
  console.warn(`WARN ${gate.message}`);
}

/**
 * dash9 (DATA §1.3) gate for each build kind: null when every segment is
 * reviewed, otherwise how loud to be about the unreviewed seq numbers.
 */
export function dash9Gate(
  dash9: readonly Dash9Feature[],
  buildKind: BuildKind,
): { level: 'error' | 'warn'; message: string } | null {
  const unreviewed = dash9
    .filter((feature) => feature.properties.reviewed !== true)
    .map((feature) => feature.properties.seq)
    .sort((a, b) => a - b);
  if (unreviewed.length === 0) return null;
  if (buildKind === 'dev') return null;
  const seqs = unreviewed.join('、');
  if (buildKind === 'release') {
    return {
      level: 'error',
      message: `dash9.reviewed=false：release 构建失败（第 ${seqs} 段断续线未签核，DATA §1.3）`,
    };
  }
  return {
    level: 'warn',
    message: `dash9.reviewed=false：preview 构建仅警告（第 ${seqs} 段断续线未签核，v* release 构建会失败，DATA §1.3）`,
  };
}

/** Fail release builds and warn on preview builds when any dash9 segment is unreviewed. */
export function assertDash9Releasable(dash9: readonly Dash9Feature[], buildKind: BuildKind): void {
  const gate = dash9Gate(dash9, buildKind);
  if (!gate) return;
  if (gate.level === 'error') throw new Error(gate.message);
  console.warn(`WARN ${gate.message}`);
}

/** Read the build kind from BUILD_KIND; release/preview, anything else is dev. */
export function buildKindFromEnv(env: NodeJS.ProcessEnv = process.env): BuildKind {
  if (env.BUILD_KIND === 'release') return 'release';
  if (env.BUILD_KIND === 'preview') return 'preview';
  return 'dev';
}

/** PD scope note for prc-baselines (exact text from lead decision). */
export const PRC_BASELINES_NOTE =
  '中华人民共和国政府领海基线声明（政府声明）：本项目只取声明原文中的基点名称、序号与经纬度（事实与名录），不使用、不复制任何地图图像。';

/** PD scope note for fujian-mzt-xzqh-2025 (exact text from lead decision). */
export const FUJIAN_XZQH_NOTE =
  '福建省民政厅公布的行政区划名录文本：本项目只取名录原文中的行政区划名称与代码（金门县 350527 属泉州市，事实与名录），不使用、不复制任何地图图像。';

/** Exact geoBoundaries attribution line (single line, verbatim from lead decision). */
export const GEOBOUNDARIES_ATTRIBUTION =
  'geoBoundaries（Runfola et al. 2020）；原始数据：国家测绘地理信息局 1:400 万基础地理数据';
