/**
 * Reproducible report of gap pieces dropped by the basemap build
 * (`assignGapParts`). The dropped pieces are written to
 * `data-build/basemap/gaps-dropped.geojson`; this module explains where each
 * piece is, which provinces/neighbours it is near and whether it is inland.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  area,
  bbox as bboxOf,
  booleanIntersects,
  buffer,
  centroid,
  lineString,
  pointToLineDistance,
} from '@turf/turf';
import type { BBox, Feature, FeatureCollection, Geometry, Position } from 'geojson';
import { BASEMAP_BUILD_DIR } from '../lib/basemap';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';

export const GAPS_DROPPED_FILE_NAME = 'gaps-dropped.geojson';
export const INLAND_SUSPECT_KM = 5;

const TOUCH_EXPAND_DEG = 0.02;
const TARGET_EXPAND_DEG = 2;
const MAX_DISTANCE_VERTICES = 500;

export interface GapReportRow {
  rank: number;
  areaKm2: number;
  centroid: [number, number];
  touchingProvinces: string[];
  nearestProvince: { code: string; name_zh: string; distanceKm: number } | null;
  nearestNeighbour: { adm0_a3: string; name_zh: string; distanceKm: number } | null;
  coastDistanceKm: number | null;
  inlandSuspect: boolean;
  reason: string;
}

function round(value: number, digits: number): number {
  return Number(value.toFixed(digits));
}

function expandedBbox(bbox: BBox, degrees: number): BBox {
  return [bbox[0] - degrees, bbox[1] - degrees, bbox[2] + degrees, bbox[3] + degrees];
}

function bboxesIntersect(a: BBox, b: BBox): boolean {
  return a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
}

function featureAreaKm2(feature: Feature): number {
  const value = feature.properties?.area_km2;
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function featureString(feature: Feature, key: string): string {
  const value = feature.properties?.[key];
  return typeof value === 'string' ? value : String(value ?? '');
}

function outerRings(geometry: Geometry | null): Position[][] {
  if (!geometry) return [];
  if (geometry.type === 'Polygon') return [geometry.coordinates[0]];
  if (geometry.type === 'MultiPolygon') {
    return geometry.coordinates.map((polygon) => polygon[0]);
  }
  return [];
}

function targetLines(geometry: Geometry | null): Position[][] {
  if (!geometry) return [];
  switch (geometry.type) {
    case 'Polygon':
      return geometry.coordinates;
    case 'MultiPolygon':
      return geometry.coordinates.flatMap((polygon) => polygon);
    case 'LineString':
      return [geometry.coordinates];
    case 'MultiLineString':
      return geometry.coordinates;
    case 'GeometryCollection':
      return geometry.geometries.flatMap((child) => targetLines(child));
    default:
      return [];
  }
}

function evenlySpaced(vertices: readonly Position[]): Position[] {
  if (vertices.length <= MAX_DISTANCE_VERTICES) return [...vertices];
  return Array.from(
    { length: MAX_DISTANCE_VERTICES },
    (_, index) =>
      vertices[Math.floor((index * (vertices.length - 1)) / (MAX_DISTANCE_VERTICES - 1))],
  );
}

function targetDistanceKm(
  piece: Feature,
  pieceBbox: BBox,
  target: Feature,
  targetBbox: BBox,
): number | null {
  if (!bboxesIntersect(expandedBbox(pieceBbox, TARGET_EXPAND_DEG), targetBbox)) return null;
  if (booleanIntersects(piece, target)) return 0;

  const lines = targetLines(target.geometry).filter((line) => line.length >= 2);
  if (lines.length === 0) return null;

  let minimum = Number.POSITIVE_INFINITY;
  for (const ring of outerRings(piece.geometry)) {
    for (const vertex of evenlySpaced(ring)) {
      for (const line of lines) {
        const distance = pointToLineDistance(vertex, lineString(line), { units: 'kilometers' });
        if (distance < minimum) minimum = distance;
      }
    }
  }
  return Number.isFinite(minimum) ? minimum : null;
}

function nearestFeature<T>(
  piece: Feature,
  pieceBbox: BBox,
  candidates: readonly Feature[],
  describe: (feature: Feature, distanceKm: number) => T,
): T | null {
  let best: Feature | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const candidate of candidates) {
    const distance = targetDistanceKm(piece, pieceBbox, candidate, bboxOf(candidate));
    if (distance === null || distance >= bestDistance) continue;
    best = candidate;
    bestDistance = distance;
  }

  return best ? describe(best, bestDistance) : null;
}

export function droppedGapReport(
  dropped: FeatureCollection,
  provinces: FeatureCollection,
  neighbours: FeatureCollection,
  coast: FeatureCollection,
  top = 10,
): GapReportRow[] {
  const features = [...dropped.features]
    .sort((a, b) => featureAreaKm2(b) - featureAreaKm2(a))
    .slice(0, top);

  return features.map((piece, index) => {
    const pieceBbox = bboxOf(piece);
    const center = centroid(piece);
    const buffered = buffer(piece, 1, { units: 'kilometers' });
    const touchBbox = expandedBbox(pieceBbox, TOUCH_EXPAND_DEG);

    const touchingProvinces = provinces.features
      .filter((province) => {
        if (!bboxesIntersect(bboxOf(province), touchBbox)) return false;
        return buffered ? booleanIntersects(buffered, province) : false;
      })
      .map((province) => featureString(province, 'code'))
      .sort();

    const nearestProvinceFeature = nearestFeature(
      piece,
      pieceBbox,
      provinces.features,
      (province, distanceKm) => ({
        code: featureString(province, 'code'),
        name_zh: featureString(province, 'name_zh'),
        distanceKm: round(distanceKm, 1),
      }),
    );
    const nearestNeighbourFeature = nearestFeature(
      piece,
      pieceBbox,
      neighbours.features,
      (neighbour, distanceKm) => ({
        adm0_a3: featureString(neighbour, 'adm0_a3'),
        name_zh: featureString(neighbour, 'name_zh'),
        distanceKm: round(distanceKm, 1),
      }),
    );

    let coastDistanceKm: number | null = null;
    for (const feature of coast.features) {
      const distance = targetDistanceKm(piece, pieceBbox, feature, bboxOf(feature));
      if (distance === null) continue;
      if (coastDistanceKm === null || distance < coastDistanceKm) coastDistanceKm = distance;
    }

    const roundedCoast = coastDistanceKm === null ? null : round(coastDistanceKm, 1);
    return {
      rank: index + 1,
      areaKm2: round(featureAreaKm2(piece), 1),
      centroid: [
        round(center.geometry.coordinates[0], 4),
        round(center.geometry.coordinates[1], 4),
      ],
      touchingProvinces,
      nearestProvince: nearestProvinceFeature,
      nearestNeighbour: nearestNeighbourFeature,
      coastDistanceKm: roundedCoast,
      inlandSuspect: roundedCoast === null || roundedCoast > INLAND_SUSPECT_KM,
      reason: featureString(piece, 'reason'),
    };
  });
}

function provinceCell(row: GapReportRow): string {
  if (!row.nearestProvince) return '—';
  return `${row.nearestProvince.code} ${row.nearestProvince.name_zh}（${row.nearestProvince.distanceKm.toFixed(1)}）`;
}

function neighbourCell(row: GapReportRow): string {
  if (!row.nearestNeighbour) return '—';
  return `${row.nearestNeighbour.adm0_a3} ${row.nearestNeighbour.name_zh}（${row.nearestNeighbour.distanceKm.toFixed(1)}）`;
}

export interface RestoredIslandRow {
  rank: number;
  areaKm2: number;
  centroid: [number, number];
  province: string;
  method: string;
}

/** Whole-island restored pieces (kind 'island'), largest first. */
export function restoredIslandReport(restored: FeatureCollection, top = 40): RestoredIslandRow[] {
  return [...restored.features]
    .filter((feature) => featureString(feature, 'kind') === 'island')
    .sort((a, b) => featureAreaKm2(b) - featureAreaKm2(a))
    .slice(0, top)
    .map((feature, index) => {
      const center = centroid(feature).geometry.coordinates;
      return {
        rank: index + 1,
        areaKm2: round(featureAreaKm2(feature), 3),
        centroid: [round(center[0], 4), round(center[1], 4)] as [number, number],
        province: featureString(feature, 'province'),
        method: featureString(feature, 'method'),
      };
    });
}

