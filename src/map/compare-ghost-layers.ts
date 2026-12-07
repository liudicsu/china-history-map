/**
 * Compare·幽灵边界 — overlay A-year admin/territory outlines as crimson dashes
 * on the existing B-year map. Reuses sources already on the style; invents no geometry.
 */
import type { Map as MapLibreMap } from 'maplibre-gl';
import { ADMIN_UNITS_SOURCE_ID, adminYearFilter } from './admin-units';
import { TERRITORY_SOURCE_ID, yearFilter } from './territory';

export const COMPARE_GHOST_LAYER_IDS = [
  'compare-ghost-territory-line',
  'compare-ghost-admin-r1-line',
  'compare-ghost-admin-r2-line',
  'compare-ghost-admin-county-line',
] as const;

const CRIMSON = '#9f1239';

/** Ensure ghost line layers exist (no-op if underlying sources absent). */
export function ensureCompareGhostLayers(map: MapLibreMap): void {
  if (map.getSource(TERRITORY_SOURCE_ID) && !map.getLayer('compare-ghost-territory-line')) {
    map.addLayer({
      id: 'compare-ghost-territory-line',
      type: 'line',
      source: TERRITORY_SOURCE_ID,
      'source-layer': 'piece',
      layout: { 'line-join': 'round', visibility: 'none' },
      paint: {
        'line-color': CRIMSON,
        'line-width': 2.2,
        'line-opacity': 0.95,
        'line-dasharray': [2, 2],
      },
    });
  }
  if (!map.getSource(ADMIN_UNITS_SOURCE_ID)) return;
  const adminGhost: Array<{ id: string; sourceLayer: string; width: number }> = [
    { id: 'compare-ghost-admin-r1-line', sourceLayer: 'r1', width: 2.4 },
    { id: 'compare-ghost-admin-r2-line', sourceLayer: 'r2', width: 2 },
    { id: 'compare-ghost-admin-county-line', sourceLayer: 'county', width: 1.6 },
  ];
  for (const spec of adminGhost) {
    if (map.getLayer(spec.id)) continue;
    map.addLayer({
      id: spec.id,
      type: 'line',
      source: ADMIN_UNITS_SOURCE_ID,
      'source-layer': spec.sourceLayer,
      layout: { 'line-join': 'round', visibility: 'none' },
      paint: {
        'line-color': CRIMSON,
        'line-width': spec.width,
        'line-opacity': 0.9,
        'line-dasharray': [2, 2],
      },
    });
  }
}

/** Show A-year outlines; pass null to hide. */
export function setCompareGhostYear(map: MapLibreMap, yearA: number | null): void {
  ensureCompareGhostLayers(map);
  const show = yearA !== null;
  for (const id of COMPARE_GHOST_LAYER_IDS) {
    if (!map.getLayer(id)) continue;
    map.setLayoutProperty(id, 'visibility', show ? 'visible' : 'none');
    if (show && yearA !== null) {
      if (id === 'compare-ghost-territory-line') {
        map.setFilter(id, yearFilter(yearA));
      } else {
        map.setFilter(id, adminYearFilter(yearA));
      }
    }
  }
}
