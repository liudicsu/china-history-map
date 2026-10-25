/**
 * Basemap build (DATA §1.3): derives the province/sar/neighbor/border/dash/
 * island/coast layers and the core pmtiles package from the pinned ADM2 and
 * Natural Earth inputs (DATA §1.3, §13; DESIGN §17 C2; TASKS_FOR_OPENCODE M1 1.4).
 *
 * ADM2 variant (full, not simplified): the simplified variant saves only ~8%
 * vertices (145,801 vs 159,315) with identical topology/coverage (the same
 * 22-part national dissolve); the full geometry is the authoritative single
 * border source and is better for the 50 m / point assertions, while
 * tippecanoe simplifies per zoom anyway. Recorded in the sidecar as
 * `adm2Variant`/`adm2VariantReason`.
 *
 * 金门县（含烈屿/小金门与乌丘）与马祖列岛（连江县）行政上属福建省，但其
 * Natural Earth admin_1 单元编码为 TW-KIN（乌丘/马祖在 NE 5.1.1 里根本没有要
 * 素），故 assignProvince 把 TW-KIN/TW-LIE 一律归入 CN-FJ；缺失的小岛面取
 * NE 5.1.1 ne_10m_minor_islands 中含 Wikidata P625 锚点（或 1000 m 内最近）的
 * 岛面并入 CN-FJ。来源 (also a sidecar sources entry): { id: 'fujian-mzt-xzqh-2025',
 * license: 'PD', kind: 'primary',
 * url: 'https://mzt.fujian.gov.cn/gk/zcfg/gfxwj/202507/t20250718_6968735.htm',
 * locator: '福建省民政厅《福建省行政区划名录及代码（截至2025年6月30日）》泉州市：金门县 350527；福州市：连江县 350122（含马祖乡 350122206）',
 * retrieved: '2026-10-23' }.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { removeSourcesRecords, upsertSourcesRecords } from '../lib/sources-json';
import {
  area,
  bbox as bboxOf,
  booleanIntersects,
  booleanPointInPolygon,
  buffer,
  centroid,
  difference,
  distance,
  featureCollection,
  intersect,
  lineString,
  point,
  pointOnFeature,
  pointToLineDistance,
  pointToPolygonDistance,
  polygonToLine,
  rewind,
  union,
} from '@turf/turf';
import type {
  BBox,
  Feature,
  FeatureCollection,
  Geometry,
  LineString,
  MultiLineString,
  GeometryCollection,
  MultiPolygon,
  Point,
  Polygon,
  Position,
} from 'geojson';
import {
  BASEMAP_BUILD_DIR,
  BASEMAP_LAYERS,
  CLIP_BBOX,
  GAP_EPSILON_M2,
  ISLAND_ASSERT_POINTS,
  FUJIAN_MINOR_ISLAND_ANCHORS,
  MINOR_ISLAND_ANCHOR_MAX_M,
  NEIGHBOR_EXCLUDED_ADM0,
  NE_ISLAND_MAX_CHINA_KM,
  NE_ISLAND_MIN_NEIGHBOUR_KM,
  PROVINCE_COUNT,
  PRC_BASELINES_NOTE,
  FUJIAN_XZQH_NOTE,
  assertDash10Releasable,
  assertDash9Releasable,
  buildKindFromEnv,
  islandRing,
  loadBorderGeometry,
  loadBorderLineTypes,
  loadDash10,
  loadDash9,
  loadIslands,
  type BorderGeometrySection,
  type BorderKind,
  type BorderLineTypeSegment,
  type BorderLineTypes,
  type Dash10Feature,
  type Dash9Feature,
  type BuildKind,
  type IslandEntry,
  type MinorIslandAnchor,
} from '../lib/basemap';
import {
  GAPS_DROPPED_FILE_NAME,
  droppedGapReport,
  formatGapReport,
  formatIslandReport,
  restoredIslandReport,
} from './basemap-gap-report';
import { loadBaselines } from '../lib/baselines';
import { checkIslandAuthority, loadIslandSources } from '../lib/island-sources';
import type { BaselinesFile } from '../lib/baselines';
import {
  countInteriorHoles,
  dropNearDuplicateVertices,
  makeValid,
  validityError,
} from '../lib/basemap-valid';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';
import { containsTaiwanCountryName, toSimplifiedZh } from '../lib/zh';
import { GB_COMMIT, GB_FILES, geoBoundariesUrl } from '../fetch/geoboundaries';
import { NE_VERSION } from '../fetch/naturalearth';
import { BASEMAP_SOURCE_IDS, mapAttribution } from '../../src/lib/attribution';

// --- derived precision and seam tolerances -----------------------------------

/** Output precision (1e-7 degrees) for every derived GeoJSON. */
const PRECISION = '0.0000001';
/** Footprint tolerance for the seam-gap neighbour test, in metres. */
const GAP_TOUCH_BUFFER_M = 1;
/** Shared-border buffer for orphan ADM2 units, in kilometres. */
const ORPHAN_BUFFER_KM = 1;
/** Expansion of a seam-gap part bbox for the Voronoi label points, in degrees. */
const GAP_VORONOI_EXPAND_DEG = 0.5;
/** Coastline touch test for a gap part, in metres (contract C-I step 4c). */
const COAST_TOUCH_BUFFER_M = 200;
/** Province touch test for a restored gap part, in metres. */
const PROVINCE_TOUCH_BUFFER_M = 100;
/**
 * Baseline-island touch test for a whole-island gap part, in kilometres.
 * Natural Earth 1:10m island geometry is offset up to ~3 km from the
 * baseline-point polygons: the 钓鱼岛 group piece at 123.6035,25.7406 is
 * 2.86 km from diaoyu-dao, so a 1 km buffer let it fall through to
 * nearest-province; 5 km covers that offset.
 */
const ISLAND_TOUCH_BUFFER_KM = 5;
/** Buffer used to pick the ADM2 unit absorbing an inland hole, in metres. */
const HOLE_FILL_BUFFER_M = 50;

const VALIDITY_METHOD =
  'jsts 2.7.1 IsValidOp 校验；无效面 buffer(0) 修复（面积变化 ≤ max(1000 m², 1e-6)）；修复后国家面内环为被中国陆地围合的水域，按接触省份并入（跨省沿省界 Voronoi 切分）';

type ValidityLayer = 'country' | 'land' | 'province' | 'sar' | 'neighbor' | 'scs_islands';

/**
 * Why the PINNED ADM2 geometry is geoBoundaries-CHN-ADM2.geojson (the full
 * variant), stated for the sidecar (and mirrored in the header comment).
 */
const ADM2_VARIANT_REASON =
  '简化版仅省约 8% 顶点（145,801 对 159,315），拓扑与范围不变（22 段国界融合结果一致）；' +
  '全量几何是唯一权威边界源（50 m 与点位断言更稳），瓦片端由 tippecanoe 按 zoom 简化。';

const FUJIAN_TW_KIN_SOURCE = {
  id: 'fujian-mzt-xzqh-2025',
  license: 'PD',
  kind: 'primary',
  url: 'https://mzt.fujian.gov.cn/gk/zcfg/gfxwj/202507/t20250718_6968735.htm',
  locator:
    '福建省民政厅《福建省行政区划名录及代码（截至2025年6月30日）》泉州市：金门县 350527；福州市：连江县 350122（含马祖乡 350122206）',
  retrieved: '2026-10-23',
};

// --- small helpers -------------------------------------------------------------

export type BoxFeature<T extends Polygon | MultiPolygon = Polygon | MultiPolygon> = Feature<T>;
export type BoxGeometry = Polygon | MultiPolygon;

function boxFeature(geometry: BoxGeometry): BoxFeature {
  return { type: 'Feature', properties: {}, geometry };
}

/**
 * Build the region R between the new line and the replaced chain (BM-7).
 * The data file shares every crossing of `line` and `replaces` as an exact
 * vertex of both (pre-noded by docs/review/bm7_emit.py), so R is split at the
 * shared vertices into simple rings: line[a..b] + reverse(replaces[c..d]).
 * Parts only touch at shared vertices; stretches where both lines coincide
 * (zero area) are skipped.
 */
export function borderGeometryRegion(section: BorderGeometrySection): BoxGeometry | null {
  const key = (p: Position): string => `${p[0]},${p[1]}`;
  const replacesIndex = new Map<string, number>();
  section.replaces.forEach((p, i) => {
    if (!replacesIndex.has(key(p))) replacesIndex.set(key(p), i);
  });
  const shared: [number, number][] = [];
  section.line.forEach((p, i) => {
    const j = replacesIndex.get(key(p));
    if (j !== undefined) shared.push([i, j]);
  });
  const last = shared[shared.length - 1];
  if (
    shared.length < 2 ||
    shared[0][0] !== 0 ||
    shared[0][1] !== 0 ||
    last[0] !== section.line.length - 1 ||
    last[1] !== section.replaces.length - 1
  ) {
    throw new Error(`BM-7 ${section.id}：line 与 replaces 的首尾顶点必须相同`);
  }
  const parts: Position[][][] = [];
  for (let k = 0; k + 1 < shared.length; k += 1) {
    const [la, ra] = shared[k];
    const [lb, rb] = shared[k + 1];
    if (rb <= ra) {
      throw new Error(`BM-7 ${section.id}：line 与 replaces 共享顶点顺序不一致`);
    }
    const ring: Position[] = [
      ...section.line.slice(la, lb + 1),
      ...section.replaces.slice(ra, rb).reverse(),
    ];
    if (ring.length < 4) continue;
    const polygon: Polygon = { type: 'Polygon', coordinates: [ring] };
    if (area({ type: 'Feature', properties: {}, geometry: polygon }) < 1) continue;
    const rewound = rewind(
      { type: 'Feature', properties: {}, geometry: polygon },
      { reverse: false },
    ) as Feature<Polygon>;
    parts.push(rewound.geometry.coordinates);
  }
  if (parts.length === 0) return null;
  if (parts.length === 1) return { type: 'Polygon', coordinates: parts[0] };
  return { type: 'MultiPolygon', coordinates: parts };
}

/** Apply border geometry sections to units and neighbours (BM-7). */
export function applyBorderGeometry(
  units: Feature[],
  neighbours: Feature[],
  sections: BorderGeometrySection[],
  provinceNames: ReadonlyMap<string, string>,
): {
  units: Feature[];
  neighbours: Feature[];
  summaries: { id: string; gainedKm2: number; lostKm2: number }[];
} {
  const summaries: { id: string; gainedKm2: number; lostKm2: number }[] = [];
  let updatedUnits = [...units];
  let updatedNeighbours = [...neighbours];

  // Collect all section vertices (line + replaces) for final snapping
  const sectionVertices: Position[] = [];
  for (const section of sections) {
    sectionVertices.push(...section.line);
    sectionVertices.push(...section.replaces);
  }

  for (const section of sections) {
    const region = borderGeometryRegion(section);
    if (!region) {
      summaries.push({ id: section.id, gainedKm2: 0, lostKm2: 0 });
      continue;
    }

    const regionFeature = boxFeature(region);
    const regionBbox = bboxOf(regionFeature);

    // Find intersecting units (before adding gain)
    const intersectingUnits = updatedUnits.filter((unit) => {
      if (!unit.geometry) return false;
      return (
        bboxesIntersect(bboxOf(unit.geometry), regionBbox) && booleanIntersects(unit, regionFeature)
      );
    });

    // China gains: R - (union of intersecting units)
    let unionOfUnits: BoxGeometry | null = null;
    if (intersectingUnits.length === 1) {
      unionOfUnits = requirePolygon(intersectingUnits[0].geometry, 'unit');
    } else if (intersectingUnits.length > 1) {
      const unitGeoms = intersectingUnits.map((u) =>
        boxFeature(requirePolygon(u.geometry, 'unit')),
      );
      const unionResult = union(featureCollection(unitGeoms as Feature<Polygon | MultiPolygon>[]));
      if (unionResult) {
        unionOfUnits = requirePolygon(unionResult.geometry, 'union');
      }
    }
    const gainGeometry = unionOfUnits
      ? difference(
          featureCollection([regionFeature, boxFeature(unionOfUnits)] as Feature<
            Polygon | MultiPolygon
          >[]),
        )
      : regionFeature;
    let gainedKm2 = 0;
    if (gainGeometry && gainGeometry.geometry) {
      const gainGeom = makeValid(
        requirePolygon(gainGeometry.geometry, `BM-7 ${section.id} gain`),
        `BM-7 ${section.id} gain`,
      );
      const gainAreaM2 = area({ type: 'Feature', properties: {}, geometry: gainGeom });
      gainedKm2 = Math.round((gainAreaM2 / 1e6) * 1000) / 1000;
      if (gainAreaM2 > 0) {
        const nameZh = provinceNames.get(section.province);
        if (!nameZh)
          throw new Error(
            `BM-7 ${section.id}: province ${section.province} not found in provinceNames`,
          );
        const gainFeature: Feature = {
          type: 'Feature',
          properties: {
            code: section.province,
            name_zh: nameZh,
            land: 1,
            gap: `bm7:${section.id}`,
          },
          geometry: gainGeom,
        };
        updatedUnits.push(gainFeature);
      }
    }

    // China loses: each intersecting unit - R (skip the gain feature just added)
    let lostKm2 = 0;
    const remainingUnits: Feature[] = [];
    for (const unit of updatedUnits) {
      if (!unit.geometry) {
        remainingUnits.push(unit);
        continue;
      }
      const unitGap = featureProp(unit, 'gap');
      if (unitGap === `bm7:${section.id}`) {
        remainingUnits.push(unit);
        continue;
      }
      if (
        !bboxesIntersect(bboxOf(unit.geometry), regionBbox) ||
        !booleanIntersects(unit, regionFeature)
      ) {
        remainingUnits.push(unit);
        continue;
      }
      const diff = difference(
        featureCollection([unit, regionFeature] as Feature<Polygon | MultiPolygon>[]),
      );
      if (!diff || !diff.geometry) {
        // Unit completely removed
        const unitArea = area(unit);
        lostKm2 += unitArea / 1e6;
        continue;
      }
      const newGeom = makeValid(
        requirePolygon(diff.geometry, `BM-7 ${section.id} unit diff`),
        `BM-7 ${section.id} unit diff`,
      );
      const newArea = area({ type: 'Feature', properties: {}, geometry: newGeom });
      const oldArea = area(unit);
      lostKm2 += (oldArea - newArea) / 1e6;
      remainingUnits.push({ ...unit, geometry: newGeom });
    }
    updatedUnits = remainingUnits;
    lostKm2 = Math.round(lostKm2 * 1000) / 1000;

    // Neighbour: union with R
    const neighbourIndex = updatedNeighbours.findIndex(
      (n) => featureProp(n, 'adm0_a3') === section.adm0_a3,
    );
    if (neighbourIndex < 0) {
      throw new Error(`BM-7 ${section.id}: neighbour ${section.adm0_a3} not found`);
    }
    const neighbour = updatedNeighbours[neighbourIndex];
    const neighbourUnion = union(
      featureCollection([neighbour, regionFeature] as Feature<Polygon | MultiPolygon>[]),
    );
    if (!neighbourUnion) {
      throw new Error(`BM-7 ${section.id}: neighbour union failed`);
    }
    // R can cross the old line more than once: part of it is on the neighbour
    // side (China gains it) and part on the China side (China loses it). Union
    // alone would leave the gain area on both sides; subtract China's gain from
    // the neighbour so the redraw only transfers land.
    let neighbourGeometry = requirePolygon(neighbourUnion.geometry, `BM-7 ${section.id} neighbour`);
    if (gainGeometry?.geometry) {
      const adjusted = difference(
        featureCollection([
          boxFeature(neighbourGeometry),
          gainGeometry as Feature<Polygon | MultiPolygon>,
        ]),
      );
      if (!adjusted?.geometry) {
        throw new Error(`BM-7 ${section.id}: neighbour loses its entire area to China`);
      }
      neighbourGeometry = requirePolygon(adjusted.geometry, `BM-7 ${section.id} neighbour diff`);
    }
    updatedNeighbours[neighbourIndex] = {
      ...neighbour,
      geometry: makeValid(neighbourGeometry, `BM-7 ${section.id} neighbour`),
    };

    summaries.push({ id: section.id, gainedKm2, lostKm2 });
  }

  // Snap 1e-7-scale drift (mapshaper/turf rounding) back onto the exact
  // section vertices, only for features near a section.
  const tol = 1e-6;
  const sectionBbox = expandedBbox(
    bboxOf({ type: 'MultiPoint', coordinates: sectionVertices }),
    0.01,
  );
  const snapFeature = (feature: Feature): Feature => {
    const geometry = feature.geometry;
    if (!geometry || (geometry.type !== 'Polygon' && geometry.type !== 'MultiPolygon'))
      return feature;
    if (!bboxesIntersect(bboxOf(geometry), sectionBbox)) return feature;
    const snapped = snapToVertices(geometry, sectionVertices, tol);
    if (!snapped) throw new Error('BM-7：吸附后要素几何退化为空');
    return { ...feature, geometry: snapped };
  };
  updatedUnits = updatedUnits.map(snapFeature);
  updatedNeighbours = updatedNeighbours.map(snapFeature);

  // Unit boundaries that end on a new line leave T-junction vertices on it
  // after `unit − R`; the dissolved country keeps them, so the neighbour ring
  // must carry them too or borderFeatures() splits the vertex-matched run.
  for (const section of sections) {
    const onLine = unitVerticesOnLine(updatedUnits, section.line);
    if (onLine.length === 0) continue;
    updatedNeighbours = updatedNeighbours.map((neighbour) => {
      if (featureProp(neighbour, 'adm0_a3') !== section.adm0_a3) return neighbour;
      const geometry = requirePolygon(neighbour.geometry, `邻国 ${section.adm0_a3}`);
      return { ...neighbour, geometry: insertVerticesOnEdges(geometry, onLine) };
    });
  }

  return { units: updatedUnits, neighbours: updatedNeighbours, summaries };
}

function featureProp(feature: Feature, key: string): unknown {
  const properties = feature.properties as Record<string, unknown> | null | undefined;
  return properties?.[key];
}

function requirePolygon(geometry: Feature['geometry'], label: string): BoxGeometry {
  if (!geometry || (geometry.type !== 'Polygon' && geometry.type !== 'MultiPolygon')) {
    throw new Error(`${label} 缺少 (Multi)Polygon 几何`);
  }
  return geometry;
}

function readFeatureCollection(path: string): FeatureCollection {
  const data: unknown = JSON.parse(readFileSync(path, 'utf8'));
  if (
    typeof data !== 'object' ||
    data === null ||
    (data as FeatureCollection).type !== 'FeatureCollection' ||
    !Array.isArray((data as FeatureCollection).features)
  ) {
    throw new Error(`${path} 不是 FeatureCollection`);
  }
  return data as FeatureCollection;
}

