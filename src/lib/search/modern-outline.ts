/**
 * M2 2.9 — grey dashed 今界 outline from optional ADM2 GeoJSON + sourced shapeId.
 * Missing archive / empty shapeId → empty FeatureCollection (honest, no crash).
 */
import { shapeIdForPlace } from './place-crosswalk';

export const ADM2_BOUNDARIES_PATH = 'data/admin/adm2-boundaries.geojson';
export const MODERN_OUTLINE_SOURCE_ID = 'modern-admin-outline';
export const MODERN_OUTLINE_LAYER_ID = 'modern-admin-outline-line';

export type OutlineGeometry = {
  type: string;
  coordinates: unknown;
};

export type OutlineFeature = {
  type: 'Feature';
  properties: Record<string, unknown>;
  geometry: OutlineGeometry | null;
};

export type OutlineFeatureCollection = {
  type: 'FeatureCollection';
  features: OutlineFeature[];
};

export const EMPTY_OUTLINE: OutlineFeatureCollection = {
  type: 'FeatureCollection',
  features: [],
};

export function featureForShapeId(
  collection: OutlineFeatureCollection | null | undefined,
  shapeId: string | null | undefined,
): OutlineFeature | null {
  if (!collection || !shapeId) return null;
  for (const f of collection.features) {
    const props = f.properties ?? {};
    const id = props.shapeID ?? props.shapeId;
    if (id === shapeId) return f;
  }
  return null;
}

export function outlineFeatureCollection(
  feature: OutlineFeature | null | undefined,
): OutlineFeatureCollection {
  if (!feature?.geometry) return EMPTY_OUTLINE;
  return { type: 'FeatureCollection', features: [feature] };
}

/** Build outline FC for a modern placeId against an already-loaded ADM2 collection. */
export function outlineForModernPlace(
  placeId: string | null | undefined,
  collection: OutlineFeatureCollection | null | undefined,
  adm2Map?: ReadonlyMap<string, string> | Record<string, string> | null,
): OutlineFeatureCollection {
  const shapeId = shapeIdForPlace(placeId, adm2Map);
  if (!shapeId) return EMPTY_OUTLINE;
  return outlineFeatureCollection(featureForShapeId(collection, shapeId));
}

export async function loadAdm2Boundaries(
  baseHref: string,
  fetchImpl: typeof fetch = fetch,
): Promise<OutlineFeatureCollection | null> {
  try {
    const url = new URL(ADM2_BOUNDARIES_PATH, baseHref).href;
    const res = await fetchImpl(url);
    if (!res.ok) return null;
    const raw: unknown = await res.json();
    if (!raw || typeof raw !== 'object') return null;
    const fc = raw as OutlineFeatureCollection;
    if (fc.type !== 'FeatureCollection' || !Array.isArray(fc.features)) return null;
    return fc;
  } catch {
    return null;
  }
}
