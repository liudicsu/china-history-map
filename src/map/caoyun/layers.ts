/**
 * MapLibre layers for M5 5.3 Bian River (汴河) caoyun flow map.
 */
import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import { BIAN_HE_SOURCED_HUBS, buildParticleFeatures, type CaoyunYearResolution } from './model';

export const CAOYUN_LINE_SOURCE = 'chm-caoyun-bian-source';
export const CAOYUN_LINE_LAYER = 'chm-caoyun-bian-line';
export const CAOYUN_HIT_LAYER = 'chm-caoyun-bian-hit';
export const CAOYUN_PARTICLES_SOURCE = 'chm-caoyun-bian-particles-source';
export const CAOYUN_PARTICLES_LAYER = 'chm-caoyun-bian-particles';
export const CAOYUN_HUBS_SOURCE = 'chm-caoyun-bian-hubs-source';
export const CAOYUN_HUBS_LAYER = 'chm-caoyun-bian-hubs';

function emptyFc(): GeoJSON.FeatureCollection {
  return { type: 'FeatureCollection', features: [] };
}

function hubsGeoJson(): GeoJSON.FeatureCollection<GeoJSON.Point> {
  return {
    type: 'FeatureCollection',
    features: BIAN_HE_SOURCED_HUBS.map((h) => ({
      type: 'Feature',
      properties: { id: h.id, name: h.name, role: h.role },
      geometry: { type: 'Point', coordinates: h.coordinates },
    })),
  };
}

export function syncCaoyunLayers(
  map: MapLibreMap,
  visible: boolean,
  lineFeature: GeoJSON.Feature<GeoJSON.LineString> | null,
  resolution: CaoyunYearResolution,
  particlePhase = 0,
): void {
  const lineData: GeoJSON.FeatureCollection =
    visible && lineFeature ? { type: 'FeatureCollection', features: [lineFeature] } : emptyFc();

  const existingLine = map.getSource(CAOYUN_LINE_SOURCE) as GeoJSONSource | undefined;
  if (!existingLine) {
    map.addSource(CAOYUN_LINE_SOURCE, { type: 'geojson', data: lineData });
  } else {
    existingLine.setData(lineData);
  }

  if (!map.getLayer(CAOYUN_LINE_LAYER)) {
    map.addLayer({
      id: CAOYUN_LINE_LAYER,
      type: 'line',
      source: CAOYUN_LINE_SOURCE,
      layout: { visibility: 'none', 'line-cap': 'butt', 'line-join': 'round' },
      paint: {
        'line-color': resolution.color,
        'line-width': resolution.lineWidthPx,
        'line-opacity': 0.88,
        // Schematic seat-to-seat geometry uses dashed line
        'line-dasharray': resolution.thinDashed ? [2, 3] : [3, 1.5],
      },
    });
  }

  if (!map.getLayer(CAOYUN_HIT_LAYER)) {
    map.addLayer({
      id: CAOYUN_HIT_LAYER,
      type: 'line',
      source: CAOYUN_LINE_SOURCE,
      layout: { visibility: 'none' },
      paint: {
        'line-color': resolution.color,
        'line-width': 18,
        'line-opacity': 0,
      },
    });
  }

  // Particles flow from Sizhou -> Kaifeng (reversed from bian-he.geojson Kaifeng -> Sizhou)
  const flowCoords =
    lineFeature && lineFeature.geometry.type === 'LineString'
      ? ([...lineFeature.geometry.coordinates].reverse() as [number, number][])
      : [];
  const particleData =
    visible && resolution.particleCount > 0
      ? buildParticleFeatures(flowCoords, resolution.particleCount, particlePhase)
      : emptyFc();

  const existingParticles = map.getSource(CAOYUN_PARTICLES_SOURCE) as GeoJSONSource | undefined;
  if (!existingParticles) {
    map.addSource(CAOYUN_PARTICLES_SOURCE, { type: 'geojson', data: particleData });
  } else {
    existingParticles.setData(particleData);
  }

  if (!map.getLayer(CAOYUN_PARTICLES_LAYER)) {
    map.addLayer({
      id: CAOYUN_PARTICLES_LAYER,
      type: 'circle',
      source: CAOYUN_PARTICLES_SOURCE,
      layout: { visibility: 'none' },
      paint: {
        'circle-radius': 3.5,
        'circle-color': '#FFF7E0',
        'circle-stroke-color': '#7A4E10',
        'circle-stroke-width': 1.2,
      },
    });
  }

  // Sourced hubs along Bian River + Zhen-Yang-Chu-Si locks
  const hubsData = visible ? hubsGeoJson() : emptyFc();
  const existingHubs = map.getSource(CAOYUN_HUBS_SOURCE) as GeoJSONSource | undefined;
  if (!existingHubs) {
    map.addSource(CAOYUN_HUBS_SOURCE, { type: 'geojson', data: hubsData });
  } else {
    existingHubs.setData(hubsData);
  }

  if (!map.getLayer(CAOYUN_HUBS_LAYER)) {
    map.addLayer({
      id: CAOYUN_HUBS_LAYER,
      type: 'circle',
      source: CAOYUN_HUBS_SOURCE,
      layout: { visibility: 'none' },
      paint: {
        'circle-radius': 4.5,
        'circle-color': '#F4EEDF',
        'circle-stroke-color': '#3A3226',
        'circle-stroke-width': 1.5,
      },
    });
  }

  const vis = visible ? 'visible' : 'none';
  map.setLayoutProperty(CAOYUN_LINE_LAYER, 'visibility', vis);
  map.setLayoutProperty(CAOYUN_HIT_LAYER, 'visibility', vis);
  map.setLayoutProperty(CAOYUN_HUBS_LAYER, 'visibility', vis);
  map.setLayoutProperty(
    CAOYUN_PARTICLES_LAYER,
    'visibility',
    visible && resolution.particleCount > 0 ? 'visible' : 'none',
  );

  if (visible) {
    map.setPaintProperty(CAOYUN_LINE_LAYER, 'line-color', resolution.color);
    map.setPaintProperty(CAOYUN_LINE_LAYER, 'line-width', resolution.lineWidthPx);
    map.setPaintProperty(
      CAOYUN_LINE_LAYER,
      'line-dasharray',
      resolution.thinDashed ? [2, 3] : [3, 1.5],
    );
  }
}

export function updateCaoyunParticlePositions(
  map: MapLibreMap,
  flowCoords: readonly [number, number][],
  particleCount: number,
  phase: number,
): void {
  const src = map.getSource(CAOYUN_PARTICLES_SOURCE) as GeoJSONSource | undefined;
  if (!src) return;
  src.setData(buildParticleFeatures(flowCoords, particleCount, phase));
}