function writeGeoJson(path: string, features: readonly Feature<Geometry | null>[]): void {
  writeFileSync(path, `${JSON.stringify({ type: 'FeatureCollection', features })}\n`);
}

function mapshaper(root: string, args: readonly string[]): void {
  execFileSync(join(root, 'node_modules', '.bin', 'mapshaper'), args, { stdio: 'inherit' });
}

function bboxesIntersect(a: BBox, b: BBox): boolean {
  return a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
}

function expandedBbox(bbox: BBox, degrees: number): BBox {
  return [
    Math.max(-180, bbox[0] - degrees),
    Math.max(-90, bbox[1] - degrees),
    Math.min(180, bbox[2] + degrees),
    Math.min(90, bbox[3] + degrees),
  ];
}

function bboxContains(bbox: BBox, position: Position): boolean {
  return (
    position[0] >= bbox[0] &&
    position[1] >= bbox[1] &&
    position[0] <= bbox[2] &&
    position[1] <= bbox[3]
  );
}

/** All positions of a (Multi)Polygon geometry, in input order. */
function polygonPositions(geometry: BoxGeometry): Position[] {
  const positions: Position[] = [];
  if (geometry.type === 'Polygon') {
    for (const ring of geometry.coordinates) positions.push(...ring);
    return positions;
  }
  for (const polygon of geometry.coordinates) {
    for (const ring of polygon) positions.push(...ring);
  }
  return positions;
}

/** All positions of a line-like geometry, in input order. */
function linePositions(geometry: Geometry | null): Position[] {
  if (!geometry) return [];
  if (geometry.type === 'LineString') return [...geometry.coordinates];
  if (geometry.type === 'MultiLineString') return geometry.coordinates.flat();
  if (geometry.type === 'GeometryCollection') {
    return geometry.geometries.flatMap((child) => linePositions(child));
  }
  return [];
}

const ON_SEGMENT_EPS = 1e-9;

/** Distance (degrees) from p to segment ab and the parameter t of its foot. */
function pointSegment(p: Position, a: Position, b: Position): { d: number; t: number } {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2;
  const c = Math.max(0, Math.min(1, t));
  return { d: Math.hypot(p[0] - (a[0] + c * dx), p[1] - (a[1] + c * dy)), t };
}

/** Unit vertices lying on (but not at a vertex of) a BM-7 line. */
export function unitVerticesOnLine(
  units: readonly Feature[],
  line: readonly Position[],
): Position[] {
  const lineBbox = expandedBbox(bboxOf({ type: 'LineString', coordinates: [...line] }), 1e-6);
  const lineKeys = new Set(line.map((p) => `${p[0]},${p[1]}`));
  const found = new Map<string, Position>();
  for (const unit of units) {
    const geometry = unit.geometry;
    if (!geometry || (geometry.type !== 'Polygon' && geometry.type !== 'MultiPolygon')) continue;
    if (!bboxesIntersect(bboxOf(geometry), lineBbox)) continue;
    for (const p of polygonPositions(geometry)) {
      const key = `${p[0]},${p[1]}`;
      if (lineKeys.has(key) || found.has(key) || !bboxContains(lineBbox, p)) continue;
      for (let i = 0; i + 1 < line.length; i += 1) {
        const { d, t } = pointSegment(p, line[i], line[i + 1]);
        if (d <= ON_SEGMENT_EPS && t > 0 && t < 1) {
          found.set(key, [p[0], p[1]]);
          break;
        }
      }
    }
  }
  return [...found.values()];
}

/** Insert each point into every ring edge it lies on (ordered along the edge). */
export function insertVerticesOnEdges(
  geometry: BoxGeometry,
  points: readonly Position[],
): BoxGeometry {
  const insertRing = (ring: Position[]): Position[] => {
    const out: Position[] = [];
    for (let i = 0; i < ring.length; i += 1) {
      out.push(ring[i]);
      if (i + 1 >= ring.length) break;
      const hits: { t: number; p: Position }[] = [];
      for (const p of points) {
        const { d, t } = pointSegment(p, ring[i], ring[i + 1]);
        if (d <= ON_SEGMENT_EPS && t > 0 && t < 1) hits.push({ t, p });
      }
      hits.sort((x, y) => x.t - y.t).forEach((hit) => out.push(hit.p));
    }
    return out;
  };
  if (geometry.type === 'Polygon')
    return { type: 'Polygon', coordinates: geometry.coordinates.map(insertRing) };
  return {
    type: 'MultiPolygon',
    coordinates: geometry.coordinates.map((polygon) => polygon.map(insertRing)),
  };
}

/**
 * Snap vertices of a geometry to a set of reference vertices within tolerance.
 * Pure function for testing: replaces any vertex within |dlon|,|dlat| <= tol
 * of a reference vertex with that reference vertex's exact coordinates.
 * Then removes consecutive duplicate vertices and ensures rings are closed.
 * Rings with fewer than 4 vertices are discarded.
 */
export function snapToVertices(
  geometry: BoxGeometry,
  vertices: readonly Position[],
  tol: number,
): BoxGeometry | null {
  if (!vertices.length) return geometry;

  const vertexList = [...vertices];

  function snapPosition(pos: Position): Position {
    for (const ref of vertexList) {
      if (Math.abs(pos[0] - ref[0]) <= tol && Math.abs(pos[1] - ref[1]) <= tol) {
        return ref;
      }
    }
    return pos;
  }

  function processRing(ring: Position[]): Position[] {
    const snapped = ring.map(snapPosition);
    const deduped: Position[] = [];
    for (const pos of snapped) {
      const last = deduped[deduped.length - 1];
      if (!last || last[0] !== pos[0] || last[1] !== pos[1]) {
        deduped.push(pos);
      }
    }
    if (deduped.length >= 2) {
      const first = deduped[0];
      const last = deduped[deduped.length - 1];
      if (first[0] !== last[0] || first[1] !== last[1]) {
        deduped.push([first[0], first[1]]);
      }
    }
    return deduped.length >= 4 ? deduped : [];
  }

  // An outer ring that collapses drops the whole polygon (its holes must not
  // become outer rings).
  const processPolygon = (polygon: Position[][]): Position[][] => {
    const rings = polygon.map(processRing);
    if (rings[0] === undefined || rings[0].length === 0) return [];
    return rings.filter((r) => r.length > 0);
  };
  if (geometry.type === 'Polygon') {
    const rings = processPolygon(geometry.coordinates);
    if (rings.length === 0) return null;
    return { type: 'Polygon', coordinates: rings };
  }
  const polygons = geometry.coordinates.map(processPolygon).filter((polygon) => polygon.length > 0);
  if (polygons.length === 0) return null;
  return { type: 'MultiPolygon', coordinates: polygons };
}

/** Every interior ring of a (Multi)Polygon, as a hole polygon feature. */
export function interiorHoleFeatures(geometry: BoxGeometry): Feature<Polygon>[] {
  const parts: Position[][][] =
    geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  const holes: Feature<Polygon>[] = [];
  for (const polygon of parts) {
    for (const ring of polygon.slice(1)) {
      holes.push({
        type: 'Feature',
        properties: {},
        geometry: { type: 'Polygon', coordinates: [ring] },
      });
    }
  }
  return holes;
}

/** Number of interior rings (holes) in a (Multi)Polygon. */
export function countInteriorRings(geometry: BoxGeometry): number {
  return interiorHoleFeatures(geometry).length;
}

/** Intersection overlap area of two (Multi)Polygons (0 when disjoint). */
function overlappingArea(geometryA: BoxGeometry, geometryB: BoxGeometry): number {
  const piece = intersect(featureCollection([boxFeature(geometryA), boxFeature(geometryB)]));
  return piece ? area(piece) : 0;
}

/**
 * Lead decision (2026-10-23): every Natural Earth Spratly admin_1 unit
 * (`-99-X…` / PGA) belongs to 海南省; every other non-China admin_1 is
 * rejected instead of being guessed.
 */
export const ISLAND_ADMIN1_PROVINCE: Readonly<Record<string, ProvinceAssignment>> = {
  'PGA|-99-X': { code: 'CN-HI', name_zh: '海南省' },
};

/** Province of a whole-island gap part from its NE admin_1 attributes; null when not China. */
export function islandAdmin1Province(
  adm0_a3: unknown,
  iso_3166_2: unknown,
  name_zh: unknown,
): ProvinceAssignment | null {
  if (adm0_a3 === 'PGA' && typeof iso_3166_2 === 'string' && iso_3166_2.startsWith('-99-X')) {
    return ISLAND_ADMIN1_PROVINCE['PGA|-99-X'];
  }
  return assignProvince(adm0_a3, iso_3166_2, name_zh);
}

interface DelaunayVoronoi {
  cellPolygon(index: number): number[][];
}
interface DelaunayStatic {
  voronoi(bbox?: number[]): DelaunayVoronoi;
  from(points: readonly number[][]): { voronoi(bbox?: number[]): DelaunayVoronoi };
}

/** d3-delaunay ships no types; load its runtime module without typing it. */
async function loadDelaunay(): Promise<DelaunayStatic> {
  const moduleSpecifier = 'd3-delaunay';
  const module = (await import(moduleSpecifier)) as unknown as {
    Delaunay: DelaunayStatic;
  };
  const delaunay = module.Delaunay;
  if (typeof delaunay?.from !== 'function') {
    throw new Error('d3-delaunay 模块加载失败');
  }
  return delaunay;
}

// --- step 0: gate and inputs ---------------------------------------------------

const ADM2_GEOJSON = join(
  'data-raw',
  'geoboundaries',
  'CHN-ADM2',
  'geoBoundaries-CHN-ADM2.geojson',
);
const NE_DIR = join('data-raw', 'naturalearth', 'v5.1.1');
const NE_COUNTRIES_FILE = join(NE_DIR, 'ne_10m_admin_0_countries_chn.geojson');
const NE_ADMIN1_FILE = join(NE_DIR, 'ne_10m_admin_1_states_provinces.geojson');
const NE_COASTLINE_FILE = join(NE_DIR, 'ne_10m_coastline.geojson');
const NE_MINOR_ISLANDS_FILE = join(NE_DIR, 'ne_10m_minor_islands.geojson');

function assertInputs(root: string): void {
  const required = [
    ADM2_GEOJSON,
    NE_COUNTRIES_FILE,
    NE_ADMIN1_FILE,
    NE_COASTLINE_FILE,
    NE_MINOR_ISLANDS_FILE,
  ];
  for (const file of required) {
    if (!existsSync(join(root, file))) {
      throw new Error(`缺少 ${file}；请先运行 npm run data:fetch`);
    }
  }
}

// --- step 1: 省级归属 -------------------------------------------------------------

const CN_CODE = /^CN-[A-Z]{2}$/;

export interface ProvinceAssignment {
  code: string;
  name_zh: string;
}

/** An already-assigned ADM2 unit, usable as an orphan's boundary neighbour. */
export interface SharedBorderProposal {
  shapeName: string;
  assignment: ProvinceAssignment;
  geometry: BoxGeometry;
}

/**
 * Province of one ADM2 unit from its joined Natural Earth admin_1 attributes;
 * null marks an orphan needing the shared-border assignment. TW-KIN (金门县)
 * and TW-LIE (马祖/连江) belong politically to mainland province 福建省
 * (see FUJIAN_TW_KIN_SOURCE). NE 5.1.1 has no TW-LIE feature at all; the
 * mapping still encodes the lead decision (2026-10-23) so a future NE
 * upgrade cannot put 马祖 in CN-TW.
 */
export function assignProvince(
  adm0_a3: unknown,
  iso_3166_2: unknown,
  name_zh: unknown,
): ProvinceAssignment | null {
  if (adm0_a3 === 'CHN') {
    if (typeof iso_3166_2 !== 'string' || !CN_CODE.test(iso_3166_2)) {
      throw new Error(`CHN 单元 ISO 3166-2 代码不是 CN-xx 形式：${String(iso_3166_2)}`);
    }
    if (typeof name_zh !== 'string' || name_zh.trim().length === 0) {
      throw new Error(`CHN 单元 ${iso_3166_2} 缺少 name_zh`);
    }
    return { code: iso_3166_2, name_zh };
  }
  if (adm0_a3 === 'TWN') {
    return iso_3166_2 === 'TW-KIN' || iso_3166_2 === 'TW-LIE'
      ? { code: 'CN-FJ', name_zh: '福建省' }
      : { code: 'CN-TW', name_zh: '台湾省' };
  }
  if (adm0_a3 === 'HKG') return { code: 'CN-HK', name_zh: '香港特别行政区' };
  if (adm0_a3 === 'MAC') return { code: 'CN-MO', name_zh: '澳门特别行政区' };
  return null;
}

/**
 * Province of an orphan ADM2 unit: the already-assigned unit with the longest
 * shared border, approximated as the largest overlap between the orphan
 * (buffered by ORPHAN_BUFFER_KM km) and every candidate whose bbox intersects
 * the orphan bbox. First candidate wins strict overlaps (deterministic).
 */
export function assignOrphanProvince(
  orphan: { shapeName: string; geometry: BoxGeometry },
  proposals: readonly SharedBorderProposal[],
): ProvinceAssignment {
  const orphanBbox = bboxOf(orphan.geometry);
  const bufferedOrphan = buffer(boxFeature(orphan.geometry), ORPHAN_BUFFER_KM, {
    units: 'kilometers',
  });
  if (!bufferedOrphan) {
    throw new Error(`孤立单元 ${orphan.shapeName} 缓冲失败，无法估算共享边界`);
  }

  let best: SharedBorderProposal | undefined;
  let bestArea = 0;
  for (const proposal of proposals) {
    if (!bboxesIntersect(orphanBbox, bboxOf(proposal.geometry))) continue;
    const areaOf = overlappingArea(bufferedOrphan.geometry, proposal.geometry);
    if (areaOf > bestArea) {
      bestArea = areaOf;
      best = proposal;
    }
  }
  if (!best) {
    throw new Error(`孤立单元 ${orphan.shapeName} 找不到已归属的相邻单元`);
  }
  return best.assignment;
}

interface Adm2Unit {
  shapeName: string;
  shapeID: string;
  geometry: BoxGeometry;
  assignment: ProvinceAssignment;
}

function expectedProvinceCodes(admin1: FeatureCollection): ReadonlySet<string> {
  const codes = new Set<string>();
  for (const feature of admin1.features) {
    const iso_3166_2 = featureProp(feature, 'iso_3166_2');
    if (
      featureProp(feature, 'adm0_a3') === 'CHN' &&
      typeof iso_3166_2 === 'string' &&
      CN_CODE.test(iso_3166_2)
    ) {
      codes.add(iso_3166_2);
    }
  }
  codes.add('CN-TW');
  codes.add('CN-HK');
  codes.add('CN-MO');
  if (codes.size !== PROVINCE_COUNT) {
    throw new Error(
      `Natural Earth admin_1 给出的省级代码（含台/港/澳）应为 ${PROVINCE_COUNT} 个，实际 ${codes.size}`,
    );
  }
  return codes;
}

function assignProvinces(root: string, tmp: string): Feature[] {
  const joinedPath = join(tmp, 'adm2-joined.geojson');
  mapshaper(root, [
    '-i',
    join(root, ADM2_GEOJSON),
    'name=adm2',
    '-i',
    join(root, NE_ADMIN1_FILE),
    'name=a1',
    '-join',
    'target=adm2',
    'a1',
    'largest-overlap',
    'fields=adm0_a3,iso_3166_2,name_zh',
    '-o',
    'target=adm2',
    joinedPath,
  ]);

  const expectedCodes = expectedProvinceCodes(readFeatureCollection(join(root, NE_ADMIN1_FILE)));
  const joined = readFeatureCollection(joinedPath);
  const units: Adm2Unit[] = [];
  const orphanGeometries: { shapeName: string; shapeID: string; geometry: BoxGeometry }[] = [];

  joined.features.forEach((feature, index) => {
    const geometry = requirePolygon(feature.geometry, `ADM2 第 ${index} 个单元`);
    const shapeNameRaw = featureProp(feature, 'shapeName');
    const shapeIDRaw = featureProp(feature, 'shapeID');
    const shapeName = typeof shapeNameRaw === 'string' ? shapeNameRaw : `#${index}`;
    const shapeID = typeof shapeIDRaw === 'string' ? shapeIDRaw : `#${index}`;
    const assignment = assignProvince(
      featureProp(feature, 'adm0_a3'),
      featureProp(feature, 'iso_3166_2'),
      featureProp(feature, 'name_zh'),
    );
    if (assignment) {
      units.push({ shapeName, shapeID, geometry, assignment });
    } else {
      orphanGeometries.push({ shapeName, shapeID, geometry });
    }
  });

  for (const orphan of orphanGeometries) {
    const assignment = assignOrphanProvince(
      orphan,
      units.map((unit) => ({
        shapeName: unit.shapeName,
        assignment: unit.assignment,
        geometry: unit.geometry,
      })),
    );
    units.push({
      shapeName: orphan.shapeName,
      shapeID: orphan.shapeID,
      geometry: orphan.geometry,
      assignment,
    });
    console.log(`basemap: 孤立单元 ${orphan.shapeName} → ${assignment.code}`);
  }

  const assignedCodes = new Set(units.map((unit) => unit.assignment.code));
  const missing = [...expectedCodes].filter((code) => !assignedCodes.has(code));
  if (assignedCodes.size !== PROVINCE_COUNT || missing.length > 0) {
    throw new Error(
      `ADM2 归属只得 ${assignedCodes.size}/${PROVINCE_COUNT} 个省级代码${missing.length > 0 ? `，缺失 ${missing.join(', ')}` : ''}`,
    );
  }

  const features = units.map((unit) => ({
    type: 'Feature' as const,
    properties: {
      shapeID: unit.shapeID,
      code: unit.assignment.code,
      name_zh: unit.assignment.name_zh,
      land: 1,
    },
    geometry: unit.geometry,
  }));
  writeGeoJson(join(tmp, 'adm2-assigned.geojson'), features);
  console.log(`basemap: ADM2 已归属 ${units.length} 个单元（孤立 ${orphanGeometries.length} 个）`);
  return features;
}

/** One filled interior hole, reported in the sidecar. */
export interface FilledHole {
  centroid: [number, number];
  areaKm2: number;
  code: string;
  /** Sorted distinct province codes of every unit whose overlap with the framed hole is > 0. */
  touchingCodes: string[];
  /** Split holes only: per-province piece totals, sorted by code, rounded to 0.001 km². */
  pieces?: { code: string; areaKm2: number }[];
}

/** Result of one fillInteriorHoles pass. */
export interface InteriorHoleFillResult {
  count: number;
  areaM2: number;
  holes: FilledHole[];
}

/** One touching unit (or province) used as a Voronoi site group for a hole split. */
export interface HoleSplitUnit {
  label: string;
  code: string;
  geometry: BoxGeometry;
}

