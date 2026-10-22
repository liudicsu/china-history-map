/**
 * Consistency checks on the DDBC month table (lead review of PR #8, item 3).
 *
 * 1. start_from vs first. `first` is the JDN of the day the row starts and `start_from` is that day's
 *    number within the lunar month, so `first - start_from + 1` is the month's first day (朔).
 *    It is compared with the first day of the same month (same number, same leap flag) taken from a
 *    row that starts on day 1, preferring the same regime and falling back to any regime.
 *    Known contradictions: 天會 t_month 29472 (start_from 16, first is the 朔 itself) and
 *    紹聖 t_month 28321 (start_from 12, same first day as the 元祐 row it should follow).
 * 2. Continuity inside one regime (DDBC dynasty): consecutive months must neither leave a gap
 *    nor overlap. Overlaps are grouped per pair of eras so rival claimants print as one line.
 *
 * Any finding must be either fixed (PR 3 overrides, data entries not this script) or allow-listed in
 * data-src/eras/continuity.yaml (format in scripts/build/eras-continuity-allow.ts); UNLISTED
 * findings fail the build as errors (see matchContinuityAllowlist).
 */
import type { EraMonthRow } from './eras-lib';

export interface StartFromMismatch {
  monthId: number;
  dynastyId: number;
  eraId: number;
  year: number;
  month: number;
  leap: boolean;
  first: number;
  startFrom: number;
  /** First day of the lunar month implied by the row: first - startFrom + 1. */
  impliedNewMoon: number;
  /** First day of the same lunar month according to a day-1 reference row. */
  referenceNewMoon: number;
  referenceMonthId: number;
  referenceSameRegime: boolean;
  /** impliedNewMoon - referenceNewMoon, in days. */
  offset: number;
}

export interface MonthGap {
  dynastyId: number;
  afterMonthId: number;
  beforeMonthId: number;
  /** First and last missing JDN. */
  from: number;
  to: number;
  days: number;
}

export interface MonthOverlap {
  dynastyId: number;
  eraIds: [number, number];
  from: number;
  to: number;
  days: number;
  rows: number;
}

export interface ContinuityReport {
  startFrom: StartFromMismatch[];
  /** Rows with start_from > 1 that have no day-1 reference row nearby. */
  startFromUnchecked: number;
  /** Month ids of those rows, ascending; they need an unchecked entry in the allowlist. */
  startFromUncheckedRows: number[];
  gaps: MonthGap[];
  overlaps: MonthOverlap[];
}

const REFERENCE_WINDOW = 20;

function monthKey(row: Pick<EraMonthRow, 'month' | 'leap'>): string {
  return `${row.month}:${row.leap ? 1 : 0}`;
}

export function checkStartFrom(rows: EraMonthRow[]): {
  mismatches: StartFromMismatch[];
  unchecked: number;
  /** Month ids of the unchecked rows, ascending. */
  uncheckedRows: number[];
} {
  const dayOne = new Map<string, EraMonthRow[]>();
  for (const row of rows) {
    if (row.startFrom !== 1) continue;
    const key = monthKey(row);
    const list = dayOne.get(key);
    if (list) list.push(row);
    else dayOne.set(key, [row]);
  }

  const mismatches: StartFromMismatch[] = [];
  const uncheckedRows: number[] = [];
  for (const row of rows) {
    if (row.startFrom <= 1) continue;
    const implied = row.first - row.startFrom + 1;
    const candidates = (dayOne.get(monthKey(row)) ?? []).filter(
      (other) =>
        other.monthId !== row.monthId && Math.abs(other.first - implied) <= REFERENCE_WINDOW,
    );
    const same = candidates.filter((other) => other.dynastyId === row.dynastyId);
    const pool = same.length > 0 ? same : candidates;
    if (pool.length === 0) {
      uncheckedRows.push(row.monthId);
      continue;
    }
    const reference = pool.reduce((best, other) =>
      Math.abs(other.first - implied) < Math.abs(best.first - implied) ||
      (Math.abs(other.first - implied) === Math.abs(best.first - implied) &&
        other.monthId < best.monthId)
        ? other
        : best,
    );
    if (reference.first === implied) continue;
    mismatches.push({
      monthId: row.monthId,
      dynastyId: row.dynastyId,
      eraId: row.eraId,
      year: row.year,
      month: row.month,
      leap: row.leap,
      first: row.first,
      startFrom: row.startFrom,
      impliedNewMoon: implied,
      referenceNewMoon: reference.first,
      referenceMonthId: reference.monthId,
      referenceSameRegime: same.length > 0,
      offset: implied - reference.first,
    });
  }
  mismatches.sort((a, b) => a.first - b.first || a.monthId - b.monthId);
  uncheckedRows.sort((a, b) => a - b);
  return { mismatches, unchecked: uncheckedRows.length, uncheckedRows };
}

