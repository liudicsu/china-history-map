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
 * 金门县 is part of 泉州市/福建省, but its Natural Earth admin_1 unit is coded
 * TW-KIN, so the ADM2 unit carrying that code is assigned to CN-FJ. Source
 * (also a sidecar sources entry): { id: 'fujian-mzt-xzqh-2025',
 * license: 'PD', kind: 'primary',
 * url: 'https://mzt.fujian.gov.cn/gk/zcfg/gfxwj/202507/t20250718_6968735.htm',
 * locator: '福建省民政厅《福建省行政区划名录及代码（截至2025年6月30日）》泉州市：金门县 350527',
 * retrieved: '2026-10-23' }.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  area,
  bbox as bboxOf,
  booleanIntersects,
  buffer,
  featureCollection,
  intersect,
  polygonToLine,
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
  Polygon,
  Position,
} from 'geojson';
import {
  BASEMAP_BUILD_DIR,
  BASEMAP_LAYERS,
  CLIP_BBOX,
  NEIGHBOR_EXCLUDED_ADM0,
  PROVINCE_COUNT,
  PRC_BASELINES_NOTE,
  FUJIAN_XZQH_NOTE,
  assertDash10Releasable,
  buildKindFromEnv,
  islandRing,
  loadDash10,
  loadIslands,
  type Dash10Feature,
  type BuildKind,
  type IslandEntry,
} from '../lib/basemap';
import { GAPS_DROPPED_FILE_NAME, droppedGapReport, formatGapReport } from './basemap-gap-report';
import { loadBaselines } from '../lib/baselines';
import type { BaselinesFile } from '../lib/baselines';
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
  locator: '福建省民政厅《福建省行政区划名录及代码（截至2025年6月30日）》泉州市：金门县 350527',
  retrieved: '2026-10-23',
};

// --- small helpers -------------------------------------------------------------

type BoxFeature<T extends Polygon | MultiPolygon = Polygon | MultiPolygon> = Feature<T>;
type BoxGeometry = Polygon | MultiPolygon;

function boxFeature(geometry: BoxGeometry): BoxFeature {
  return { type: 'Feature', properties: {}, geometry };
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

/** Intersection overlap area of two (Multi)Polygons (0 when disjoint). */
function overlappingArea(geometryA: BoxGeometry, geometryB: BoxGeometry): number {
  const piece = intersect(featureCollection([boxFeature(geometryA), boxFeature(geometryB)]));
  return piece ? area(piece) : 0;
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
const NE_DASH_FILE = join(NE_DIR, 'ne_10m_admin_0_boundary_lines_maritime_indicator_chn.geojson');
const NE_ADMIN1_FILE = join(NE_DIR, 'ne_10m_admin_1_states_provinces.geojson');
const NE_COASTLINE_FILE = join(NE_DIR, 'ne_10m_coastline.geojson');

function assertInputs(root: string): void {
  const required = [
    ADM2_GEOJSON,
    NE_COUNTRIES_FILE,
    NE_DASH_FILE,
    NE_ADMIN1_FILE,
    NE_COASTLINE_FILE,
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
 * is the only TW-coded unit belonging politically to a mainland province,
 * 福建省 (see FUJIAN_TW_KIN_SOURCE).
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
    return iso_3166_2 === 'TW-KIN'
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
    properties: { code: unit.assignment.code, name_zh: unit.assignment.name_zh, land: 1 },
    geometry: unit.geometry,
  }));
  writeGeoJson(join(tmp, 'adm2-assigned.geojson'), features);
  console.log(`basemap: ADM2 已归属 ${units.length} 个单元（孤立 ${orphanGeometries.length} 个）`);
  return features;
}

// --- step 3: islands ------------------------------------------------------------

