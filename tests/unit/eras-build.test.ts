import { describe, expect, it } from 'vitest';
import { dateToJdn } from '../../src/lib/era/calendar';
import { ganzhi, ordinalCn } from '../../src/lib/era/year';
import {
  anchorYearForRows,
  buildEraTables,
  monthName,
  monthsLabelForRows,
  toSimplified,
  type EraMonthRow,
} from '../../scripts/build/eras-lib';

function row(partial: Partial<EraMonthRow> = {}): EraMonthRow {
  return {
    monthId: 1,
    eraId: 1,
    eraName: '甲元',
    eraAltNames: [],
    emperorId: 1,
    emperorName: '甲祖',
    emperorAltNames: [],
    dynastyId: 1,
    dynastyName: '甲国',
    year: 1,
    month: 1,
    leap: false,
    first: dateToJdn(100, 1, 1),
    last: dateToJdn(100, 1, 29),
    ganzhi: ganzhi(100),
    startFrom: 1,
    status: 'S',
    ...partial,
  };
}

describe('DDBC era build helpers', () => {
  it('restores 乾 in names and drops prolepsis rows', () => {
    expect(toSimplified('乾甲')).toBe('乾甲');
    const result = buildEraTables([row({ status: 'P' })]);
    expect(result.droppedProlepsis).toBe(1);
    expect(result.eras).toHaveLength(0);
  });

  it('formats ordinals and month ranges', () => {
    expect(ordinalCn(1)).toBe('元');
    expect(ordinalCn(25)).toBe('二十五');
    expect(monthName(1)).toBe('正月');
    expect(monthName(10, true)).toBe('闰十月');

    const partial = [
      row({ month: 1, first: dateToJdn(100, 1, 1), last: dateToJdn(100, 1, 29) }),
      row({ month: 2, first: dateToJdn(100, 2, 1), last: dateToJdn(100, 2, 29) }),
    ];
    expect(monthsLabelForRows(partial)).toBe('正月–二月');

    const leap = [
      row({
        month: 10,
        leap: true,
        startFrom: 2,
        first: dateToJdn(100, 10, 1),
        last: dateToJdn(100, 10, 29),
      }),
      row({ month: 12, first: dateToJdn(100, 12, 1), last: dateToJdn(100, 12, 29) }),
    ];
    expect(monthsLabelForRows(leap)).toBe('闰十月–十二月');

    const complete = Array.from({ length: 12 }, (_, index) =>
      row({
        month: index + 1,
        first: dateToJdn(100, index + 1, 1),
        last: dateToJdn(100, index + 1, 30),
      }),
    );
    expect(monthsLabelForRows(complete)).toBeUndefined();
  });

  it('anchors a year by its 正月', () => {
    const first = dateToJdn(300, 1, 15);
    const result = anchorYearForRows([
      row({ year: 1, month: 1, first, last: first + 28, ganzhi: ganzhi(300) }),
    ]);
    expect(result).toMatchObject({ year: 300, mismatch: false, usedGanzhiFallback: false });
  });

  it('prefers the adjacent ganzhi year when 正月 is not the 寅 month (子正/丑正), and counts it', () => {
    // A 子正 calendar: 正月 starts in December of the previous Julian year.
    const first = dateToJdn(300, 12, 10);
    const result = anchorYearForRows([
      row({ year: 2, month: 1, first, last: first + 28, ganzhi: ganzhi(301) }),
    ]);
    expect(result).toMatchObject({ year: 301, mismatch: true, usedGanzhiFallback: true });

    const far = anchorYearForRows([
      row({ year: 2, month: 1, first, last: first + 28, ganzhi: ganzhi(310) }),
    ]);
    expect(far).toMatchObject({ year: 300, mismatch: true, usedGanzhiFallback: false });
  });

  it('falls back to the DDBC ganzhi when a year has no 正月', () => {
    const first = dateToJdn(200, 2, 1);
    const matched = anchorYearForRows([
      row({ year: 1, month: 2, first, last: first + 28, ganzhi: ganzhi(199) }),
    ]);
    expect(matched).toMatchObject({ year: 199, mismatch: false, usedGanzhiFallback: true });

    const unmatched = anchorYearForRows([
      row({ year: 1, month: 2, first, last: first + 28, ganzhi: ganzhi(502) }),
    ]);
    expect(unmatched).toMatchObject({ year: 200, mismatch: true, usedGanzhiFallback: true });
  });

  it('marks a later homonymous era as following the earlier one', () => {
    const result = buildEraTables([
      row({ eraId: 1, dynastyId: 1, dynastyName: '甲国', eraName: '甲元', year: 500, month: 1 }),
      row({
        eraId: 1,
        dynastyId: 1,
        dynastyName: '甲国',
        eraName: '甲元',
        year: 500,
        month: 6,
        first: dateToJdn(500, 6, 1),
        last: dateToJdn(500, 6, 29),
      }),
      row({
        eraId: 2,
        dynastyId: 2,
        dynastyName: '乙国',
        eraName: '甲元',
        year: 1,
        month: 3,
        first: dateToJdn(500, 3, 1),
        last: dateToJdn(500, 3, 29),
      }),
    ]);
    const follower = result.eras.find((era) => era.id === 'era:ddbc-2');
    expect(follower?.followsEraOf).toBe('era:ddbc-1');
  });

  it('makes the latest mid-year era-year primary within a regime', () => {
    const result = buildEraTables([
      row({ eraId: 1, eraName: '甲元', year: 600, month: 1, first: dateToJdn(600, 1, 1) }),
      row({
        eraId: 2,
        eraName: '甲新',
        year: 1,
        month: 2,
        first: dateToJdn(600, 2, 1),
        last: dateToJdn(600, 2, 29),
      }),
    ]);
    const years = result.eraYears.filter((eraYear) => eraYear.y === 600);
    expect(years.find((eraYear) => eraYear.eraId === 'era:ddbc-2')?.primary).toBe(true);
    expect(years.find((eraYear) => eraYear.eraId === 'era:ddbc-1')?.primary).toBe(false);
  });

  it('uses the ruler name and regnal label for （無年號） reigns', () => {
    const result = buildEraTables([
      row({ eraName: '（無年號）', emperorName: '甲帝', year: 1, month: 1 }),
    ]);
    expect(result.eras[0]).toMatchObject({ kind: 'regnal', name: '甲帝' });
    expect(result.eraYears[0]?.label).toBe('甲帝元年');
  });
});
