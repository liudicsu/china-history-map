/**
 * M2 2.6 — lightweight sourced unit name / parent index (not a 2.7 lookup worker).
 * Historical names from TGAZ UnitVersion; modern names only via placeId → places.
 */

export const UNIT_INDEX_PATH = 'data/admin/unit-index.json';

export type UnitParentLink = {
  id: string;
  from: number;
  to: number;
};

export type UnitIndexEntry = {
  name: string;
  level?: string;
  vf?: number | null;
  vt?: number | null;
  parents: UnitParentLink[];
  seat?: { lng: number; lat: number } | null;
  /** Sourced modern place id (e.g. from county dissolve); never invented. */
  placeId?: string | null;
};

export type UnitIndex = {
  schema: 'unit-index/1';
  notice?: string;
  units: Record<string, UnitIndexEntry>;
  places: Record<string, { name: string }>;
};

export {
  formatUnitLabel,
  historicalNameForUnit,
  immediateParentId,
  modernNameForPlace,
  parentUnitIdAt,
  unitActiveAt,
} from './unit-index-helpers';

const unitIndexCache = new Map<string, Promise<UnitIndex | null>>();

export function clearUnitIndexCache(baseHref?: string): void {
  if (!baseHref) {
    unitIndexCache.clear();
    return;
  }
  try {
    unitIndexCache.delete(new URL(UNIT_INDEX_PATH, baseHref).href);
  } catch {
    unitIndexCache.clear();
  }
}

export async function loadUnitIndex(baseHref: string): Promise<UnitIndex | null> {
  let url: string;
  try {
    url = new URL(UNIT_INDEX_PATH, baseHref).href;
  } catch {
    return null;
  }
  const existing = unitIndexCache.get(url);
  if (existing) return existing;

  const promise = (async (): Promise<UnitIndex | null> => {
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const raw: unknown = await res.json();
      if (!raw || typeof raw !== 'object') return null;
      const obj = raw as Partial<UnitIndex>;
      if (obj.schema !== 'unit-index/1') return null;
      if (!obj.units || typeof obj.units !== 'object') return null;
      return {
        schema: 'unit-index/1',
        notice: typeof obj.notice === 'string' ? obj.notice : undefined,
        units: obj.units,
        places: obj.places && typeof obj.places === 'object' ? obj.places : {},
      };
    } catch {
      return null;
    }
  })().then(
    (result) => {
      if (!result) unitIndexCache.delete(url);
      return result;
    },
    (err) => {
      unitIndexCache.delete(url);
      throw err;
    },
  );

  unitIndexCache.set(url, promise);
  return promise;
}