export function formatIslandReport(rows: RestoredIslandRow[]): string {
  const lines = [
    `恢复整岛碎片 ${rows.length} 个（面积降序）：`,
    '',
    '| # | 面积 km² | 质心 (lon, lat) | 省份 | 方法 |',
    '| --- | --- | --- | --- | --- |',
  ];
  for (const row of rows) {
    lines.push(
      `| ${row.rank} | ${row.areaKm2.toFixed(3)} | ${row.centroid[0]}, ${row.centroid[1]} | ` +
        `${row.province} | ${row.method} |`,
    );
  }
  return lines.join('\n');
}

export function formatGapReport(
  rows: GapReportRow[],
  totals: { count: number; areaKm2: number },
): string {
  const lines = [
    `丢弃缝隙碎片 ${totals.count} 个，合计 ${totals.areaKm2.toFixed(1)} km²；前 ${rows.length} 个：`,
    '',
    '| # | 面积 km² | 质心 (lon, lat) | 接触省份 | 最近省份（km） | 最近邻国（km） | 距海岸线 km | 内陆嫌疑 | 原因 |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
  ];

  for (const row of rows) {
    lines.push(
      `| ${row.rank} | ${row.areaKm2.toFixed(1)} | ${row.centroid[0]}, ${row.centroid[1]} | ` +
        `${row.touchingProvinces.length > 0 ? row.touchingProvinces.join('、') : '—'} | ` +
        `${provinceCell(row)} | ${neighbourCell(row)} | ` +
        `${row.coastDistanceKm === null ? '—' : row.coastDistanceKm.toFixed(1)} | ` +
        `${row.inlandSuspect ? '是' : '否'} | ${row.reason} |`,
    );
  }

  return lines.join('\n');
}

