import type { DerivedChangeKind } from '@/workers/lookup-types';

export type CompareSubMode = 'swipe' | 'side' | 'ghost' | 'diff';

/** Display kinds: derived rename/reparent + honest unchanged; create/split/merge/abolish absent until UnitChange. */
export type DiffListKind = DerivedChangeKind | 'unchanged';

export type DiffListItem = {
  id: string;
  kind: DiffListKind;
  year: number | null;
  /** Label e.g. 浚仪县→祥符县 */
  label: string;
  fromIds: string[];
  toIds: string[];
  fromName: string;
  toName: string;
  /** Seat used for flyTo when known. */
  seat: { lng: number; lat: number } | null;
  note?: string;
  derivedFrom?: string;
  /** Geometry hint only: area delta not computed without faces → null. */
  boundaryHint: 'unknown' | 'approx-same' | 'changed';
};

export type DiffResult = {
  yearA: number;
  yearB: number;
  level: string;
  items: DiffListItem[];
  counts: Record<DiffListKind, number>;
  /** Honest: kinds not produced because UnitChange products are absent. */
  missingKinds: Array<'create' | 'split' | 'merge' | 'abolish'>;
};
