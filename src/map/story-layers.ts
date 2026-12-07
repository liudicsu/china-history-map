/**
 * Story-mode water/works GeoJSON layers + feature-state highlight (TR-167 / TASKS 3.4).
 * Geometries come from public/data/core/story-geoms.json (built from data-src only).
 */
import type { Map as MaplibreMap } from 'maplibre-gl';

export const STORY_GEOMS_SOURCE = 'story-geoms';
export const STORY_LINE_LAYER = 'story-geoms-line';
export const STORY_FILL_LAYER = 'story-geoms-fill';
export const STORY_POINT_LAYER = 'story-geoms-point';
export const STORY_GEOMS_PATH = 'data/core/story-geoms.json';

export type StoryGeomFeature = {
  type: 'Feature';
  properties: {
    id: string;
    type?: string;
    vf?: number;
    vt?: number;
    validFrom?: number;
    validTo?: number;
    status?: Array<{ from: number; to: number; state: string }>;
    [key: string]: unknown;
  };
  geometry: { type: string; coordinates: unknown };
};

/** Half-open [from, to) active test for water (vf/vt) and works (validFrom/validTo). */
export function isStoryGeomActiveAt(props: StoryGeomFeature['properties'], year: number): boolean {
  if (props.type === 'water') {
    if (typeof props.vf === 'number' && typeof props.vt === 'number') {
      return props.vf <= year && year < props.vt;
    }
    return false;
  }
  if (props.type === 'work') {
    if (typeof props.validFrom === 'number' && typeof props.validTo === 'number') {
      return props.validFrom <= year && year < props.validTo;
    }
    if (Array.isArray(props.status) && props.status.length > 0) {
      return props.status.some((row) => row.from <= year && year < row.to);
    }
  }
  return false;
}

export function filterStoryGeomsByYear(
  features: StoryGeomFeature[],
  year: number,
): StoryGeomFeature[] {
  return features.filter((f) => isStoryGeomActiveAt(f.properties, year));
}

export type StoryHighlightSpec = { show: string[]; dim: string[] };

/**
 * Apply storyHighlight / storyDim feature-state by entity id (promoteId: 'id').
 * Clears previous ids first when `previous` is provided.
 */
export function applyStoryFeatureStates(
  map: MaplibreMap,
  next: StoryHighlightSpec | null,
  previous: StoryHighlightSpec | null,
): void {
  const clearIds = new Set<string>();
  for (const id of previous?.show ?? []) clearIds.add(id);
  for (const id of previous?.dim ?? []) clearIds.add(id);
  for (const id of clearIds) {
    try {
      map.setFeatureState(
        { source: STORY_GEOMS_SOURCE, id },
        { storyHighlight: false, storyDim: false },
      );
    } catch {
      /* feature may be filtered out for this year */
    }
  }
  if (!next) return;
  for (const id of next.dim) {
    try {
      map.setFeatureState(
        { source: STORY_GEOMS_SOURCE, id },
        { storyHighlight: false, storyDim: true },
      );
    } catch {
      /* ignore */
    }
  }
  for (const id of next.show) {
    try {
      map.setFeatureState(
        { source: STORY_GEOMS_SOURCE, id },
        { storyHighlight: true, storyDim: false },
      );
    } catch {
      /* ignore */
    }
  }
}

export function ensureStoryGeomLayers(map: MaplibreMap): void {
  if (!map.getSource(STORY_GEOMS_SOURCE)) {
    map.addSource(STORY_GEOMS_SOURCE, {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
      promoteId: 'id',
    });
  }
  if (!map.getLayer(STORY_FILL_LAYER)) {
    map.addLayer({
      id: STORY_FILL_LAYER,
      type: 'fill',
      source: STORY_GEOMS_SOURCE,
      filter: [
        'any',
        ['==', ['geometry-type'], 'Polygon'],
        ['==', ['geometry-type'], 'MultiPolygon'],
      ],
      paint: {
        'fill-color': '#3b82f6',
        'fill-opacity': [
          'case',
          ['boolean', ['feature-state', 'storyHighlight'], false],
          0.45,
          ['boolean', ['feature-state', 'storyDim'], false],
          0.08,
          0.22,
        ],
      },
    });
  }
  if (!map.getLayer(STORY_LINE_LAYER)) {
    map.addLayer({
      id: STORY_LINE_LAYER,
      type: 'line',
      source: STORY_GEOMS_SOURCE,
      filter: [
        'any',
        ['==', ['geometry-type'], 'LineString'],
        ['==', ['geometry-type'], 'MultiLineString'],
      ],
      paint: {
        'line-color': [
          'case',
          ['boolean', ['feature-state', 'storyHighlight'], false],
          '#f59e0b',
          ['==', ['get', 'type'], 'work'],
          '#0ea5e9',
          '#2563eb',
        ],
        'line-width': [
          'case',
          ['boolean', ['feature-state', 'storyHighlight'], false],
          4.5,
          ['boolean', ['feature-state', 'storyDim'], false],
          1.2,
          2.4,
        ],
        'line-opacity': [
          'case',
          ['boolean', ['feature-state', 'storyHighlight'], false],
          1,
          ['boolean', ['feature-state', 'storyDim'], false],
          0.25,
          0.85,
        ],
      },
    });
  }
  if (!map.getLayer(STORY_POINT_LAYER)) {
    map.addLayer({
      id: STORY_POINT_LAYER,
      type: 'circle',
      source: STORY_GEOMS_SOURCE,
      filter: ['any', ['==', ['geometry-type'], 'Point'], ['==', ['geometry-type'], 'MultiPoint']],
      paint: {
        'circle-radius': ['case', ['boolean', ['feature-state', 'storyHighlight'], false], 7, 4],
        'circle-color': '#f59e0b',
        'circle-opacity': ['case', ['boolean', ['feature-state', 'storyDim'], false], 0.25, 0.9],
      },
    });
  }
}

export function setStoryGeomData(map: MaplibreMap, features: StoryGeomFeature[]): void {
  ensureStoryGeomLayers(map);
  const source = map.getSource(STORY_GEOMS_SOURCE) as
    { setData: (data: GeoJSON.FeatureCollection) => void } | undefined;
  source?.setData({
    type: 'FeatureCollection',
    features: features as GeoJSON.Feature[],
  });
}

export async function loadStoryGeoms(
  baseHref: string,
  fetchImpl: typeof fetch = fetch,
): Promise<StoryGeomFeature[]> {
  const response = await fetchImpl(new URL(STORY_GEOMS_PATH, baseHref));
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const raw: unknown = await response.json();
  if (
    typeof raw !== 'object' ||
    raw === null ||
    !Array.isArray((raw as { features?: unknown }).features)
  ) {
    throw new Error('story-geoms 格式无效');
  }
  return (raw as { features: StoryGeomFeature[] }).features;
}