export function checkRegimeContinuity(rows: EraMonthRow[]): {
  gaps: MonthGap[];
  overlaps: MonthOverlap[];
} {
  const byRegime = new Map<number, EraMonthRow[]>();
  for (const row of rows) {
    const list = byRegime.get(row.dynastyId);
    if (list) list.push(row);
    else byRegime.set(row.dynastyId, [row]);
  }

  const gaps: MonthGap[] = [];
  const overlapMap = new Map<string, MonthOverlap>();
  for (const [dynastyId, list] of [...byRegime].sort((a, b) => a[0] - b[0])) {
    const sorted = [...list].sort((a, b) => a.first - b.first || a.last - b.last);
    let cover = sorted[0]!;
    for (const row of sorted.slice(1)) {
      if (row.first > cover.last + 1) {
        gaps.push({
          dynastyId,
          afterMonthId: cover.monthId,
          beforeMonthId: row.monthId,
          from: cover.last + 1,
          to: row.first - 1,
          days: row.first - cover.last - 1,
        });
      } else if (row.first <= cover.last) {
        const from = row.first;
        const to = Math.min(row.last, cover.last);
        const pair: [number, number] = [
          Math.min(cover.eraId, row.eraId),
          Math.max(cover.eraId, row.eraId),
        ];
        const key = `${dynastyId}:${pair[0]}:${pair[1]}`;
        const existing = overlapMap.get(key);
        if (existing) {
          existing.from = Math.min(existing.from, from);
          existing.to = Math.max(existing.to, to);
          existing.days += to - from + 1;
          existing.rows += 1;
        } else {
          overlapMap.set(key, { dynastyId, eraIds: pair, from, to, days: to - from + 1, rows: 1 });
        }
      }
      if (row.last > cover.last) cover = row;
    }
  }
  const overlaps = [...overlapMap.values()].sort(
    (a, b) => a.dynastyId - b.dynastyId || a.from - b.from,
  );
  return { gaps, overlaps };
}

export function checkMonthContinuity(rows: EraMonthRow[]): ContinuityReport {
  const startFrom = checkStartFrom(rows);
  const continuity = checkRegimeContinuity(rows);
  return {
    startFrom: startFrom.mismatches,
    startFromUnchecked: startFrom.unchecked,
    startFromUncheckedRows: startFrom.uncheckedRows,
    gaps: continuity.gaps,
    overlaps: continuity.overlaps,
  };
}

/** One line per finding, in report order (used to quote unmatched findings in error messages). */
export function continuityWarnings(report: ContinuityReport): string[] {
  const lines: string[] = [];
  for (const item of report.startFrom) {
    lines.push(
      `DDBC start_from 与 first 矛盾：t_month ${item.monthId}（era ${item.eraId} 第${item.year}年 ${item.leap ? '闰' : ''}${item.month}月，start_from=${item.startFrom}，first=${item.first}）推得朔日 ${item.impliedNewMoon}，参照 t_month ${item.referenceMonthId}${item.referenceSameRegime ? '（同政权）' : '（他政权）'} 朔日 ${item.referenceNewMoon}，差 ${item.offset > 0 ? '+' : ''}${item.offset} 日`,
    );
  }
  for (const gap of report.gaps) {
    lines.push(
      `DDBC 月表缺口：dynasty ${gap.dynastyId} 在 t_month ${gap.afterMonthId} 与 ${gap.beforeMonthId} 之间缺 JDN ${gap.from}–${gap.to}（${gap.days} 日）`,
    );
  }
  for (const overlap of report.overlaps) {
    lines.push(
      `DDBC 月表重叠：dynasty ${overlap.dynastyId} era ${overlap.eraIds[0]} 与 ${overlap.eraIds[1]} 在 JDN ${overlap.from}–${overlap.to} 重叠 ${overlap.days} 日（${overlap.rows} 行）`,
    );
  }
  return lines;
}
