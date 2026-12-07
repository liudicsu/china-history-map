/**
 * Resolve 今政区树 node → historical unit (+ optional seat for camera / PIP).
 */
import type { UnitIndex } from '@/map/unit-index';
import { haversineMeters, isUsableSeat, lookupPoint } from '@/workers/lookup-query';
import type { LookupStore } from '@/workers/lookup-types';
import { seatForModernPlace, type ModernPlaceSeat } from './place-seats';
import { pickUnitForModernPlace } from './search';

export type PlaceResolution = {
  placeId: string;
  unitId: string | null;
  seat: { lng: number; lat: number } | null;
  /** How the unit was chosen. */
  via: 'placeId' | 'seat-pip' | 'seat-index' | 'seat-only' | 'none';
};

const SEAT_MATCH_M = 500;

/** Prefer county, then r2, then any — active at year first. */
function pickUnitNearSeat(
  index: UnitIndex,
  seat: { lng: number; lat: number },
  year: number,
): string | null {
  const scored: { id: string; levelRank: number; active: boolean }[] = [];
  for (const [id, entry] of Object.entries(index.units)) {
    if (!isUsableSeat(entry.seat)) continue;
    if (haversineMeters(entry.seat, seat) > SEAT_MATCH_M) continue;
    const active = entry.vf != null && entry.vt != null && entry.vf <= year && year < entry.vt;
    const levelRank = entry.level === 'county' ? 0 : entry.level === 'r2' ? 1 : 2;
    scored.push({ id, levelRank, active });
  }
  scored.sort((a, b) => Number(b.active) - Number(a.active) || a.levelRank - b.levelRank);
  return scored[0]?.id ?? null;
}

export function resolveModernPlaceSelection(
  index: UnitIndex,
  placeId: string,
  year: number,
  options?: {
    store?: LookupStore | null;
    seatHints?: Map<string, ModernPlaceSeat>;
  },
): PlaceResolution {
  const linked = pickUnitForModernPlace(index, placeId, year);
  if (linked) {
    return {
      placeId,
      unitId: linked.unitId,
      seat: linked.seat,
      via: 'placeId',
    };
  }

  const seat =
    (options?.seatHints ? seatForModernPlace(placeId, options.seatHints) : null) ??
    seatForModernPlace(placeId);
  if (!seat) {
    return { placeId, unitId: null, seat: null, via: 'none' };
  }

  const store = options?.store;
  if (store) {
    const result = lookupPoint(store, { lng: seat.lng, lat: seat.lat, t: year });
    const unit =
      result.units.county?.unitId ?? result.units.r2?.unitId ?? result.units.r1?.unitId ?? null;
    if (unit) {
      return { placeId, unitId: unit, seat, via: 'seat-pip' };
    }
  }

  // Dissolve may miss the urban seat (known 2.5 gaps). Fall back to unit-index
  // rows that already carry this sourced seat — do not invent coordinates.
  const near = pickUnitNearSeat(index, seat, year);
  if (near) {
    return { placeId, unitId: near, seat, via: 'seat-index' };
  }

  return { placeId, unitId: null, seat, via: 'seat-only' };
}
