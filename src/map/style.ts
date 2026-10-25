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

// DATA §1.3：land 面为 ADM2 dissolve 与 NE 补齐的缺口（马祖/烈屿/乌丘），不含基线面。
const DATASETS_LAND = ['geoboundaries-chn-adm2', 'naturalearth', 'bzdt-gs2023-2767'];
// 省界由中国面（ADM2）、NE 补齐的缺口与基线面（prc-baselines）生成。
const DATASETS_PROVINCE = [
  'geoboundaries-chn-adm2',
  'naturalearth',
  'prc-baselines',
  'bzdt-gs2023-2767',
];
// BM-7：国界、国家面与省界在中印三段（藏南东段、加勒万、楚玛尔）取 GS(2023)2767号 读数。
const DATASETS_BORDER = ['geoboundaries-chn-adm2', 'naturalearth', 'bzdt-gs2023-2767'];
const DATASETS_SAR = ['geoboundaries-chn-adm2'];
const DATASETS_NATURAL_EARTH = ['naturalearth'];
// 岛屿代表点来自 1996/2012/2024 领海基线声明、2020 南海岛礁标准名称公告、
// 1983/2012 标准名称名录与 GS(2023)2767号 标准地图读数，见 docs/review/basemap.md §islands-cn。
export const DATASETS_ISLAND_POINT = [
  'prc-baselines',
  'mnr-mca-2020-scs-names',
  'cgnc-1983-scs-names',
  'soa-2012-diaoyu-names',
  'bzdt-gs2023-2767',
];
// BM-7：邻国面在中印三段按标准地图读数调整。
const DATASETS_NEIGHBOR = ['naturalearth', 'bzdt-gs2023-2767'];
const DATASETS_DASH = ['bzdt-gs2023-2767'];

/**
 * 这些瓦片图层含基线多边形（领海基线不是陆地），
 * 因此任何 fill / fill-extrusion 图层都不得使用它们。
 */
export const BASELINE_SOURCE_LAYERS = ['scs_islands', 'country', 'province'] as const;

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
      metadata: layerDatasetsMetadata(DATASETS_NEIGHBOR),
    },
    {
      id: 'country-fill',
      type: 'fill',
      source: 'basemap',
      'source-layer': 'land',
      paint: { 'fill-color': PALETTE.land },
      metadata: layerDatasetsMetadata(DATASETS_LAND),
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
      // 国界实线；未定国界由 border-undetermined-line 用长虚线绘制（BM-4）。
      filter: ['!=', ['get', 'kind'], 'undetermined-border'],
      paint: { 'line-color': PALETTE.ink, 'line-width': 1.2 },
      metadata: layerDatasetsMetadata(DATASETS_BORDER),
    },
    {
      id: 'border-undetermined-line',
      type: 'line',
      source: 'basemap',
      'source-layer': 'border',
      filter: ['==', ['get', 'kind'], 'undetermined-border'],
      paint: { 'line-color': PALETTE.ink, 'line-width': 1.2, 'line-dasharray': [4, 2] },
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
      // dash 图层 = 第 1–9 段（data-src/basemap/dash9.geojson，读自标准地图
      // GS(2023)2767号 南海诸岛附图）+ 第 10 段（dash10.geojson，读自
      // GS(2023)2767号 主图）；均以 GS(2020)4628号 交叉核对，
      // 见 docs/review/basemap.md §bm3a、§dash10。
      // reviewed=false 或无几何时 release 构建失败、preview 告警。
      metadata: layerDatasetsMetadata(DATASETS_DASH),
    },
    {
      id: 'island-point',
      type: 'circle',
      source: 'basemap',
      'source-layer': 'island_point',
      paint: {
        // 岛屿陆地在 z0–z6 远小于 1 像素，用最小半径 3 px 的圆点保证低缩放可见（PR #17 复审）
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 0, 3, 6, 4, 10, 5],
        'circle-color': PALETTE.ink,
        'circle-stroke-color': PALETTE.land,
        'circle-stroke-width': 1,
      },
      metadata: layerDatasetsMetadata(DATASETS_ISLAND_POINT),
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