export interface HoleSplitPiece {
  label: string;
  code: string;
  geometry: BoxGeometry;
}

function roundedCentroid(geometry: BoxGeometry): [number, number] {
  const center = centroid(geometry).geometry.coordinates;
  return [Math.round(center[0] * 1e4) / 1e4, Math.round(center[1] * 1e4) / 1e4];
}

function roundKm2(areaM2: number): number {
  return Math.round((areaM2 / 1e6) * 1000) / 1000;
}

function pieceTotalsByCode(
  pieces: readonly { code: string; geometry: BoxGeometry }[],
): { code: string; areaM2: number }[] {
  const byCode = new Map<string, number>();
  for (const piece of pieces) {
    byCode.set(piece.code, (byCode.get(piece.code) ?? 0) + area(boxFeature(piece.geometry)));
  }
  return [...byCode]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([code, areaM2]) => ({ code, areaM2 }));
}

function summarizePieces(
  pieces: readonly { code: string; geometry: BoxGeometry }[],
): { code: string; areaKm2: number }[] {
  return pieceTotalsByCode(pieces).map(({ code, areaM2 }) => ({
    code,
    areaKm2: roundKm2(areaM2),
  }));
}

function largestPieceCode(pieces: readonly { code: string; geometry: BoxGeometry }[]): string {
  const [largest] = [...pieceTotalsByCode(pieces)].sort(
    (a, b) => b.areaM2 - a.areaM2 || a.code.localeCompare(b.code),
  );
  if (!largest) throw new Error('切分洞没有任何 piece');
  return largest.code;
}

function assertSplitArea(
  pieces: readonly { geometry: BoxGeometry }[],
  holeAreaM2: number,
  label: string,
  centroidRounded: [number, number],
): void {
  const piecesAreaM2 = pieces.reduce((sum, piece) => sum + area(boxFeature(piece.geometry)), 0);
  if (Math.abs(piecesAreaM2 - holeAreaM2) > Math.max(1000, holeAreaM2 * 0.001)) {
    throw new Error(
      `${label}跨省洞 [${centroidRounded.join(', ')}] 切分总面积 ${piecesAreaM2.toFixed(1)} m² 不等于洞面积 ${holeAreaM2.toFixed(1)} m²（容差 max(1000 m², 0.1%)）`,
    );
  }
}

async function splitHoleWithBBox(
  hole: BoxGeometry,
  units: readonly HoleSplitUnit[],
  siteBbox: BBox,
): Promise<HoleSplitPiece[]> {
  const groups: GapSiteGroup[] = units.map((unit) => ({
    label: unit.label,
    positions: polygonPositions(unit.geometry).filter((position) =>
      bboxContains(siteBbox, position),
    ),
  }));
  const pieces = await splitGapPart(await loadDelaunay(), boxFeature(hole), groups);
  const codeByLabel = new Map(units.map((unit) => [unit.label, unit.code]));
  return pieces.map((piece) => {
    const code = codeByLabel.get(piece.label);
    if (code === undefined) {
      throw new Error(`切分片标签 ${piece.label} 没有对应单元`);
    }
    return { label: piece.label, code, geometry: piece.geometry };
  });
}

/** Pure split helper for tests: one Voronoi group per unit, expanded hole bbox. */
export async function splitHoleByUnits(
  hole: BoxGeometry,
  units: readonly HoleSplitUnit[],
): Promise<HoleSplitPiece[]> {
  return splitHoleWithBBox(hole, units, expandedBbox(bboxOf(hole), GAP_VORONOI_EXPAND_DEG));
}

/**
 * Fill the interior rings of the dissolved assigned land by appending each
 * hole to the unit sharing the longest boundary (largest overlap with the
 * hole buffered by 50 m). A hole touching units of more than one province is
 * split along the ADM2 lines: one Voronoi group per touching unit, whose label
 * positions are the unit's ring vertices inside the framed hole's bbox. A hole
 * touching units of a single province keeps the whole-hole → best-unit path.
 */
async function fillInteriorHoles(
  root: string,
  assignedPath: string,
  dissolvedPath: string,
  label: string,
  rewind = true,
): Promise<InteriorHoleFillResult> {
  mapshaper(root, [
    '-i',
    assignedPath,
    ...(rewind ? ['-clean', 'rewind'] : []),
    '-dissolve',
    'land',
    '-o',
    `precision=${PRECISION}`,
    dissolvedPath,
  ]);

  const dissolved = readFeatureCollection(dissolvedPath);
  const holes = dissolved.features.flatMap((feature) =>
    feature.geometry ? interiorHoleFeatures(requirePolygon(feature.geometry, '国家陆地')) : [],
  );
  if (holes.length === 0) return { count: 0, areaM2: 0, holes: [] };

  const assigned = readFeatureCollection(assignedPath);
  const filled: Feature[] = [];
  const filledHoles: FilledHole[] = [];
  let areaM2 = 0;
  for (const hole of holes) {
    const framed = buffer(hole, HOLE_FILL_BUFFER_M, { units: 'meters' });
    let best: Feature | undefined;
    let bestOverlap = 0;
    const touchingUnitIndexes = new Map<number, string>();
    if (framed) {
      const holeBbox = bboxOf(hole);
      assigned.features.forEach((unit, unitIndex) => {
        if (!unit.geometry || !bboxesIntersect(bboxOf(unit.geometry), holeBbox)) return;
        const code = featureProp(unit, 'code');
        if (typeof code !== 'string' || code === '') {
          throw new Error(`${label}ADM2 单元 #${unitIndex} 缺少 code（数据缺陷）`);
        }
        const overlap = overlappingArea(
          framed.geometry,
          requirePolygon(unit.geometry, 'ADM2 单元'),
        );
        if (overlap > 0) touchingUnitIndexes.set(unitIndex, code);
        if (overlap > bestOverlap) {
          bestOverlap = overlap;
          best = unit;
        }
      });
    }
    if (!best) throw new Error(`${label}找不到可吸收的 ADM2 单元`);
    const touchingCodes = [...new Set(touchingUnitIndexes.values())].sort();
    const holeAreaM2 = area(hole);
    const rounded = roundedCentroid(hole.geometry);
    if (touchingCodes.length > 1) {
      const framedBbox = framed ? bboxOf(framed.geometry) : bboxOf(hole.geometry);
      const units: HoleSplitUnit[] = [...touchingUnitIndexes].map(([unitIndex, code]) => ({
        label: String(unitIndex),
        code,
        geometry: requirePolygon(assigned.features[unitIndex].geometry, 'ADM2 单元'),
      }));
      const pieces = await splitHoleWithBBox(hole.geometry, units, framedBbox);
      if (pieces.length === 0) {
        throw new Error(`${label}跨省洞 [${rounded.join(', ')}] 无法切分（无 Voronoi 点）`);
      }
      assertSplitArea(pieces, holeAreaM2, label, rounded);
      for (const piece of pieces) {
        const unit = assigned.features[Number(piece.label)];
        filled.push({
          type: 'Feature',
          properties: { ...(unit.properties ?? {}) },
          geometry: piece.geometry,
        });
      }
      areaM2 += holeAreaM2;
      const piecesSummary = summarizePieces(pieces);
      const code = largestPieceCode(pieces);
      filledHoles.push({
        centroid: rounded,
        areaKm2: roundKm2(holeAreaM2),
        code,
        touchingCodes,
        pieces: piecesSummary,
      });
      console.log(
        `${label}跨省洞 [${rounded[0]}, ${rounded[1]}] ${roundKm2(holeAreaM2).toFixed(3)} km² 沿 ADM2 线切分：${piecesSummary
          .map((piece) => `${piece.code} ${piece.areaKm2.toFixed(3)} km²`)
          .join('、')}`,
      );
      continue;
    }
    filledHoles.push({
      centroid: rounded,
      areaKm2: roundKm2(holeAreaM2),
      code: String(featureProp(best, 'code') ?? ''),
      touchingCodes,
    });
    filled.push({
      type: 'Feature',
      properties: { ...(best.properties ?? {}) },
      geometry: hole.geometry,
    });
    areaM2 += holeAreaM2;
  }

  writeGeoJson(assignedPath, [...assigned.features, ...filled]);
  console.log(
    `basemap: 填充${label} ${holes.length} 个（${areaM2.toFixed(1)} m²），并入相邻 ADM2 单元`,
  );
  return { count: holes.length, areaM2, holes: filledHoles };
}

/** Fill the two inland county-boundary holes found after the ADM2 dissolve. */
async function fillInlandHoles(root: string, tmp: string): Promise<InteriorHoleFillResult> {
  return fillInteriorHoles(
    root,
    join(tmp, 'adm2-assigned.geojson'),
    join(tmp, 'china-land-holes.geojson'),
    '内陆洞',
    false,
  );
}

// --- final validity pass (SPEC-V2 §2) ------------------------------------------

export interface RepairedPolygon {
  layer: string;
  id: string;
  message: string;
  coordinate: [number, number];
}

export interface CountryHolesFilled {
  count: number;
  areaKm2: number;
  holes: FilledHole[];
}

export interface FinalizeLayersInput {
  country: BoxFeature;
  province: Feature[];
  sar: Feature[];
  neighbor: Feature[];
  scsIslands: Feature[];
}

export interface FinalizeLayersResult {
  country: BoxFeature;
  province: Feature[];
  sar: Feature[];
  neighbor: Feature[];
  scsIslands: Feature[];
  repaired: RepairedPolygon[];
  countryHolesFilled: CountryHolesFilled;
  countryHolesAfter: number;
}

function isPolygonGeometry(geometry: Feature['geometry']): geometry is BoxGeometry {
  return geometry !== null && (geometry.type === 'Polygon' || geometry.type === 'MultiPolygon');
}

/** 要素在 sidecar/断言中的 id：code ?? id ?? adm0_a3，再退到序列下标。 */
function featureLayerId(feature: Feature, index: number): string {
  for (const key of ['code', 'id', 'adm0_a3'] as const) {
    const value = featureProp(feature, key);
    if (typeof value === 'string' && value !== '') return value;
  }
  return `#${index}`;
}

function repairPolygonFeatures(
  features: readonly Feature[],
  layer: ValidityLayer,
  repaired: RepairedPolygon[],
): Feature[] {
  return features.map((feature, index) => {
    if (!feature.geometry || !isPolygonGeometry(feature.geometry)) return feature;
    const problem = validityError(feature.geometry);
    if (!problem) return feature;
    const id = featureLayerId(feature, index);
    repaired.push({
      layer,
      id,
      message: problem.message,
      coordinate: [
        Math.round(problem.coordinate[0] * 1e4) / 1e4,
        Math.round(problem.coordinate[1] * 1e4) / 1e4,
      ],
    });
    return {
      ...feature,
      geometry: makeValid(feature.geometry, `${layer} ${id}`),
    };
  });
}

function withoutInteriorRings(geometry: BoxGeometry): BoxGeometry {
  if (geometry.type === 'Polygon') {
    return { type: 'Polygon', coordinates: [geometry.coordinates[0]] };
  }
  return {
    type: 'MultiPolygon',
    coordinates: geometry.coordinates.map((part) => [part[0]]),
  };
}

function codeOfFeature(feature: Feature, label: string): string {
  const code = featureProp(feature, 'code');
  if (typeof code !== 'string' || code === '') {
    throw new Error(`${label}缺少 code（数据缺陷）`);
  }
  return code;
}

function unionIntoFeature(feature: Feature, geometry: BoxGeometry, label: string): Feature {
  const current = requirePolygon(feature.geometry, label);
  const merged = union(featureCollection([boxFeature(current), boxFeature(geometry)]));
  if (!merged) throw new Error(`${label}并入围合水域失败`);
  return {
    ...feature,
    geometry: makeValid(requirePolygon(merged.geometry, label), label),
  };
}

/**
 * Pure final validity core: makeValid all five polygon layers, then fill the
 * interior rings that only appear on the made-valid country (a self-touching
 * outer ring hides a real hole). Exported so unit tests can exercise it
 * without touching the build directory.
 */
export async function finalizeValidityFeatures(
  input: FinalizeLayersInput,
): Promise<FinalizeLayersResult> {
  const repaired: RepairedPolygon[] = [];
  let countryGeometry = input.country.geometry;
  const countryProblem = validityError(countryGeometry);
  if (countryProblem) {
    const id = featureLayerId(input.country, 0);
    repaired.push({
      layer: 'country',
      id,
      message: countryProblem.message,
      coordinate: [
        Math.round(countryProblem.coordinate[0] * 1e4) / 1e4,
        Math.round(countryProblem.coordinate[1] * 1e4) / 1e4,
      ],
    });
    countryGeometry = makeValid(countryGeometry, `country ${id}`);
  }

  const province = repairPolygonFeatures(input.province, 'province', repaired);
  const sar = repairPolygonFeatures(input.sar, 'sar', repaired);
  const neighbor = repairPolygonFeatures(input.neighbor, 'neighbor', repaired);
  const scsIslands = repairPolygonFeatures(input.scsIslands, 'scs_islands', repaired);

  const holes = interiorHoleFeatures(countryGeometry);
  const filledHoles: FilledHole[] = [];
  let filledAreaM2 = 0;
  for (const hole of holes) {
    const framed = buffer(hole, HOLE_FILL_BUFFER_M, { units: 'meters' });
    const touching = framed
      ? province.filter(
          (feature) =>
            feature.geometry !== null &&
            isPolygonGeometry(feature.geometry) &&
            booleanIntersects(framed, feature),
        )
      : [];
    const touchingCodes = [
      ...new Set(touching.map((feature) => codeOfFeature(feature, '省份'))),
    ].sort();
    if (touchingCodes.length === 0) {
      const center = roundedCentroid(hole.geometry);
      throw new Error(`国家面内环 [${center.join(', ')}] 不接触任何省份`);
    }

    const holeAreaM2 = area(hole);
    const rounded = roundedCentroid(hole.geometry);
    let code: string;
    let allocations: { code: string; geometry: BoxGeometry }[];
    let piecesSummary: { code: string; areaKm2: number }[] | undefined;
    if (touchingCodes.length === 1) {
      code = touchingCodes[0];
      allocations = [{ code, geometry: hole.geometry }];
    } else {
      const siteBbox = expandedBbox(bboxOf(hole.geometry), GAP_VORONOI_EXPAND_DEG);
      const units: HoleSplitUnit[] = touching.map((feature) => {
        const unitCode = codeOfFeature(feature, '省份');
        return {
          label: unitCode,
          code: unitCode,
          geometry: requirePolygon(feature.geometry, `省份 ${unitCode}`),
        };
      });
      const pieces = await splitHoleWithBBox(hole.geometry, units, siteBbox);
      if (pieces.length === 0) {
        throw new Error(`国家面内环 [${rounded.join(', ')}] 无法切分（无 Voronoi 点）`);
      }
      assertSplitArea(pieces, holeAreaM2, '最终内陆洞', rounded);
      allocations = pieces.map((piece) => ({ code: piece.code, geometry: piece.geometry }));
      piecesSummary = summarizePieces(pieces);
      code = largestPieceCode(pieces);
    }

    for (const allocation of allocations) {
      const provinceIndex = province.findIndex(
        (feature) => featureProp(feature, 'code') === allocation.code,
      );
      if (provinceIndex < 0) {
        throw new Error(`国家面内环分配的省份 ${allocation.code} 不在 province 层`);
      }
      province[provinceIndex] = unionIntoFeature(
        province[provinceIndex],
        allocation.geometry,
        `province ${allocation.code}`,
      );

      const sarIndex = sar.findIndex((feature) => featureProp(feature, 'code') === allocation.code);
      if (sarIndex >= 0) {
        sar[sarIndex] = unionIntoFeature(
          sar[sarIndex],
          allocation.geometry,
          `sar ${allocation.code}`,
        );
      }
    }

    filledHoles.push({
      centroid: rounded,
      areaKm2: roundKm2(holeAreaM2),
      code,
      touchingCodes,
      ...(piecesSummary ? { pieces: piecesSummary } : {}),
    });
    filledAreaM2 += holeAreaM2;
  }

  const finalCountryGeometry = withoutInteriorRings(countryGeometry);
  return {
    country: { ...input.country, geometry: finalCountryGeometry },
    province,
    sar,
    neighbor,
    scsIslands,
    repaired,
    countryHolesFilled: {
      count: filledHoles.length,
      areaKm2: roundKm2(filledAreaM2),
      holes: filledHoles,
    },
    countryHolesAfter: countInteriorHoles(finalCountryGeometry),
  };
}

function assertLayerFeaturesValid(features: readonly Feature[], layer: ValidityLayer): void {
  features.forEach((feature, index) => {
    if (!feature.geometry || !isPolygonGeometry(feature.geometry)) return;
    const problem = validityError(feature.geometry);
    if (!problem) return;
    const coordinate = problem.coordinate.map((value) => Math.round(value * 1e4) / 1e4);
    throw new Error(
      `${layer} ${featureLayerId(feature, index)} 无效面：${problem.message} 于 [${coordinate.join(', ')}]`,
    );
  });
}

/** Rewrite the five final layer files, fill made-valid country holes, assert. */
export async function finalizeValidity(buildDir: string): Promise<FinalizeLayersResult> {
  const countryCollection = readFeatureCollection(join(buildDir, 'country.geojson'));
  const countrySource = countryCollection.features[0];
  if (!countrySource) throw new Error('country.geojson 缺少国家要素');
  const result = await finalizeValidityFeatures({
    country: {
      type: 'Feature',
      properties: countrySource.properties ?? {},
      geometry: requirePolygon(countrySource.geometry, '国家多边形'),
    },
    province: readFeatureCollection(join(buildDir, 'province.geojson')).features,
    sar: readFeatureCollection(join(buildDir, 'sar.geojson')).features,
    neighbor: readFeatureCollection(join(buildDir, 'neighbor.geojson')).features,
    scsIslands: readFeatureCollection(join(buildDir, 'scs_islands.geojson')).features,
  });

  writeGeoJson(join(buildDir, 'country.geojson'), [result.country]);
  writeGeoJson(join(buildDir, 'province.geojson'), result.province);
  writeGeoJson(join(buildDir, 'sar.geojson'), result.sar);
  writeGeoJson(join(buildDir, 'neighbor.geojson'), result.neighbor);
  writeGeoJson(join(buildDir, 'scs_islands.geojson'), result.scsIslands);

  assertLayerFeaturesValid([result.country], 'country');
  assertLayerFeaturesValid(result.province, 'province');
  assertLayerFeaturesValid(result.sar, 'sar');
  assertLayerFeaturesValid(result.neighbor, 'neighbor');
  assertLayerFeaturesValid(result.scsIslands, 'scs_islands');
  if (result.countryHolesAfter !== 0) {
    throw new Error(`国家多边形修复后仍有内陆洞：${result.countryHolesAfter} 个`);
  }
  const provinceAreaM2 = result.province.reduce(
    (sum, feature) => sum + (feature.geometry ? area(feature) : 0),
    0,
  );
  const areaDiffM2 = Math.abs(area(result.country) - provinceAreaM2);
  if (areaDiffM2 > 1e6) {
    throw new Error(
      `国家面积与省份面积之和相差 ${(areaDiffM2 / 1e6).toFixed(3)} km²（容差 1 km²）`,
    );
  }

  for (const hole of result.countryHolesFilled.holes) {
    const split = hole.pieces
      ? `（${hole.pieces.map((piece) => `${piece.code} ${piece.areaKm2.toFixed(3)} km²`).join('、')}）`
      : '';
    console.log(
      `basemap: 国家面内环围合水域 [${hole.centroid[0].toFixed(4)}, ${hole.centroid[1].toFixed(4)}] ${hole.areaKm2.toFixed(3)} km² → ${hole.code}${split}`,
    );
  }
  return result;
}

