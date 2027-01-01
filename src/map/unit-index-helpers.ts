import type { UnitIndex, UnitIndexEntry } from './unit-index';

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
