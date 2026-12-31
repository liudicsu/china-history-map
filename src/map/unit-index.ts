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

export function unitActiveAt(entry: UnitIndexEntry | undefined, year: number): boolean {
  if (!entry || entry.vf == null || entry.vt == null) return false;
  return entry.vf <= year && year < entry.vt;
}

/** Parent at level for year: link span covers year AND parent unit is in force. */
export function parentUnitIdAt(
  entry: UnitIndexEntry | undefined,
  index: UnitIndex,
  year: number,
  level?: 'r2' | 'r1',
): string | null {
  if (!entry) return null;
  for (const p of entry.parents) {
    if (year < p.from || year >= p.to) continue;
    const parent = index.units[p.id];
    if (!parent || !unitActiveAt(parent, year)) continue;
    if (level && parent.level !== level) continue;
    return p.id;
  }
  if (level === 'r1') {
    // walk via r2
    for (const p of entry.parents) {
      if (year < p.from || year >= p.to) continue;
      const mid = index.units[p.id];
      if (!mid || !unitActiveAt(mid, year) || mid.level !== 'r2') continue;
      const up = parentUnitIdAt(mid, index, year, 'r1');
      if (up) return up;
    }
  }
  return null;
}

/** Immediate sourced parent (prefer r2 then any), for roll-up. */
export function immediateParentId(
  entry: UnitIndexEntry | undefined,
  index: UnitIndex,
  year: number,
): string | null {
  if (!entry) return null;
  const r2 = parentUnitIdAt(entry, index, year, 'r2');
  if (r2) return r2;
  const r1 = parentUnitIdAt(entry, index, year, 'r1');
  if (r1) return r1;
  for (const p of entry.parents) {
    if (year < p.from || year >= p.to) continue;
    const parent = index.units[p.id];
    if (parent && unitActiveAt(parent, year)) return p.id;
  }
  return null;
}

/**
 * DESIGN §4.4: historical name on top; modern name in parentheses when placeId known.
 * Never invent a modern name.
 */
export function formatUnitLabel(
  historicalName: string,
  modernName: string | null | undefined,
): string {
  const hist = historicalName.trim();
  const modern = modernName?.trim();
  if (!modern) return hist;
  return `${hist}（今${modern}）`;
}

export function modernNameForPlace(
  index: UnitIndex | null | undefined,
  placeId: string | null | undefined,
): string | null {
  if (!index || !placeId) return null;
  return index.places[placeId]?.name ?? null;
}

export function historicalNameForUnit(
  index: UnitIndex | null | undefined,
  unitId: string | null | undefined,
): string | null {
  if (!index || !unitId) return null;
  return index.units[unitId]?.name ?? null;
}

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
