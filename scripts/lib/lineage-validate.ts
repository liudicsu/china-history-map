/**
 * M2 2.10 — lineage validation helpers (TASKS).
 * Reuses TR-154 lookup lineage rules: same level, usable seat ≤500 m,
 * half-open windows that do not overlap the seed (附郭 stay out of lineage).
 */
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import type { UnitIndex, UnitIndexEntry } from '../../src/map/unit-index';
import {
  createLookupStore,
  lineageForUnit,
  yearWindowsOverlap,
} from '../../src/workers/lookup-query';
import type { Issue } from './issues';
import type { SourceRef, UnitVersion } from '../../schema/types';

export const UNIT_VERSIONS_REL = 'data-build/admin/units/unit-versions.json';
export const UNIT_INDEX_REL = 'public/data/admin/unit-index.json';
export const UNITS_EXPECT_REL = 'tests/fixtures/units-expect.json';

export type UnitsExpectFile = {
  entries: Array<{
    tgazId: string;
    name: string;
    from: number;
    to: number;
    level?: string;
    sources: SourceRef[];
  }>;
};

export type LineageValidateOptions = {
  rootDir: string;
  /** When true, also scan every unit for name-overlap + parent coverage (may fail on current TGAZ debt).
   *  Sources ≥ 1 are always checked for all versions when unit-versions.json is present. */
  all?: boolean;
};

export type LineageValidateResult = {
  issues: Issue[];
  skipped: boolean;
  skipReason?: string;
  stats: {
    versions: number;
    indexUnits: number;
    expectSeeds: number;
  };
};

function issue(file: string, path: string, message: string): Issue {
  return { level: 'error', file, path, message };
}

export function loadUnitVersions(rootDir: string): UnitVersion[] | null {
  const path = join(rootDir, UNIT_VERSIONS_REL);
  if (!existsSync(path)) return null;
  const raw = JSON.parse(readFileSync(path, 'utf8')) as unknown;
  if (!Array.isArray(raw)) return null;
  return raw as UnitVersion[];
}

export function loadUnitIndexFile(rootDir: string): UnitIndex | null {
  const path = join(rootDir, UNIT_INDEX_REL);
  if (!existsSync(path)) return null;
  const raw = JSON.parse(readFileSync(path, 'utf8')) as UnitIndex;
  if (raw?.schema !== 'unit-index/1' || !raw.units) return null;
  return raw;
}

export function loadUnitsExpect(rootDir: string): UnitsExpectFile {
  const path = join(rootDir, UNITS_EXPECT_REL);
  return JSON.parse(readFileSync(path, 'utf8')) as UnitsExpectFile;
}

export function unitIdFromTgaz(tgazId: string): string {
  return tgazId.startsWith('unit:') ? tgazId : `unit:${tgazId}`;
}

/** Parent-link graph cycles (directed child → parent). */
export function findParentCycles(index: UnitIndex): string[][] {
  const graph = new Map<string, string[]>();
  for (const [id, entry] of Object.entries(index.units)) {
    graph.set(
      id,
      (entry.parents ?? []).map((p) => p.id),
    );
  }
  const WHITE = 0;
  const GRAY = 1;
  const BLACK = 2;
  const color = new Map<string, number>();
  const cycles: string[][] = [];

  const dfs = (node: string, stack: string[]) => {
    color.set(node, GRAY);
    for (const next of graph.get(node) ?? []) {
      const c = color.get(next) ?? WHITE;
      if (c === GRAY) {
        const i = stack.indexOf(next);
        cycles.push(i >= 0 ? [...stack.slice(i), next] : [node, next]);
        continue;
      }
      if (c === WHITE) dfs(next, [...stack, next]);
    }
    color.set(node, BLACK);
  };

  for (const id of graph.keys()) {
    if ((color.get(id) ?? WHITE) === WHITE) dfs(id, [id]);
  }
  return cycles;
}

/**
 * Same 通名版本 (same full name) must not overlap inside a name-lineage.
 * Uses lineageForUnit so concurrent 附郭 (different 专名, overlapping windows)
 * are never co-members — they belong in samePlaceDifferentNames.
 */
export function findSameNameOverlapsInLineage(
  index: UnitIndex,
  seedIds: Iterable<string>,
): Array<{ seedId: string; a: string; b: string; name: string }> {
  const store = createLookupStore(index, []);
  const out: Array<{ seedId: string; a: string; b: string; name: string }> = [];
  for (const seedId of seedIds) {
    if (!index.units[seedId]) continue;
    const lineage = lineageForUnit(store, seedId);
    for (let i = 0; i < lineage.length; i += 1) {
      for (let j = i + 1; j < lineage.length; j += 1) {
        const a = lineage[i]!;
        const b = lineage[j]!;
        if (a.name !== b.name) continue;
        if (a.vf == null || a.vt == null || b.vf == null || b.vt == null) continue;
        if (!yearWindowsOverlap(a.vf, a.vt, b.vf, b.vt)) continue;
        out.push({ seedId, a: a.unitId, b: b.unitId, name: a.name });
      }
    }
  }
  return out;
}

