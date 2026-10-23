import type { LayerSpecification, StyleSpecification } from 'maplibre-gl';

/** 宣纸配色（DESIGN §13.1）。 */
export const PALETTE = {
  land: '#F4EEDF',
  sea: '#E3DED0',
  lake: '#D3DFDA',
  river: '#9FB8B4',
  select: '#B8432F',
  hover: '#D9A441',
  // 墨色；DESIGN 未给具体色值，PR 中注明
  ink: '#3A3226',
} as const;

/** 底图包路径，相对应用 base。 */
export const BASEMAP_PMTILES_PATH = 'data/core/basemap.pmtiles';

// DATA §1.3：country 面含 ADM2 dissolve、NE 补齐的缺口（马祖/烈屿/乌丘）及基线岛面。
const DATASETS_COUNTRY = ['geoboundaries-chn-adm2', 'naturalearth', 'prc-baselines'];
// 省界与国界均由中国面（ADM2）生成，缺口按 NE 补齐。
const DATASETS_PROVINCE = ['geoboundaries-chn-adm2', 'naturalearth'];
const DATASETS_BORDER = ['geoboundaries-chn-adm2', 'naturalearth'];
const DATASETS_SAR = ['geoboundaries-chn-adm2'];
const DATASETS_NATURAL_EARTH = ['naturalearth'];
const DATASETS_PRC_BASELINES = ['prc-baselines'];

function layerDatasetsMetadata(datasets: string[]): Record<string, string[]> {
  return { 'chm:datasets': datasets };
}

/** MapLibre style for the standard basemap package (DATA §1.3). */
export function basemapStyle(baseHref: string): StyleSpecification {
  const tilesUrl = `pmtiles://${new URL(BASEMAP_PMTILES_PATH, baseHref).href}`;
  const layers: LayerSpecification[] = [
    {
      id: 'background',
      type: 'background',
      paint: { 'background-color': PALETTE.sea },
    },
    {
      id: 'neighbor-fill',
      type: 'fill',
      source: 'basemap',
      'source-layer': 'neighbor',
      paint: { 'fill-color': PALETTE.land, 'fill-opacity': 0.6 },
      metadata: layerDatasetsMetadata(DATASETS_NATURAL_EARTH),
    },
    {
      id: 'country-fill',
      type: 'fill',
      source: 'basemap',
      'source-layer': 'country',
      paint: { 'fill-color': PALETTE.land },
      metadata: layerDatasetsMetadata(DATASETS_COUNTRY),
    },
    {
      id: 'province-line',
      type: 'line',
      source: 'basemap',
      'source-layer': 'province',
      paint: { 'line-color': PALETTE.ink, 'line-width': 0.5, 'line-opacity': 0.6 },
      metadata: layerDatasetsMetadata(DATASETS_PROVINCE),
    },
    {
      id: 'sar-line',
      type: 'line',
      source: 'basemap',
      'source-layer': 'sar',
      paint: { 'line-color': PALETTE.ink, 'line-width': 0.6, 'line-dasharray': [3, 2] },
      metadata: layerDatasetsMetadata(DATASETS_SAR),
    },
    {
      id: 'border-line',
      type: 'line',
      source: 'basemap',
      'source-layer': 'border',
      paint: { 'line-color': PALETTE.ink, 'line-width': 1.2 },
      metadata: layerDatasetsMetadata(DATASETS_BORDER),
    },
    {
      id: 'coast-line',
      type: 'line',
      source: 'basemap',
      'source-layer': 'coast',
      paint: { 'line-color': PALETTE.river, 'line-width': 0.6 },
      metadata: layerDatasetsMetadata(DATASETS_NATURAL_EARTH),
    },
    {
      id: 'dash-line',
      type: 'line',
      source: 'basemap',
      'source-layer': 'dash',
      paint: { 'line-color': PALETTE.ink, 'line-width': 1.2 },
      // 9 段来自 NE；第 10 段来自 data-src/basemap/dash10.geojson（手绘，reviewed:false）。
      metadata: layerDatasetsMetadata(DATASETS_NATURAL_EARTH),
    },
    {
      id: 'scs-islands-fill',
      type: 'fill',
      source: 'basemap',
      'source-layer': 'scs_islands',
      paint: { 'fill-color': PALETTE.land },
      metadata: layerDatasetsMetadata(DATASETS_PRC_BASELINES),
    },
  ];

  return {
    version: 8,
    sources: {
      basemap: { type: 'vector', url: tilesUrl },
    },
    layers,
  };
}

/** Dataset ids a layer declares in `metadata['chm:datasets']` (strings only). */
export function layerDatasets(layer: LayerSpecification): string[] {
  const metadata = layer.metadata;
  if (!metadata || typeof metadata !== 'object') return [];
  const value = (metadata as Record<string, unknown>)['chm:datasets'];
  if (!Array.isArray(value)) return [];
  return value.filter((id): id is string => typeof id === 'string');
}

function isVisibleAtZoom(layer: LayerSpecification, zoom: number): boolean {
  const layout = layer.layout as { visibility?: unknown } | undefined;
  if (layout?.visibility === 'none') return false;
  if (typeof layer.minzoom === 'number' && zoom < layer.minzoom) return false;
  if (typeof layer.maxzoom === 'number' && zoom >= layer.maxzoom) return false;
  return true;
}

/** Dataset ids of all layers visible at `zoom`, first-seen order, de-duplicated. */
export function visibleDatasetIds(style: StyleSpecification, zoom: number): string[] {
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const layer of style.layers) {
    if (!isVisibleAtZoom(layer, zoom)) continue;
    for (const id of layerDatasets(layer)) {
      if (seen.has(id)) continue;
      seen.add(id);
      ids.push(id);
    }
  }
  return ids;
}
