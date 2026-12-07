/**
 * M2 2.7 — pure lookup queries (point + entity) over sourced 2.4/2.5 products.
 * No network; no OSM; no invented membership / regime faces / change kinds.
 */

import {
  formatUnitLabel,
  modernNameForPlace,
  parentUnitIdAt,
  unitActiveAt,
  type UnitIndex,
  type UnitIndexEntry,
} from '../map/unit-index';
import { findFaceAtPoint } from './lookup-spatial';
import type {
  DerivedChange,
  DissolveFace,
  EntityLookupQuery,
  EntityLookupResult,
  HomonymHit,
  LineageSegment,
  LookupStore,
  ParentChainStep,
  PointLookupQuery,
  PointLookupResult,
  SamePlaceDifferentName,
  UnitHit,
} from './lookup-types';

/** Same threshold as scripts/build/clusters.ts coordinate merge. */
export const SEAT_LINEAGE_METERS = 500;

const EARTH_RADIUS_M = 6_371_000;

export function haversineMeters(
  a: { lng: number; lat: number },
  b: { lng: number; lat: number },
): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const φ1 = toRad(a.lat);
  const φ2 = toRad(b.lat);
  const Δφ = toRad(b.lat - a.lat);
  const Δλ = toRad(b.lng - a.lng);
  const s = Math.sin(Δφ / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** Reject TGAZ dump artifacts with lng=0 placeholders. */
export function isUsableSeat(
  seat: { lng: number; lat: number } | null | undefined,
): seat is { lng: number; lat: number } {
  if (!seat) return false;
  if (!Number.isFinite(seat.lng) || !Number.isFinite(seat.lat)) return false;
  if (seat.lng === 0) return false;
  return true;
}

function hitFromFace(face: DissolveFace, index: UnitIndex): UnitHit {
  const entry = index.units[face.unitId];
  const name = entry?.name ?? face.unitId.replace(/^unit:(hvd_)?/, '');
  const placeId = face.placeId ?? entry?.placeId ?? null;
  return {
    unitId: face.unitId,
    level: face.level,
    name,
    vf: entry?.vf ?? face.vf,
    vt: entry?.vt ?? face.vt,
    placeId,
    modernName: modernNameForPlace(index, placeId),
    fid: face.fid ?? null,
    regimeId: face.regimeId ?? null,
    seat: entry?.seat ?? null,
  };
}

export function createLookupStore(
  index: UnitIndex,
  faces: readonly DissolveFace[] = [],
): LookupStore {
  return { index, faces: [...faces] };
}

export function lookupPoint(store: LookupStore, query: PointLookupQuery): PointLookupResult {
  const { lng, lat, t } = query;
  const countyFace = findFaceAtPoint(store.faces, lng, lat, t, 'county');
  const r2Face = findFaceAtPoint(store.faces, lng, lat, t, 'r2');
  const r1Face = findFaceAtPoint(store.faces, lng, lat, t, 'r1');
  const county = countyFace ? hitFromFace(countyFace, store.index) : null;
  const r2 = r2Face ? hitFromFace(r2Face, store.index) : null;
  const r1 = r1Face ? hitFromFace(r1Face, store.index) : null;
  const stamped = county?.regimeId || r2?.regimeId || r1?.regimeId || null;
  return {
    lng,
    lat,
    t,
    units: { county, r2, r1 },
    regimeId: stamped,
  };
}

function segmentFromEntry(unitId: string, entry: UnitIndexEntry, index: UnitIndex): LineageSegment {
  return {
    unitId,
    name: entry.name,
    level: entry.level ?? 'unknown',
    vf: entry.vf ?? null,
    vt: entry.vt ?? null,
    placeId: entry.placeId ?? null,
    modernName: modernNameForPlace(index, entry.placeId),
    seat: entry.seat ?? null,
  };
}

/** Half-open [vf, vt) overlap: max(avf,bvf) < min(avt,bvt). */
export function yearWindowsOverlap(avf: number, avt: number, bvf: number, bvt: number): boolean {
  return Math.max(avf, bvf) < Math.min(avt, bvt);
}

/**
 * Name lineage for swimlane: same admin level, seat within SEAT_LINEAGE_METERS,
 * and year windows that do not overlap the seed (concurrent 附郭 / 同地异名 stay
 * in samePlaceDifferentNames, not lineage). Always includes the seed. Does not
 * require year-abut, so a later same-seat successor after a gap may remain.
 */
export function lineageForUnit(store: LookupStore, unitId: string): LineageSegment[] {
  const seed = store.index.units[unitId];
  if (!seed) return [];
  const seedSeg = segmentFromEntry(unitId, seed, store.index);
  if (seed.vf == null || seed.vt == null || !isUsableSeat(seed.seat)) {
    return [seedSeg];
  }
  const out: LineageSegment[] = [seedSeg];
  for (const [id, entry] of Object.entries(store.index.units)) {
    if (id === unitId) continue;
    if (seed.level) {
      if (entry.level !== seed.level) continue;
    } else {
      continue;
    }
    if (entry.vf == null || entry.vt == null) continue;
    if (!isUsableSeat(entry.seat)) continue;
    if (haversineMeters(seed.seat, entry.seat) > SEAT_LINEAGE_METERS) continue;
    if (yearWindowsOverlap(seed.vf, seed.vt, entry.vf, entry.vt)) continue;
    out.push(segmentFromEntry(id, entry, store.index));
  }
  out.sort((a, b) => {
    const af = a.vf ?? Number.POSITIVE_INFINITY;
    const bf = b.vf ?? Number.POSITIVE_INFINITY;
    if (af !== bf) return af - bf;
    return a.unitId.localeCompare(b.unitId);
  });
  return out;
}

export function parentChainAtYear(
  store: LookupStore,
  unitId: string,
  t: number,
): ParentChainStep[] | null {
  const entry = store.index.units[unitId];
  if (!entry || !unitActiveAt(entry, t)) return null;
  const steps: ParentChainStep[] = [];
  const pushId = (id: string | null) => {
    if (!id) return;
    const e = store.index.units[id];
    if (!e) return;
    steps.push({
      unitId: id,
      name: e.name,
      level: e.level ?? 'unknown',
      placeId: e.placeId ?? null,
      modernName: modernNameForPlace(store.index, e.placeId),
    });
  };
  // Self first, then r2, then r1 (DESIGN ParentStairs bottom-up).
  steps.push({
    unitId,
    name: entry.name,
    level: entry.level ?? 'unknown',
    placeId: entry.placeId ?? null,
    modernName: modernNameForPlace(store.index, entry.placeId),
  });
  if (entry.level === 'county') {
    pushId(parentUnitIdAt(entry, store.index, t, 'r2'));
    pushId(parentUnitIdAt(entry, store.index, t, 'r1'));
  } else if (entry.level === 'r2') {
    pushId(parentUnitIdAt(entry, store.index, t, 'r1'));
  } else if (entry.level === 'r1') {
    // no higher admin dissolve parent in index
  } else {
    pushId(parentUnitIdAt(entry, store.index, t, 'r2'));
    pushId(parentUnitIdAt(entry, store.index, t, 'r1'));
  }
  return steps;
}

function yearsAbut(aVt: number | null | undefined, bVf: number | null | undefined): boolean {
  if (aVt == null || bVf == null) return false;
  return aVt === bVf;
}

/** Rename chips: abutting same-level seat-lineage members with different names. */
export function deriveRenameChanges(lineage: readonly LineageSegment[]): DerivedChange[] {
  const changes: DerivedChange[] = [];
  const sorted = [...lineage].sort((a, b) => {
    const af = a.vf ?? 0;
    const bf = b.vf ?? 0;
    if (af !== bf) return af - bf;
    return a.unitId.localeCompare(b.unitId);
  });
  for (let i = 0; i < sorted.length; i += 1) {
    for (let j = 0; j < sorted.length; j += 1) {
      if (i === j) continue;
      const a = sorted[i]!;
      const b = sorted[j]!;
      if (!yearsAbut(a.vt, b.vf)) continue;
      if (a.name === b.name) continue;
      const year = b.vf!;
      changes.push({
        id: `chg:rename:${a.unitId}:${b.unitId}:${year}`,
        kind: 'rename',
        year,
        from: [a.unitId],
        to: [b.unitId],
        note: `${a.name}→${b.name}`,
        derivedFrom: 'seat-lineage-abut',
      });
    }
  }
  changes.sort((a, b) => a.year - b.year || a.id.localeCompare(b.id));
  return changes;
}

/** Reparent chips from sourced parent-link boundaries on one unit. */
export function deriveReparentChanges(
  unitId: string,
  entry: UnitIndexEntry,
  index: UnitIndex,
): DerivedChange[] {
  const links = [...entry.parents].sort((a, b) => a.from - b.from || a.to - b.to);
  if (links.length < 2) return [];
  const changes: DerivedChange[] = [];
  for (let i = 0; i < links.length - 1; i += 1) {
    const cur = links[i]!;
    // Find next link that starts at/after cur.to with a different parent id
    for (let j = i + 1; j < links.length; j += 1) {
      const nxt = links[j]!;
      if (nxt.id === cur.id) continue;
      if (nxt.from !== cur.to) continue;
      const fromName = index.units[cur.id]?.name ?? cur.id;
      const toName = index.units[nxt.id]?.name ?? nxt.id;
      changes.push({
        id: `chg:reparent:${unitId}:${cur.id}:${nxt.id}:${nxt.from}`,
        kind: 'reparent',
        year: nxt.from,
        from: [cur.id],
        to: [nxt.id],
        note: `改隶 ${fromName}→${toName}`,
        derivedFrom: 'parent-link-boundary',
      });
      break;
    }
  }
  return changes;
}

export function findHomonyms(store: LookupStore, unitId: string): HomonymHit[] {
  const seed = store.index.units[unitId];
  if (!seed) return [];
  const out: HomonymHit[] = [];
  for (const [id, entry] of Object.entries(store.index.units)) {
    if (id === unitId) continue;
    if (entry.name !== seed.name) continue;
    let seatDistanceM: number | null = null;
    let differentPlace = false;
    if (isUsableSeat(seed.seat) && isUsableSeat(entry.seat)) {
      seatDistanceM = haversineMeters(seed.seat, entry.seat);
      if (seatDistanceM > SEAT_LINEAGE_METERS) differentPlace = true;
    } else if (seed.placeId && entry.placeId && seed.placeId !== entry.placeId) {
      differentPlace = true;
    } else if (isUsableSeat(seed.seat) !== isUsableSeat(entry.seat)) {
      // one has seat, other doesn't — treat as different only if placeIds differ when both set
      differentPlace = Boolean(seed.placeId && entry.placeId && seed.placeId !== entry.placeId);
    } else if (!isUsableSeat(seed.seat) && !isUsableSeat(entry.seat)) {
      // no seats: require distinct placeIds
      differentPlace = Boolean(seed.placeId && entry.placeId && seed.placeId !== entry.placeId);
    }
    // Same seat (附郭 duplicate name) is not 同名异地
    if (!differentPlace) continue;
    out.push({
      unitId: id,
      name: entry.name,
      level: entry.level ?? 'unknown',
      vf: entry.vf ?? null,
      vt: entry.vt ?? null,
      placeId: entry.placeId ?? null,
      modernName: modernNameForPlace(store.index, entry.placeId),
      seat: entry.seat ?? null,
      seatDistanceM,
    });
  }
  out.sort((a, b) => a.unitId.localeCompare(b.unitId));
  return out;
}

/**
 * 同地异名: other units at same usable seat (≤500 m), different name,
 * overlapping half-open window with seed (or with t when provided).
 */
export function findSamePlaceDifferentNames(
  store: LookupStore,
  unitId: string,
  t?: number,
): SamePlaceDifferentName[] {
  const seed = store.index.units[unitId];
  if (!seed || !isUsableSeat(seed.seat)) return [];
  const out: SamePlaceDifferentName[] = [];
  for (const [id, entry] of Object.entries(store.index.units)) {
    if (id === unitId) continue;
    if (entry.name === seed.name) continue;
    if (seed.level && entry.level && entry.level !== seed.level) continue;
    if (!isUsableSeat(entry.seat)) continue;
    if (haversineMeters(seed.seat, entry.seat) > SEAT_LINEAGE_METERS) continue;
    const svf = seed.vf;
    const svt = seed.vt;
    const evf = entry.vf;
    const evt = entry.vt;
    if (svf == null || svt == null || evf == null || evt == null) continue;
    const overlap = Math.max(svf, evf) < Math.min(svt, evt);
    if (!overlap) continue;
    if (t != null) {
      if (!(evf <= t && t < evt)) continue;
      if (!(svf <= t && t < svt)) continue;
    }
    out.push({
      unitId: id,
      name: entry.name,
      level: entry.level ?? 'unknown',
      vf: entry.vf ?? null,
      vt: entry.vt ?? null,
      placeId: entry.placeId ?? null,
      modernName: modernNameForPlace(store.index, entry.placeId),
    });
  }
  out.sort((a, b) => a.unitId.localeCompare(b.unitId));
  return out;
}

export function lookupEntity(store: LookupStore, query: EntityLookupQuery): EntityLookupResult {
  const { id, t } = query;
  const entry = store.index.units[id] ?? null;
  if (!entry) {
    return {
      id,
      found: false,
      entry: null,
      lineage: [],
      parentChainAtT: null,
      parentLinks: [],
      changes: [],
      homonyms: [],
      samePlaceDifferentNames: [],
    };
  }
  const lineage = lineageForUnit(store, id);
  const renames = deriveRenameChanges(lineage);
  const reparents = deriveReparentChanges(id, entry, store.index);
  const changes = [...renames, ...reparents].sort(
    (a, b) => a.year - b.year || a.id.localeCompare(b.id),
  );
  return {
    id,
    found: true,
    entry,
    lineage,
    parentChainAtT: t == null ? null : parentChainAtYear(store, id, t),
    parentLinks: entry.parents,
    changes,
    homonyms: findHomonyms(store, id),
    samePlaceDifferentNames: findSamePlaceDifferentNames(store, id, t),
  };
}

/** Convenience label helper for callers assembling UI strings. */
export function formatHitLabel(hit: UnitHit): string {
  return formatUnitLabel(hit.name, hit.modernName);
}