// --- display layer land ---------------------------------------------------------

/**
 * 展示图层 land（DATA §1.3，PR #17 复审）：country/province 仍含
 * 基线岛面以满足 C3 代表点门，但领海基线围成的海域不得作为陆地填色，故另建
 * 独立展示层 land = ADM2 陆地 ∪ NE 岛屿/缝隙面，即最终 country 面减去基线
 * 岛面中海的部分。仅供陆地填色；sidecar 不新增字段（layers 随 BASEMAP_LAYERS）。
 */
async function buildLandLayer(
  root: string,
  buildDir: string,
  tmp: string,
): Promise<{ landKm2: number; baselineSeaKm2: number }> {
  // adm2-assigned.geojson 由 fillInteriorHoles 以 JSON 读/写重写，逐要素
  // properties 原样保留：基线岛面（islandsPolyFeatures）带着 `island`，恢复的
  // 缝隙、NE minor islands 与 D1 的 NE 岛屿块（gap: 'ne-island'）均无 island
  // 字段，因此 `-filter '!island'` 恰好只剔除基线岛面，NE 岛屿块保留在 land、
  // province 与 country 中。
  const landNonbaselinePath = join(tmp, 'land-nonbaseline.geojson');
  mapshaper(root, [
    '-i',
    join(tmp, 'adm2-assigned.geojson'),
    '-filter',
    '!island',
    '-clean',
    'rewind',
    '-dissolve',
    'land',
    '-o',
    `precision=${PRECISION}`,
    landNonbaselinePath,
  ]);

  // 基线岛面中不属于真实陆地的海域：基线面 − ADM2 陆地。
  const baselineOnlyPath = join(tmp, 'baseline-only.geojson');
  mapshaper(root, [
    '-i',
    join(tmp, 'islands-poly-merge.geojson'),
    '-erase',
    landNonbaselinePath,
    '-o',
    `precision=${PRECISION}`,
    baselineOnlyPath,
  ]);
  const baselineOnlyFeatures = readFeatureCollection(baselineOnlyPath)
    .features.filter((feature) => feature.geometry !== null)
    .map((feature) => boxFeature(requirePolygon(feature.geometry, 'baseline-only')));
  let baselineSeaKm2 = 0;
  for (const feature of baselineOnlyFeatures) {
    baselineSeaKm2 += area(feature) / 1e6;
  }

  // land = 最终 country 面减去基线海域（继承 finalizeValidity 的补洞结果）。
  // mapshaper -erase 会保留钓鱼岛/黄岩岛/赤尾屿的基线面（实测），故改用 turf difference。
  const countrySource = readFeatureCollection(join(buildDir, 'country.geojson')).features[0];
  if (!countrySource) throw new Error('country.geojson 缺少国家要素');
  const countryFeature = boxFeature(requirePolygon(countrySource.geometry, '国家多边形'));
  const land = difference(featureCollection([countryFeature, ...baselineOnlyFeatures]));
  if (!land) throw new Error('land 为空：国家面减去基线海域后没有陆地');
  const geometry = makeValid(requirePolygon(land.geometry, 'land'), 'land');
  const feature: BoxFeature = {
    type: 'Feature',
    properties: { id: 'land:china', name_zh: '中国陆地' },
    geometry,
  };
  assertLayerFeaturesValid([feature], 'land');
  writeGeoJson(join(buildDir, 'land.geojson'), [feature]);
  return { landKm2: area(boxFeature(geometry)) / 1e6, baselineSeaKm2 };
}

// --- step 3: islands ------------------------------------------------------------

