/**
 * Optional sourced seats for modern places (tree selection) when placeId→unit
 * and ADM2 centroid products are absent. Loaded from committed data-src hints.
 */
import seatsDoc from './modern-place-seats.json';

export type ModernPlaceSeat = {
  placeId: string;
  name: string;
  seat: { lng: number; lat: number };
  sources?: ReadonlyArray<{ id: string; locator?: string; note?: string }>;
};

type SeatsFile = {
  entries?: ModernPlaceSeat[];
};

const doc = seatsDoc as SeatsFile;

export function modernPlaceSeatMap(
  extra?: ReadonlyArray<ModernPlaceSeat>,
): Map<string, ModernPlaceSeat> {
  const map = new Map<string, ModernPlaceSeat>();
  for (const e of doc.entries ?? []) {
    if (e?.placeId && e.seat && Number.isFinite(e.seat.lng) && Number.isFinite(e.seat.lat)) {
      map.set(e.placeId, e);
    }
  }
  for (const e of extra ?? []) {
    map.set(e.placeId, e);
  }
  return map;
}

export function seatForModernPlace(
  placeId: string,
  map: Map<string, ModernPlaceSeat> = modernPlaceSeatMap(),
): { lng: number; lat: number } | null {
  const hit = map.get(placeId);
  return hit?.seat ?? null;
}
