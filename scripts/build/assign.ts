/**
 * M2 2.3 assign.ts — fill parents / regimeId and emit CountyYearSegment.
 *
 * HARD RULE (TASKS 2.3): this module must NOT read any CHGIS face / polygon dump /
 * geojson geometry. `within` is inferred only from TGAZ/CBDB affiliation chains
 * and same-parent sibling counties. CHGIS IoU belongs in chgis-compare.ts only.
 *
 * Licence: TGAZ BY-NC / CBDB BY-NC-SA → admin only. Never write to core.
 */

import fs from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import type { CountyYearSegment, SourceRef, UnitChange, UnitVersion } from '../../schema/types';
import {
  TGAZ_LICENSE,
  clipToMvpRange,
  confidenceForRelation,
  presentPlaceIdFromText,
  tgazClosedToHalfOpen,
  unitIdFromTgaz,
  unitIdSynthetic,
} from './units-lib';
import type { PatchesFile, ReviewQueueRow, UnitParentPatch } from './units-types';
import type { TgazPartOfEdge, TgazPlaceRecord } from './units';

/** Banned substrings for CHGIS geometry paths — used by tests and a runtime guard. */
export const ASSIGN_BANNED_CHGIS_PATH_MARKERS = [
  'chgis-v6',
  'chgis/',
  'CHGIS',
  '.shp',
  'time_pref_pgn',
  'v6_time_pref',
] as const;

/**
 * Runtime guard: refuse to open anything that looks like a CHGIS face path.
 * assign.ts itself never calls this with a CHGIS path; tests assert the source
 * text also contains no such imports.
 */
export function assertNotChgisGeometryPath(filePath: string): void {
  const normalized = filePath.replace(/\\/g, '/');
  for (const marker of ASSIGN_BANNED_CHGIS_PATH_MARKERS) {
    if (normalized.includes(marker)) {
      throw new Error(`assign.ts 禁止读取 CHGIS 面路径（TASKS 2.3）：拒绝 ${filePath}`);
    }
  }
}

export function loadPatches(dir: string = path.join('data-src', 'patches')): UnitParentPatch[] {
  if (!fs.existsSync(dir)) return [];
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.yaml') || f.endsWith('.yml'));
  const all: UnitParentPatch[] = [];
  for (const file of files) {
    const full = path.join(dir, file);
    assertNotChgisGeometryPath(full);
    const text = fs.readFileSync(full, 'utf8');
    const parsed = parseYaml(text) as PatchesFile;
    if (!parsed || !Array.isArray(parsed.patches)) {
      throw new Error(`补丁文件格式错误（需要 patches: []）：${full}`);
    }
    for (const patch of parsed.patches) {
      validatePatch(patch, full);
      all.push(patch);
    }
  }
  return all;
}

export function validatePatch(patch: UnitParentPatch, fileHint: string): void {
  if (!patch.id) throw new Error(`${fileHint}: 补丁缺少 id`);
  if (!patch.childTgazId || !/^hvd_\d+$/.test(patch.childTgazId)) {
    throw new Error(`${fileHint}: 补丁 ${patch.id} 缺少合法 childTgazId`);
  }
  if (!patch.parentName) throw new Error(`${fileHint}: 补丁 ${patch.id} 缺少 parentName`);
  if (!Number.isFinite(patch.from) || !Number.isFinite(patch.to) || patch.from >= patch.to) {
    throw new Error(`${fileHint}: 补丁 ${patch.id} 年份区间非法（需半开 from < to）`);
  }
  if (!Array.isArray(patch.sources) || patch.sources.length === 0) {
    throw new Error(
      `${fileHint}: 补丁 ${patch.id} 无出处 — 每条补丁必须带 sources（正史/谭图/TGAZ/CBDB/通史卷页）`,
    );
  }
  for (const src of patch.sources) {
    if (!src.id || !src.license) {
      throw new Error(`${fileHint}: 补丁 ${patch.id} 的 source 缺少 id 或 license`);
    }
  }
}

