/**
 * M2 2.6 — wire admin/units.pmtiles (county / r2 / r1) onto the map.
 * Does not invent regime fills; territory-hand remains the regime layer at low zoom.
 * Does not modify 2.5 dissolve / empty-pmtiles behavior.
 */
import type {
  FilterSpecification,
  LayerSpecification,
  Map as MapLibreMap,
  StyleSpecification,
  VectorSourceSpecification,
} from 'maplibre-gl';
import { PALETTE } from './style';
import { unitActiveAt, type UnitIndex } from './unit-index';

export const ADMIN_UNITS_PMTILES_PATH = 'data/admin/units.pmtiles';
export const ADMIN_UNITS_SOURCE_ID = 'admin-units';

export const ADMIN_LAYER_IDS = [
  'admin-r1-fill',
  'admin-r1-line',
  'admin-r2-fill',
  'admin-r2-line',
  'admin-county-fill',
  'admin-county-line',
] as const;

export type AdminLayerId = (typeof ADMIN_LAYER_IDS)[number];
export type AdminLevelMode = 'auto' | 'regime' | 'r1' | 'r2' | 'county';
export type AdminLodLevel = 'regime' | 'r1' | 'r2' | 'county';

export const LOD_FADE_MS = 250;

/** DESIGN §4.1 thresholds (adminLevel=auto). */
export function lodLevelForZoom(zoom: number): AdminLodLevel {
  if (zoom < 4.5) return 'regime';
  if (zoom < 6) return 'r1';
  if (zoom < 7.5) return 'r2';
  return 'county';
}

export function resolveAdminLod(
  zoom: number,
  adminLevel: AdminLevelMode = 'auto',
  missing: Partial<Record<'county' | 'r2' | 'r1', boolean>> = {},
): AdminLodLevel {
  let want: AdminLodLevel =
    adminLevel === 'auto' ? lodLevelForZoom(zoom) : adminLevel === 'regime' ? 'regime' : adminLevel;
  // Fall back up the ladder when a level's data is missing for the period.
  if (want === 'county' && missing.county) want = 'r2';
  if (want === 'r2' && missing.r2) want = 'r1';
  if (want === 'r1' && missing.r1) want = 'regime';
  return want;
}

