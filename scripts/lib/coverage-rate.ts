/**
 * M2 coverage rate helpers (DATA §3.3 item 6 / TASKS 验收 M2 coverage.ts).
 *
 * Denominator = ADM2 bricks (2,391) × years. Numerator cells are only those
 * whose relation is `seat` or `within`. `inferred` / `regime-only` / missing
 * do not count. Southeast seven provinces (浙闽粤赣湘皖苏) carry the ≥80%
 * gate; national has no threshold.
 *
 * Year window for this accept metric: closed-inclusive 907 through 1279
 * (= half-open [907, 1280)). Distinct from MVP_RANGE [907, 1369).
 */
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import booleanPointInPolygon from '@turf/boolean-point-in-polygon';
import { point } from '@turf/helpers';
import type { CountyYearSegment, UnitVersion } from '../../schema/types';
import {
  assignBricksBySeat,
  buildLinkedBricks,
  clearConflictingAssignments,
  loadAdm2GeometryIndex,
  loadFilledCrosswalk,
  type BrickAssignment,
  type CrosswalkBrick,
  type LinkedBrick,
} from '../build/blocks';
import { loadAdm2Blocks } from '../build/places';
import type { Issue } from './issues';

/** Closed-inclusive accept window 907–1279 as half-open [from, to). */
export const COVERAGE_YEAR_FROM = 907;
export const COVERAGE_YEAR_TO_EXCL = 1280; // inclusive through 1279
export const COVERAGE_YEAR_COUNT = COVERAGE_YEAR_TO_EXCL - COVERAGE_YEAR_FROM; // 373

export const ADM2_BRICK_COUNT = 2391;

/** 浙闽粤赣湘皖苏 — GB/T 2260 province prefixes from place-crosswalk. */
export const SE_SEVEN_PROVINCE_PREFIXES = ['32', '33', '34', '35', '36', '43', '44'] as const;
export const SE_SEVEN_THRESHOLD = 0.8;

export const UNIT_VERSIONS_REL = 'data-build/admin/units/unit-versions.json';
export const SEGMENTS_REL = 'data-build/admin/units/county-year-segments.json';
export const CROSSWALK_REL = 'data-src/place-crosswalk.csv';
export const REPORT_REL = 'reports/m2-adm2-coverage.html';

export type CoverageRelation = 'seat' | 'within' | 'inferred' | 'regime-only' | 'missing';

export type BrickProvince = {
  shapeId: string;
  placeId: string | null;
  gbCode: string | null;
  provincePrefix: string | null;
  inSoutheastSeven: boolean;
};

export type CoverageSlice = {
  label: string;
  bricks: number;
  years: number;
  denominator: number;
  seatYears: number;
  withinYears: number;
  /** seat + within cell-years */
  numerator: number;
  rate: number;
};

export type CoverageRateResult = {
  yearFrom: number;
  yearToInclusive: number;
  yearCount: number;
  adm2Bricks: number;
  southeast: CoverageSlice;
  national: CoverageSlice;
  seatAssignments: number;
  withinAssignments: number;
  conflictCleared: number;
  skipped: boolean;
  skipReason?: string;
};

export function isSoutheastProvince(gbCode: string | null | undefined): boolean {
  if (!gbCode || gbCode.length < 2) return false;
  const prefix = gbCode.slice(0, 2);
  return (SE_SEVEN_PROVINCE_PREFIXES as readonly string[]).includes(prefix);
}

