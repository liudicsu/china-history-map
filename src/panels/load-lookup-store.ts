/**
 * M2 2.8 — build a LookupStore from unit-index + optional sourced dissolve faces.
 * Faces are never committed; load from explicit URLs or caller-supplied GeoJSON.
 */
import { clearUnitIndexCache, loadUnitIndex, type UnitIndex } from '@/map/unit-index';
import { createLookupStore } from '@/workers/lookup-query';
import { dissolveFacesFromGeoJsonFeatures, type GeoJsonFeature } from '@/workers/lookup-spatial';
import type { DissolveFace, LookupStore } from '@/workers/lookup-types';
import { loadFacesFromUnitsPmtilesUrl, unitsPmtilesUrl } from './load-units-pmtiles';

/** Optional public paths (gitignored / local-only). Never required for entity panel. */
export const OPTIONAL_FACE_PATHS = [
  'data/admin/blocks/units-county.geojson',
  'data/admin/blocks/units-r2.geojson',
  'data/admin/blocks/units-r1.geojson',
] as const;

export async function fetchGeoJsonFeatures(url: string): Promise<GeoJsonFeature[]> {
  try {
    const res = await fetch(url);
    if (!res.ok) return [];
    const raw: unknown = await res.json();
    if (!raw || typeof raw !== 'object') return [];
    const features = (raw as { features?: unknown }).features;
    return Array.isArray(features) ? (features as GeoJsonFeature[]) : [];
  } catch {
    return [];
  }
}

export async function loadOptionalDissolveFaces(baseHref: string): Promise<DissolveFace[]> {
  const out: DissolveFace[] = [];
  for (const rel of OPTIONAL_FACE_PATHS) {
    const url = new URL(rel, baseHref).href;
    const features = await fetchGeoJsonFeatures(url);
    out.push(...dissolveFacesFromGeoJsonFeatures(features));
  }
  return out;
}

export function lookupStoreFromIndex(
  index: UnitIndex,
  faces: readonly DissolveFace[] = [],
): LookupStore {
  return createLookupStore(index, faces);
}

const lookupStoreCache = new Map<string, Promise<LookupStore | null>>();

export function clearLookupStoreCache(baseHref?: string): void {
  if (!baseHref) {
    lookupStoreCache.clear();
  } else {
    lookupStoreCache.delete(baseHref);
  }
  clearUnitIndexCache(baseHref);
}

export async function loadLookupStore(baseHref: string): Promise<LookupStore | null> {
  const existing = lookupStoreCache.get(baseHref);
  if (existing) return existing;

  const promise = (async (): Promise<LookupStore | null> => {
    const index = await loadUnitIndex(baseHref);
    if (!index) return null;
    // Product path: published units.pmtiles. Optional geojson is a local fallback only.
    let faces = await loadFacesFromUnitsPmtilesUrl(unitsPmtilesUrl(baseHref));
    if (faces.length === 0) {
      faces = await loadOptionalDissolveFaces(baseHref);
    }
    return lookupStoreFromIndex(index, faces);
  })().then(
    (result) => {
      if (!result) lookupStoreCache.delete(baseHref);
      return result;
    },
    (err) => {
      lookupStoreCache.delete(baseHref);
      throw err;
    },
  );

  lookupStoreCache.set(baseHref, promise);
  return promise;
}

/** Node/tests: build faces from already-parsed FeatureCollections. */
export function facesFromFeatureCollections(
  collections: ReadonlyArray<{ features?: GeoJsonFeature[] }>,
): DissolveFace[] {
  const out: DissolveFace[] = [];
  for (const c of collections) {
    if (!c.features) continue;
    out.push(...dissolveFacesFromGeoJsonFeatures(c.features));
  }
  return out;
}

export function faceExistsForUnit(
  faces: readonly DissolveFace[],
  unitId: string,
  t: number,
): boolean {
  return faces.some((f) => f.unitId === unitId && f.vf <= t && t < f.vt);
}