interface ParentEdge {
  parentId: string;
  from: number;
  to: number;
  confidence: 'high' | 'medium' | 'low' | 'none';
  source: SourceRef;
}

function partOfToEdges(partOf: TgazPartOfEdge[]): Map<string, ParentEdge[]> {
  const map = new Map<string, ParentEdge[]>();
  for (const edge of partOf) {
    const { from, to } = tgazClosedToHalfOpen(edge.beginYear, edge.endYear);
    const clipped = clipToMvpRange(from, to);
    if (!clipped) continue;
    const list = map.get(edge.childSysId) ?? [];
    list.push({
      parentId: unitIdFromTgaz(edge.parentSysId),
      from: clipped.from,
      to: clipped.to,
      confidence: 'high',
      source: {
        id: 'tgaz',
        locator: `part_of:${edge.childSysId}→${edge.parentSysId}`,
        license: TGAZ_LICENSE,
        kind: 'dataset',
      },
    });
    map.set(edge.childSysId, list);
  }
  return map;
}

function applyPatchesToEdges(
  edgeMap: Map<string, ParentEdge[]>,
  patches: UnitParentPatch[],
  syntheticParents: Map<string, { name: string; sources: SourceRef[] }>,
): void {
  for (const patch of patches) {
    const clipped = clipToMvpRange(patch.from, patch.to);
    if (!clipped) continue;
    const parentId = patch.parentTgazId
      ? unitIdFromTgaz(patch.parentTgazId)
      : unitIdSynthetic(
          patch.id
            .replace(/^patch:/, '')
            .replace(/[^a-z0-9-]/gi, '-')
            .toLowerCase(),
        );
    if (!patch.parentTgazId) {
      syntheticParents.set(parentId, { name: patch.parentName, sources: patch.sources });
    }
    const list = edgeMap.get(patch.childTgazId) ?? [];
    list.push({
      parentId,
      from: clipped.from,
      to: clipped.to,
      confidence: 'medium',
      source: patch.sources[0]!,
    });
    edgeMap.set(patch.childTgazId, list);
  }
}

/** Same-parent sibling lookup for within inference (no geometry). */
function siblingsByParentYear(
  edgeMap: Map<string, ParentEdge[]>,
  placesBySysId: Map<string, TgazPlaceRecord>,
): Map<string, string[]> {
  // key: `${parentId}@${year}` → child sys ids (county level)
  const index = new Map<string, string[]>();
  for (const [childSys, edges] of edgeMap) {
    const place = placesBySysId.get(childSys);
    if (!place || place.generic !== '县') continue;
    for (const e of edges) {
      for (let y = e.from; y < e.to; y += 1) {
        const key = `${e.parentId}@${y}`;
        const list = index.get(key) ?? [];
        list.push(childSys);
        index.set(key, list);
      }
    }
  }
  return index;
}

export interface AssignResult {
  versions: UnitVersion[];
  segments: CountyYearSegment[];
  changes: UnitChange[];
  reviewQueue: ReviewQueueRow[];
  syntheticParentCount: number;
}

/**
 * Assign parents and emit CountyYearSegment rows.
 * Without M2 2.4 ADM2 blocks, segments are seat/present_loc keyed stubs for
 * coverage & review — not dissolve products (those are 2.5).
 */
