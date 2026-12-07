import type { GeoJSONSource, Map as MaplibreMap } from 'maplibre-gl';
import type { Campaign } from './load';

export const CAMPAIGN_SOURCE = 'chm-campaign-steps';
export const CAMPAIGN_LAYER = 'chm-campaign-steps-line';

/** Draw only steps that carry solid geom (usually none in MVP). */
export function syncCampaignGeometry(map: MaplibreMap, campaign: Campaign | null): void {
  const features: GeoJSON.Feature[] = [];
  if (campaign) {
    for (const [i, step] of campaign.steps.entries()) {
      if (!step.geom) continue;
      features.push({
        type: 'Feature',
        properties: { id: campaign.id, step: i, action: step.action },
        geometry: step.geom,
      });
    }
  }
  const data: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features };
  const existing = map.getSource(CAMPAIGN_SOURCE) as GeoJSONSource | undefined;
  if (!existing) {
    map.addSource(CAMPAIGN_SOURCE, { type: 'geojson', data });
  } else {
    existing.setData(data);
  }
  if (!map.getLayer(CAMPAIGN_LAYER)) {
    map.addLayer({
      id: CAMPAIGN_LAYER,
      type: 'line',
      source: CAMPAIGN_SOURCE,
      paint: {
        'line-color': '#c0392b',
        'line-width': 3,
        'line-opacity': 0.9,
      },
    });
  }
}