/** Merge half-open [vf,vt) intervals; return covered year count inside [clipFrom, clipTo). */
export function coveredYearsInWindow(
  intervals: ReadonlyArray<{ vf: number; vt: number }>,
  clipFrom: number = COVERAGE_YEAR_FROM,
  clipTo: number = COVERAGE_YEAR_TO_EXCL,
): number {
  const clipped: Array<{ vf: number; vt: number }> = [];
  for (const iv of intervals) {
    const vf = Math.max(iv.vf, clipFrom);
    const vt = Math.min(iv.vt, clipTo);
    if (vf < vt) clipped.push({ vf, vt });
  }
  if (clipped.length === 0) return 0;
  clipped.sort((a, b) => a.vf - b.vf || a.vt - b.vt);
  let total = 0;
  let cs = clipped[0]!.vf;
  let ce = clipped[0]!.vt;
  for (let i = 1; i < clipped.length; i += 1) {
    const n = clipped[i]!;
    if (n.vf <= ce) {
      ce = Math.max(ce, n.vt);
    } else {
      total += ce - cs;
      cs = n.vf;
      ce = n.vt;
    }
  }
  total += ce - cs;
  return total;
}

/**
 * Pure rate from per-brick seat/within intervals.
 * Denominator bricks must be the intended set (all ADM2, or SE subset).
 */
export function rateFromBrickIntervals(
  brickIds: readonly string[],
  seatByBrick: ReadonlyMap<string, ReadonlyArray<{ vf: number; vt: number }>>,
  withinByBrick: ReadonlyMap<string, ReadonlyArray<{ vf: number; vt: number }>>,
  yearFrom: number = COVERAGE_YEAR_FROM,
  yearToExcl: number = COVERAGE_YEAR_TO_EXCL,
): CoverageSlice {
  const years = yearToExcl - yearFrom;
  const bricks = brickIds.length;
  const denominator = bricks * years;
  let seatYears = 0;
  let withinYears = 0;
  let numerator = 0;
  for (const id of brickIds) {
    const seatIv = seatByBrick.get(id) ?? [];
    const withinIv = withinByBrick.get(id) ?? [];
    const seat = coveredYearsInWindow(seatIv, yearFrom, yearToExcl);
    // within cells that are already seat do not double-count
    const withinOnly = coveredYearsInWindow(
      subtractIntervals(withinIv, seatIv),
      yearFrom,
      yearToExcl,
    );
    seatYears += seat;
    withinYears += withinOnly;
    numerator += seat + withinOnly;
  }
  const rate = denominator === 0 ? 0 : numerator / denominator;
  return {
    label: '',
    bricks,
    years,
    denominator,
    seatYears,
    withinYears,
    numerator,
    rate,
  };
}

/** Subtract half-open intervals B from A (A \ B). */
export function subtractIntervals(
  a: ReadonlyArray<{ vf: number; vt: number }>,
  b: ReadonlyArray<{ vf: number; vt: number }>,
): Array<{ vf: number; vt: number }> {
  if (a.length === 0) return [];
  if (b.length === 0) return a.map((x) => ({ ...x }));
  const blockers = [...b].sort((x, y) => x.vf - y.vf || x.vt - y.vt);
  const out: Array<{ vf: number; vt: number }> = [];
  for (const seg of a) {
    let cursor = seg.vf;
    const end = seg.vt;
    for (const blk of blockers) {
      if (blk.vt <= cursor) continue;
      if (blk.vf >= end) break;
      if (blk.vf > cursor) out.push({ vf: cursor, vt: Math.min(blk.vf, end) });
      cursor = Math.max(cursor, blk.vt);
      if (cursor >= end) break;
    }
    if (cursor < end) out.push({ vf: cursor, vt: end });
  }
  return out;
}

export function meetsSoutheastThreshold(rate: number, threshold = SE_SEVEN_THRESHOLD): boolean {
  return rate + Number.EPSILON >= threshold;
}

export function loadUnitVersions(rootDir: string): UnitVersion[] | null {
  const path = join(rootDir, UNIT_VERSIONS_REL);
  if (!existsSync(path)) return null;
  const raw = JSON.parse(readFileSync(path, 'utf8')) as unknown;
  if (!Array.isArray(raw)) return null;
  return raw as UnitVersion[];
}

export function loadSegments(rootDir: string): CountyYearSegment[] | null {
  const path = join(rootDir, SEGMENTS_REL);
  if (!existsSync(path)) return null;
  const raw = JSON.parse(readFileSync(path, 'utf8')) as unknown;
  if (!Array.isArray(raw)) return null;
  return raw as CountyYearSegment[];
}

