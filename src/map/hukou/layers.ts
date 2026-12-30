/**
 * MapLibre layers for M5 5.3 Hukou choropleth & proportional circles.
 * - Uses existing 'admin-units' vector source (r1 / r2) when available; never fabricates geometry.
 * - Proportional circles on 'chm-hukou-kou' GeoJSON source with radius ∝ sqrt(kou).
 */
import type { ExpressionSpecification, GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import { ADMIN_UNITS_SOURCE_ID, adminYearFilter } from '../admin-units';
import {
  buildKouCircleGeoJson,
  choroplethColorForRecord,
  type HukouLayerMode,
  type HukouSnapshotData,
  type HukouUnitRecord,
} from './model';

export const HUKOU_R1_FILL_LAYER = 'hukou-r1-choropleth';
export const HUKOU_R2_FILL_LAYER = 'hukou-r2-choropleth';
export const HUKOU_KOU_SOURCE = 'chm-hukou-kou';
export const HUKOU_KOU_CIRCLE_LAYER = 'hukou-kou-circles';

function buildMatchColorExpression(
  records: readonly HukouUnitRecord[],
  mode: HukouLayerMode,
  maxHu: number,
): ExpressionSpecification | string {
  const pairs: string[] = [];
  const seen = new Set<string>();
  for (const r of records) {
    if (r.unitIds.length === 0) continue;
    const color = choroplethColorForRecord(r, mode, maxHu);
    for (const id of r.unitIds) {
      if (seen.has(id)) continue;
      seen.add(id);
      pairs.push(id, color);
    }
  }
  if (pairs.length === 0) return 'rgba(0, 0, 0, 0)';
  return [
    'match',
    ['get', 'unitId'],
    ...pairs,
    'rgba(0, 0, 0, 0)',
  ] as unknown as ExpressionSpecification;
}

function emptyFc(): GeoJSON.FeatureCollection {
  return { type: 'FeatureCollection', features: [] };
}

export function syncHukouLayers(
  map: MapLibreMap,
  visible: boolean,
  snapshot: HukouSnapshotData | null,
  mode: HukouLayerMode,
): void {
  const hasAdminSource = Boolean(map.getSource(ADMIN_UNITS_SOURCE_ID));

  // Ensure choropleth layers on admin-units (r1 + r2)
  if (hasAdminSource) {
    if (!map.getLayer(HUKOU_R1_FILL_LAYER)) {
      map.addLayer({
        id: HUKOU_R1_FILL_LAYER,
        type: 'fill',
        source: ADMIN_UNITS_SOURCE_ID,
        'source-layer': 'r1',
        layout: { visibility: 'none' },
        paint: {
          'fill-color': 'rgba(0, 0, 0, 0)',
          'fill-opacity': 0.55,
        },
      });
    }
    if (!map.getLayer(HUKOU_R2_FILL_LAYER)) {
      map.addLayer({
        id: HUKOU_R2_FILL_LAYER,
        type: 'fill',
        source: ADMIN_UNITS_SOURCE_ID,
        'source-layer': 'r2',
        layout: { visibility: 'none' },
        paint: {
          'fill-color': 'rgba(0, 0, 0, 0)',
          'fill-opacity': 0.65,
        },
      });
    }
  }

  // Ensure proportional circle source & layer
  const circleData = visible && snapshot ? buildKouCircleGeoJson(snapshot) : emptyFc();
  const existingSource = map.getSource(HUKOU_KOU_SOURCE) as GeoJSONSource | undefined;
  if (!existingSource) {
    map.addSource(HUKOU_KOU_SOURCE, { type: 'geojson', data: circleData });
  } else {
    existingSource.setData(circleData);
  }
  if (!map.getLayer(HUKOU_KOU_CIRCLE_LAYER)) {
    map.addLayer({
      id: HUKOU_KOU_CIRCLE_LAYER,
      type: 'circle',
      source: HUKOU_KOU_SOURCE,
      layout: { visibility: 'none' },
      paint: {
        'circle-radius': ['get', 'radius'],
        'circle-color': [
          'case',
          ['boolean', ['get', 'lowKouPerHuFlag'], false],
          'rgba(184, 67, 47, 0.35)',
          'rgba(45, 110, 126, 0.32)',
        ],
        'circle-stroke-color': [
          'case',
          ['boolean', ['get', 'lowKouPerHuFlag'], false],
          '#B8432F',
          '#2D6E7E',
        ],
        'circle-stroke-width': 1.5,
      },
    });
  }

  if (!visible || !snapshot) {
    if (map.getLayer(HUKOU_R1_FILL_LAYER)) {
      map.setLayoutProperty(HUKOU_R1_FILL_LAYER, 'visibility', 'none');
    }
    if (map.getLayer(HUKOU_R2_FILL_LAYER)) {
      map.setLayoutProperty(HUKOU_R2_FILL_LAYER, 'visibility', 'none');
    }
    if (map.getLayer(HUKOU_KOU_CIRCLE_LAYER)) {
      map.setLayoutProperty(HUKOU_KOU_CIRCLE_LAYER, 'visibility', 'none');
    }
    return;
  }

  const filter = adminYearFilter(snapshot.snapshotYear);
  if (map.getLayer(HUKOU_R1_FILL_LAYER)) {
    map.setFilter(HUKOU_R1_FILL_LAYER, filter);
    map.setPaintProperty(
      HUKOU_R1_FILL_LAYER,
      'fill-color',
      buildMatchColorExpression(snapshot.circuits, mode, snapshot.maxCircuitHu),
    );
    map.setLayoutProperty(HUKOU_R1_FILL_LAYER, 'visibility', 'visible');
  }
  if (map.getLayer(HUKOU_R2_FILL_LAYER)) {
    map.setFilter(HUKOU_R2_FILL_LAYER, filter);
    map.setPaintProperty(
      HUKOU_R2_FILL_LAYER,
      'fill-color',
      buildMatchColorExpression(snapshot.prefectures, mode, snapshot.maxPrefectureHu),
    );
    map.setLayoutProperty(HUKOU_R2_FILL_LAYER, 'visibility', 'visible');
  }
  if (map.getLayer(HUKOU_KOU_CIRCLE_LAYER)) {
    map.setLayoutProperty(
      HUKOU_KOU_CIRCLE_LAYER,
      'visibility',
      circleData.features.length > 0 ? 'visible' : 'none',
    );
  }
}