function islandFeatures(
  islands: readonly IslandEntry[],
  baselines: BaselinesFile,
): Feature<Polygon | null>[] {
  const features: Feature<Polygon | null>[] = [];
  for (const entry of islands) {
    if (entry.geometry === 'baseline-polygon') {
      const ring = islandRing(entry, baselines);
      const pointCount = new Set(ring.map((position) => position.join(','))).size;
      features.push({
        type: 'Feature',
        properties: {
          id: entry.id,
          name_zh: entry.name,
          verified: true,
          declaration: entry.baselines?.declaration ?? '',
          group: entry.baselines?.group ?? '',
          pointCount,
        },
        geometry: { type: 'Polygon', coordinates: [ring] },
      });
    } else {
      features.push({
        type: 'Feature',
        properties: {
          id: entry.id,
          name_zh: entry.name,
          verified: false,
          verifyNote: entry.verifyNote ?? '',
        },
        geometry: null,
      });
    }
  }
  return features;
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

async function splitGapPart(
  delaunay: DelaunayStatic,
  part: BoxFeature,
  touched: readonly NeighbourFeature[],
): Promise<{ adm0_a3: string; geometry: BoxGeometry }[]> {
  const expanded = expandedBbox(bboxOf(part.geometry), GAP_VORONOI_EXPAND_DEG);
  const points: number[][] = [];
  const labels: string[] = [];
  for (const neighbour of touched) {
    for (const position of polygonPositions(neighbour.feature.geometry)) {
      if (!bboxContains(expanded, position)) continue;
      points.push([position[0], position[1]]);
      labels.push(neighbour.adm0_a3);
    }
  }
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

  const pieces: { adm0_a3: string; geometry: BoxGeometry }[] = [];
  for (const [adm0_a3, cellGeometries] of cells) {
    let cellUnion: Feature<BoxGeometry> | null;
    if (cellGeometries.length === 1) {
      cellUnion = boxFeature(cellGeometries[0]);
    } else {
      cellUnion = union(featureCollection(cellGeometries.map(boxFeature)));
    }
    if (!cellUnion) continue;
    const piece = intersect(featureCollection([cellUnion, part]));
    if (!piece) continue;
    pieces.push({ adm0_a3, geometry: piece.geometry });
  }
  return pieces;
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
    const geometry = merged ? merged.geometry : neighbour.feature.geometry;
    return {
      type: 'Feature' as const,
      properties: { adm0_a3: neighbour.adm0_a3, name_zh: neighbour.name_zh },
      geometry,
    };
  });
}

