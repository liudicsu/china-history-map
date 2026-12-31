/**
 * M2 2.9 — MapLibre grey dashed 今界 outline for the selected modern place.
 */
import type { Map as MapLibreMap } from 'maplibre-gl';
import {
  EMPTY_OUTLINE,
  MODERN_OUTLINE_LAYER_ID,
  MODERN_OUTLINE_SOURCE_ID,
  loadAdm2Boundaries,
  outlineForModernPlace,
  type OutlineFeatureCollection,
} from '@/lib/search/modern-outline';
import { hydratePlaceAdm2Map, loadPlaceAdm2Map } from '@/lib/search/place-crosswalk';

const OUTLINE_COLOR = '#6a6a6a';

export function ensureModernOutlineLayer(
  map: Pick<MapLibreMap, 'getSource' | 'addSource' | 'getLayer' | 'addLayer'>,
): void {
  if (!map.getSource(MODERN_OUTLINE_SOURCE_ID)) {
    map.addSource(MODERN_OUTLINE_SOURCE_ID, {
      type: 'geojson',
      data: EMPTY_OUTLINE as GeoJSON.GeoJSON,
    });
  }
  if (!map.getLayer(MODERN_OUTLINE_LAYER_ID)) {
    map.addLayer({
      id: MODERN_OUTLINE_LAYER_ID,
      type: 'line',
      source: MODERN_OUTLINE_SOURCE_ID,
      paint: {
        'line-color': OUTLINE_COLOR,
        'line-width': 1.5,
        'line-dasharray': [2, 2],
        'line-opacity': 0.9,
      },
    });
  }
}

type GeoJsonSourceLike = { setData: (data: GeoJSON.GeoJSON) => void };

export function setModernOutlineData(
  map: Pick<MapLibreMap, 'getSource'>,
  data: OutlineFeatureCollection,
): void {
  const src = map.getSource(MODERN_OUTLINE_SOURCE_ID) as GeoJsonSourceLike | undefined;
  src?.setData(data as GeoJSON.GeoJSON);
}

export function clearModernOutline(
  map: Pick<MapLibreMap, 'getSource' | 'addSource' | 'getLayer' | 'addLayer'>,
): void {
  ensureModernOutlineLayer(map);
  setModernOutlineData(map, EMPTY_OUTLINE);
}

/**
 * Load ADM2 once (cached), then show/hide outline for placeId.
 * Missing boundaries file or empty shapeId → clear outline (honest).
 */
let boundariesCache: Promise<OutlineFeatureCollection | null> | null = null;

export function getAdm2BoundariesCached(
  baseHref: string,
): Promise<OutlineFeatureCollection | null> {
  if (!boundariesCache) {
    boundariesCache = loadAdm2Boundaries(baseHref).then(
      (result) => {
        if (!result) boundariesCache = null;
        return result;
      },
      (err) => {
        boundariesCache = null;
        throw err;
      },
    );
  }
  return boundariesCache;
}

export function getPlaceAdm2MapCached(baseHref: string): Promise<Map<string, string>> {
  return loadPlaceAdm2Map(baseHref);
}

/** Test helper: reset cache between cases. */
export function resetAdm2BoundariesCache(): void {
  boundariesCache = null;
  hydratePlaceAdm2Map(null);
}

export async function applyModernPlaceOutline(
  map: Pick<MapLibreMap, 'getSource' | 'addSource' | 'getLayer' | 'addLayer'>,
  baseHref: string,
  placeId: string | null,
): Promise<OutlineFeatureCollection> {
  ensureModernOutlineLayer(map);
  if (!placeId) {
    setModernOutlineData(map, EMPTY_OUTLINE);
    return EMPTY_OUTLINE;
  }
  const [collection, adm2Map] = await Promise.all([
    getAdm2BoundariesCached(baseHref),
    getPlaceAdm2MapCached(baseHref),
  ]);
  const data = outlineForModernPlace(placeId, collection, adm2Map);
  setModernOutlineData(map, data);
  return data;
}