export function provinceIndexFromCrosswalk(filled: CrosswalkBrick[]): Map<string, BrickProvince> {
  const map = new Map<string, BrickProvince>();
  for (const row of filled) {
    const prefix = row.gbCode.slice(0, 2);
    map.set(row.shapeId, {
      shapeId: row.shapeId,
      placeId: row.placeId,
      gbCode: row.gbCode,
      provincePrefix: prefix || null,
      inSoutheastSeven: isSoutheastProvince(row.gbCode),
    });
  }
  return map;
}

function pushInterval(
  map: Map<string, Array<{ vf: number; vt: number }>>,
  shapeId: string,
  vf: number,
  vt: number,
): void {
  const list = map.get(shapeId) ?? [];
  list.push({ vf, vt });
  map.set(shapeId, list);
}

function assignmentsToSeatMap(
  assignments: BrickAssignment[],
): Map<string, Array<{ vf: number; vt: number }>> {
  const map = new Map<string, Array<{ vf: number; vt: number }>>();
  for (const a of assignments) {
    if (a.relation !== 'seat') continue;
    pushInterval(map, a.shapeId, a.vf, a.vt);
  }
  return map;
}

/**
 * Map `within` CountyYearSegment rows onto ADM2 bricks via the unit's sourced
 * seat (PIP). Segments without a locatable seat are left unmapped (honest gap).
 */
export function withinIntervalsFromSegments(
  segments: CountyYearSegment[],
  versionsById: Map<string, UnitVersion>,
  linked: readonly LinkedBrick[],
  yearFrom: number = COVERAGE_YEAR_FROM,
  yearToExcl: number = COVERAGE_YEAR_TO_EXCL,
): Map<string, Array<{ vf: number; vt: number }>> {
  const map = new Map<string, Array<{ vf: number; vt: number }>>();
  for (const seg of segments) {
    if (seg.relation !== 'within') continue;
    const vf = Math.max(seg.vf, yearFrom);
    const vt = Math.min(seg.vt, yearToExcl);
    if (vf >= vt) continue;
    for (const u of seg.units) {
      const v = versionsById.get(u.unitId);
      const seat = v?.seat;
      if (!seat || !Number.isFinite(seat.lng) || !Number.isFinite(seat.lat)) continue;
      if (seat.lng === 0) continue;
      const pt = point([seat.lng, seat.lat]);
      const hits: LinkedBrick[] = [];
      for (const lb of linked) {
        const [minX, minY, maxX, maxY] = lb.bbox;
        if (seat.lng < minX || seat.lng > maxX || seat.lat < minY || seat.lat > maxY) continue;
        if (booleanPointInPolygon(pt, lb.feature)) hits.push(lb);
      }
      if (hits.length !== 1) continue;
      pushInterval(map, hits[0]!.brick.shapeId, vf, vt);
      break;
    }
  }
  return map;
}

export type ComputeCoverageOptions = {
  rootDir: string;
  /** Write reports/m2-adm2-coverage.html when not skipped. */
  writeReport?: boolean;
};

/**
 * Live corpus coverage. Missing ADM2 geojson or unit-versions → skipped.
 * Uses seat PIP (blocks.assignBricksBySeat) over crosswalk-linked bricks, plus
 * within segments that still have a sourced seat. Unmatched ADM2 bricks stay
 * in the national denominator as missing (no invented fills).
 */
