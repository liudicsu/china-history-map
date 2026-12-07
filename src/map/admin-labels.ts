/**
 * M2 2.6 — DESIGN §4.4 map labels from unit-index seats (not 2.5 tile attrs).
 * Historical name; modern name in parentheses only when placeId resolves.
 */
import type {
  ExpressionSpecification,
  FilterSpecification,
  GeoJSONSourceSpecification,
  LayerSpecification,
  Map as MapLibreMap,
  StyleSpecification,
} from 'maplibre-gl';
import type { Feature, FeatureCollection, Point } from 'geojson';
import { PALETTE } from './style';
import { formatUnitLabel, modernNameForPlace, type UnitIndex } from './unit-index';
import type { AdminLodLevel } from './admin-units';
import { adminYearFilter, prefersReducedMotion } from './admin-units';

export const ADMIN_LABELS_SOURCE_ID = 'admin-unit-labels';
export const ADMIN_LABEL_LAYER_IDS = [
  'admin-label-county',
  'admin-label-r2',
  'admin-label-r1',
  'admin-seat-county',
  'admin-seat-r2',
  'admin-seat-r1',
] as const;

export type AdminLabelProps = {
  unitId: string;
  level: string;
  vf: number;
  vt: number;
  name: string;
  label: string;
  placeId?: string | null;
};

export function labelTextForUnit(
  index: UnitIndex,
  unitId: string,
  entryName: string,
  placeId?: string | null,
): string {
  const modern = modernNameForPlace(index, placeId);
  return formatUnitLabel(entryName, modern);
}

/** Point features at sourced seats; label already formatted (古名 / 古名（今X）). */
export function buildAdminLabelCollection(
  index: UnitIndex,
): FeatureCollection<Point, AdminLabelProps> {
  const features: Feature<Point, AdminLabelProps>[] = [];
  for (const [unitId, entry] of Object.entries(index.units)) {
    if (!entry.seat) continue;
    if (entry.vf == null || entry.vt == null) continue;
    if (entry.vf >= entry.vt) continue;
    const level = entry.level ?? '';
    if (level !== 'county' && level !== 'r2' && level !== 'r1') continue;
    const label = labelTextForUnit(index, unitId, entry.name, entry.placeId);
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [entry.seat.lng, entry.seat.lat] },
      properties: {
        unitId,
        level,
        vf: entry.vf,
        vt: entry.vt,
        name: entry.name,
        label,
        placeId: entry.placeId ?? null,
      },
    });
  }
  return { type: 'FeatureCollection', features };
}

export function adminLabelsSource(data: FeatureCollection): GeoJSONSourceSpecification {
  return { type: 'geojson', data, attribution: '' };
}

function yearAndLevelFilter(t: number, level: string): FilterSpecification {
  return ['all', adminYearFilter(t), ['==', ['get', 'level'], level]] as FilterSpecification;
}

function labelPaint(): Record<string, unknown> {
  return {
    'text-color': PALETTE.ink,
    'text-halo-color': PALETTE.land,
    'text-halo-width': 1.2,
  };
}

function labelLayout(size: number, priority: number): Record<string, unknown> {
  const layout: Record<string, unknown> = {
    visibility: 'none',
    'text-field': ['get', 'label'] as ExpressionSpecification,
    'text-size': size,
    'text-font': ['Open Sans Regular', 'Arial Unicode MS Regular'],
    'text-offset': [0, -1.1],
    'text-anchor': 'bottom',
    'text-max-width': 10,
    'text-allow-overlap': false,
    'text-ignore-placement': false,
    'symbol-sort-key': priority,
  };
  return layout;
}

