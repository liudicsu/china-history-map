/**
 * M2 2.6 selection: click select, re-click roll-up, Alt+click drill, overlap list.
 * Parent links must be sourced — never invent membership.
 */
import {
  formatUnitLabel,
  historicalNameForUnit,
  immediateParentId,
  modernNameForPlace,
  type UnitIndex,
} from './unit-index';

export type AdminFeatureHit = {
  fid: number | string;
  unitId: string;
  level: 'county' | 'r2' | 'r1' | string;
  placeId?: string | null;
  vf?: number;
  vt?: number;
  sourceLayer?: string;
};

export type AdminSelectionItem = {
  unitId: string;
  fid: number | string;
  level: string;
  label: string;
  placeId?: string | null;
};

export type AdminSelectionState = {
  items: AdminSelectionItem[];
  /** Index into items for the active pick when overlap. */
  activeIndex: number;
};

export function hitFromFeatureProps(
  props: Record<string, unknown> | null | undefined,
  sourceLayer?: string,
): AdminFeatureHit | null {
  if (!props) return null;
  const unitId = props.unitId;
  if (typeof unitId !== 'string' || !unitId) return null;
  const fid = props.fid ?? props.id;
  if (fid == null) return null;
  const level = (typeof props.level === 'string' && props.level) || sourceLayer || 'county';
  const placeId = typeof props.placeId === 'string' ? props.placeId : null;
  return {
    fid: fid as number | string,
    unitId,
    level,
    placeId,
    vf: typeof props.vf === 'number' ? props.vf : undefined,
    vt: typeof props.vt === 'number' ? props.vt : undefined,
    sourceLayer,
  };
}

export function labelForHit(hit: AdminFeatureHit, index: UnitIndex | null): string {
  const hist = historicalNameForUnit(index, hit.unitId) ?? hit.unitId.replace(/^unit:(hvd_)?/, '');
  const modern = modernNameForPlace(index, hit.placeId);
  return formatUnitLabel(hist, modern);
}

export function selectionItemFromHit(
  hit: AdminFeatureHit,
  index: UnitIndex | null,
): AdminSelectionItem {
  return {
    unitId: hit.unitId,
    fid: hit.fid,
    level: hit.level,
    label: labelForHit(hit, index),
    placeId: hit.placeId,
  };
}

/** Dedupe overlap hits by unitId, preserve order (topmost first). */
export function uniqueHits(hits: AdminFeatureHit[]): AdminFeatureHit[] {
  const seen = new Set<string>();
  const out: AdminFeatureHit[] = [];
  for (const h of hits) {
    if (seen.has(h.unitId)) continue;
    seen.add(h.unitId);
    out.push(h);
  }
  return out;
}

export function buildSelectionFromHits(
  hits: AdminFeatureHit[],
  index: UnitIndex | null,
): AdminSelectionState | null {
  const unique = uniqueHits(hits);
  if (unique.length === 0) return null;
  return {
    items: unique.map((h) => selectionItemFromHit(h, index)),
    activeIndex: 0,
  };
}

/**
 * Re-click on already-selected unit → roll up to sourced parent.
 * Returns null if no sourced parent in force at year.
 */
export function rollUpSelection(
  current: AdminSelectionState,
  index: UnitIndex | null,
  year: number,
): AdminSelectionState | null {
  const active = current.items[current.activeIndex];
  if (!active || !index) return null;
  const entry = index.units[active.unitId];
  const parentId = immediateParentId(entry, index, year);
  if (!parentId) return null;
  const parent = index.units[parentId];
  if (!parent) return null;
  const label = formatUnitLabel(parent.name, null);
  return {
    items: [
      {
        unitId: parentId,
        fid: parentId,
        level: parent.level ?? 'r2',
        label,
        placeId: null,
      },
    ],
    activeIndex: 0,
  };
}

/**
 * Alt+click drill: among hits, prefer a child level of the current selection.
 * If no current selection, pick the finest hit (county > r2 > r1).
 */
export function drillSelection(
  hits: AdminFeatureHit[],
  current: AdminSelectionState | null,
  index: UnitIndex | null,
  year: number,
): AdminSelectionState | null {
  const unique = uniqueHits(hits);
  if (unique.length === 0) return null;
  if (!current) {
    const ordered = [...unique].sort((a, b) => levelRank(a.level) - levelRank(b.level));
    return buildSelectionFromHits(ordered, index);
  }
  const active = current.items[current.activeIndex];
  if (!active || !index) return buildSelectionFromHits(unique, index);
  // Prefer hits whose immediate parent is the active unit
  const children = unique.filter((h) => {
    const entry = index.units[h.unitId];
    return immediateParentId(entry, index, year) === active.unitId;
  });
  if (children.length > 0) return buildSelectionFromHits(children, index);
  // Else finest among hits
  const ordered = [...unique].sort((a, b) => levelRank(a.level) - levelRank(b.level));
  return buildSelectionFromHits(ordered, index);
}

function levelRank(level: string): number {
  if (level === 'county') return 0;
  if (level === 'r2') return 1;
  if (level === 'r1') return 2;
  return 3;
}

export function activeItem(state: AdminSelectionState | null): AdminSelectionItem | null {
  if (!state) return null;
  return state.items[state.activeIndex] ?? null;
}

/** True when re-clicking the already-selected unit (same unitId). */
export function isReselectSameUnit(
  current: AdminSelectionState | null,
  hit: AdminFeatureHit | null,
): boolean {
  if (!current || !hit) return false;
  const active = activeItem(current);
  return active?.unitId === hit.unitId;
}
