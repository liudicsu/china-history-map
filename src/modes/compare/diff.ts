/**
 * Compare·政区差异 — lineage-based diff (DESIGN §7), not geometry invent.
 * Reuses lineageForUnit / deriveRenameChanges / deriveReparentChanges.
 */
import { unitActiveAt, type UnitIndex } from '@/map/unit-index';
import {
  createLookupStore,
  deriveRenameChanges,
  deriveReparentChanges,
  lineageForUnit,
} from '@/workers/lookup-query';
import type { LookupStore } from '@/workers/lookup-types';
import { pointInBbox, type BBox } from './kaifeng-bbox';
import type { DiffListItem, DiffListKind, DiffResult } from './types';

const EMPTY_COUNTS = (): Record<DiffListKind, number> => ({
  rename: 0,
  reparent: 0,
  unchanged: 0,
});

function seatOf(store: LookupStore, unitId: string): { lng: number; lat: number } | null {
  const s = store.index.units[unitId]?.seat;
  if (!s || !Number.isFinite(s.lng) || !Number.isFinite(s.lat)) return null;
  return { lng: s.lng, lat: s.lat };
}

function nameOf(store: LookupStore, unitId: string): string {
  return store.index.units[unitId]?.name ?? unitId;
}

function yearBetween(year: number, a: number, b: number): boolean {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  return year > lo && year <= hi;
}

/**
 * diff(yearA, yearB, level, bbox?) — TASKS M3 3.5.
 * Renames/reparents whose boundary year falls in (min(A,B), max(A,B]].
 * Unchanged: same unit id active at both years (optional list rows).
 */
export function diffAdmin(
  store: LookupStore,
  yearA: number,
  yearB: number,
  level: string = 'county',
  bbox: BBox | null = null,
): DiffResult {
  const items: DiffListItem[] = [];
  const seen = new Set<string>();

  const considerSeat = (unitId: string): boolean => {
    if (!bbox) return true;
    const seat = seatOf(store, unitId);
    if (!seat) return false;
    return pointInBbox(seat.lng, seat.lat, bbox);
  };

  for (const [unitId, entry] of Object.entries(store.index.units)) {
    if (level && entry.level !== level) continue;
    if (!considerSeat(unitId)) continue;

    const lineage = lineageForUnit(store, unitId);
    for (const ch of deriveRenameChanges(lineage)) {
      if (!yearBetween(ch.year, yearA, yearB)) continue;
      if (seen.has(ch.id)) continue;
      // Prefer rows whose from/to seats fall in bbox (already gated by seed).
      const fromId = ch.from[0]!;
      const toId = ch.to[0]!;
      if (bbox && !considerSeat(fromId) && !considerSeat(toId)) continue;
      seen.add(ch.id);
      items.push({
        id: ch.id,
        kind: 'rename',
        year: ch.year,
        label: ch.note ?? `${nameOf(store, fromId)}→${nameOf(store, toId)}`,
        fromIds: ch.from,
        toIds: ch.to,
        fromName: nameOf(store, fromId),
        toName: nameOf(store, toId),
        seat: seatOf(store, toId) ?? seatOf(store, fromId),
        note: ch.note,
        derivedFrom: ch.derivedFrom,
        boundaryHint: 'unknown',
      });
    }

    for (const ch of deriveReparentChanges(unitId, entry, store.index)) {
      if (!yearBetween(ch.year, yearA, yearB)) continue;
      if (seen.has(ch.id)) continue;
      seen.add(ch.id);
      items.push({
        id: ch.id,
        kind: 'reparent',
        year: ch.year,
        label: ch.note ?? `改隶 ${nameOf(store, ch.from[0]!)}→${nameOf(store, ch.to[0]!)}`,
        fromIds: ch.from,
        toIds: ch.to,
        fromName: nameOf(store, ch.from[0]!),
        toName: nameOf(store, ch.to[0]!),
        seat: seatOf(store, unitId),
        note: ch.note,
        derivedFrom: ch.derivedFrom,
        boundaryHint: 'unknown',
      });
    }

    if (unitActiveAt(entry, yearA) && unitActiveAt(entry, yearB)) {
      const id = `unchanged:${unitId}`;
      if (!seen.has(id)) {
        seen.add(id);
        items.push({
          id,
          kind: 'unchanged',
          year: null,
          label: entry.name,
          fromIds: [unitId],
          toIds: [unitId],
          fromName: entry.name,
          toName: entry.name,
          seat: seatOf(store, unitId),
          boundaryHint: 'unknown',
        });
      }
    }
  }

  items.sort((a, b) => {
    const ka = a.kind === 'rename' ? 0 : a.kind === 'reparent' ? 1 : 2;
    const kb = b.kind === 'rename' ? 0 : b.kind === 'reparent' ? 1 : 2;
    if (ka !== kb) return ka - kb;
    const ya = a.year ?? 0;
    const yb = b.year ?? 0;
    if (ya !== yb) return ya - yb;
    return a.id.localeCompare(b.id);
  });

  const counts = EMPTY_COUNTS();
  for (const it of items) counts[it.kind] += 1;

  return {
    yearA,
    yearB,
    level,
    items,
    counts,
    missingKinds: ['create', 'split', 'merge', 'abolish'],
  };
}

export function diffAdminFromIndex(
  index: UnitIndex,
  yearA: number,
  yearB: number,
  level: string = 'county',
  bbox: BBox | null = null,
): DiffResult {
  return diffAdmin(createLookupStore(index), yearA, yearB, level, bbox);
}

/** CSV export (DESIGN §7.2). */
export function diffItemsToCsv(items: readonly DiffListItem[]): string {
  const header = ['id', 'kind', 'year', 'label', 'from', 'to', 'lng', 'lat'];
  const rows = items.map((it) =>
    [
      it.id,
      it.kind,
      it.year ?? '',
      it.label,
      it.fromName,
      it.toName,
      it.seat?.lng ?? '',
      it.seat?.lat ?? '',
    ]
      .map((c) => `"${String(c).replace(/"/g, '""')}"`)
      .join(','),
  );
  return [header.join(','), ...rows].join('\n');
}