export function assignUnits(args: {
  versions: UnitVersion[];
  changes: UnitChange[];
  partOf: TgazPartOfEdge[];
  placesBySysId: Map<string, TgazPlaceRecord>;
  patches?: UnitParentPatch[];
}): AssignResult {
  const patches = args.patches ?? [];
  const edgeMap = partOfToEdges(args.partOf);
  const syntheticParents = new Map<string, { name: string; sources: SourceRef[] }>();
  applyPatchesToEdges(edgeMap, patches, syntheticParents);

  const reviewQueue: ReviewQueueRow[] = [];
  const versions = args.versions.map((v) => ({ ...v, parents: [...v.parents] }));

  for (const v of versions) {
    if (!v.tgazId) continue;
    const edges = edgeMap.get(v.tgazId) ?? [];
    v.parents = edges.map((e) => ({
      id: e.parentId,
      from: e.from,
      to: e.to,
      confidence: e.confidence,
      source: e.source,
    }));
    if (v.parents.length === 0) {
      v.confidence = 'low';
      if (v.level === 'county' || v.level === 'r2') {
        reviewQueue.push({
          kind: 'missing-parent',
          id: v.id,
          detail: `${v.name} (${v.tgazId}) 在 MVP_RANGE 内无 part_of/补丁上级`,
        });
      }
    }
    // regimeId: only stamp a patch regimeId when it fully covers this unsplit
    // UnitVersion. A partial overlap (e.g. parent patch [907, 1288) vs product
    // span [907, 1368)) must not paint later years. This ticket does not split
    // versions by regime; leave regime:unassigned rather than invent years.
    const vf = v.validFrom ?? 0;
    const vt = v.validTo ?? 0;
    const covering = patches.find(
      (p) => p.childTgazId === v.tgazId && p.regimeId && p.from <= vf && p.to >= vt,
    );
    if (covering?.regimeId) {
      v.regimeId = covering.regimeId;
    }
    // missing-regime 不全量入队（宁少勿多）：待 part_of 上溯/补丁明确后再审。
  }

  // Seat-based CountyYearSegment stubs (no CHGIS, no ADM2 dissolve)
  const segments: CountyYearSegment[] = [];
  for (const v of versions) {
    if (v.level !== 'county') continue;
    if (v.validFrom == null || v.validTo == null) continue;
    const placeId = v.present
      ? presentPlaceIdFromText(v.present)
      : `place:unit-seat-${v.tgazId ?? v.id}`;
    const parentChain = v.parents.map((p) => p.id);
    const relation = v.seat ? 'seat' : parentChain.length > 0 ? 'within' : 'regime-only';
    segments.push({
      placeId,
      vf: v.validFrom,
      vt: v.validTo,
      units: [{ unitId: v.id, areaShare: 1 }],
      relation,
      parentChain,
      regimeId: v.regimeId,
      confidence: confidenceForRelation(relation),
    });
  }

  // Sibling within hints → review only when a county has parents but no present_loc
  void siblingsByParentYear; // available for future within expansion; no geom

  // Reparent UnitChange seeds from patch edges
  const changes = [...args.changes];
  for (const patch of patches) {
    const clipped = clipToMvpRange(patch.from, patch.to);
    if (!clipped) continue;
    changes.push({
      id: `uchg:reparent-${patch.id}`,
      date: { y: clipped.from, precision: 'year' },
      kind: 'reparent',
      from: [unitIdFromTgaz(patch.childTgazId)],
      to: [unitIdFromTgaz(patch.childTgazId)],
      note: `补丁上级→${patch.parentName}`.slice(0, 60),
      sources: patch.sources,
    });
  }

  return {
    versions,
    segments,
    changes,
    reviewQueue,
    syntheticParentCount: syntheticParents.size,
  };
}

export function writeAssignOutputs(
  outDir: string,
  result: AssignResult,
): { versionsPath: string; segmentsPath: string; changesPath: string } {
  fs.mkdirSync(outDir, { recursive: true });
  const versionsPath = path.join(outDir, 'unit-versions.json');
  const segmentsPath = path.join(outDir, 'county-year-segments.json');
  const changesPath = path.join(outDir, 'unit-changes.json');
  fs.writeFileSync(versionsPath, `${JSON.stringify(result.versions, null, 2)}\n`, 'utf8');
  fs.writeFileSync(segmentsPath, `${JSON.stringify(result.segments, null, 2)}\n`, 'utf8');
  fs.writeFileSync(changesPath, `${JSON.stringify(result.changes, null, 2)}\n`, 'utf8');
  return { versionsPath, segmentsPath, changesPath };
}
