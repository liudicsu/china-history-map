import type { SourceRef } from '../../schema/types';

/** One YAML patch entry under data-src/patches/*.yaml (DATA §3.3 §4). */
export interface UnitParentPatch {
  id: string;
  /** TGAZ sys_id of the child unit (required). */
  childTgazId: string;
  /** Display name of the parent (e.g. 开封府). */
  parentName: string;
  /** Optional TGAZ sys_id when known; otherwise a synthetic unit:x-* is minted. */
  parentTgazId?: string | null;
  /** Half-open [from, to) years for this parent edge. */
  from: number;
  to: number;
  /** Optional regime id hint for the patched span. */
  regimeId?: string;
  sources: SourceRef[];
}

export interface PatchesFile {
  patches: UnitParentPatch[];
}

export interface ReviewQueueRow {
  kind: string;
  id: string;
  detail: string;
  sources?: string;
}

/** Fixture expectation entry (tests/fixtures/units-expect.json). */
export interface UnitExpectEntry {
  tgazId: string;
  name: string;
  /** Half-open product years after MVP clip (or full clipped span). */
  from: number;
  to: number;
  level?: string;
  generic?: string;
  note?: string;
  sources: SourceRef[];
}