/** Each sourced parent-link interval must lie inside the parent unit's [vf, vt). */
export function findParentCoverageGaps(
  index: UnitIndex,
  childIds: Iterable<string>,
): Array<{
  childId: string;
  parentId: string;
  from: number;
  to: number;
  message: string;
  kind: 'orphan' | 'coverage';
}> {
  const out: Array<{
    childId: string;
    parentId: string;
    from: number;
    to: number;
    message: string;
    kind: 'orphan' | 'coverage';
  }> = [];
  for (const childId of childIds) {
    const child = index.units[childId];
    if (!child) continue;
    for (const link of child.parents ?? []) {
      const parent = index.units[link.id];
      if (!parent) {
        out.push({
          childId,
          parentId: link.id,
          from: link.from,
          to: link.to,
          message: `父单元 ${link.id} 不在 unit-index（orphan parent link）`,
          kind: 'orphan',
        });
        continue;
      }
      const pvf = parent.vf;
      const pvt = parent.vt;
      if (pvf == null || pvt == null) {
        out.push({
          childId,
          parentId: link.id,
          from: link.from,
          to: link.to,
          message: `父单元 ${link.id} 缺 vf/vt`,
          kind: 'coverage',
        });
        continue;
      }
      if (!(pvf <= link.from && link.to <= pvt)) {
        out.push({
          childId,
          parentId: link.id,
          from: link.from,
          to: link.to,
          message: `父链接 [${link.from},${link.to}) 未被父版本 [${pvf},${pvt}) 覆盖`,
          kind: 'coverage',
        });
      }
    }
  }
  return out;
}

export function findUnitsMissingSources(versions: UnitVersion[], onlyIds?: Set<string>): string[] {
  const missing: string[] = [];
  for (const v of versions) {
    if (onlyIds && !onlyIds.has(v.id)) continue;
    if (!Array.isArray(v.sources) || v.sources.length < 1) missing.push(v.id);
  }
  return missing;
}

/** 附郭 pairs: must not appear together in either unit's name lineage. */
export const FUGUO_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['unit:hvd_40079', 'unit:hvd_40081'], // 钱塘 / 仁和
  ['unit:hvd_40762', 'unit:hvd_40763'], // 山阴 / 会稽
];

export function findFuguoLineageLeakage(index: UnitIndex): Issue[] {
  const store = createLookupStore(index, []);
  const issues: Issue[] = [];
  for (const [a, b] of FUGUO_PAIRS) {
    if (!index.units[a] || !index.units[b]) continue;
    const linA = new Set(lineageForUnit(store, a).map((s) => s.unitId));
    const linB = new Set(lineageForUnit(store, b).map((s) => s.unitId));
    if (linA.has(b)) {
      issues.push(
        issue(
          UNIT_INDEX_REL,
          a,
          `附郭 ${index.units[a]!.name} lineage 不应包含并存 ${index.units[b]!.name}（同地异名，非同一通名版本）`,
        ),
      );
    }
    if (linB.has(a)) {
      issues.push(
        issue(
          UNIT_INDEX_REL,
          b,
          `附郭 ${index.units[b]!.name} lineage 不应包含并存 ${index.units[a]!.name}（同地异名，非同一通名版本）`,
        ),
      );
    }
  }
  return issues;
}

export function validateLineage(options: LineageValidateOptions): LineageValidateResult {
  const { rootDir, all = false } = options;
  const index = loadUnitIndexFile(rootDir);
  const versions = loadUnitVersions(rootDir);
  const issues: Issue[] = [];

  if (!index && !versions) {
    return {
      issues: [
        {
          level: 'warn',
          file: UNIT_INDEX_REL,
          path: '',
          message: `缺少 ${UNIT_INDEX_REL} 与 ${UNIT_VERSIONS_REL}；跳过 lineage 门禁`,
        },
      ],
      skipped: true,
      skipReason: 'missing-products',
      stats: { versions: 0, indexUnits: 0, expectSeeds: 0 },
    };
  }

  const expectFile = loadUnitsExpect(rootDir);
  const expectIds = new Set(
    expectFile.entries.map((e) => unitIdFromTgaz(e.tgazId)).filter((id) => index?.units[id]),
  );

  if (index) {
    for (const cycle of findParentCycles(index)) {
      issues.push(issue(UNIT_INDEX_REL, cycle.join('→'), `parent 图有环：${cycle.join(' → ')}`));
    }
    issues.push(...findFuguoLineageLeakage(index));

    const seeds = all ? Object.keys(index.units) : [...expectIds];
    for (const hit of findSameNameOverlapsInLineage(index, seeds)) {
      issues.push(
        issue(
          UNIT_INDEX_REL,
          hit.seedId,
          `同一 lineage 通名「${hit.name}」版本重叠：${hit.a} 与 ${hit.b}`,
        ),
      );
    }
    for (const gap of findParentCoverageGaps(index, seeds)) {
      issues.push({
        level: gap.kind === 'orphan' ? 'warn' : 'error',
        file: UNIT_INDEX_REL,
        path: `${gap.childId}→${gap.parentId}`,
        message: gap.message,
      });
    }
  } else {
    issues.push({
      level: 'warn',
      file: UNIT_INDEX_REL,
      path: '',
      message: `缺少 ${UNIT_INDEX_REL}；跳过环 / 通名重叠 / 父覆盖 / 附郭检查`,
    });
  }

  if (versions) {
    // Always check every version; --all does not gate this check.
    for (const id of findUnitsMissingSources(versions)) {
      issues.push(issue(UNIT_VERSIONS_REL, id, 'unit 缺少 sources（需要 ≥ 1）'));
    }
  } else {
    issues.push({
      level: 'warn',
      file: UNIT_VERSIONS_REL,
      path: '',
      message: `缺少 ${UNIT_VERSIONS_REL}；跳过 sources ≥ 1 检查`,
    });
  }

  return {
    issues,
    skipped: false,
    stats: {
      versions: versions?.length ?? 0,
      indexUnits: index ? Object.keys(index.units).length : 0,
      expectSeeds: expectIds.size,
    },
  };
}

export type { UnitIndex, UnitIndexEntry };
