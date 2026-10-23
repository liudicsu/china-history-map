/**
 * Shared jsts 2.7.1 validity helpers used by both the basemap build
 * (make_valid of the dissolved land and of every final layer polygon) and the
 * basemap validator (isValid gate, SPEC-V §1).
 */
import { area } from '@turf/turf';
import type { MultiPolygon, Polygon, Position } from 'geojson';
import jsts from 'jsts';
import type { JstsGeometry } from 'jsts';

export type ValidPolygonGeometry = Polygon | MultiPolygon;

export interface ValidityProblem {
  message: string;
  coordinate: [number, number];
}

/**
 * First detected topology problem of a (Multi)Polygon, as reported by the
 * jsts 2.7.1 IsValidOp, or null when the geometry is valid. A geometry that
 * jsts itself cannot even build (e.g. an unclosed ring) is reported as the
 * parser problem it is.
 */
export function validityError(geometry: ValidPolygonGeometry): ValidityProblem | null {
  const reader = new jsts.io.GeoJSONReader();
  let jstsGeometry: JstsGeometry;
  try {
    jstsGeometry = reader.read(geometry);
  } catch (error) {
    return {
      message: error instanceof Error ? error.message : `无法读取为 JTS 几何：${String(error)}`,
      coordinate: [0, 0],
    };
  }
  const isValidOp = new jsts.operation.valid.IsValidOp(jstsGeometry);
  if (isValidOp.isValid()) return null;
  const error = isValidOp.getValidationError();
  if (!error) return { message: '无效几何（IsValidOp 未给出具体原因）', coordinate: [0, 0] };
  const coordinate = error.getCoordinate();
  return { message: error.getMessage(), coordinate: [coordinate.x, coordinate.y] };
}

/** All polygon coordinate-sets of a GeoJSON value; empty parts are dropped. */
function polygonPartsOf(value: unknown): Position[][][] {
  const geometry = value as { type?: string; coordinates?: unknown } | null;
  if (!geometry || typeof geometry.type !== 'string') return [];
  if (geometry.type === 'Polygon') {
    const rings = geometry.coordinates as Position[][] | undefined;
    return rings && rings.length > 0 ? [rings] : [];
  }
  if (geometry.type === 'MultiPolygon') {
    const parts = geometry.coordinates as Position[][][] | undefined;
    return (parts ?? []).filter((rings) => rings && rings.length > 0);
  }
  if (geometry.type === 'GeometryCollection') {
    const geometries = (value as { geometries?: unknown }).geometries;
    return (Array.isArray(geometries) ? geometries : []).flatMap((child: unknown) =>
      polygonPartsOf(child),
    );
  }
  return [];
}

/**
 * make_valid via jsts `buffer(0)`: reader.read → buffer(0) → writer.write,
 * normalized to Polygon/MultiPolygon (empty parts dropped). An already valid
 * geometry is returned unchanged (same object). Throws when the turf area
 * changes by more than max(1000 m², 1e-6 × area before) — the turf area of an
 * invalid input is still the signed ring sum, which is what we compare
 * against — or when the result is still invalid.
 */
export function makeValid(geometry: ValidPolygonGeometry, label: string): ValidPolygonGeometry {
  if (validityError(geometry) === null) return geometry;
  const reader = new jsts.io.GeoJSONReader();
  let jstsGeometry: JstsGeometry;
  try {
    jstsGeometry = reader.read(geometry);
  } catch (error) {
    throw new Error(
      `${label}：无法读取为 JTS 几何：${error instanceof Error ? error.message : String(error)}`,
      error instanceof Error ? { cause: error } : undefined,
    );
  }
  const fixed = jstsGeometry.buffer(0);
  const written = new jsts.io.GeoJSONWriter().write(fixed);
  const parts = polygonPartsOf(written);
  if (parts.length === 0) {
    throw new Error(`${label}：make_valid 后结果为空`);
  }
  const result: ValidPolygonGeometry =
    parts.length === 1
      ? { type: 'Polygon', coordinates: parts[0] }
      : { type: 'MultiPolygon', coordinates: parts };
  const areaBefore = area(geometry);
  const drift = Math.abs(area(result) - areaBefore);
  if (drift > Math.max(1000, 1e-6 * areaBefore)) {
    throw new Error(`${label}：make_valid 后面积变化 ${drift.toFixed(3)} m²`);
  }
  const residual = validityError(result);
  if (residual) {
    throw new Error(
      `${label}：make_valid 后仍无效：${residual.message} 于 [${residual.coordinate[0]}, ${residual.coordinate[1]}]`,
    );
  }
  return result;
}

/** True when both positions have identical coordinates. */
function samePoint(a: Position, b: Position): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

/** True when both position lists are element-wise identical. */
function samePositions(a: Position[], b: Position[]): boolean {
  return a.length === b.length && a.every((point, index) => samePoint(point, b[index]));
}

/** True when a and b are within tolerance in degrees on both axes. */
function nearWithinTolerance(a: Position, b: Position, toleranceDeg: number): boolean {
  return Math.abs(a[0] - b[0]) <= toleranceDeg && Math.abs(a[1] - b[1]) <= toleranceDeg;
}

/**
 * Drops vertices whose offset from the previously kept vertex is within
 * `toleranceDeg` degrees on both axes (a near-duplicate pair ~1e-7° apart makes
 * a micro self-intersection that collapses jsts buffer(0)), then re-closes the
 * ring exactly: the last kept vertex within tolerance of the first is replaced
 * by an exact copy of it, otherwise a copy of the first is appended. A ring
 * that would end up with fewer than 4 positions is returned unchanged.
 */
function ringWithoutNearDuplicateVertices(ring: Position[], toleranceDeg: number): Position[] {
  if (ring.length === 0) return ring;
  const first = ring[0];
  const kept: Position[] = [first];
  for (let i = 1; i < ring.length; i += 1) {
    const candidate = ring[i];
    if (nearWithinTolerance(candidate, kept[kept.length - 1], toleranceDeg)) continue;
    kept.push(candidate);
  }
  const last = kept[kept.length - 1];
  if (nearWithinTolerance(last, first, toleranceDeg)) {
    kept[kept.length - 1] = [first[0], first[1]];
  } else {
    kept.push([first[0], first[1]]);
  }
  return kept.length < 4 ? ring : kept;
}

/**
 * Drops near-duplicate vertices (both |dx| and |dy| from the previously kept
 * vertex <= `toleranceDeg`) in every ring of a (Multi)Polygon and re-closes
 * each ring exactly against the first vertex; rings that would collapse below
 * 4 positions are kept with their original positions. Pure function, the input
 * is not mutated; a geometry without any change is returned as the same object.
 */
export function dropNearDuplicateVertices(
  geometry: ValidPolygonGeometry,
  toleranceDeg = 1e-6,
): ValidPolygonGeometry {
  const parts = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  let changed = false;
  const nextParts = parts.map((rings) =>
    rings.map((ring) => {
      const cleaned = ringWithoutNearDuplicateVertices(ring, toleranceDeg);
      if (!samePositions(cleaned, ring)) changed = true;
      return cleaned;
    }),
  );
  if (!changed) return geometry;
  return geometry.type === 'Polygon'
    ? { type: 'Polygon', coordinates: nextParts[0] }
    : { type: 'MultiPolygon', coordinates: nextParts };
}

/** Number of interior rings (holes) of a (Multi)Polygon. */
export function countInteriorHoles(geometry: ValidPolygonGeometry): number {
  const parts = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  return parts.reduce((sum, part) => sum + part.slice(1).length, 0);
}