export function computeAdm2CoverageRate(options: ComputeCoverageOptions): CoverageRateResult {
  const { rootDir, writeReport = true } = options;
  const emptySlice = (label: string, bricks: number): CoverageSlice => ({
    label,
    bricks,
    years: COVERAGE_YEAR_COUNT,
    denominator: bricks * COVERAGE_YEAR_COUNT,
    seatYears: 0,
    withinYears: 0,
    numerator: 0,
    rate: 0,
  });

  let blocks;
  try {
    blocks = loadAdm2Blocks(rootDir);
  } catch (err) {
    return {
      yearFrom: COVERAGE_YEAR_FROM,
      yearToInclusive: COVERAGE_YEAR_TO_EXCL - 1,
      yearCount: COVERAGE_YEAR_COUNT,
      adm2Bricks: 0,
      southeast: emptySlice('southeast-seven', 0),
      national: emptySlice('national', 0),
      seatAssignments: 0,
      withinAssignments: 0,
      conflictCleared: 0,
      skipped: true,
      skipReason: err instanceof Error ? err.message : 'adm2-missing',
    };
  }
  if (blocks.length !== ADM2_BRICK_COUNT) {
    return {
      yearFrom: COVERAGE_YEAR_FROM,
      yearToInclusive: COVERAGE_YEAR_TO_EXCL - 1,
      yearCount: COVERAGE_YEAR_COUNT,
      adm2Bricks: blocks.length,
      southeast: emptySlice('southeast-seven', 0),
      national: emptySlice('national', blocks.length),
      seatAssignments: 0,
      withinAssignments: 0,
      conflictCleared: 0,
      skipped: true,
      skipReason: `ADM2 要素数 ${blocks.length}，期望 ${ADM2_BRICK_COUNT}`,
    };
  }

  const versions = loadUnitVersions(rootDir);
  if (!versions) {
    return {
      yearFrom: COVERAGE_YEAR_FROM,
      yearToInclusive: COVERAGE_YEAR_TO_EXCL - 1,
      yearCount: COVERAGE_YEAR_COUNT,
      adm2Bricks: blocks.length,
      southeast: emptySlice('southeast-seven', 0),
      national: emptySlice('national', blocks.length),
      seatAssignments: 0,
      withinAssignments: 0,
      conflictCleared: 0,
      skipped: true,
      skipReason: `缺少 ${UNIT_VERSIONS_REL}`,
    };
  }

  const filled = loadFilledCrosswalk(rootDir);
  const provinceByShape = provinceIndexFromCrosswalk(filled);
  const geomByShapeId = loadAdm2GeometryIndex(rootDir);

  // Link every brick that has geometry; placeId/gb from crosswalk when matched.
  const crosswalkBricks: CrosswalkBrick[] = blocks.map((b) => {
    const hit = provinceByShape.get(b.shapeId);
    return {
      placeId: hit?.placeId ?? `adm2-shape:${b.shapeId}`,
      gbCode: hit?.gbCode ?? '',
      name: hit?.placeId
        ? (filled.find((f) => f.shapeId === b.shapeId)?.name ?? b.shapeName)
        : b.shapeName,
      shapeId: b.shapeId,
      shapeName: b.shapeName,
    };
  });
  const linked = buildLinkedBricks(crosswalkBricks, geomByShapeId);

  const range: readonly [number, number] = [COVERAGE_YEAR_FROM, COVERAGE_YEAR_TO_EXCL];
  const { assignments: raw } = assignBricksBySeat(versions, linked, range);
  const { kept, cleared } = clearConflictingAssignments(raw);
  const seatByBrick = assignmentsToSeatMap(kept);

  const versionsById = new Map(versions.map((v) => [v.id, v]));
  const segments = loadSegments(rootDir) ?? [];
  const withinByBrick = withinIntervalsFromSegments(segments, versionsById, linked);

  const allBrickIds = blocks.map((b) => b.shapeId);
  const seBrickIds = allBrickIds.filter((id) => provinceByShape.get(id)?.inSoutheastSeven);

  const national = {
    ...rateFromBrickIntervals(allBrickIds, seatByBrick, withinByBrick),
    label: 'national',
  };
  const southeast = {
    ...rateFromBrickIntervals(seBrickIds, seatByBrick, withinByBrick),
    label: 'southeast-seven',
  };

  const result: CoverageRateResult = {
    yearFrom: COVERAGE_YEAR_FROM,
    yearToInclusive: COVERAGE_YEAR_TO_EXCL - 1,
    yearCount: COVERAGE_YEAR_COUNT,
    adm2Bricks: blocks.length,
    southeast,
    national,
    seatAssignments: kept.length,
    withinAssignments: [...withinByBrick.values()].reduce((n, iv) => n + iv.length, 0),
    conflictCleared: cleared,
    skipped: false,
  };

  if (writeReport) {
    writeCoverageRateReport(rootDir, result, provinceByShape);
  }
  return result;
}