function readCollection(path: string): FeatureCollection {
  return JSON.parse(readFileSync(path, 'utf8')) as FeatureCollection;
}

function main(): void {
  const files = [
    GAPS_DROPPED_FILE_NAME,
    'gaps-restored.geojson',
    'province.geojson',
    'neighbor.geojson',
    'coast.geojson',
  ];
  const collections: FeatureCollection[] = [];

  for (const file of files) {
    const path = join(ROOT_DIR, BASEMAP_BUILD_DIR, file);
    if (!existsSync(path)) {
      console.error(
        `缺少 data-build/basemap/${file}；请先运行 npm run data:fetch && npm run data:build`,
      );
      process.exitCode = 1;
      return;
    }
    collections.push(readCollection(path));
  }

  const [dropped, restored, provinces, neighbours, coast] = collections;
  const totals = dropped.features.reduce(
    (sum, feature) => ({
      count: sum.count + 1,
      areaKm2:
        sum.areaKm2 +
        (typeof feature.properties?.area_km2 === 'number'
          ? feature.properties.area_km2
          : feature.geometry
            ? area(feature) / 1e6
            : 0),
    }),
    { count: 0, areaKm2: 0 },
  );

  console.log(formatGapReport(droppedGapReport(dropped, provinces, neighbours, coast), totals));
  console.log('');
  console.log(formatIslandReport(restoredIslandReport(restored)));
}

if (isMain(import.meta.url)) main();