/** Short label for the island-point layer: the part of the name before any parenthesis. */
function shortIslandName(name: string): string {
  return name.split(/[（(]/, 1)[0].trim();
}

function islandPointFeatures(islands: readonly IslandEntry[]): Feature<Point>[] {
  const features: Feature<Point>[] = [];
  for (const entry of islands) {
    if (!entry.point) continue;
    if (!entry.pointKind) throw new Error(`岛屿 ${entry.id} 的 point 条目缺少 pointKind`);
    features.push({
      type: 'Feature',
      properties: {
        id: entry.id,
        name_zh: shortIslandName(entry.name),
        province: entry.province,
        kind: entry.pointKind,
        ...(entry.pointName !== undefined ? { pointName: entry.pointName } : {}),
      },
      geometry: point(entry.point).geometry,
    });
  }
  return features;
}

function islandFeatures(
  islands: readonly IslandEntry[],
  baselines: BaselinesFile,
): Feature<Polygon | Point | null>[] {
  const features: Feature<Polygon | Point | null>[] = [];
  for (const entry of islands) {
    if (entry.geometry === 'baseline-polygon') {
      const ring = islandRing(entry, baselines);
      const pointCount = new Set(ring.map((position) => position.join(','))).size;
      features.push({
        type: 'Feature',
        properties: {
          id: entry.id,
          name_zh: entry.name,
          province: entry.province,
          verified: true,
          declaration: entry.baselines?.declaration ?? '',
          group: entry.baselines?.group ?? '',
          pointCount,
        },
        geometry: { type: 'Polygon', coordinates: [ring] },
      });
    } else if (entry.geometry === 'point') {
      if (!entry.point) {
        throw new Error(`岛屿 ${entry.id} 的 point 条目缺少坐标`);
      }
      features.push({
        type: 'Feature',
        properties: {
          id: entry.id,
          name_zh: entry.name,
          province: entry.province,
          verified: entry.verified,
          ...(entry.verifyNote !== undefined ? { verifyNote: entry.verifyNote } : {}),
          pointSource: entry.pointSource ?? '',
          pointKind: entry.pointKind,
          ...(entry.pointName !== undefined ? { pointName: entry.pointName } : {}),
        },
        geometry: point(entry.point).geometry,
      });
    } else {
      features.push({
        type: 'Feature',
        properties: {
          id: entry.id,
          name_zh: entry.name,
          province: entry.province,
          verified: false,
          verifyNote: entry.verifyNote ?? '',
        },
        geometry: null,
      });
    }
  }
  return features;
}

// --- step 5: minor islands (金门/马祖/乌丘) -------------------------------------

/**
 * One NE minor-island part borrowed for a 金门/马祖/乌丘 anchor, as reported in
 * the sidecar `minorIslands.islands` list.
 */
export interface MinorIslandSummary {
  anchor: string;
  wikidata: string;
  county: string;
  code: string;
  inside: boolean;
  distanceM: number;
  areaKm2: number;
}

/** Selected CN-FJ minor-island features plus their per-anchor summaries. */
export interface MinorIslandSelection {
  features: Feature<Polygon>[];
  summaries: MinorIslandSummary[];
}

function polygonPartsOf(geometry: Geometry | null): Polygon[] {
  if (geometry?.type === 'Polygon') return [geometry];
  if (geometry?.type === 'MultiPolygon') {
    return geometry.coordinates.map((coordinates) => ({ type: 'Polygon' as const, coordinates }));
  }
  return [];
}

/**
 * Select the `ne_10m_minor_islands` parts standing in for the 金门（烈屿）/
 * 马祖列岛/乌丘 anchors (FUJIAN_MINOR_ISLAND_ANCHORS): the part containing the
 * anchor, else the nearest part whose outer ring is within
 * MINOR_ISLAND_ANCHOR_MAX_M (boundary distance, turf pointToLineDistance).
 * A part chosen by two anchors is emitted once. Every selected part must be
 * new land: overlapping the current ADM2-assigned land by more than
 * GAP_EPSILON_M2 throws. Each part becomes a CN-FJ land feature with
 * `gap: 'minor-island'`, reaching province and country through the existing
 * dissolve.
 */
export function selectMinorIslandParts(
  collection: FeatureCollection,
  anchors: readonly MinorIslandAnchor[] = FUJIAN_MINOR_ISLAND_ANCHORS,
  land: readonly BoxFeature[] = [],
): MinorIslandSelection {
  const parts: Polygon[] = [];
  for (const feature of collection.features) {
    parts.push(...polygonPartsOf(feature.geometry));
  }

  const used = new Set<number>();
  const features: Feature<Polygon>[] = [];
  const summaries: MinorIslandSummary[] = [];

  for (const anchor of anchors) {
    const anchorPoint = point([anchor.lon, anchor.lat]);
    let insideIndex = -1;
    let nearestIndex = -1;
    let nearestDistanceM = Number.POSITIVE_INFINITY;
    parts.forEach((part, index) => {
      if (insideIndex === -1 && booleanPointInPolygon(anchorPoint, part)) {
        insideIndex = index;
      }
      const outer = part.coordinates[0];
      const distance = pointToLineDistance(anchorPoint, lineString(outer), { units: 'meters' });
      if (distance < nearestDistanceM) {
        nearestDistanceM = distance;
        nearestIndex = index;
      }
    });

    let chosen: number;
    let inside: boolean;
    let distanceM: number;
    if (insideIndex >= 0) {
      chosen = insideIndex;
      inside = true;
      distanceM = 0;
    } else if (nearestIndex >= 0 && nearestDistanceM <= MINOR_ISLAND_ANCHOR_MAX_M) {
      chosen = nearestIndex;
      inside = false;
      distanceM = Math.round(nearestDistanceM);
    } else {
      throw new Error(
        `${anchor.name}（${anchor.wikidata}）：ne_10m_minor_islands 中没有岛面包含该锚点，` +
          `${MINOR_ISLAND_ANCHOR_MAX_M} m 内最近的岛面边界距离 ` +
          `${Number.isFinite(nearestDistanceM) ? `${Math.round(nearestDistanceM)} m` : '不存在'}`,
      );
    }

    const part = parts[chosen];
    if (!used.has(chosen)) {
      used.add(chosen);
      const partFeature: Feature<Polygon> = {
        type: 'Feature',
        properties: {},
        geometry: part,
      };
      for (const landFeature of land) {
        const shared = intersect(featureCollection([partFeature, landFeature]));
        const overlapM2 = shared ? area(shared) : 0;
        if (overlapM2 > GAP_EPSILON_M2) {
          throw new Error(
            `${anchor.name} 选中的 minor_islands 岛面与已归属陆地交叠 ${overlapM2.toFixed(1)} m²` +
              `（> ${GAP_EPSILON_M2} m²；这些岛面必须是新陆地）`,
          );
        }
      }
      features.push({
        type: 'Feature',
        properties: {
          code: anchor.province,
          name_zh: '福建省',
          land: 1,
          gap: 'minor-island',
        },
        geometry: part,
      });
    }

    summaries.push({
      anchor: anchor.name,
      wikidata: anchor.wikidata,
      county: anchor.county,
      code: anchor.province,
      inside,
      distanceM,
      areaKm2: Math.round((area(part) / 1e6) * 1000) / 1000,
    });
  }

  return { features, summaries };
}

// --- NE island land merge (D1) --------------------------------------------------

/** Inputs of the NE island land merge (SPEC D1 §4); all fields are required. */
export interface NeIslandLandInput {
  /** ne_10m_minor_islands FeatureCollection (all polygon parts are candidates). */
  minorIslands: FeatureCollection;
  /** ne_10m_admin_0_countries_chn FeatureCollection (CHN/SCR parts inside baselines). */
  countries: FeatureCollection;
  /** Baseline island faces with `island`, `code` and `name_zh` properties. */
  baselineIslands: readonly Feature[];
  /** Existing Chinese land (assigned ADM2 ∪ restored gaps ∪ 福建 minor islands). */
  existingLand: readonly Feature[];
  /**
   * Chinese faces for dC (rule c/d): province-adm2 ∪ baseline island faces ∪
   * restored gaps ∪ 福建 minor islands, each with `code`/`name_zh`.
   */
  provinces: readonly Feature[];
  /** Closed nine-dash-line polygon used by rule b. */
  dashEnclosure: Feature<Polygon>;
  /** Neighbour country faces (NE admin_0 without the excluded ADM0_A3 codes). */
  neighbours: readonly Feature[];
}

/** Per-rule/per-province/per-group totals in the sidecar. */
export interface NeIslandRuleSummary {
  count: number;
  areaKm2: number;
}

/** One candidate that rules c/d found near a neighbour but did not merge (rule d). */
export interface NeIslandRecord {
  lonLat: [number, number];
  areaKm2: number;
  dCKm: number;
  dNKm: number;
  nearestNeighbour: string;
  nearestProvince: string;
}

export interface NeIslandLandSelection {
  features: Feature<Polygon>[];
  count: number;
  areaKm2: number;
  byProvince: Record<string, NeIslandRuleSummary>;
  byGroup: Record<string, NeIslandRuleSummary>;
  byRule: {
    baseline: NeIslandRuleSummary;
    dash: NeIslandRuleSummary;
    nearest: NeIslandRuleSummary;
  };
  recorded: NeIslandRecord[];
}

interface DistanceFace {
  code: string;
  name_zh: string;
  feature: BoxFeature;
  bbox: BBox;
}

interface BaselineIslandFace extends DistanceFace {
  island: string;
}

const NE_ISLAND_COARSE_BBOX: BBox = [100, 0, 135, 45];
const NE_ISLAND_DISTANCE_EXPAND_DEG = 2;

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function faceCode(feature: Feature, keys: readonly string[], label: string): string {
  for (const key of keys) {
    const value = featureProp(feature, key);
    if (typeof value === 'string' && value !== '') return value;
  }
  throw new Error(`${label} 缺少 ${keys.join('/')}（数据缺陷）`);
}

function distanceToFaces(
  center: Feature<Point>,
  faces: readonly DistanceFace[],
): { face: DistanceFace; distanceKm: number } | undefined {
  let best: { face: DistanceFace; distanceKm: number } | undefined;
  for (const face of faces) {
    const distanceKm = Math.max(
      0,
      pointToPolygonDistance(center, face.feature, { units: 'kilometers' }),
    );
    if (
      !best ||
      distanceKm < best.distanceKm ||
      (distanceKm === best.distanceKm && face.code.localeCompare(best.face.code) < 0)
    ) {
      best = { face, distanceKm };
    }
  }
  return best;
}

function summarizeTotals(
  totals: ReadonlyMap<string, { count: number; areaM2: number }>,
): Record<string, NeIslandRuleSummary> {
  return Object.fromEntries(
    [...totals.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([key, value]) => [key, { count: value.count, areaKm2: round3(value.areaM2 / 1e6) }]),
  );
}

function addTotal(
  totals: Map<string, { count: number; areaM2: number }>,
  key: string,
  areaM2: number,
): void {
  const current = totals.get(key) ?? { count: 0, areaM2: 0 };
  totals.set(key, { count: current.count + 1, areaM2: current.areaM2 + areaM2 });
}

/**
 * Merge NE island land into the Chinese land layer (SPEC D1 §4). Candidate
 * parts come from ne_10m_minor_islands plus the CHN/SCR admin-0 parts that
 * intersect a baseline island face. Each part is reduced by the existing land;
 * remaining pieces are assigned by baseline intersection, nine-dash-line
 * enclosure, or nearest-province distance, with the 12 海里 rule recorded.
 */
export function selectNeIslandLand(input: NeIslandLandInput): NeIslandLandSelection {
  const baselineItems: BaselineIslandFace[] = input.baselineIslands.map((feature, index) => {
    const geometry = requirePolygon(feature.geometry, `基线岛面 #${index}`);
    return {
      code: faceCode(feature, ['code'], `基线岛面 #${index}`),
      name_zh: String(featureProp(feature, 'name_zh') ?? ''),
      island: String(featureProp(feature, 'island') ?? ''),
      feature: boxFeature(geometry),
      bbox: bboxOf(geometry),
    };
  });
  const provinceItems: DistanceFace[] = input.provinces.map((feature, index) => {
    const geometry = requirePolygon(feature.geometry, `省份面 #${index}`);
    return {
      code: faceCode(feature, ['code'], `省份面 #${index}`),
      name_zh: String(featureProp(feature, 'name_zh') ?? ''),
      feature: boxFeature(geometry),
      bbox: bboxOf(geometry),
    };
  });
  const provinceNameByCode = new Map(provinceItems.map((item) => [item.code, item.name_zh]));
  const neighbourItems: DistanceFace[] = input.neighbours.map((feature, index) => {
    const geometry = requirePolygon(feature.geometry, `邻国面 #${index}`);
    return {
      code: faceCode(feature, ['ADM0_A3', 'adm0_a3'], `邻国面 #${index}`),
      name_zh: String(featureProp(feature, 'NAME_ZH') ?? featureProp(feature, 'name_zh') ?? ''),
      feature: boxFeature(geometry),
      bbox: bboxOf(geometry),
    };
  });
  const existingLandFeatures: BoxFeature[] = input.existingLand.flatMap((feature, index) =>
    feature.geometry ? [boxFeature(requirePolygon(feature.geometry, `现有陆地 #${index}`))] : [],
  );

  const candidates: Feature<Polygon>[] = [];
  const addCandidateParts = (geometry: Geometry | null): void => {
    for (const part of polygonPartsOf(geometry)) {
      const partBbox = bboxOf(part);
      if (!bboxesIntersect(partBbox, NE_ISLAND_COARSE_BBOX)) continue;
      candidates.push({ type: 'Feature', properties: {}, geometry: part });
    }
  };

  for (const feature of input.minorIslands.features) addCandidateParts(feature.geometry);
  for (const feature of input.countries.features) {
    const code = featureProp(feature, 'ADM0_A3');
    if (code !== 'CHN' && code !== 'SCR') continue;
    for (const part of polygonPartsOf(feature.geometry)) {
      const partFeature: Feature<Polygon> = { type: 'Feature', properties: {}, geometry: part };
      const partBbox = bboxOf(part);
      if (!bboxesIntersect(partBbox, NE_ISLAND_COARSE_BBOX)) continue;
      if (
        !baselineItems.some(
          (item) =>
            bboxesIntersect(partBbox, item.bbox) && booleanIntersects(partFeature, item.feature),
        )
      ) {
        continue;
      }
      candidates.push(partFeature);
    }
  }

  const features: Feature<Polygon>[] = [];
  const mergedLand: BoxFeature[] = [...existingLandFeatures];
  const recorded: NeIslandRecord[] = [];
  const byProvince = new Map<string, { count: number; areaM2: number }>();
  const byGroup = new Map<string, { count: number; areaM2: number }>();
  const byRule = {
    baseline: { count: 0, areaM2: 0 },
    dash: { count: 0, areaM2: 0 },
    nearest: { count: 0, areaM2: 0 },
  };
  let totalAreaM2 = 0;

  for (const candidate of candidates) {
    const candidateBbox = bboxOf(candidate.geometry);
    const candidateAreaM2 = area(candidate);
    const localLand = mergedLand.filter((land) =>
      bboxesIntersect(bboxOf(land.geometry), candidateBbox),
    );
    const remainder =
      localLand.length > 0 ? difference(featureCollection([candidate, ...localLand])) : candidate;
    if (!remainder) continue;
    const remainderParts = polygonPartsOf(remainder.geometry);
    const remainderAreaM2 = remainderParts.reduce((sum, part) => sum + area(boxFeature(part)), 0);
    if (remainderAreaM2 <= candidateAreaM2 * 0.5) continue;

    for (const part of remainderParts) {
      const partAreaM2 = area(boxFeature(part));
      if (partAreaM2 < GAP_EPSILON_M2) continue;
      const partFeature = boxFeature(part);
      const center = pointOnFeature(partFeature);
      const [lon, lat] = center.geometry.coordinates as [number, number];
      const expanded = expandedBbox(bboxOf(part), NE_ISLAND_DISTANCE_EXPAND_DEG);

      const baselineHit = baselineItems.find(
        (item) =>
          bboxesIntersect(item.bbox, expanded) && booleanIntersects(partFeature, item.feature),
      );
      if (baselineHit) {
        const code = baselineHit.code;
        const feature: Feature<Polygon> = {
          type: 'Feature',
          properties: {
            code,
            name_zh: baselineHit.name_zh || (provinceNameByCode.get(code) ?? ''),
            land: 1,
            gap: 'ne-island',
            rule: 'baseline',
            group: baselineHit.island,
          },
          geometry: part,
        };
        features.push(feature);
        mergedLand.push(boxFeature(part));
        totalAreaM2 += partAreaM2;
        byRule.baseline.count += 1;
        byRule.baseline.areaM2 += partAreaM2;
        addTotal(byProvince, code, partAreaM2);
        addTotal(byGroup, baselineHit.island, partAreaM2);
        console.log(
          `basemap: NE 岛屿 baseline → ${code}/${baselineHit.island} ${round3(partAreaM2 / 1e6).toFixed(3)} km² [${lon.toFixed(6)}, ${lat.toFixed(6)}]`,
        );
        continue;
      }

      if (booleanPointInPolygon(center, input.dashEnclosure)) {
        const code = 'CN-HI';
        const feature: Feature<Polygon> = {
          type: 'Feature',
          properties: {
            code,
            name_zh: provinceNameByCode.get(code) ?? '',
            land: 1,
            gap: 'ne-island',
            rule: 'dash',
          },
          geometry: part,
        };
        features.push(feature);
        mergedLand.push(boxFeature(part));
        totalAreaM2 += partAreaM2;
        byRule.dash.count += 1;
        byRule.dash.areaM2 += partAreaM2;
        addTotal(byProvince, code, partAreaM2);
        console.log(
          `basemap: NE 岛屿 dash → ${code} ${round3(partAreaM2 / 1e6).toFixed(3)} km² [${lon.toFixed(6)}, ${lat.toFixed(6)}]`,
        );
        continue;
      }

      const localProvinces = provinceItems.filter((item) => bboxesIntersect(item.bbox, expanded));
      const localNeighbours = neighbourItems.filter((item) => bboxesIntersect(item.bbox, expanded));
      const nearestProvince = distanceToFaces(center, localProvinces);
      const nearestNeighbour = distanceToFaces(center, localNeighbours);
      const dCKm = nearestProvince?.distanceKm ?? Number.POSITIVE_INFINITY;
      const dNKm = nearestNeighbour?.distanceKm ?? Number.POSITIVE_INFINITY;

      if (
        nearestProvince &&
        dCKm <= NE_ISLAND_MAX_CHINA_KM &&
        dNKm >= NE_ISLAND_MIN_NEIGHBOUR_KM &&
        dCKm < dNKm
      ) {
        const code = nearestProvince.face.code;
        const feature: Feature<Polygon> = {
          type: 'Feature',
          properties: {
            code,
            name_zh: nearestProvince.face.name_zh || (provinceNameByCode.get(code) ?? ''),
            land: 1,
            gap: 'ne-island',
            rule: 'nearest',
          },
          geometry: part,
        };
        features.push(feature);
        mergedLand.push(boxFeature(part));
        totalAreaM2 += partAreaM2;
        byRule.nearest.count += 1;
        byRule.nearest.areaM2 += partAreaM2;
        addTotal(byProvince, code, partAreaM2);
        console.log(
          `basemap: NE 岛屿 nearest → ${code} ${round3(partAreaM2 / 1e6).toFixed(3)} km² [${lon.toFixed(6)}, ${lat.toFixed(6)}]（dC ${round3(dCKm)} km，dN ${round3(dNKm)} km）`,
        );
        continue;
      }

      if (
        nearestProvince &&
        nearestNeighbour &&
        dCKm <= NE_ISLAND_MAX_CHINA_KM &&
        dCKm < dNKm &&
        dNKm < NE_ISLAND_MIN_NEIGHBOUR_KM
      ) {
        const record: NeIslandRecord = {
          lonLat: [Math.round(lon * 1e6) / 1e6, Math.round(lat * 1e6) / 1e6],
          areaKm2: round3(partAreaM2 / 1e6),
          dCKm: round3(dCKm),
          dNKm: round3(dNKm),
          nearestNeighbour: nearestNeighbour.face.code,
          nearestProvince: nearestProvince.face.code,
        };
        recorded.push(record);
        console.log(
          `basemap: NE 岛屿 recorded → ${record.nearestProvince}（邻国 ${record.nearestNeighbour}）` +
            ` ${record.areaKm2.toFixed(3)} km² [${record.lonLat[0].toFixed(6)}, ${record.lonLat[1].toFixed(6)}]` +
            `（dC ${record.dCKm.toFixed(3)} km < dN ${record.dNKm.toFixed(3)} km < ${NE_ISLAND_MIN_NEIGHBOUR_KM} km）`,
        );
      }
    }
  }

  return {
    features,
    count: features.length,
    areaKm2: round3(totalAreaM2 / 1e6),
    byProvince: summarizeTotals(byProvince),
    byGroup: summarizeTotals(byGroup),
    byRule: {
      baseline: {
        count: byRule.baseline.count,
        areaKm2: round3(byRule.baseline.areaM2 / 1e6),
      },
      dash: { count: byRule.dash.count, areaKm2: round3(byRule.dash.areaM2 / 1e6) },
      nearest: {
        count: byRule.nearest.count,
        areaKm2: round3(byRule.nearest.areaM2 / 1e6),
      },
    },
    recorded,
  };
}

// --- step 5: neighbours ------------------------------------------------------

interface NeighbourFeature {
  adm0_a3: string;
  name_zh: unknown;
  feature: BoxFeature;
  bbox: BBox;
}

function neighbourFeatures(path: string): NeighbourFeature[] {
  const collection = readFeatureCollection(path);
  const neighbours: NeighbourFeature[] = [];
  collection.features.forEach((feature, index) => {
    const adm0_a3 = featureProp(feature, 'adm0_a3');
    if (typeof adm0_a3 !== 'string') {
      throw new Error(`${path} 第 ${index} 个要素缺少 adm0_a3`);
    }
    const geometry = requirePolygon(feature.geometry, `邻国 ${adm0_a3}`);
    const nameZh = featureProp(feature, 'name_zh') ?? null;
    neighbours.push({
      adm0_a3,
      name_zh: typeof nameZh === 'string' ? toSimplifiedZh(nameZh) : nameZh,
      feature: boxFeature(geometry),
      bbox: bboxOf(geometry),
    });
  });
  return neighbours;
}

function gapPartFeatures(path: string): BoxFeature[] {
  const collection = readFeatureCollection(path);
  const parts: BoxFeature[] = [];
  for (const feature of collection.features) {
    if (!feature.geometry) continue;
    parts.push(boxFeature(requirePolygon(feature.geometry, `${path} 缝隙板块`)));
  }
  return parts;
}

export interface GapSiteGroup {
  label: string;
  positions: readonly Position[];
}

/** Pure epsilon decision shared by the empty-split and split-residual paths. */
export type GapDropDecision = 'drop' | 'throw';

export function gapDropDecision(areaM2: number): GapDropDecision {
  return areaM2 >= GAP_EPSILON_M2 ? 'throw' : 'drop';
}

async function splitGapPart(
  delaunay: DelaunayStatic,
  part: BoxFeature,
  groups: readonly GapSiteGroup[],
): Promise<{ label: string; geometry: BoxGeometry }[]> {
  const expanded = expandedBbox(bboxOf(part.geometry), GAP_VORONOI_EXPAND_DEG);
  const points: number[][] = [];
  const labels: string[] = [];
  for (const group of groups) {
    for (const position of group.positions) {
      if (!bboxContains(expanded, position)) continue;
      points.push([position[0], position[1]]);
      labels.push(group.label);
    }
  }
  if (points.length === 0) return [];
  const voronoi = delaunay.from(points).voronoi(expanded);

  const cells = new Map<string, BoxGeometry[]>();
  points.forEach((_, index) => {
    const cell = voronoi.cellPolygon(index);
    if (!Array.isArray(cell) || cell.length < 4) return;
    if (!cell.every((position) => Number.isFinite(position[0]) && Number.isFinite(position[1]))) {
      return;
    }
    const list = cells.get(labels[index]) ?? [];
    list.push({ type: 'Polygon', coordinates: [cell] as Position[][] });
    cells.set(labels[index], list);
  });

  const pieces: { label: string; geometry: BoxGeometry }[] = [];
  for (const [label, cellGeometries] of cells) {
    let cellUnion: Feature<BoxGeometry> | null;
    if (cellGeometries.length === 1) {
      cellUnion = boxFeature(cellGeometries[0]);
    } else {
      cellUnion = union(featureCollection(cellGeometries.map(boxFeature)));
    }
    if (!cellUnion) continue;
    const piece = intersect(featureCollection([cellUnion, part]));
    if (!piece) continue;
    pieces.push({ label, geometry: piece.geometry });
  }
  return pieces;
}

/** Thin pure wrapper so tests can exercise the split without touching d3 directly. */
export async function splitGapPartBySites(
  part: BoxFeature,
  groups: readonly GapSiteGroup[],
): Promise<{ label: string; geometry: BoxGeometry }[]> {
  return splitGapPart(await loadDelaunay(), part, groups);
}

/** All rings (outer + holes) of a (Multi)Polygon. */
function polygonRings(geometry: BoxGeometry): Position[][] {
  return geometry.type === 'Polygon' ? geometry.coordinates : geometry.coordinates.flat();
}

function mergeGapPieces(
  neighbours: readonly NeighbourFeature[],
  piecesByAdm0: ReadonlyMap<string, BoxGeometry[]>,
): Feature[] {
  return neighbours.map((neighbour) => {
    const pieces = piecesByAdm0.get(neighbour.adm0_a3) ?? [];
    if (pieces.length === 0) {
      return {
        type: 'Feature' as const,
        properties: { adm0_a3: neighbour.adm0_a3, name_zh: neighbour.name_zh },
        geometry: neighbour.feature.geometry,
      };
    }
    const merged = union(
      featureCollection([neighbour.feature, ...pieces.map((piece) => boxFeature(piece))]),
    );
    if (!merged) {
      throw new Error(`邻国 ${neighbour.adm0_a3} 的缝隙片融合失败`);
    }
    return {
      type: 'Feature' as const,
      properties: { adm0_a3: neighbour.adm0_a3, name_zh: neighbour.name_zh },
      geometry: merged.geometry,
    };
  });
}

export type GapRestoreMethod = 'adm2-touch' | 'baseline-island' | 'ne-admin1' | 'nearest-province';
export type GapRestoreKind = 'touching' | 'island' | 'coastal-split';

export interface RestoredGapPiece {
  geometry: BoxGeometry;
  areaM2: number;
  province: string;
  name_zh: string;
  method: GapRestoreMethod;
  kind: GapRestoreKind;
}

export interface GapIslandRecord {
  centroid: [number, number];
  areaKm2: number;
  province: string;
  method: GapRestoreMethod;
}

export interface GapSummary {
  neighbours: NeighbourFeature[];
  gapParts: number;
  toNeighbours: { count: number; areaM2: number };
  coastalSplit: { count: number; areaKm2ToChina: number; areaKm2ToNeighbour: number };
  restored: { count: number; areaM2: number; byProvince: Record<string, number> };
  islands: GapIslandRecord[];
  dropped: { count: number; areaM2: number; maxAreaM2: number; features: Feature[] };
  restoredPieces: RestoredGapPiece[];
}

async function assignGapParts(
  root: string,
  tmp: string,
  countryPath: string,
  provincePath: string,
  islandPolygons: readonly Feature<Polygon>[],
): Promise<GapSummary> {
  mapshaper(root, [
    '-i',
    join(root, NE_COUNTRIES_FILE),
    '-filter',
    `ADM0_A3 != null && ${NEIGHBOR_EXCLUDED_ADM0.map((code) => `ADM0_A3 != "${code}"`).join(' && ')}`,
    '-clip',
    `bbox=${CLIP_BBOX.join(',')}`,
    '-erase',
    countryPath,
    '-filter-fields',
    'ADM0_A3,NAME_ZH',
    '-rename-fields',
    'adm0_a3=ADM0_A3,name_zh=NAME_ZH',
    '-o',
    `precision=${PRECISION}`,
    join(tmp, 'neighbors-raw.geojson'),
  ]);
  mapshaper(root, [
    '-i',
    join(root, NE_COUNTRIES_FILE),
    '-filter',
    NEIGHBOR_EXCLUDED_ADM0.map((code) => `ADM0_A3 == "${code}"`).join(' || '),
    '-clip',
    `bbox=${CLIP_BBOX.join(',')}`,
    '-erase',
    countryPath,
    '-explode',
    '-o',
    `precision=${PRECISION}`,
    join(tmp, 'gap-parts.geojson'),
  ]);
  mapshaper(root, [
    '-i',
    join(root, NE_COASTLINE_FILE),
    '-clip',
    `bbox=${CLIP_BBOX.join(',')}`,
    '-o',
    `precision=${PRECISION}`,
    join(tmp, 'coast-clip.geojson'),
  ]);

  let neighbours = neighbourFeatures(join(tmp, 'neighbors-raw.geojson'));
  const parts = gapPartFeatures(join(tmp, 'gap-parts.geojson'));
  const coast = readFeatureCollection(join(tmp, 'coast-clip.geojson')).features;

  const provinceItems = readFeatureCollection(provincePath).features.map((feature) => {
    const geometry = requirePolygon(feature.geometry, '省份多边形');
    return {
      code: String(featureProp(feature, 'code') ?? ''),
      name_zh: String(featureProp(feature, 'name_zh') ?? ''),
      geometry,
      bbox: bboxOf(geometry),
    };
  });
  const provinceName = new Map(provinceItems.map((item) => [item.code, item.name_zh]));
  const islandItems = islandPolygons.map((feature) => ({
    province: String(featureProp(feature, 'province') ?? ''),
    geometry: requirePolygon(feature.geometry, '基线岛面'),
  }));
  const admin1Items = readFeatureCollection(join(root, NE_ADMIN1_FILE))
    .features.filter(
      (feature) =>
        feature.geometry?.type === 'Polygon' || feature.geometry?.type === 'MultiPolygon',
    )
    .map((feature) => ({
      adm0_a3: featureProp(feature, 'adm0_a3'),
      iso_3166_2: featureProp(feature, 'iso_3166_2'),
      name_zh: featureProp(feature, 'name_zh'),
      geometry: feature.geometry as BoxGeometry,
      bbox: bboxOf(feature.geometry as BoxGeometry),
    }));

  const piecesByAdm0 = new Map<string, BoxGeometry[]>();
  const dropped: Feature[] = [];
  const restoredPieces: RestoredGapPiece[] = [];
  const nameOf = (code: string): string => provinceName.get(code) ?? code;

  const addRestored = (pieces: readonly RestoredGapPiece[]): void => {
    restoredPieces.push(...pieces);
  };
  const addNeighbour = (label: string, geometry: BoxGeometry): void => {
    const list = piecesByAdm0.get(label) ?? [];
    list.push(geometry);
    piecesByAdm0.set(label, list);
  };
  const dropEmptySplit = (part: BoxFeature, reason: string): void => {
    const partArea = area(part);
    if (gapDropDecision(partArea) === 'throw') {
      const center = centroid(part).geometry.coordinates;
      throw new Error(
        `缝隙碎片无法归属：面积 ${partArea.toFixed(1)} m²，形心 [${center[0].toFixed(4)}, ${center[1].toFixed(4)}]`,
      );
    }
    dropped.push({
      type: 'Feature',
      properties: { area_km2: partArea / 1e6, area_m2: partArea, reason },
      geometry: part.geometry,
    });
  };
  const recordSplitResidual = (part: BoxFeature, pieces: readonly BoxGeometry[]): void => {
    const residual =
      area(part) - pieces.reduce((sum, geometry) => sum + area(boxFeature(geometry)), 0);
    if (residual <= 0) return;
    if (gapDropDecision(residual) === 'throw') {
      throw new Error(`缝隙切分残差 ${residual.toFixed(1)} m² 超过容差 ${GAP_EPSILON_M2} m²`);
    }
    dropped.push({
      type: 'Feature',
      properties: { area_km2: residual / 1e6, area_m2: residual, reason: 'split-residual' },
      geometry: part.geometry,
    });
  };

  /**
   * Province of a restored piece. Rule 1 wins: touch ADM2 provinces (split by
   * Voronoi when several). Whole-island rules follow: baseline island polygon,
   * NE admin_1 (Spratly → 海南), then nearest province.
   */
  const restorePart = async (
    part: BoxFeature,
    kind: GapRestoreKind,
  ): Promise<RestoredGapPiece[]> => {
    const partBbox = bboxOf(part.geometry);
    const provinceTouch = buffer(part, PROVINCE_TOUCH_BUFFER_M, { units: 'meters' });
    const touchBbox = provinceTouch ? bboxOf(provinceTouch.geometry) : partBbox;
    const touchedProvinces = provinceTouch
      ? provinceItems.filter(
          (item) =>
            bboxesIntersect(item.bbox, touchBbox) &&
            booleanIntersects(provinceTouch, boxFeature(item.geometry)),
        )
      : [];

    if (touchedProvinces.length === 1) {
      const province = touchedProvinces[0].code;
      return [
        {
          geometry: part.geometry,
          areaM2: area(part),
          province,
          name_zh: nameOf(province),
          method: 'adm2-touch',
          kind,
        },
      ];
    }
    if (touchedProvinces.length > 1) {
      const splits = await splitGapPart(
        delaunay,
        part,
        touchedProvinces.map((item) => ({
          label: item.code,
          positions: polygonPositions(item.geometry),
        })),
      );
      if (splits.length > 0) {
        recordSplitResidual(
          part,
          splits.map((piece) => piece.geometry),
        );
      }
      return splits.map((piece) => ({
        geometry: piece.geometry,
        areaM2: area(boxFeature(piece.geometry)),
        province: piece.label,
        name_zh: nameOf(piece.label),
        method: 'adm2-touch' as const,
        kind,
      }));
    }

    const fallbackKind: GapRestoreKind = kind === 'touching' ? 'island' : kind;
    const islandTouch = buffer(part, ISLAND_TOUCH_BUFFER_KM, { units: 'kilometers' });
    if (islandTouch) {
      let best: (typeof islandItems)[number] | undefined;
      let bestOverlap = 0;
      for (const item of islandItems) {
        const overlap = overlappingArea(islandTouch.geometry, item.geometry);
        if (overlap > bestOverlap) {
          bestOverlap = overlap;
          best = item;
        }
      }
      if (best) {
        return [
          {
            geometry: part.geometry,
            areaM2: area(part),
            province: best.province,
            name_zh: nameOf(best.province),
            method: 'baseline-island',
            kind: fallbackKind,
          },
        ];
      }
    }

    let bestAdmin1: (typeof admin1Items)[number] | undefined;
    let bestAdmin1Overlap = 0;
    for (const item of admin1Items) {
      if (!bboxesIntersect(item.bbox, partBbox)) continue;
      const overlap = overlappingArea(part.geometry, item.geometry);
      if (overlap > bestAdmin1Overlap) {
        bestAdmin1Overlap = overlap;
        bestAdmin1 = item;
      }
    }
    if (bestAdmin1) {
      const assignment = islandAdmin1Province(
        bestAdmin1.adm0_a3,
        bestAdmin1.iso_3166_2,
        bestAdmin1.name_zh,
      );
      if (assignment) {
        return [
          {
            geometry: part.geometry,
            areaM2: area(part),
            province: assignment.code,
            name_zh: assignment.name_zh,
            method: 'ne-admin1',
            kind: fallbackKind,
          },
        ];
      }
    }

    const center = centroid(part).geometry.coordinates as [number, number];
    let nearest: (typeof provinceItems)[number] | undefined;
    let nearestKm = Number.POSITIVE_INFINITY;
    for (const item of provinceItems) {
      for (const ring of polygonRings(item.geometry)) {
        if (ring.length < 2) continue;
        const distanceKm = pointToLineDistance(point(center), lineString(ring), {
          units: 'kilometers',
        });
        if (distanceKm < nearestKm) {
          nearestKm = distanceKm;
          nearest = item;
        }
      }
    }
    if (!nearest) throw new Error('缝隙碎片无法归属：找不到最近的省份');
    console.log(
      `basemap: 缝隙 ${(area(part) / 1e6).toFixed(2)} km² 无邻国无省可依，归最近省份 ${nearest.code}（${nearestKm.toFixed(1)} km）`,
    );
    return [
      {
        geometry: part.geometry,
        areaM2: area(part),
        province: nearest.code,
        name_zh: nameOf(nearest.code),
        method: 'nearest-province',
        kind: fallbackKind,
      },
    ];
  };

  const delaunay = await loadDelaunay();
  const toNeighbours = { count: 0, areaM2: 0 };
  const coastalSplit = { count: 0, areaKm2ToChina: 0, areaKm2ToNeighbour: 0 };

  for (const part of parts) {
    const bbox = bboxOf(part.geometry);
    const candidates = neighbours.filter((neighbour) => bboxesIntersect(neighbour.bbox, bbox));
    let touched = candidates.filter((neighbour) => booleanIntersects(part, neighbour.feature));
    if (touched.length === 0 && candidates.length > 0) {
      const buffered = buffer(part, GAP_TOUCH_BUFFER_M, { units: 'meters' });
      if (buffered) {
        touched = candidates.filter((neighbour) => booleanIntersects(buffered, neighbour.feature));
      }
    }

    if (touched.length === 0) {
      const restored = await restorePart(part, 'touching');
      if (restored.length === 0) {
        dropEmptySplit(part, 'split-empty');
      } else {
        addRestored(restored);
      }
      continue;
    }

    const coastBuffered = buffer(part, COAST_TOUCH_BUFFER_M, { units: 'meters' });
    const touchCoast = coastBuffered
      ? coast.some(
          (feature) =>
            feature.geometry !== null &&
            bboxesIntersect(bboxOf(feature.geometry), bboxOf(coastBuffered)) &&
            booleanIntersects(coastBuffered, feature),
        )
      : false;

    if (touchCoast) {
      const groups: GapSiteGroup[] = touched.map((neighbour) => ({
        label: neighbour.adm0_a3,
        positions: polygonPositions(neighbour.feature.geometry),
      }));
      groups.push({
        label: 'CHINA',
        positions: coast.flatMap((feature) => linePositions(feature.geometry)),
      });
      const splits = await splitGapPart(delaunay, part, groups);
      if (splits.length === 0) {
        dropEmptySplit(part, 'split-empty');
        continue;
      }
      coastalSplit.count += 1;
      recordSplitResidual(
        part,
        splits.map((piece) => piece.geometry),
      );
      for (const piece of splits) {
        if (piece.label === 'CHINA') {
          const pieceFeature = boxFeature(piece.geometry);
          const restored = await restorePart(pieceFeature, 'coastal-split');
          if (restored.length === 0) {
            dropEmptySplit(pieceFeature, 'split-empty');
          } else {
            addRestored(restored);
            coastalSplit.areaKm2ToChina +=
              restored.reduce((sum, item) => sum + item.areaM2, 0) / 1e6;
          }
        } else {
          addNeighbour(piece.label, piece.geometry);
          const pieceArea = area(boxFeature(piece.geometry));
          toNeighbours.count += 1;
          toNeighbours.areaM2 += pieceArea;
          coastalSplit.areaKm2ToNeighbour += pieceArea / 1e6;
        }
      }
    } else if (touched.length === 1) {
      addNeighbour(touched[0].adm0_a3, part.geometry);
      const partArea = area(part);
      toNeighbours.count += 1;
      toNeighbours.areaM2 += partArea;
    } else {
      const splits = await splitGapPart(
        delaunay,
        part,
        touched.map((neighbour) => ({
          label: neighbour.adm0_a3,
          positions: polygonPositions(neighbour.feature.geometry),
        })),
      );
      if (splits.length === 0) {
        dropEmptySplit(part, 'split-empty');
        continue;
      }
      recordSplitResidual(
        part,
        splits.map((piece) => piece.geometry),
      );
      for (const piece of splits) {
        addNeighbour(piece.label, piece.geometry);
        const pieceArea = area(boxFeature(piece.geometry));
        toNeighbours.count += 1;
        toNeighbours.areaM2 += pieceArea;
      }
    }
  }

  const updated = mergeGapPieces(neighbours, piecesByAdm0);
  neighbours = updated.map((feature) => {
    const geometry = requirePolygon(feature.geometry, '邻国融合结果');
    return {
      adm0_a3: featureProp(feature, 'adm0_a3') as string,
      name_zh: featureProp(feature, 'name_zh'),
      feature: boxFeature(geometry),
      bbox: bboxOf(geometry),
    };
  });

  writeGeoJson(join(tmp, 'neighbors-updated.geojson'), updated);
  writeGeoJson(
    join(root, BASEMAP_BUILD_DIR, 'gaps-restored.geojson'),
    restoredPieces.map((piece, index) => ({
      type: 'Feature' as const,
      properties: {
        area_km2: piece.areaM2 / 1e6,
        area_m2: piece.areaM2,
        province: piece.province,
        method: piece.method,
        kind: piece.kind,
      },
      geometry: makeValid(
        dropNearDuplicateVertices(piece.geometry),
        `gaps-restored #${index} ${piece.province}`,
      ),
    })),
  );

  const restoredAreaM2 = restoredPieces.reduce((sum, piece) => sum + piece.areaM2, 0);
  const byProvince: Record<string, number> = {};
  for (const piece of restoredPieces) {
    byProvince[piece.province] = (byProvince[piece.province] ?? 0) + piece.areaM2 / 1e6;
  }
  for (const code of Object.keys(byProvince)) {
    byProvince[code] = Math.round(byProvince[code] * 10) / 10;
  }
  const islands: GapIslandRecord[] = restoredPieces
    .filter((piece) => piece.kind === 'island')
    .map((piece) => {
      const center = centroid(boxFeature(piece.geometry)).geometry.coordinates;
      return {
        centroid: [Math.round(center[0] * 1e4) / 1e4, Math.round(center[1] * 1e4) / 1e4] as [
          number,
          number,
        ],
        areaKm2: Math.round((piece.areaM2 / 1e6) * 1000) / 1000,
        province: piece.province,
        method: piece.method,
      };
    })
    .sort((a, b) => b.areaKm2 - a.areaKm2);

  const droppedAreaM2 = dropped.reduce(
    (sum, feature) => sum + Number(featureProp(feature, 'area_m2') ?? 0),
    0,
  );
  const maxAreaM2 = dropped.reduce(
    (max, feature) => Math.max(max, Number(featureProp(feature, 'area_m2') ?? 0)),
    0,
  );

  return {
    neighbours,
    gapParts: parts.length,
    toNeighbours,
    coastalSplit,
    restored: { count: restoredPieces.length, areaM2: restoredAreaM2, byProvince },
    islands,
    dropped: { count: dropped.length, areaM2: droppedAreaM2, maxAreaM2, features: dropped },
    restoredPieces,
  };
}

// --- step 6: borders -----------------------------------------------------------

/** One line-type override applied to a run: run vertices from..to (含端点) become segment.kind. */
interface BorderCut {
  from: number;
  to: number;
  segment:
    | BorderLineTypeSegment
    | {
        id: string;
        adm0_a3: string;
        kind: 'land-border';
        from: [number, number];
        to: [number, number];
        tracedFrom: string;
      };
  geometrySegment?: BorderGeometrySection;
}

/** 大圆距离（km），用于把 segment 端点吸附到边界连续段顶点上。 */
function vertexDistanceKm(a: [number, number], b: [number, number]): number {
  return distance(point(a), point(b), { units: 'kilometers' });
}

/**
 * 把同一 run 上的 line-type 切分（按 from 升序、不重叠）拆成 land-border /
 * undetermined-border 交替的要素：侧段共享端点，少于 2 个顶点的侧段丢弃。
 * 若 cut 带有 geometrySegment，则该段额外带 geometrySegment/geometrySource/geometryReview 属性。
 */
function borderCutFeatures(
  adm0_a3: string,
  run: Position[],
  cuts: BorderCut[],
  lineTypeSource: string,
): Feature[] {
  const sorted = [...cuts].sort((a, b) => a.from - b.from);
  const features: Feature[] = [];
  const push = (
    kind: BorderKind,
    coordinates: Position[],
    lineTypeSegment?: string,
    geometrySegment?: BorderGeometrySection,
  ) => {
    if (coordinates.length < 2) return;
    const properties: Record<string, unknown> = {
      kind,
      adm0_a3,
      lineTypeVerified: true,
      lineTypeSource,
    };
    if (lineTypeSegment !== undefined) properties.lineTypeSegment = lineTypeSegment;
    if (geometrySegment) {
      properties.geometrySegment = geometrySegment.id;
      properties.geometrySource = geometrySegment.source;
      properties.geometryReview = geometrySegment.review;
    }
    features.push({
      type: 'Feature',
      properties,
      geometry: { type: 'LineString', coordinates },
    });
  };
  let cursor = 0;
  for (const cut of sorted) {
    if (cut.from > cursor) push('land-border', run.slice(cursor, cut.from + 1));
    // BM-7 段是 land-border，不带 lineTypeSegment（BM-4 门禁只允许 undetermined-border 携带）。
    push(
      cut.segment.kind,
      run.slice(cut.from, cut.to + 1),
      cut.geometrySegment ? undefined : cut.segment.id,
      cut.geometrySegment,
    );
    cursor = cut.to;
  }
  if (cursor < run.length - 1) push('land-border', run.slice(cursor));
  return features;
}

export function borderFeatures(
  countryPath: string,
  neighborPath: string,
  lineTypes: BorderLineTypes,
  geometrySections: readonly BorderGeometrySection[] = [],
): Feature[] {
  const countryFc = readFeatureCollection(countryPath);
  const neighborsFc = readFeatureCollection(neighborPath);
  const countryFeature = countryFc.features[0];
  if (!countryFeature) throw new Error(`${countryPath} 没有要素`);
  const countryGeometry = requirePolygon(countryFeature.geometry, '国家多边形');

  const boundarySets = neighborsFc.features.map((feature) => {
    const adm0_a3 = featureProp(feature, 'adm0_a3');
    if (typeof adm0_a3 !== 'string') throw new Error('邻国要素缺少 adm0_a3');
    const geometry = requirePolygon(feature.geometry, `邻国 ${adm0_a3}`);
    const rings: Position[][] =
      geometry.type === 'Polygon' ? geometry.coordinates : geometry.coordinates.flat();
    return { adm0_a3, rings };
  });
  const segmentIndex = neighborVertexIndex(boundarySets);

  const boundaryFeature = polygonToLine(boxFeature(countryGeometry));
  const lines: Position[][] =
    boundaryFeature.type === 'FeatureCollection'
      ? boundaryFeature.features.flatMap(boundaryLineStrings)
      : boundaryLineStrings(boundaryFeature);

  const runs: { adm0_a3: string; run: Position[] }[] = [];
  let current: { adm0_a3: string; run: Position[] } | undefined;
  const flush = () => {
    if (current && current.run.length >= 2) runs.push(current);
    current = undefined;
  };
  for (const line of lines) {
    flush();
    for (const position of line) {
      const matched = segmentIndex.find(position);
      if (matched && current && current.adm0_a3 === matched) {
        current.run.push(position);
      } else {
        flush();
        current = matched ? { adm0_a3: matched, run: [position] } : undefined;
      }
    }
  }
  flush();

  // BM-4：按 border-linetypes.yaml 逐段切出 undetermined-border，未列出的段为 land-border。
  const cutsByRun = new Map<number, BorderCut[]>();
  for (const segment of lineTypes.segments) {
    const candidates: { run: Position[]; runIndex: number }[] = [];
    runs.forEach((entry, runIndex) => {
      if (entry.adm0_a3 === segment.adm0_a3) candidates.push({ run: entry.run, runIndex });
    });
    if (candidates.length === 0) {
      throw new Error(
        `border-linetypes segment ${segment.id}：没有 adm0_a3 为 ${segment.adm0_a3} 的边界连续段`,
      );
    }
    const nearest = (value: [number, number]): { runIndex: number; vertex: number; km: number } => {
      let best: { runIndex: number; vertex: number; km: number } | undefined;
      for (const candidate of candidates) {
        candidate.run.forEach((position, vertex) => {
          const km = vertexDistanceKm(value, position as [number, number]);
          if (best === undefined || km < best.km) {
            best = { runIndex: candidate.runIndex, vertex, km };
          }
        });
      }
      return best as { runIndex: number; vertex: number; km: number };
    };
    const from = nearest(segment.from);
    if (from.km > lineTypes.maxSnapKm) {
      throw new Error(
        `border-linetypes segment ${segment.id}：from 距最近 adm0_a3 ${segment.adm0_a3} ` +
          `边界顶点 ${from.km.toFixed(3)} km，超过 maxSnapKm ${lineTypes.maxSnapKm} km`,
      );
    }
    const to = nearest(segment.to);
    if (to.km > lineTypes.maxSnapKm) {
      throw new Error(
        `border-linetypes segment ${segment.id}：to 距最近 adm0_a3 ${segment.adm0_a3} ` +
          `边界顶点 ${to.km.toFixed(3)} km，超过 maxSnapKm ${lineTypes.maxSnapKm} km`,
      );
    }
    if (from.runIndex !== to.runIndex) {
      throw new Error(
        `border-linetypes segment ${segment.id}：from 与 to 吸附到 adm0_a3 ${segment.adm0_a3} 的两个不同连续段`,
      );
    }
    if (from.vertex === to.vertex) {
      throw new Error(
        `border-linetypes segment ${segment.id}：from 和 to 吸附到同一顶点，切不出 undetermined-border`,
      );
    }
    const cut = {
      from: Math.min(from.vertex, to.vertex),
      to: Math.max(from.vertex, to.vertex),
      segment,
    };
    const existing = cutsByRun.get(from.runIndex) ?? [];
    for (const other of existing) {
      if (cut.from < other.to && cut.to > other.from) {
        throw new Error(
          `border-linetypes segment ${segment.id}：与 segment ${other.segment.id} 在同一边界连续段上重叠`,
        );
      }
    }
    existing.push(cut);
    cutsByRun.set(from.runIndex, existing);
  }

  // BM-7: add geometry sections as cuts
  for (const section of geometrySections) {
    const candidates: { run: Position[]; runIndex: number }[] = [];
    runs.forEach((entry, runIndex) => {
      if (entry.adm0_a3 === section.adm0_a3) candidates.push({ run: entry.run, runIndex });
    });
    if (candidates.length === 0) {
      throw new Error(`BM-7 ${section.id}：没有 adm0_a3 为 ${section.adm0_a3} 的边界连续段`);
    }
    const nearest = (value: [number, number]): { runIndex: number; vertex: number; km: number } => {
      let best: { runIndex: number; vertex: number; km: number } | undefined;
      for (const candidate of candidates) {
        candidate.run.forEach((position, vertex) => {
          const km = vertexDistanceKm(value, position as [number, number]);
          if (best === undefined || km < best.km) {
            best = { runIndex: candidate.runIndex, vertex, km };
          }
        });
      }
      return best as { runIndex: number; vertex: number; km: number };
    };
    const from = nearest(section.line[0]);
    if (from.km > lineTypes.maxSnapKm) {
      throw new Error(
        `BM-7 ${section.id}：from 距最近 adm0_a3 ${section.adm0_a3} ` +
          `边界顶点 ${from.km.toFixed(3)} km，超过 maxSnapKm ${lineTypes.maxSnapKm} km`,
      );
    }
    const to = nearest(section.line[section.line.length - 1]);
    if (to.km > lineTypes.maxSnapKm) {
      throw new Error(
        `BM-7 ${section.id}：to 距最近 adm0_a3 ${section.adm0_a3} ` +
          `边界顶点 ${to.km.toFixed(3)} km，超过 maxSnapKm ${lineTypes.maxSnapKm} km`,
      );
    }
    if (from.runIndex !== to.runIndex) {
      throw new Error(
        `BM-7 ${section.id}：from 与 to 吸附到 adm0_a3 ${section.adm0_a3} 的两个不同连续段`,
      );
    }
    if (from.vertex === to.vertex) {
      throw new Error(`BM-7 ${section.id}：from 和 to 吸附到同一顶点，切不出 geometry segment`);
    }
    const cut = {
      from: Math.min(from.vertex, to.vertex),
      to: Math.max(from.vertex, to.vertex),
      segment: {
        id: section.id,
        adm0_a3: section.adm0_a3,
        kind: 'land-border' as const,
        from: section.line[0],
        to: section.line[section.line.length - 1],
        tracedFrom: section.tracedFrom,
      },
      geometrySegment: section,
    };
    const existing = cutsByRun.get(from.runIndex) ?? [];
    for (const other of existing) {
      if (cut.from < other.to && cut.to > other.from) {
        throw new Error(
          `BM-7 ${section.id}：与 ${other.geometrySegment ? `geometry segment ${other.geometrySegment.id}` : `line-type segment ${other.segment.id}`} 在同一边界连续段上重叠`,
        );
      }
    }
    existing.push(cut);
    cutsByRun.set(from.runIndex, existing);
  }

  return runs.flatMap((entry, runIndex) =>
    borderCutFeatures(
      entry.adm0_a3,
      entry.run,
      cutsByRun.get(runIndex) ?? [],
      lineTypes.source.primary,
    ),
  );
}

const BORDER_INDEX_CELL = 0.001;
const BORDER_MATCH_TOLERANCE = 1e-9;

function boundaryLineStrings(
  feature: Feature<LineString | MultiLineString | GeometryCollection | null>,
): Position[][] {
  const geometry = feature.geometry;
  if (!geometry) return [];
  if (geometry.type === 'LineString') return [geometry.coordinates];
  if (geometry.type === 'MultiLineString') return geometry.coordinates;
  if (geometry.type === 'GeometryCollection') {
    return geometry.geometries.flatMap((part: Geometry): Position[][] =>
      part.type === 'LineString'
        ? [part.coordinates]
        : part.type === 'MultiLineString'
          ? part.coordinates
          : [],
    );
  }
  return [];
}

function neighborVertexIndex(boundarySets: readonly { adm0_a3: string; rings: Position[][] }[]): {
  find(position: Position): string | undefined;
} {
  const cells = new Map<string, { adm0_a3: string; x: number; y: number }[]>();
  for (const { adm0_a3, rings } of boundarySets) {
    for (const ring of rings) {
      for (const position of ring) {
        const key = `${Math.floor(position[0] / BORDER_INDEX_CELL)},${Math.floor(position[1] / BORDER_INDEX_CELL)}`;
        const list = cells.get(key) ?? [];
        list.push({ adm0_a3, x: position[0], y: position[1] });
        cells.set(key, list);
      }
    }
  }
  return {
    find(position: Position): string | undefined {
      const candidates: { adm0_a3: string; distance: number }[] = [];
      const cx = Math.floor(position[0] / BORDER_INDEX_CELL);
      const cy = Math.floor(position[1] / BORDER_INDEX_CELL);
      for (let dx = -1; dx <= 1; dx += 1) {
        for (let dy = -1; dy <= 1; dy += 1) {
          const list = cells.get(`${cx + dx},${cy + dy}`);
          if (!list) continue;
          for (const element of list) {
            const distance = Math.hypot(element.x - position[0], element.y - position[1]);
            if (distance <= BORDER_MATCH_TOLERANCE)
              candidates.push({ adm0_a3: element.adm0_a3, distance });
          }
        }
      }
      if (candidates.length === 0) return undefined;
      candidates.sort((a, b) => a.distance - b.distance || a.adm0_a3.localeCompare(b.adm0_a3));
      return candidates[0].adm0_a3;
    },
  };
}

// --- step 7: dash ----------------------------------------------------------------

function dashFeatures(
  dash9: readonly Dash9Feature[],
  dash10: Dash10Feature,
): Feature<LineString | null>[] {
  const features: Feature<LineString | null>[] = dash9.map((feature) => ({
    type: 'Feature',
    properties: {
      ...feature.properties,
      id: `dash:${feature.properties.seq}`,
      seq: feature.properties.seq,
      source: 'dash9',
    },
    geometry: feature.geometry,
  }));
  features.push({
    type: 'Feature',
    properties: {
      ...dash10.properties,
      id: dash10.properties.id,
      seq: 10,
      source: 'dash10',
    },
    geometry: dash10.geometry,
  });
  return features;
}

function dashSequence(feature: Feature<LineString | null>): number | undefined {
  const properties = feature.properties as Record<string, unknown> | null;
  const seq = properties?.seq;
  if (typeof seq === 'number' && Number.isInteger(seq) && seq >= 1 && seq <= 9) return seq;
  const id = properties?.id;
  if (typeof id !== 'string') return undefined;
  const match = /^dash:(\d+)$/.exec(id);
  if (!match) return undefined;
  const parsed = Number(match[1]);
  return parsed >= 1 && parsed <= 9 ? parsed : undefined;
}

/**
 * Closed polygon formed by the nine dash segments (dash9.geojson; SPEC D1 §4): segments
 * 1, 2, 4, 6, 7, 9 forward, then 8, 5, 3 reversed, back to the start. Missing
 * or non-line segments throw instead of producing a partial enclosure.
 */
export function dashEnclosure(dashes: readonly Feature<LineString | null>[]): Feature<Polygon> {
  const bySeq = new Map<number, Feature<LineString>>();
  for (const feature of dashes) {
    const seq = dashSequence(feature);
    if (seq === undefined) continue;
    if (feature.geometry?.type !== 'LineString') {
      throw new Error(`断续线第 ${seq} 段不是 LineString，无法闭合九段线`);
    }
    bySeq.set(seq, feature as Feature<LineString>);
  }
  const missing = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((seq) => !bySeq.has(seq));
  if (missing.length > 0) {
    throw new Error(`九段线缺少第 ${missing.join('、')} 段，无法闭合`);
  }

  const order = [
    { seq: 1, reverse: false },
    { seq: 2, reverse: false },
    { seq: 4, reverse: false },
    { seq: 6, reverse: false },
    { seq: 7, reverse: false },
    { seq: 9, reverse: false },
    { seq: 8, reverse: true },
    { seq: 5, reverse: true },
    { seq: 3, reverse: true },
  ] as const;

  const ring: Position[] = [];
  for (const { seq, reverse } of order) {
    const segment = bySeq.get(seq);
    if (!segment) throw new Error(`九段线缺少第 ${seq} 段，无法闭合`);
    const coordinates = reverse
      ? [...segment.geometry.coordinates].reverse()
      : segment.geometry.coordinates;
    for (const coordinate of coordinates) {
      const last = ring.at(-1);
      if (last && last[0] === coordinate[0] && last[1] === coordinate[1]) continue;
      ring.push([coordinate[0], coordinate[1]]);
    }
  }
  const first = ring[0];
  const last = ring.at(-1);
  if (!first || !last) throw new Error('九段线闭合面为空');
  if (first[0] !== last[0] || first[1] !== last[1]) ring.push([first[0], first[1]]);
  if (ring.length < 4) throw new Error('九段线闭合面少于 4 个顶点');

  return {
    type: 'Feature',
    properties: {},
    geometry: { type: 'Polygon', coordinates: [ring] },
  };
}

// --- step 9-10: tippecanoe + attribution ----------------------------------------

function findExecutable(name: string): string | undefined {
  const path = process.env.PATH ?? '';
  return path
    .split(':')
    .map((dir) => join(dir, name))
    .find((candidate) => {
      try {
        return statSync(candidate).isFile();
      } catch {
        return false;
      }
    });
}

interface Adm2ManifestRecord {
  url?: string;
  sha256?: string;
  version?: string;
}

function adm2ManifestEntry(root: string): Adm2ManifestRecord | undefined {
  const manifestPath = join(root, 'data-raw', 'MANIFEST.json');
  if (!existsSync(manifestPath)) return undefined;
  let data: unknown;
  try {
    data = JSON.parse(readFileSync(manifestPath, 'utf8'));
  } catch {
    return undefined;
  }
  if (typeof data !== 'object' || data === null) return undefined;
  const entries = (data as { entries?: unknown }).entries;
  if (!Array.isArray(entries)) return undefined;
  for (const entry of entries) {
    if (
      typeof entry === 'object' &&
      entry !== null &&
      (entry as Record<string, unknown>).name === 'geoboundaries-chn-adm2' &&
      (entry as Record<string, unknown>).file === 'geoBoundaries-CHN-ADM2.geojson'
    ) {
      const record = entry as Record<string, unknown>;
      return {
        url: typeof record.url === 'string' ? record.url : undefined,
        sha256: typeof record.sha256 === 'string' ? record.sha256 : undefined,
        version: typeof record.version === 'string' ? record.version : undefined,
      };
    }
  }
  return undefined;
}

// --- main entry -------------------------------------------------------------------

export interface BasemapBuildOptions {
  root?: string;
  buildKind?: BuildKind;
}

export async function runBasemapBuild(options: BasemapBuildOptions = {}): Promise<void> {
  const root = options.root ?? ROOT_DIR;
  const buildKind = options.buildKind ?? buildKindFromEnv();
  const buildDir = join(root, BASEMAP_BUILD_DIR);
  const coreDir = join(root, 'public', 'data', 'core');
  const tmpDir = join(buildDir, 'tmp');

  try {
    // [0/11] 红线校验（先于所有 mapshaper 输出）与输入存证
    const dash9 = loadDash9(root);
    assertDash9Releasable(dash9, buildKind);
    const dash10 = loadDash10(root);
    assertDash10Releasable(dash10, buildKind);
    assertInputs(root);
    // 上一次构建的衍生输出只在本构建通过 release 门与输入校验后才清理，
    // 失败的构建必须保留旧文件（rmSync force：文件不存在时直接忽略）。
    for (const layer of BASEMAP_LAYERS) {
      rmSync(join(buildDir, `${layer}.geojson`), { force: true });
    }
    rmSync(join(buildDir, GAPS_DROPPED_FILE_NAME), { force: true });
    rmSync(join(buildDir, 'gaps-restored.geojson'), { force: true });
    rmSync(join(coreDir, 'basemap.pmtiles'), { force: true });
    rmSync(join(coreDir, 'basemap.sources.json'), { force: true });
    removeSourcesRecords(join(coreDir, 'SOURCES.json'), ['core/basemap.pmtiles']);

    const islands = loadIslands(root);
    const baselinesResult = loadBaselines(root);
    if (!baselinesResult.data) {
      throw new Error(
        `基线数据无法读取：${baselinesResult.issues.map((i) => i.message).join('; ')}`,
      );
    }
    console.log(`[basemap 0/11] buildKind=${buildKind} 输入存证齐全`);

    mkdirSync(tmpDir, { recursive: true });
    // [1/11] ADM2 × admin_1 join → 省级归属（code/name_zh）+ 填内陆洞（lead item 7）
    assignProvinces(root, tmpDir);
    const holesFilled = await fillInlandHoles(root, tmpDir);

    // [2/11] 初步 province/land 融合（缝隙省份归属与初步国家面用）
    mapshaper(root, [
      '-i',
      join(tmpDir, 'adm2-assigned.geojson'),
      '-clean',
      'rewind',
      '-dissolve',
      'code',
      'copy-fields=name_zh',
      '-o',
      `precision=${PRECISION}`,
      join(tmpDir, 'province-adm2.geojson'),
    ]);
    mapshaper(root, [
      '-i',
      join(tmpDir, 'adm2-assigned.geojson'),
      '-clean',
      'rewind',
      '-dissolve',
      'land',
      '-o',
      `precision=${PRECISION}`,
      join(tmpDir, 'china-land.geojson'),
    ]);
    console.log('[basemap 2/11] province / 国家陆地初步融合');

    // [3/11] 南海诸岛要素（点、无坐标要素、基线岛面）
    const islandsFeatures = islandFeatures(islands, baselinesResult.data);
    writeGeoJson(join(buildDir, 'scs_islands.geojson'), islandsFeatures);
    const islandPoints = islandPointFeatures(islands);
    writeGeoJson(join(buildDir, 'island_point.geojson'), islandPoints);
    const provinceAdm2Features = readFeatureCollection(
      join(tmpDir, 'province-adm2.geojson'),
    ).features;
    const provinceNameByCode = new Map(
      provinceAdm2Features.map((feature) => [
        String(featureProp(feature, 'code') ?? ''),
        String(featureProp(feature, 'name_zh') ?? ''),
      ]),
    );
    const islandPolygons = islandsFeatures.filter(
      (feature): feature is Feature<Polygon> => feature.geometry?.type === 'Polygon',
    );
    const islandsPolyFeatures: Feature[] = islandPolygons.map((feature) => {
      const province = String(featureProp(feature, 'province') ?? '');
      return {
        type: 'Feature',
        properties: {
          code: province,
          name_zh: provinceNameByCode.get(province) ?? '',
          land: 1,
          island: String(featureProp(feature, 'id') ?? ''),
        },
        geometry: feature.geometry,
      };
    });
    writeGeoJson(join(tmpDir, 'islands-poly.geojson'), islandsPolyFeatures);
    writeGeoJson(
      join(tmpDir, 'islands-poly-merge.geojson'),
      islandPolygons.map((feature) => ({
        type: 'Feature' as const,
        properties: { land: 1 },
        geometry: feature.geometry,
      })),
    );
    console.log(`[basemap 3/11] scs_islands.geojson ${islandsFeatures.length} 要素`);

    // [4/11] 初步国家面 tmp/country-adm2.geojson（ADM2 陆地 ∪ 基线岛面）
    mapshaper(root, [
      join(tmpDir, 'china-land.geojson'),
      join(tmpDir, 'islands-poly-merge.geojson'),
      'merge-files',
      '-clean',
      'rewind',
      '-dissolve',
      'land',
      '-o',
      `precision=${PRECISION}`,
      join(tmpDir, 'country-adm2.geojson'),
    ]);
    console.log('[basemap 4/11] 初步国家面 country-adm2.geojson');

    // [5/11] 缝隙：归邻国 / 海岸切分 / 恢复入中国（不再丢弃）→ neighbor.geojson
    const gapSummary = await assignGapParts(
      root,
      tmpDir,
      join(tmpDir, 'country-adm2.geojson'),
      join(tmpDir, 'province-adm2.geojson'),
      islandPolygons,
    );

    // 恢复碎片与基线岛面并入 ADM2 归属，再最终融合一次
    const assigned = readFeatureCollection(join(tmpDir, 'adm2-assigned.geojson'));
    const restoredFeatures: Feature[] = gapSummary.restoredPieces.map((piece) => ({
      type: 'Feature',
      properties: {
        code: piece.province,
        name_zh: piece.name_zh,
        land: 1,
        gap: 'restored',
      },
      geometry: piece.geometry,
    }));
    // 金门（烈屿）/马祖列岛/乌丘：NE minor_islands 岛面并入 CN-FJ（新陆地）。
    const minorIslandSelection = selectMinorIslandParts(
      readFeatureCollection(join(root, NE_MINOR_ISLANDS_FILE)),
      FUJIAN_MINOR_ISLAND_ANCHORS,
      assigned.features.map((feature) => boxFeature(requirePolygon(feature.geometry, 'ADM2 陆地'))),
    );
    for (const summary of minorIslandSelection.summaries) {
      console.log(
        `basemap: minor_islands ${summary.anchor}（${summary.wikidata}）→ ${summary.code}/${summary.county}` +
          ` ${summary.inside ? '锚点在岛面内' : `就近 ${summary.distanceM} m`} ${summary.areaKm2.toFixed(3)} km²`,
      );
    }

    // NE 岛屿陆地并入（D1）：minor_islands 全部岛面 + 基线岛面相交的 CHN/SCR
    // 部件，减去现有陆地后按基线→九段线→最近省面归属；< 12 海里者只记录。
    const dashes = dashFeatures(dash9, dash10);
    const neIslands = selectNeIslandLand({
      minorIslands: readFeatureCollection(join(root, NE_MINOR_ISLANDS_FILE)),
      countries: readFeatureCollection(join(root, NE_COUNTRIES_FILE)),
      baselineIslands: islandsPolyFeatures,
      existingLand: [...assigned.features, ...restoredFeatures, ...minorIslandSelection.features],
      provinces: [
        ...provinceAdm2Features,
        ...islandsPolyFeatures,
        ...restoredFeatures,
        ...minorIslandSelection.features,
      ],
      dashEnclosure: dashEnclosure(dashes),
      neighbours: readFeatureCollection(join(root, NE_COUNTRIES_FILE)).features.filter(
        (feature) =>
          !NEIGHBOR_EXCLUDED_ADM0.includes(
            featureProp(feature, 'ADM0_A3') as (typeof NEIGHBOR_EXCLUDED_ADM0)[number],
          ),
      ),
    });
    console.log(
      `basemap: NE 岛屿并入 ${neIslands.count} 片/${neIslands.areaKm2.toFixed(3)} km²，记录 ${neIslands.recorded.length} 片`,
    );
    writeGeoJson(join(tmpDir, 'adm2-assigned.geojson'), [
      ...assigned.features,
      ...restoredFeatures,
      ...islandsPolyFeatures,
      ...minorIslandSelection.features,
      ...neIslands.features,
    ]);

    // BM-7：按标准地图读数重绘国界段（zangnan-east、galwan、chumar），见 docs/review/basemap.md#bm7
    const bm7GeometrySections = loadBorderGeometry(root);
    const assignedForBm7 = readFeatureCollection(join(tmpDir, 'adm2-assigned.geojson'));
    const neighboursForBm7 = readFeatureCollection(join(tmpDir, 'neighbors-updated.geojson'));
    const provinceNamesForBm7 = new Map<string, string>();
    for (const feature of assignedForBm7.features) {
      const code = featureProp(feature, 'code');
      const nameZh = featureProp(feature, 'name_zh');
      if (typeof code === 'string' && typeof nameZh === 'string') {
        provinceNamesForBm7.set(code, nameZh);
      }
    }
    const {
      units: bm7Units,
      neighbours: bm7Neighbours,
      summaries: bm7Summaries,
    } = applyBorderGeometry(
      assignedForBm7.features,
      neighboursForBm7.features,
      bm7GeometrySections,
      provinceNamesForBm7,
    );
    for (const summary of bm7Summaries) {
      console.log(
        `basemap: BM-7 ${summary.id} 中国 +${summary.gainedKm2.toFixed(3)} km² / −${summary.lostKm2.toFixed(3)} km²`,
      );
    }
    writeGeoJson(join(tmpDir, 'adm2-assigned.geojson'), bm7Units);
    writeGeoJson(join(tmpDir, 'neighbors-updated.geojson'), bm7Neighbours);

    // 修复拼合后的回绕，并把仍被围合的内陆水域并入相邻单元。
    const holesAfterRestore = await fillInteriorHoles(
      root,
      join(tmpDir, 'adm2-assigned.geojson'),
      join(tmpDir, 'china-land-final-holes.geojson'),
      '最终内陆洞',
    );
    for (const hole of holesAfterRestore.holes) {
      console.log(
        `basemap: 恢复后围合水域 [${hole.centroid[0].toFixed(4)}, ${hole.centroid[1].toFixed(4)}] ${hole.areaKm2.toFixed(3)} km² → ${hole.code}`,
      );
    }

    mapshaper(root, [
      '-i',
      join(tmpDir, 'adm2-assigned.geojson'),
      '-clean',
      'rewind',
      '-dissolve',
      'code',
      'copy-fields=name_zh',
      '-o',
      `precision=${PRECISION}`,
      join(buildDir, 'province.geojson'),
    ]);
    mapshaper(root, [
      '-i',
      join(tmpDir, 'adm2-assigned.geojson'),
      '-filter',
      'code == "CN-HK" || code == "CN-MO"',
      '-clean',
      'rewind',
      '-dissolve',
      'code',
      'copy-fields=name_zh',
      '-o',
      `precision=${PRECISION}`,
      join(buildDir, 'sar.geojson'),
    ]);
    mapshaper(root, [
      '-i',
      join(tmpDir, 'adm2-assigned.geojson'),
      '-clean',
      'rewind',
      '-dissolve',
      'land',
      '-o',
      `precision=${PRECISION}`,
      join(tmpDir, 'china-land-final.geojson'),
    ]);
    const countryGeometry = requirePolygon(
      readFeatureCollection(join(tmpDir, 'china-land-final.geojson')).features[0]?.geometry,
      '国家多边形',
    );
    const countryFeature: BoxFeature = {
      type: 'Feature',
      properties: { id: 'country:china', name_zh: '中国' },
      geometry: countryGeometry,
    };
    writeGeoJson(join(buildDir, 'country.geojson'), [countryFeature]);

    // 邻国层必须在 finalize 之前落盘（finalize 会 makeValid 并重写五个最终图层）。
    mapshaper(root, [
      '-i',
      join(tmpDir, 'neighbors-updated.geojson'),
      '-erase',
      join(buildDir, 'country.geojson'),
      '-o',
      `precision=${PRECISION}`,
      join(buildDir, 'neighbor.geojson'),
    ]);

    // 所有最终图层写盘后：make_valid、补hidden国家内环、isValid/面积门。
    const validity = await finalizeValidity(buildDir);

    const countryFinal = readFeatureCollection(join(buildDir, 'country.geojson')).features[0];
    const countryFinalFeature = countryFinal
      ? boxFeature(requirePolygon(countryFinal.geometry, '国家多边形'))
      : null;
    const islandSources = loadIslandSources(root);
    const islandAuthorityIssues = checkIslandAuthority({
      islands,
      baselines: baselinesResult.data,
      sources: islandSources,
      dash9,
      country: countryFinalFeature ? [countryFinalFeature] : [],
    }).filter((issue) => issue.level === 'error');
    if (islandAuthorityIssues.length > 0) {
      throw new Error(
        '岛屿门禁失败：\n' +
          islandAuthorityIssues
            .map((issue) => `${issue.file}:${issue.path} ${issue.message}`)
            .join('\n'),
      );
    }
    const provinceFinal = readFeatureCollection(join(buildDir, 'province.geojson'));
    for (const assertPoint of ISLAND_ASSERT_POINTS) {
      const center = point([assertPoint.lon, assertPoint.lat]);
      if (!countryFinalFeature || !booleanPointInPolygon(center, countryFinalFeature)) {
        throw new Error(`代表点 ${assertPoint.name} 不在最终国家面内（C3）`);
      }
      const provinceFeature = provinceFinal.features.find(
        (feature) => featureProp(feature, 'code') === assertPoint.province,
      );
      const provinceGeometry = provinceFeature
        ? requirePolygon(provinceFeature.geometry, `省份 ${assertPoint.province}`)
        : null;
      if (!provinceGeometry || !booleanPointInPolygon(center, boxFeature(provinceGeometry))) {
        throw new Error(`代表点 ${assertPoint.name} 不在省份 ${assertPoint.province} 面内（C3）`);
      }
    }

    const neighborsFinal = readFeatureCollection(join(buildDir, 'neighbor.geojson'));
    for (const feature of neighborsFinal.features) {
      const properties = feature.properties as Record<string, unknown> | null;
      if (
        featureProp(feature, 'adm0_a3') === 'TWN' ||
        Object.values(properties ?? {}).some(
          (value) => typeof value === 'string' && containsTaiwanCountryName(value),
        )
      ) {
        throw new Error('political error: TW 列入邻国层');
      }
    }
    const restoredByProvince = Object.entries(gapSummary.restored.byProvince)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([code, areaKm2]) => `${code}:${areaKm2.toFixed(1)}km²`)
      .join(' ');
    console.log(
      `[basemap 5/11] 缝隙 ${gapSummary.gapParts} 片：归邻国 ${gapSummary.toNeighbours.count} 片/` +
        `${(gapSummary.toNeighbours.areaM2 / 1e6).toFixed(1)} km²；` +
        `入海岸切分 ${gapSummary.coastalSplit.count} 片（中国 ` +
        `${gapSummary.coastalSplit.areaKm2ToChina.toFixed(1)} km²，邻国 ` +
        `${gapSummary.coastalSplit.areaKm2ToNeighbour.toFixed(1)} km²）；` +
        `恢复入中国 ${(gapSummary.restored.areaM2 / 1e6).toFixed(1)} km²（按省 ${restoredByProvince}）；` +
        `丢弃 ${gapSummary.dropped.count} 片/${gapSummary.dropped.areaM2.toFixed(1)} m²；` +
        `填内陆洞 ${holesFilled.count} 个/${holesFilled.areaM2.toFixed(1)} m²；` +
        `恢复后围合水域 ${holesAfterRestore.count} 个/` +
        `${(holesAfterRestore.areaM2 / 1e6).toFixed(1)} km²；` +
        `邻国 ${neighborsFinal.features.length} 国`,
    );
    if (gapSummary.dropped.maxAreaM2 >= GAP_EPSILON_M2) {
      throw new Error(
        `丢弃缝隙碎片最大面积 ${gapSummary.dropped.maxAreaM2.toFixed(1)} m²，超过容差 ${GAP_EPSILON_M2} m²`,
      );
    }
    const droppedSorted = [...gapSummary.dropped.features].sort(
      (a, b) => Number(featureProp(b, 'area_m2') ?? 0) - Number(featureProp(a, 'area_m2') ?? 0),
    );
    writeGeoJson(join(buildDir, GAPS_DROPPED_FILE_NAME), droppedSorted);

    // 展示层 land：country/province 保留基线岛面供 C3 代表点门，但基线围成的
    // 海域不得作为陆地填色；land.geojson 随 BASEMAP_LAYERS 进入 tippecanoe。
    const landStats = await buildLandLayer(root, buildDir, tmpDir);
    console.log(
      `[basemap 5/11] land ${landStats.landKm2.toFixed(1)} km²（剔除领海基线海域 ${landStats.baselineSeaKm2.toFixed(1)} km²）`,
    );

    // [6/11] 边界线（country 边界与邻国顶点重合的连续段，BM-4：再按 border-linetypes
    // 逐段切出 undetermined-border，其余为 land-border；BM-7：再切出 geometry segments）
    const borderLineTypes = loadBorderLineTypes(root);
    const geometrySections = loadBorderGeometry(root);
    const borders = borderFeatures(
      join(buildDir, 'country.geojson'),
      join(buildDir, 'neighbor.geojson'),
      borderLineTypes,
      geometrySections,
    );
    writeGeoJson(join(buildDir, 'border.geojson'), borders);
    const bordersByAdm0 = new Map<string, number>();
    for (const feature of borders) {
      const adm0_a3 = String(featureProp(feature, 'adm0_a3'));
      bordersByAdm0.set(adm0_a3, (bordersByAdm0.get(adm0_a3) ?? 0) + 1);
    }
    const borderCounts = [...bordersByAdm0.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([adm0_a3, count]) => `${adm0_a3}:${count}`)
      .join(' ');
    const undeterminedCount = borders.filter(
      (feature) => featureProp(feature, 'kind') === 'undetermined-border',
    ).length;
    const geometrySegmentCount = borders.filter(
      (feature) => featureProp(feature, 'geometrySegment') !== undefined,
    ).length;
    console.log(
      `[basemap 6/11] borders ${borders.length} 段（${borderCounts}）` +
        `，undetermined-border ${undeterminedCount} 段（border-linetypes）` +
        `，BM-7 geometrySegment ${geometrySegmentCount} 段`,
    );

    // [7/11] 断续线（步骤 5 已算好，供九段线闭合面使用）
    writeGeoJson(join(buildDir, 'dash.geojson'), dashes);
    console.log(`[basemap 7/11] dash ${dashes.length} 段`);

    // [8/11] 海岸线
    mapshaper(root, [
      '-i',
      join(root, NE_COASTLINE_FILE),
      '-clip',
      `bbox=${CLIP_BBOX.join(',')}`,
      '-o',
      `precision=${PRECISION}`,
      join(tmpDir, 'coast-clip.geojson'),
    ]);
    const coast = readFeatureCollection(join(tmpDir, 'coast-clip.geojson')).features.map(
      (feature): Feature => ({ type: 'Feature', properties: {}, geometry: feature.geometry }),
    );
    writeGeoJson(join(buildDir, 'coast.geojson'), coast);
    console.log(`[basemap 8/11] coast ${coast.length} 段`);

    // [9/11] tippecanoe
    const tippecanoe = findExecutable('tippecanoe');
    if (!tippecanoe) {
      throw new Error('缺少 tippecanoe；请先运行 bash scripts/setup-tools.sh');
    }
    const attributionLines = mapAttribution(BASEMAP_SOURCE_IDS);
    mkdirSync(coreDir, { recursive: true });
    const pmtilesPath = join(coreDir, 'basemap.pmtiles');
    const layerOptions = BASEMAP_LAYERS.flatMap((layer) => [
      '-L',
      `${layer}:${join(buildDir, `${layer}.geojson`)}`,
    ]);
    execFileSync(
      tippecanoe,
      [
        '-o',
        pmtilesPath,
        '--force',
        '-Z0',
        '-z10',
        '--name=basemap',
        `--attribution=${attributionLines.join(' | ')}`,
        '--description=舆图千年 core basemap (DATA §1.3)',
        '--detect-shared-borders',
        // tippecanoe 低缩放默认按密度丢点；九段线内海岛点很少，必须全部保留。
        '--drop-rate=1',
        '--no-tile-size-limit',
        ...layerOptions,
      ],
      { stdio: 'inherit' },
    );
    console.log(
      `[basemap 9/11] basemap.pmtiles ${(statSync(pmtilesPath).size / 1024 / 1024).toFixed(1)} M`,
    );

    // [10/11] sidecar + SOURCES.json
    const adm2Entry = adm2ManifestEntry(root);
    const adm2FallbackFile =
      GB_FILES.find((file) => file.file === 'geoBoundaries-CHN-ADM2.geojson')?.file ??
      'geoBoundaries-CHN-ADM2.geojson';
    const sources: Record<string, unknown>[] = [
      {
        id: 'geoboundaries-chn-adm2',
        license: 'PDDL-1.0',
        version: adm2Entry?.version ?? GB_COMMIT,
        url: adm2Entry?.url ?? geoBoundariesUrl(adm2FallbackFile),
        ...(adm2Entry?.sha256 ? { sha256: adm2Entry.sha256 } : {}),
      },
      { id: 'naturalearth', license: 'PD', version: NE_VERSION },
      {
        id: 'bzdt-gs2023-2767',
        license: 'LicenseRef-bzdt-standard-map',
        kind: 'primary',
        locator:
          'data-src/basemap/dash9.geojson; data-src/basemap/dash10.geojson; data-src/basemap/border-geometry.geojson',
        crossCheck: 'GS(2020)4628号',
      },
      {
        id: 'prc-baselines',
        license: 'PD',
        kind: 'primary',
        locator: 'data-src/basemap/baselines.yaml',
        note: PRC_BASELINES_NOTE,
      },
      {
        ...FUJIAN_TW_KIN_SOURCE,
        note: FUJIAN_XZQH_NOTE,
      },
    ];
    const record = {
      file: 'core/basemap.pmtiles',
      sources,
      builtAt: new Date().toISOString(),
      script: 'scripts/build/basemap.ts',
    };
    writeFileSync(
      join(coreDir, 'basemap.sources.json'),
      `${JSON.stringify(
        {
          ...record,
          attribution: attributionLines,
          adm2Variant: 'full',
          adm2VariantReason: ADM2_VARIANT_REASON,
          layers: [...BASEMAP_LAYERS],
          dash9: {
            method: 'hand-drawn',
            reviewed: dash9.every((feature) => feature.properties.reviewed === true),
          },
          dash10: { method: dash10.properties.method, reviewed: dash10.properties.reviewed },
          validity: {
            method: VALIDITY_METHOD,
            repaired: validity.repaired,
            countryHolesFilled: validity.countryHolesFilled,
            countryHolesAfter: validity.countryHolesAfter,
          },
          gaps: {
            method:
              'NE countries_chn（CHN/HKG/MAC/SCR）裁剪后减去 ADM2 陆地∪基线岛面得到缝隙块；接触邻国者归邻国（多国时 Voronoi 切分），沿海且接邻国者 Voronoi 切分，其余按 ADM2 省接触→基线岛→NE admin_1→最近省份归省；切分残片 < 1000 m² 丢弃；国家面内洞填充（面积用 turf area 计算）',
            parts: gapSummary.gapParts,
            toNeighbours: {
              count: gapSummary.toNeighbours.count,
              areaKm2: Math.round((gapSummary.toNeighbours.areaM2 / 1e6) * 10) / 10,
            },
            coastalSplit: {
              count: gapSummary.coastalSplit.count,
              areaKm2ToChina: Math.round(gapSummary.coastalSplit.areaKm2ToChina * 10) / 10,
              areaKm2ToNeighbour: Math.round(gapSummary.coastalSplit.areaKm2ToNeighbour * 10) / 10,
            },
            restored: {
              count: gapSummary.restored.count,
              areaKm2: Math.round((gapSummary.restored.areaM2 / 1e6) * 10) / 10,
              byProvince: gapSummary.restored.byProvince,
            },
            islands: gapSummary.islands,
            dropped: {
              count: gapSummary.dropped.count,
              areaM2: gapSummary.dropped.areaM2,
              maxAreaM2: gapSummary.dropped.maxAreaM2,
            },
            holesFilled: {
              count: holesFilled.count + holesAfterRestore.count,
              areaM2: holesFilled.areaM2 + holesAfterRestore.areaM2,
              inland: {
                count: holesFilled.count,
                areaM2: holesFilled.areaM2,
                holes: holesFilled.holes,
              },
              afterRestore: {
                count: holesAfterRestore.count,
                areaM2: holesAfterRestore.areaM2,
                holes: holesAfterRestore.holes,
              },
            },
          },
          islandPoints: {
            method:
              'islands.yaml 中每个带 point 的条目生成一个 Point（坐标即 point，来源见 pointSource）',
            count: islandPoints.length,
            ids: islandPoints.map((feature) => String(featureProp(feature, 'id') ?? '')),
          },
          neIslands: {
            method:
              'NE 岛屿面减去现有陆地后，按基线岛面相交（baseline）→九段线闭合面内（dash）→距中国省面 ≤100 km 且距邻国 ≥12 海里且更近省面（nearest）归属；距邻国 <12 海里者记录不并入',
            count: neIslands.count,
            areaKm2: neIslands.areaKm2,
            byProvince: neIslands.byProvince,
            byGroup: neIslands.byGroup,
            byRule: neIslands.byRule,
            recorded: neIslands.recorded,
          },
          minorIslands: {
            method:
              'NE 5.1.1 ne_10m_minor_islands 中含 Wikidata P625 锚点（或 1000 m 内最近）的岛面，整体归 CN-FJ（连江县/金门县）',
            count: minorIslandSelection.summaries.length,
            areaKm2:
              Math.round(
                (minorIslandSelection.features.reduce((sum, feature) => sum + area(feature), 0) /
                  1e6) *
                  1000,
              ) / 1000,
            islands: minorIslandSelection.summaries,
          },
        },
        null,
        2,
      )}\n`,
    );
    upsertSourcesRecords(join(coreDir, 'SOURCES.json'), [record]);
    console.log('[basemap 10/11] basemap.sources.json + SOURCES.json');

    // [11/11] 每层概要 +清理
    for (const layer of BASEMAP_LAYERS) {
      const count = readFeatureCollection(join(buildDir, `${layer}.geojson`)).features.length;
      console.log(`basemap ${layer}: ${count} 要素`);
    }
    console.log(`[basemap 11/11] core 包写入 ${relativeToRoot(pmtilesPath, root)}`);
    const droppedFc = readFeatureCollection(join(buildDir, GAPS_DROPPED_FILE_NAME));
    const gapTotals = droppedFc.features.reduce(
      (sum, feature) => ({
        count: sum.count + 1,
        areaKm2: sum.areaKm2 + Number(featureProp(feature, 'area_km2') ?? 0),
      }),
      { count: 0, areaKm2: 0 },
    );
    const restoredFc = readFeatureCollection(join(buildDir, 'gaps-restored.geojson'));
    console.log('[basemap 11/11] 丢弃缝隙碎片前 10（面积降序）');
    console.log(
      formatGapReport(
        droppedGapReport(
          droppedFc,
          readFeatureCollection(join(buildDir, 'province.geojson')),
          readFeatureCollection(join(buildDir, 'neighbor.geojson')),
          readFeatureCollection(join(buildDir, 'coast.geojson')),
        ),
        gapTotals,
      ),
    );
    console.log('');
    console.log('[basemap 11/11] 恢复整岛碎片前 40（面积降序）');
    console.log(formatIslandReport(restoredIslandReport(restoredFc)));
  } finally {
    if (existsSync(tmpDir)) rmSync(tmpDir, { recursive: true, force: true });
  }
}

function relativeToRoot(path: string, root: string): string {
  return path.startsWith(root) ? path.slice(root.length + 1) : path;
}

// --- CLI 入口 ------------------------------------------------------------------------

if (isMain(import.meta.url)) {
  runBasemapBuild().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
