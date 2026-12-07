import type { GeoJSONSource, Map as MaplibreMap } from 'maplibre-gl';

export const WALL_SOURCE = 'chm-walls-jin';
export const WALL_LAYER = 'chm-walls-jin-line';
export const WALL_HIT_LAYER = 'chm-walls-jin-hit';

const DATASET_META = { 'chm:datasets': ['osm'] };

export function ensureWallLayers(map: MaplibreMap, data: GeoJSON.FeatureCollection): void {
  const existing = map.getSource(WALL_SOURCE) as GeoJSONSource | undefined;
  if (!existing) {
    map.addSource(WALL_SOURCE, { type: 'geojson', data });
  } else {
    existing.setData(data);
  }
  if (!map.getLayer(WALL_LAYER)) {
    map.addLayer({
      id: WALL_LAYER,
      type: 'line',
      source: WALL_SOURCE,
      paint: {
        'line-color': '#8B4513',
        'line-width': 3,
        'line-opacity': 0.85,
      },
      metadata: DATASET_META,
    });
  }
  if (!map.getLayer(WALL_HIT_LAYER)) {
    map.addLayer({
      id: WALL_HIT_LAYER,
      type: 'line',
      source: WALL_SOURCE,
      paint: {
        'line-color': '#8B4513',
        'line-width': 12,
        'line-opacity': 0,
      },
      metadata: DATASET_META,
    });
  }
}
