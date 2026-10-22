import { describe, expect, it } from 'vitest';
import type { EraMonthRow } from '../../scripts/build/eras-lib';
import {
  checkMonthContinuity,
  checkRegimeContinuity,
  checkStartFrom,
  continuityWarnings,
} from '../../scripts/build/eras-continuity';

// Synthetic rows only (JDNs are arbitrary small numbers, not DDBC data).
let nextId = 1;
function row(partial: Partial<EraMonthRow> & Pick<EraMonthRow, 'first' | 'last'>): EraMonthRow {
  return {
    monthId: nextId++,
    eraId: 1,
    eraName: '甲',
    emperorId: 1,
    emperorName: '甲帝',
    dynastyId: 1,
    dynastyName: '甲国',
    year: 1,
    month: 1,
    leap: false,
    monthNameTrad: '正',
    ganzhi: '甲子',
    startFrom: 1,
    status: 'S',
    ...partial,
  };
}

describe('DDBC start_from vs first', () => {
  it('accepts a mid-month era change whose first = 朔 + start_from - 1', () => {
    const rows = [
      row({ eraId: 1, month: 4, first: 1000, last: 1010 }),
      row({ eraId: 2, month: 4, first: 1011, last: 1029, startFrom: 12 }),
    ];
    expect(checkStartFrom(rows).mismatches).toEqual([]);
  });

  it('flags start_from > 1 on a row that starts on the 朔 itself (紹聖 28321 / 天會 29472 shape)', () => {
    const rows = [
      row({ eraId: 1, month: 4, first: 1000, last: 1010 }),
      row({ eraId: 2, month: 4, first: 1000, last: 1011, startFrom: 12 }),
    ];
    const [mismatch] = checkStartFrom(rows).mismatches;
    expect(mismatch?.offset).toBe(-11);
    expect(mismatch?.referenceSameRegime).toBe(true);
  });

  it('reports a one-day disagreement and falls back to another regime as reference', () => {
    const rows = [
      row({ dynastyId: 9, eraId: 9, month: 6, first: 2000, last: 2029 }),
      row({ dynastyId: 1, eraId: 2, month: 6, first: 2020, last: 2029, startFrom: 20 }),
    ];
    const [mismatch] = checkStartFrom(rows).mismatches;
    expect(mismatch?.offset).toBe(1);
    expect(mismatch?.referenceSameRegime).toBe(false);
  });

  it('counts rows without any day-1 reference as unchecked', () => {
    const rows = [row({ month: 3, first: 3000, last: 3010, startFrom: 5 })];
    expect(checkStartFrom(rows)).toEqual({
      mismatches: [],
      unchecked: 1,
      uncheckedRows: [rows[0]!.monthId],
    });
  });

  it('lists the month ids of every unchecked row', () => {
    const rows = [
      row({ eraId: 1, month: 3, first: 3000, last: 3010, startFrom: 5 }),
      row({ eraId: 2, month: 3, first: 3002, last: 3010, startFrom: 5 }),
    ];
    const result = checkStartFrom(rows);
    expect(result.unchecked).toBe(2);
    expect(result.uncheckedRows).toEqual([rows[0]!.monthId, rows[1]!.monthId]);
  });

  it('returns uncheckedRows as an empty list when every row has a reference', () => {
    const rows = [
      row({ eraId: 1, month: 4, first: 1000, last: 1010 }),
      row({ eraId: 2, month: 4, first: 1011, last: 1029, startFrom: 12 }),
    ];
    const result = checkStartFrom(rows);
    expect(result.unchecked).toBe(0);
    expect(result.uncheckedRows).toEqual([]);
  });

  it('reports startFromUncheckedRows on the full report, sorted ascending', () => {
    const second = row({ eraId: 1, month: 5, first: 500, last: 520, startFrom: 3 });
    const first = row({ eraId: 2, month: 5, first: 502, last: 520, startFrom: 3 });
    const report = checkMonthContinuity([second, first]);
    expect(report.startFromUnchecked).toBe(2);
    // Sorted by month id, not by input order.
    expect(report.startFromUncheckedRows).toEqual(
      [first.monthId, second.monthId].sort((a, b) => a - b),
    );
  });
});

describe('month continuity inside one regime', () => {
  it('passes a contiguous sequence', () => {
    const rows = [row({ first: 1, last: 29 }), row({ month: 2, first: 30, last: 59 })];
    expect(checkRegimeContinuity(rows)).toEqual({ gaps: [], overlaps: [] });
  });

  it('finds gaps and overlaps, grouped per era pair', () => {
    const rows = [
      row({ eraId: 1, first: 1, last: 29 }),
      row({ eraId: 1, month: 2, first: 35, last: 64 }),
      row({ eraId: 2, month: 2, first: 60, last: 89 }),
      row({ eraId: 2, month: 3, first: 90, last: 100 }),
      row({ dynastyId: 2, eraId: 3, first: 1, last: 29 }),
    ];
    const { gaps, overlaps } = checkRegimeContinuity(rows);
    expect(gaps).toEqual([expect.objectContaining({ dynastyId: 1, from: 30, to: 34, days: 5 })]);
    expect(overlaps).toEqual([
      expect.objectContaining({ dynastyId: 1, eraIds: [1, 2], from: 60, to: 64, days: 5 }),
    ]);
  });

  it('prints one warning line per finding', () => {
    const rows = [
      row({ eraId: 1, month: 4, first: 1000, last: 1010 }),
      row({ eraId: 2, month: 4, first: 1000, last: 1011, startFrom: 12 }),
      row({ eraId: 2, month: 5, first: 1020, last: 1049 }),
    ];
    const report = checkMonthContinuity(rows);
    const lines = continuityWarnings(report);
    expect(lines).toHaveLength(
      report.startFrom.length + report.gaps.length + report.overlaps.length,
    );
    expect(lines.join('\n')).toMatch(/start_from 与 first 矛盾/);
    expect(lines.join('\n')).toMatch(/月表缺口/);
    expect(lines.join('\n')).toMatch(/月表重叠/);
  });
});
