/**
 * M2 2.6 — DESIGN §4.4 labels from unit-index seats.
 * Rendered as HTML (like CapitalLabels), not MapLibre symbol — basemap has no glyphs.
 */
import { formatUnitLabel, modernNameForPlace, unitActiveAt, type UnitIndex } from './unit-index';
import type { AdminLodLevel } from './admin-units';

export type VisibleAdminLabel = {
  unitId: string;
  level: 'county' | 'r2' | 'r1';
  lng: number;
  lat: number;
  /** Full display string: 古名 or 古名（今X） */
  label: string;
  historicalName: string;
  modernName: string | null;
};

export function labelTextForUnit(
  index: UnitIndex,
  _unitId: string,
  entryName: string,
  placeId?: string | null,
): string {
  const modern = modernNameForPlace(index, placeId);
  return formatUnitLabel(entryName, modern);
}

export function lodLevelToAdminLevel(lod: AdminLodLevel): 'county' | 'r2' | 'r1' | null {
  if (lod === 'county' || lod === 'r2' || lod === 'r1') return lod;
  return null;
}

/**
 * Labels for the active LOD at year t. Regime LOD → none (hand-drawn territory names elsewhere).
 * Only units with a sourced seat; modern name only when placeId resolves in places.
 */
export function visibleAdminLabels(
  index: UnitIndex | null | undefined,
  year: number,
  lod: AdminLodLevel,
): VisibleAdminLabel[] {
  if (!index) return [];
  const want = lodLevelToAdminLevel(lod);
  if (!want) return [];
  const out: VisibleAdminLabel[] = [];
  for (const [unitId, entry] of Object.entries(index.units)) {
    if (entry.level !== want) continue;
    if (!unitActiveAt(entry, year)) continue;
    if (!entry.seat) continue;
    const modern = modernNameForPlace(index, entry.placeId);
    out.push({
      unitId,
      level: want,
      lng: entry.seat.lng,
      lat: entry.seat.lat,
      historicalName: entry.name,
      modernName: modern,
      label: formatUnitLabel(entry.name, modern),
    });
  }
  return out;
}

/** @deprecated name kept for tests that built a FeatureCollection — prefer visibleAdminLabels. */
export function buildAdminLabelCollection(index: UnitIndex): {
  type: 'FeatureCollection';
  features: Array<{
    type: 'Feature';
    geometry: { type: 'Point'; coordinates: [number, number] };
    properties: {
      unitId: string;
      level: string;
      vf: number;
      vt: number;
      name: string;
      label: string;
      placeId?: string | null;
    };
  }>;
} {
  const features = [];
  for (const [unitId, entry] of Object.entries(index.units)) {
    if (!entry.seat) continue;
    if (entry.vf == null || entry.vt == null || entry.vf >= entry.vt) continue;
    const level = entry.level ?? '';
    if (level !== 'county' && level !== 'r2' && level !== 'r1') continue;
    features.push({
      type: 'Feature' as const,
      geometry: {
        type: 'Point' as const,
        coordinates: [entry.seat.lng, entry.seat.lat] as [number, number],
      },
      properties: {
        unitId,
        level,
        vf: entry.vf,
        vt: entry.vt,
        name: entry.name,
        label: labelTextForUnit(index, unitId, entry.name, entry.placeId),
        placeId: entry.placeId ?? null,
      },
    });
  }
  return { type: 'FeatureCollection', features };
}
