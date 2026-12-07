/**
 * M2 2.7 — sourced dissolve-face spatial index for point → unit.
 * Ray-casting PIP only; never snaps to nearest seat.
 */

import type { DissolveFace } from './lookup-types';

export type GeoJsonGeometry = {
  type: string;
  coordinates: unknown;
};

export type GeoJsonFeature = {
  type?: string;
  properties?: Record<string, unknown> | null;
  geometry?: GeoJsonGeometry | null;
};

function isFiniteNumber(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n);
}

function ringBbox(ring: [number, number][]): [number, number, number, number] | null {
  if (ring.length < 3) return null;
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;
  for (const [lng, lat] of ring) {
    if (!isFiniteNumber(lng) || !isFiniteNumber(lat)) return null;
    if (lng < minLng) minLng = lng;
    if (lat < minLat) minLat = lat;
    if (lng > maxLng) maxLng = lng;
    if (lat > maxLat) maxLat = lat;
  }
  return [minLng, minLat, maxLng, maxLat];
}

function mergeBbox(
  a: [number, number, number, number],
  b: [number, number, number, number],
): [number, number, number, number] {
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
}

function asRing(raw: unknown): [number, number][] | null {
  if (!Array.isArray(raw) || raw.length < 3) return null;
  const out: [number, number][] = [];
  for (const pt of raw) {
    if (!Array.isArray(pt) || pt.length < 2) return null;
    const lng = pt[0];
    const lat = pt[1];
    if (!isFiniteNumber(lng) || !isFiniteNumber(lat)) return null;
    out.push([lng, lat]);
  }
  return out;
}

/** Point in ring (ray cast); boundary counts as inside. */
export function pointInRing(lng: number, lat: number, ring: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i]![0];
    const yi = ring[i]![1];
    const xj = ring[j]![0];
    const yj = ring[j]![1];
    const denom = yj - yi;
    const onHoriz = yi === lat && yj === lat && lng >= Math.min(xi, xj) && lng <= Math.max(xi, xj);
    if (onHoriz) return true;
    const intersect =
      yi !== yj &&
      yi > lat !== yj > lat &&
      lng <= ((xj - xi) * (lat - yi)) / (denom === 0 ? Number.EPSILON : denom) + xi;
    if (intersect) {
      // Vertex touch: only count when crossing upward edge start to avoid double-count
      if (lng === xi && lat === yi) return true;
      inside = !inside;
    }
  }
  return inside;
}

export function pointInRings(lng: number, lat: number, rings: [number, number][][]): boolean {
  if (rings.length === 0) return false;
  const outer = rings[0]!;
  if (!pointInRing(lng, lat, outer)) return false;
  for (let i = 1; i < rings.length; i += 1) {
    if (pointInRing(lng, lat, rings[i]!)) return false;
  }
  return true;
}

function polygonParts(geometry: GeoJsonGeometry): [number, number][][][] {
  if (geometry.type === 'Polygon') {
    const ringsRaw = geometry.coordinates;
    if (!Array.isArray(ringsRaw)) return [];
    const rings: [number, number][][] = [];
    for (const r of ringsRaw) {
      const ring = asRing(r);
      if (!ring) return [];
      rings.push(ring);
    }
    return rings.length > 0 ? [rings] : [];
  }
  if (geometry.type === 'MultiPolygon') {
    const polys = geometry.coordinates;
    if (!Array.isArray(polys)) return [];
    const parts: [number, number][][][] = [];
    for (const poly of polys) {
      if (!Array.isArray(poly)) continue;
      const rings: [number, number][][] = [];
      let ok = true;
      for (const r of poly) {
        const ring = asRing(r);
        if (!ring) {
          ok = false;
          break;
        }
        rings.push(ring);
      }
      if (ok && rings.length > 0) parts.push(rings);
    }
    return parts;
  }
  return [];
}

/**
 * Convert sourced dissolve GeoJSON features into face records.
 * Skips features missing unitId / year window / polygon geometry.
 */
export function dissolveFacesFromGeoJsonFeatures(
  features: readonly GeoJsonFeature[],
): DissolveFace[] {
  const out: DissolveFace[] = [];
  for (const f of features) {
    const props = f.properties;
    const geometry = f.geometry;
    if (!props || !geometry) continue;
    const unitId = props.unitId;
    if (typeof unitId !== 'string' || !unitId) continue;
    const vf = props.vf;
    const vt = props.vt;
    if (!isFiniteNumber(vf) || !isFiniteNumber(vt)) continue;
    const level =
      (typeof props.level === 'string' && props.level) ||
      (typeof props.sourceLayer === 'string' && props.sourceLayer) ||
      'county';
    const placeId = typeof props.placeId === 'string' ? props.placeId : null;
    const regimeId = typeof props.regimeId === 'string' ? props.regimeId : null;
    const fid = props.fid ?? props.id;
    for (const rings of polygonParts(geometry)) {
      const outer = rings[0];
      if (!outer) continue;
      let bbox = ringBbox(outer);
      if (!bbox) continue;
      for (let i = 1; i < rings.length; i += 1) {
        const hb = ringBbox(rings[i]!);
        if (hb) bbox = mergeBbox(bbox, hb);
      }
      out.push({
        unitId,
        level,
        vf,
        vt,
        placeId,
        regimeId,
        fid: fid as number | string | undefined,
        bbox,
        rings,
      });
    }
  }
  return out;
}

export function bboxContains(
  bbox: [number, number, number, number],
  lng: number,
  lat: number,
): boolean {
  return lng >= bbox[0] && lng <= bbox[2] && lat >= bbox[1] && lat <= bbox[3];
}

/** Half-open [vf, vt): vf <= t < vt */
export function faceActiveAt(face: DissolveFace, t: number): boolean {
  return face.vf <= t && t < face.vt;
}

/**
 * First matching face at level for point+year (stable order = input order).
 * Returns null when no sourced dissolve face covers the point — do not snap to seat.
 */
export function findFaceAtPoint(
  faces: readonly DissolveFace[],
  lng: number,
  lat: number,
  t: number,
  level: 'county' | 'r2' | 'r1',
): DissolveFace | null {
  for (const face of faces) {
    if (face.level !== level) continue;
    if (!faceActiveAt(face, t)) continue;
    if (!bboxContains(face.bbox, lng, lat)) continue;
    if (pointInRings(lng, lat, face.rings)) return face;
  }
  return null;
}