/** Half-open [vf, vt): vf <= t < vt — same as units dissolve / MVP year spans. */
export function adminYearFilter(t: number): FilterSpecification {
  return ['all', ['<=', ['get', 'vf'], t], ['>', ['get', 'vt'], t]] as FilterSpecification;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function adminUnitsSource(baseHref: string): VectorSourceSpecification {
  return {
    type: 'vector',
    url: `pmtiles://${new URL(ADMIN_UNITS_PMTILES_PATH, baseHref).href}`,
    // tippecanoe --use-attribute-for-id=fid
    promoteId: 'fid',
  };
}

function hoverSelectedLineWidth(base: number, hover: number, selected: number) {
  return [
    'case',
    ['boolean', ['feature-state', 'selected'], false],
    selected,
    ['boolean', ['feature-state', 'hover'], false],
    hover,
    ['boolean', ['feature-state', 'chartHover'], false],
    hover,
    base,
  ] as unknown as number;
}

function lineColor() {
  return [
    'case',
    ['boolean', ['feature-state', 'selected'], false],
    PALETTE.select,
    ['boolean', ['feature-state', 'hover'], false],
    PALETTE.hover,
    ['boolean', ['feature-state', 'chartHover'], false],
    PALETTE.hover,
    PALETTE.ink,
  ] as unknown as string;
}

/**
 * TR-180 hover broadcast: chart series hover → light fill on the matching admin unit.
 * Pointer hover / selected styling above is unchanged.
 */
function chartHoverFillOpacity(base: number) {
  return [
    'case',
    ['boolean', ['feature-state', 'chartHover'], false],
    Math.min(0.32, base * 2),
    base,
  ] as unknown as number;
}

/**
 * Nesting: fill for the active LOD; coarser levels keep thicker ink outlines only.
 * Regime LOD → no admin fill (hand-drawn territory stays visible underneath).
 */
export function adminUnitsLayers(t: number): LayerSpecification[] {
  const filter = adminYearFilter(t);
  const fillOpacity = 0.14;
  return [
    {
      id: 'admin-r1-fill',
      type: 'fill',
      source: ADMIN_UNITS_SOURCE_ID,
      'source-layer': 'r1',
      filter,
      layout: { visibility: 'none' },
      paint: {
        'fill-color': PALETTE.ink,
        'fill-opacity': chartHoverFillOpacity(fillOpacity),
      },
    },
    {
      id: 'admin-r1-line',
      type: 'line',
      source: ADMIN_UNITS_SOURCE_ID,
      'source-layer': 'r1',
      filter,
      layout: { visibility: 'none', 'line-join': 'round' },
      paint: {
        'line-color': lineColor(),
        'line-width': hoverSelectedLineWidth(1.6, 2.4, 3),
        'line-opacity': 0.9,
      },
    },
    {
      id: 'admin-r2-fill',
      type: 'fill',
      source: ADMIN_UNITS_SOURCE_ID,
      'source-layer': 'r2',
      filter,
      layout: { visibility: 'none' },
      paint: {
        'fill-color': PALETTE.ink,
        'fill-opacity': chartHoverFillOpacity(fillOpacity),
      },
    },
    {
      id: 'admin-r2-line',
      type: 'line',
      source: ADMIN_UNITS_SOURCE_ID,
      'source-layer': 'r2',
      filter,
      layout: { visibility: 'none', 'line-join': 'round' },
      paint: {
        'line-color': lineColor(),
        'line-width': hoverSelectedLineWidth(1.2, 2, 3),
        'line-opacity': 0.85,
      },
    },
    {
      id: 'admin-county-fill',
      type: 'fill',
      source: ADMIN_UNITS_SOURCE_ID,
      'source-layer': 'county',
      filter,
      layout: { visibility: 'none' },
      paint: {
        'fill-color': PALETTE.ink,
        'fill-opacity': chartHoverFillOpacity(fillOpacity),
      },
    },
    {
      id: 'admin-county-line',
      type: 'line',
      source: ADMIN_UNITS_SOURCE_ID,
      'source-layer': 'county',
      filter,
      layout: { visibility: 'none', 'line-join': 'round' },
      paint: {
        'line-color': lineColor(),
        'line-width': hoverSelectedLineWidth(0.8, 1.6, 3),
        'line-opacity': 0.8,
      },
    },
  ];
}

export function withAdminUnits(
  style: StyleSpecification,
  baseHref: string,
  t: number,
): StyleSpecification {
  return {
    ...style,
    sources: { ...style.sources, [ADMIN_UNITS_SOURCE_ID]: adminUnitsSource(baseHref) },
    layers: [...style.layers, ...adminUnitsLayers(t)],
  };
}

export function setAdminYear(map: Pick<MapLibreMap, 'setFilter' | 'getLayer'>, t: number): void {
  const filter = adminYearFilter(t);
  for (const id of ADMIN_LAYER_IDS) {
    if (!map.getLayer(id)) continue;
    map.setFilter(id, filter);
  }
}

export type AdminLodVisibility = {
  level: AdminLodLevel;
  /** Honest legend hint when a requested level had to fall back. */
  legendHint: string | null;
};

export function adminLodVisibility(
  zoom: number,
  adminLevel: AdminLevelMode = 'auto',
  missing: Partial<Record<'county' | 'r2' | 'r1', boolean>> = {},
): AdminLodVisibility {
  const requested =
    adminLevel === 'auto' ? lodLevelForZoom(zoom) : adminLevel === 'regime' ? 'regime' : adminLevel;
  const level = resolveAdminLod(zoom, adminLevel, missing);
  let legendHint: string | null = null;
  if (requested === 'county' && level !== 'county') {
    legendHint = '县级数据缺（该时期）';
  } else if (requested === 'r2' && (level === 'r1' || level === 'regime')) {
    legendHint = '二级政区数据缺（该时期）';
  } else if (requested === 'r1' && level === 'regime') {
    legendHint = '一级政区数据缺（该时期）';
  }
  return { level, legendHint };
}

/**
 * Nesting visibility. Parent fills stay `visible` at opacity 0 so
 * queryRenderedFeatures can still list them for overlap / roll-up without
 * covering the active fill.
 */
export function layerVisibilityForLod(
  level: AdminLodLevel,
): Record<AdminLayerId, 'visible' | 'none'> {
  const none = {
    'admin-r1-fill': 'none',
    'admin-r1-line': 'none',
    'admin-r2-fill': 'none',
    'admin-r2-line': 'none',
    'admin-county-fill': 'none',
    'admin-county-line': 'none',
  } as Record<AdminLayerId, 'visible' | 'none'>;
  if (level === 'regime') return none;
  if (level === 'r1') {
    return { ...none, 'admin-r1-fill': 'visible', 'admin-r1-line': 'visible' };
  }
  if (level === 'r2') {
    return {
      ...none,
      'admin-r1-fill': 'visible', // opacity 0 — queryable parent
      'admin-r1-line': 'visible',
      'admin-r2-fill': 'visible',
      'admin-r2-line': 'visible',
    };
  }
  return {
    'admin-r1-fill': 'visible',
    'admin-r1-line': 'visible',
    'admin-r2-fill': 'visible',
    'admin-r2-line': 'visible',
    'admin-county-fill': 'visible',
    'admin-county-line': 'visible',
  };
}

/** Which fill layers get ink wash (others stay queryable at opacity 0). */
export function opaqueFillIds(level: AdminLodLevel): ReadonlySet<AdminLayerId> {
  if (level === 'r1') return new Set(['admin-r1-fill']);
  if (level === 'r2') return new Set(['admin-r2-fill']);
  if (level === 'county') return new Set(['admin-county-fill']);
  return new Set();
}

export function applyAdminLod(
  map: Pick<MapLibreMap, 'getLayer' | 'setLayoutProperty' | 'setPaintProperty'> &
    Partial<Pick<MapLibreMap, 'getLayoutProperty' | 'getPaintProperty'>>,
  zoom: number,
  adminLevel: AdminLevelMode = 'auto',
  missing: Partial<Record<'county' | 'r2' | 'r1', boolean>> = {},
): AdminLodVisibility {
  const vis = adminLodVisibility(zoom, adminLevel, missing);
  const layout = layerVisibilityForLod(vis.level);
  const opaque = opaqueFillIds(vis.level);
  const reduced = prefersReducedMotion();
  for (const id of ADMIN_LAYER_IDS) {
    if (!map.getLayer(id)) continue;
    const visibility = layout[id];
    const currentVis =
      typeof map.getLayoutProperty === 'function'
        ? map.getLayoutProperty(id, 'visibility')
        : undefined;
    if (currentVis !== visibility) {
      map.setLayoutProperty(id, 'visibility', visibility);
    }
    if (id.endsWith('-fill')) {
      const target = visibility === 'visible' && opaque.has(id) ? 0.14 : 0;
      const currentOpacity =
        typeof map.getPaintProperty === 'function'
          ? map.getPaintProperty(id, 'fill-opacity')
          : undefined;
      if (currentOpacity !== target) {
        if (!reduced) {
          map.setPaintProperty(id, 'fill-opacity-transition', { duration: LOD_FADE_MS });
        }
        map.setPaintProperty(id, 'fill-opacity', target);
      }
    }
  }
  return vis;
}

/**
 * tippecanoe layer minzooms: r1≥3, r2≥5, county≥6 — only treat empty
 * querySourceFeatures as "missing" at/above those zooms.
 */
export const ADMIN_LAYER_MINZOOM: Record<'county' | 'r2' | 'r1', number> = {
  r1: 3,
  r2: 5,
  county: 6,
};

/** True when unit-index has at least one active unit at level for year. */
export function indexHasAdminLevel(
  index: UnitIndex | null | undefined,
  year: number,
  level: 'county' | 'r2' | 'r1',
): boolean {
  if (!index) return false;
  for (const entry of Object.values(index.units)) {
    if (entry.level !== level) continue;
    if (unitActiveAt(entry, year)) return true;
  }
  return false;
}

/**
 * 「该时期缺层」from sourced unit-index — NOT from empty querySourceFeatures.
 * When `sourceReady` is false (tiles/source not loaded yet), never mark missing
 * (empty tile queries must not force LOD fallback).
 */
export function detectMissingAdminLevels(
  index: UnitIndex | null | undefined,
  year: number,
  options: { sourceReady?: boolean } = {},
): Partial<Record<'county' | 'r2' | 'r1', boolean>> {
  if (options.sourceReady === false) return {};
  if (!index) return {};
  const missing: Partial<Record<'county' | 'r2' | 'r1', boolean>> = {};
  for (const level of ['county', 'r2', 'r1'] as const) {
    missing[level] = !indexHasAdminLevel(index, year, level);
  }
  return missing;
}

/** Interactive layers for queryRenderedFeatures (fills kept queryable at opacity 0). */
export function adminHitLayerIds(level: AdminLodLevel): string[] {
  if (level === 'county') return ['admin-county-fill', 'admin-r2-fill', 'admin-r1-fill'];
  if (level === 'r2') return ['admin-r2-fill', 'admin-r1-fill'];
  if (level === 'r1') return ['admin-r1-fill'];
  return [];
}