export function adminLabelLayers(t: number): LayerSpecification[] {
  const layers = [
    {
      id: 'admin-seat-r1',
      type: 'circle',
      source: ADMIN_LABELS_SOURCE_ID,
      filter: yearAndLevelFilter(t, 'r1'),
      layout: { visibility: 'none' },
      paint: {
        'circle-radius': 3,
        'circle-color': PALETTE.ink,
        'circle-stroke-color': PALETTE.land,
        'circle-stroke-width': 1,
      },
    },
    {
      id: 'admin-label-r1',
      type: 'symbol',
      source: ADMIN_LABELS_SOURCE_ID,
      filter: yearAndLevelFilter(t, 'r1'),
      layout: labelLayout(14, 30),
      paint: labelPaint(),
    },
    {
      id: 'admin-seat-r2',
      type: 'circle',
      source: ADMIN_LABELS_SOURCE_ID,
      filter: yearAndLevelFilter(t, 'r2'),
      layout: { visibility: 'none' },
      paint: {
        'circle-radius': 2.5,
        'circle-color': PALETTE.ink,
        'circle-stroke-color': PALETTE.land,
        'circle-stroke-width': 1,
      },
    },
    {
      id: 'admin-label-r2',
      type: 'symbol',
      source: ADMIN_LABELS_SOURCE_ID,
      filter: yearAndLevelFilter(t, 'r2'),
      layout: labelLayout(13, 40),
      paint: labelPaint(),
    },
    {
      id: 'admin-seat-county',
      type: 'circle',
      source: ADMIN_LABELS_SOURCE_ID,
      filter: yearAndLevelFilter(t, 'county'),
      layout: { visibility: 'none' },
      paint: {
        'circle-radius': 2,
        'circle-color': PALETTE.ink,
        'circle-stroke-color': PALETTE.land,
        'circle-stroke-width': 0.8,
      },
    },
    {
      id: 'admin-label-county',
      type: 'symbol',
      source: ADMIN_LABELS_SOURCE_ID,
      filter: yearAndLevelFilter(t, 'county'),
      layout: labelLayout(12, 50),
      paint: labelPaint(),
    },
  ];
  return layers as LayerSpecification[];
}

export function withAdminLabels(
  style: StyleSpecification,
  data: FeatureCollection,
  t: number,
): StyleSpecification {
  return {
    ...style,
    sources: { ...style.sources, [ADMIN_LABELS_SOURCE_ID]: adminLabelsSource(data) },
    layers: [...style.layers, ...adminLabelLayers(t)],
  };
}

export function setAdminLabelYear(
  map: Pick<MapLibreMap, 'getLayer' | 'setFilter'>,
  t: number,
): void {
  const pairs: Array<[string, string]> = [
    ['admin-label-county', 'county'],
    ['admin-seat-county', 'county'],
    ['admin-label-r2', 'r2'],
    ['admin-seat-r2', 'r2'],
    ['admin-label-r1', 'r1'],
    ['admin-seat-r1', 'r1'],
  ];
  for (const [id, level] of pairs) {
    if (!map.getLayer(id)) continue;
    map.setFilter(id, yearAndLevelFilter(t, level));
  }
}

/** Show label+seat for the active LOD only (regime → none). */
export function applyAdminLabelLod(
  map: Pick<MapLibreMap, 'getLayer' | 'setLayoutProperty'>,
  level: AdminLodLevel,
): void {
  const show: Record<string, boolean> = {
    'admin-label-county': level === 'county',
    'admin-seat-county': level === 'county',
    'admin-label-r2': level === 'r2',
    'admin-seat-r2': level === 'r2',
    'admin-label-r1': level === 'r1',
    'admin-seat-r1': level === 'r1',
  };
  for (const [id, visible] of Object.entries(show)) {
    if (!map.getLayer(id)) continue;
    map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
  }
  void prefersReducedMotion; // name-change crossfade deferred; reduced-motion → instant via visibility
}

export function setAdminLabelData(
  map: { getSource: (id: string) => unknown },
  data: FeatureCollection,
): void {
  const src = map.getSource(ADMIN_LABELS_SOURCE_ID) as
    { setData?: (d: FeatureCollection) => void } | undefined;
  src?.setData?.(data);
}