async function assignGapParts(root: string, tmp: string, countryPath: string): Promise<GapSummary> {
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

  let neighbours = neighbourFeatures(join(tmp, 'neighbors-raw.geojson'));
  const parts = gapPartFeatures(join(tmp, 'gap-parts.geojson'));

  const piecesByAdm0 = new Map<string, BoxGeometry[]>();
  const assignedArea = new Map<string, number>();
  let droppedCount = 0;
  let droppedArea = 0;
  const dropped: Feature[] = [];

  const delaunay = await loadDelaunay();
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

    const partArea = area(part);
    if (touched.length === 0) {
      droppedCount += 1;
      droppedArea += partArea;
      dropped.push({
        type: 'Feature',
        properties: { area_km2: partArea / 1e6, reason: 'no-neighbour' },
        geometry: part.geometry,
      });
    } else if (touched.length === 1) {
      const list = piecesByAdm0.get(touched[0].adm0_a3) ?? [];
      list.push(part.geometry);
      piecesByAdm0.set(touched[0].adm0_a3, list);
      assignedArea.set(touched[0].adm0_a3, (assignedArea.get(touched[0].adm0_a3) ?? 0) + partArea);
    } else {
      const splits = await splitGapPart(delaunay, part, touched);
      if (splits.length === 0) {
        droppedCount += 1;
        droppedArea += partArea;
        dropped.push({
          type: 'Feature',
          properties: { area_km2: partArea / 1e6, reason: 'split-empty' },
          geometry: part.geometry,
        });
        continue;
      }
      for (const piece of splits) {
        const list = piecesByAdm0.get(piece.adm0_a3) ?? [];
        list.push(piece.geometry);
        piecesByAdm0.set(piece.adm0_a3, list);
        assignedArea.set(
          piece.adm0_a3,
          (assignedArea.get(piece.adm0_a3) ?? 0) + area(boxFeature(piece.geometry)),
        );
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
  return {
    neighbours,
    gapParts: parts.length,
    droppedCount,
    droppedArea,
    assignedArea,
    dropped,
  };
}

interface GapSummary {
  neighbours: NeighbourFeature[];
  gapParts: number;
  droppedCount: number;
  droppedArea: number;
  assignedArea: Map<string, number>;
  dropped: Feature[];
}

// --- step 6: borders -----------------------------------------------------------

export function borderFeatures(countryPath: string, neighborPath: string): Feature[] {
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

  const features: Feature[] = [];
  let current: { adm0_a3: string; run: Position[] } | undefined;
  const flush = () => {
    if (current && current.run.length >= 2) {
      features.push({
        type: 'Feature',
        properties: {
          kind: 'land-border',
          adm0_a3: current.adm0_a3,
          lineTypeVerified: false,
        },
        geometry: { type: 'LineString', coordinates: current.run },
      });
    }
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
  return features;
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

function firstLatitude(feature: Feature): number {
  const geometry = feature.geometry;
  if (!geometry || geometry.type !== 'LineString') return -90;
  return geometry.coordinates[0]?.[1] ?? -90;
}

function dashFeatures(root: string, dash10: Dash10Feature): Feature<LineString | null>[] {
  const naturalEarth = readFeatureCollection(join(root, NE_DASH_FILE));
  const indicators = naturalEarth.features.filter(
    (feature): feature is Feature<LineString> => feature.geometry?.type === 'LineString',
  );
  if (indicators.length !== 9) {
    throw new Error(`Natural Earth 断续线要素应为 9 个，实际 ${indicators.length}`);
  }
  const sorted = [...indicators].sort((a, b) => firstLatitude(b) - firstLatitude(a));
  const features: Feature<LineString | null>[] = sorted.map((feature, index) => ({
    type: 'Feature',
    properties: {
      id: `dash:ne-${index + 1}`,
      seq: index + 1,
      source: 'naturalearth',
      method: 'naturalearth',
      reviewed: null,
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
    geometry: null,
  });
  return features;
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
    const dash10 = loadDash10(root);
    assertDash10Releasable(dash10, buildKind);
    assertInputs(root);
    // 上一次构建的衍生输出只在本构建通过 release 门与输入校验后才清理，
    // 失败的构建必须保留旧文件（rmSync force：文件不存在时直接忽略）。
    for (const layer of BASEMAP_LAYERS) {
      rmSync(join(buildDir, `${layer}.geojson`), { force: true });
    }
    rmSync(join(buildDir, GAPS_DROPPED_FILE_NAME), { force: true });
    rmSync(join(coreDir, 'basemap.pmtiles'), { force: true });
    rmSync(join(coreDir, 'basemap.sources.json'), { force: true });
    rmSync(join(coreDir, 'SOURCES.json'), { force: true });

    const islands = loadIslands(root);
    const baselinesResult = loadBaselines(root);
    if (!baselinesResult.data) {
      throw new Error(
        `基线数据无法读取：${baselinesResult.issues.map((i) => i.message).join('; ')}`,
      );
    }
    console.log(`[basemap 0/11] buildKind=${buildKind} 输入存证齐全`);

    mkdirSync(tmpDir, { recursive: true });
    // [1/11] ADM2 × admin_1 join → 省级归属（code/name_zh）
    assignProvinces(root, tmpDir);

    // [2/11] province / sar / china-land 融合
    mapshaper(root, [
      '-i',
      join(tmpDir, 'adm2-assigned.geojson'),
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
      '-dissolve',
      'land',
      '-o',
      `precision=${PRECISION}`,
      join(tmpDir, 'china-land.geojson'),
    ]);
    console.log('[basemap 2/11] province / sar / 国家陆地融合');

    // [3/11] 南海诸岛要素
    const islandsFeatures = islandFeatures(islands, baselinesResult.data);
    writeGeoJson(join(buildDir, 'scs_islands.geojson'), islandsFeatures);
    writeGeoJson(
      join(tmpDir, 'islands-poly.geojson'),
      islandsFeatures
        .filter((feature) => feature.geometry !== null)
        .map((feature) => ({
          type: 'Feature' as const,
          properties: { land: 1 },
          geometry: feature.geometry,
        })),
    );
    console.log(`[basemap 3/11] scs_islands.geojson ${islandsFeatures.length} 要素`);

    // [4/11] country.geojson（国家多边形：陆地 + 南海诸岛融合）
    mapshaper(root, [
      join(tmpDir, 'china-land.geojson'),
      join(tmpDir, 'islands-poly.geojson'),
      'merge-files',
      '-dissolve',
      'land',
      '-o',
      `precision=${PRECISION}`,
      join(tmpDir, 'country-dissolve.geojson'),
    ]);
    const countryGeometry = requirePolygon(
      readFeatureCollection(join(tmpDir, 'country-dissolve.geojson')).features[0]?.geometry,
      '国家多边形',
    );
    const countryFeature: BoxFeature = {
      type: 'Feature',
      properties: { id: 'country:china', name_zh: '中国' },
      geometry: countryGeometry,
    };
    writeGeoJson(join(buildDir, 'country.geojson'), [countryFeature]);
    console.log('[basemap 4/11] country.geojson');

    // [5/11] 邻国（缝隙按最近边界归属）→ neighbor.geojson
    const gapSummary = await assignGapParts(root, tmpDir, join(buildDir, 'country.geojson'));
    mapshaper(root, [
      '-i',
      join(tmpDir, 'neighbors-updated.geojson'),
      '-erase',
      join(buildDir, 'country.geojson'),
      '-o',
      `precision=${PRECISION}`,
      join(buildDir, 'neighbor.geojson'),
    ]);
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
    const assignedKm2 = [...gapSummary.assignedArea.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([adm0_a3, areaM2]) => `${adm0_a3}:${(areaM2 / 1e6).toFixed(1)}km²`)
      .join(' ');
    console.log(
      `[basemap 5/11] neighbors ${neighborsFinal.features.length} 国；` +
        `缝隙板块 ${gapSummary.gapParts} 个（丢弃 ${gapSummary.droppedCount} 个，` +
        `${(gapSummary.droppedArea / 1e6).toFixed(1)} km²）；` +
        `缝隙归属面积 ${assignedKm2}`,
    );
    const droppedSorted = [...gapSummary.dropped].sort(
      (a, b) => Number(featureProp(b, 'area_km2') ?? 0) - Number(featureProp(a, 'area_km2') ?? 0),
    );
    writeGeoJson(join(buildDir, GAPS_DROPPED_FILE_NAME), droppedSorted);

    // [6/11] 边界线（country 边界与邻国顶点重合的连续段）
    const borders = borderFeatures(
      join(buildDir, 'country.geojson'),
      join(buildDir, 'neighbor.geojson'),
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
    console.log(`[basemap 6/11] borders ${borders.length} 段（${borderCounts}）`);

    // [7/11] 断续线
    const dashes = dashFeatures(root, dash10);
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
          dash10: { method: dash10.properties.method, reviewed: dash10.properties.reviewed },
        },
        null,
        2,
      )}\n`,
    );
    writeFileSync(join(coreDir, 'SOURCES.json'), `${JSON.stringify([record], null, 2)}\n`);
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