export function writeCoverageRateReport(
  rootDir: string,
  result: CoverageRateResult,
  provinceByShape: Map<string, BrickProvince>,
): string {
  const outPath = join(rootDir, REPORT_REL);
  mkdirSync(join(rootDir, 'reports'), { recursive: true });
  const pct = (r: number) => `${(r * 100).toFixed(3)}%`;
  const seMatched = [...provinceByShape.values()].filter((p) => p.inSoutheastSeven).length;
  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head><meta charset="utf-8"/><title>M2 ADM2 coverage rate</title></head>
<body>
<h1>M2 覆盖率（DATA §3.3 / ADM2 2,391）</h1>
<p>本地报告；reports/* gitignore。与 M2 2.3 <code>coverage.html</code>（version/segment 计数）不同：本页是「现代县 × 年」seat|within 占比。</p>
<ul>
<li>年份窗口：闭区间 [${result.yearFrom}, ${result.yearToInclusive}] = 半开 [${result.yearFrom}, ${result.yearToInclusive + 1})，共 ${result.yearCount} 年</li>
<li>ADM2 积木：${result.adm2Bricks}（期望 ${ADM2_BRICK_COUNT}）</li>
<li>东南七省 matched bricks（place-crosswalk adm2ShapeId → GB 前缀 32/33/34/35/36/43/44）：${seMatched}</li>
<li>seat assignments（冲突清除后）：${result.seatAssignments}；within 映射条：${result.withinAssignments}；冲突清除：${result.conflictCleared}</li>
</ul>
<h2>东南七省（门槛 ≥ ${(SE_SEVEN_THRESHOLD * 100).toFixed(0)}%）</h2>
<p>numerator ${result.southeast.numerator} / denominator ${result.southeast.denominator} = <strong>${pct(result.southeast.rate)}</strong>
（seat 年 ${result.southeast.seatYears}，within-only 年 ${result.southeast.withinYears}；bricks ${result.southeast.bricks} × ${result.southeast.years} 年）</p>
<p>${meetsSoutheastThreshold(result.southeast.rate) ? '达到门槛' : '未达门槛（默认 data:validate 记 WARN，不放宽定义）'}</p>
<h2>全国（无门槛）</h2>
<p>numerator ${result.national.numerator} / denominator ${result.national.denominator} = <strong>${pct(result.national.rate)}</strong>
（seat 年 ${result.national.seatYears}，within-only 年 ${result.national.withinYears}）</p>
</body>
</html>
`;
  writeFileSync(outPath, html, 'utf8');
  return outPath;
}

export function coverageIssuesFromResult(result: CoverageRateResult): Issue[] {
  if (result.skipped) {
    return [
      {
        level: 'warn',
        file: UNIT_VERSIONS_REL,
        path: '',
        message: `coverage 跳过：${result.skipReason}`,
      },
    ];
  }
  const sePct = (result.southeast.rate * 100).toFixed(3);
  const natPct = (result.national.rate * 100).toFixed(3);
  if (!meetsSoutheastThreshold(result.southeast.rate)) {
    return [
      {
        level: 'warn',
        file: REPORT_REL,
        path: 'southeast-seven',
        message: `东南七省 seat|within ${result.southeast.numerator}/${result.southeast.denominator} = ${sePct}% < ${(SE_SEVEN_THRESHOLD * 100).toFixed(0)}%（全国 ${result.national.numerator}/${result.national.denominator} = ${natPct}% 无门槛；ADM2 ${result.adm2Bricks}；年份闭区间 [${result.yearFrom},${result.yearToInclusive}]；默认 WARN，不放宽口径）`,
      },
    ];
  }
  return [];
}
