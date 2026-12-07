/**
 * M2 2.7 — lookup worker message protocol and result types.
 * UI panels (2.8) consume these shapes; this ticket only assembles data.
 */

import type { UnitIndex, UnitIndexEntry, UnitParentLink } from '../map/unit-index';

/** Sourced dissolve face for point-in-polygon (county / r2 / r1). */
export type DissolveFace = {
  unitId: string;
  level: 'county' | 'r2' | 'r1' | string;
  vf: number;
  vt: number;
  placeId?: string | null;
  /** Stamped on the sourced face when present; never invented here. */
  regimeId?: string | null;
  fid?: number | string;
  /** [minLng, minLat, maxLng, maxLat] */
  bbox: [number, number, number, number];
  /**
   * Polygon rings: outer then holes. Coordinates are [lng, lat].
   * MultiPolygon is flattened to one face per polygon part with the same props.
   */
  rings: [number, number][][];
};

export type UnitHit = {
  unitId: string;
  level: string;
  name: string;
  vf: number | null;
  vt: number | null;
  placeId?: string | null;
  modernName?: string | null;
  fid?: number | string | null;
  /** From the matched dissolve face only. */
  regimeId?: string | null;
  seat?: { lng: number; lat: number } | null;
};

export type PointLookupQuery = {
  lng: number;
  lat: number;
  /** Product year; half-open windows [vf, vt). */
  t: number;
};

export type PointLookupResult = {
  lng: number;
  lat: number;
  t: number;
  /** Sourced unit at each dissolve level; null = honest empty (no face). */
  units: {
    county: UnitHit | null;
    r2: UnitHit | null;
    r1: UnitHit | null;
  };
  /**
   * Regime id only when stamped on a matched face (prefer finest level).
   * Never from an invented regime polygon.
   */
  regimeId: string | null;
};

export type LineageSegment = {
  unitId: string;
  name: string;
  level: string;
  vf: number | null;
  vt: number | null;
  placeId?: string | null;
  modernName?: string | null;
  seat?: { lng: number; lat: number } | null;
};

export type ParentChainStep = {
  unitId: string;
  name: string;
  level: string;
  placeId?: string | null;
  modernName?: string | null;
};

export type DerivedChangeKind = 'rename' | 'reparent';

/**
 * Read-only change chips derived from sourced unit-index windows.
 * split/merge/etc. are omitted until UnitChange products exist.
 */
export type DerivedChange = {
  id: string;
  kind: DerivedChangeKind;
  /** Year of the boundary (product half-open: end of previous / start of next). */
  year: number;
  from: string[];
  to: string[];
  note?: string;
  /** How this chip was derived; never claims unsourced chronicle text. */
  derivedFrom: 'seat-lineage-abut' | 'parent-link-boundary';
};

export type HomonymHit = {
  unitId: string;
  name: string;
  level: string;
  vf: number | null;
  vt: number | null;
  placeId?: string | null;
  modernName?: string | null;
  seat?: { lng: number; lat: number } | null;
  /** Distance in meters when both seats are known; null otherwise. */
  seatDistanceM: number | null;
};

export type SamePlaceDifferentName = {
  unitId: string;
  name: string;
  level: string;
  vf: number | null;
  vt: number | null;
  placeId?: string | null;
  modernName?: string | null;
};

export type EntityLookupQuery = {
  id: string;
  /** Optional year for parent chain / same-place filter. */
  t?: number;
};

export type EntityLookupResult = {
  id: string;
  found: boolean;
  entry: UnitIndexEntry | null;
  /** Same-level seat-near name versions (DESIGN NameLineageSwimlane data). */
  lineage: LineageSegment[];
  /** Walk county→r2→r1 at t when t is provided and entry is active. */
  parentChainAtT: ParentChainStep[] | null;
  /** Raw sourced parent links on the entry. */
  parentLinks: UnitParentLink[];
  changes: DerivedChange[];
  /** Same historical name, different place (seat > merge threshold or distinct placeId). */
  homonyms: HomonymHit[];
  /** Overlapping same-seat different names (e.g. 附郭); empty when not encoded. */
  samePlaceDifferentNames: SamePlaceDifferentName[];
};

/** In-memory store for queries. Faces optional — without them point lookup is always empty. */
export type LookupStore = {
  index: UnitIndex;
  faces: DissolveFace[];
};

export type LookupWorkerRequest =
  | { type: 'init'; requestId: string; store: LookupStore }
  | { type: 'point'; requestId: string; query: PointLookupQuery }
  | { type: 'entity'; requestId: string; query: EntityLookupQuery };

export type LookupWorkerResponse =
  | { type: 'ready'; requestId: string }
  | { type: 'point-result'; requestId: string; result: PointLookupResult }
  | { type: 'entity-result'; requestId: string; result: EntityLookupResult }
  | { type: 'error'; requestId: string; message: string };
