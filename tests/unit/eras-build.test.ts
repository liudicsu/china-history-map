import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { dateToJdn } from '../../src/lib/era/calendar';
import { ROOT_DIR } from '../../scripts/lib/io';
import { ganzhi, ordinalCn } from '../../src/lib/era/year';
import {
  anchorYearForRows,
  buildEraTables,
  monthLabel,
  monthName,
  monthsLabelForRows,
  toSimplified,
  type EraMonthRow,
} from '../../scripts/build/eras-lib';
import { usedSourceEntries } from '../../scripts/build/eras';
import { loadDatasetLicenses } from '../../scripts/validate/refs';

function row(partial: Partial<EraMonthRow> = {}): EraMonthRow {
  const month = partial.month ?? 1;
  const leap = partial.leap ?? false;
  const monthNameTrad = monthName(month, leap).replace(/^闰/, '閏').replace(/月$/, '');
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
    month,
    leap,
    monthNameTrad,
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

  it('formats DDBC month names, including branches and traditional forms', () => {
    expect(monthLabel({ month: 1, leap: false, monthNameTrad: '正' })).toBe('正月');
    expect(monthLabel({ month: 5, leap: true, monthNameTrad: '閏五' })).toBe('闰五月');
    expect(monthLabel({ month: -1, leap: false, monthNameTrad: '臘' })).toBe('腊月');
    expect(monthLabel({ month: 9, leap: false, monthNameTrad: '後九' })).toBe('后九月');
    expect(monthLabel({ month: -2, leap: false, monthNameTrad: '一' })).toBe('一月');
    expect(monthLabel({ month: 1, leap: false, monthNameTrad: '子' })).toBe('建子月');
    expect(monthLabel({ month: 1, leap: false, monthNameTrad: '' })).toBe('正月');
  });

  it('recognises a complete 子正 year by its non-leap month names', () => {
    const base = 2450000;
    const names = ['正', '臘', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
    const zheng = names.map((name, index) =>
      row({
        month: index + 1,
        monthNameTrad: name,
        startFrom: 1,
        first: base + index * 30,
        last: base + index * 30 + 29,
      }),
    );
    expect(monthsLabelForRows(zheng)).toBeUndefined();

    const partialNames = ['正', '二', '三', '四', '五', '六', '七', '八', '九'];
    const partial = partialNames.map((name, index) =>
      row({
        month: index + 1,
        monthNameTrad: name,
        startFrom: 1,
        first: base + index * 30,
        last: base + index * 30 + 29,
      }),
    );
    expect(monthsLabelForRows(partial)).toBe('正月–九月');
  });

  it('labels a branch-named partial year with 建X月', () => {
    const base = 2450000;
    const branches = ['子', '丑', '寅', '卯', '辰', '巳'];
    const rows = branches.map((name, index) =>
      row({
        month: index + 1,
        monthNameTrad: name,
        first: base + index * 30,
        last: base + index * 30 + 29,
      }),
    );
    expect(monthsLabelForRows(rows)).toBe('建子月–建巳月');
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

  describe('loadDatasetLicenses', () => {
    it('@m1 reads the licence registry from the default and explicit paths', () => {
      expect(loadDatasetLicenses().get('ddbc-time')).toBe('CC-BY-SA-3.0');
      expect(
        loadDatasetLicenses(join(ROOT_DIR, 'scripts', 'validate', 'datasets.json')).get(
          'ddbc-time',
        ),
      ).toBe('CC-BY-SA-3.0');
    });
  });

  describe('usedSourceEntries', () => {
    it('@m1 drops ddbc-time', () => {
      const datasetLicenses = new Map([['ddbc-time', 'CC-BY-SA-3.0']]);
      const result = usedSourceEntries(['ddbc-time', 'zizhi-tongjian'], datasetLicenses);
      expect(result.find((r) => r.id === 'ddbc-time')).toBeUndefined();
      expect(result).toEqual([{ id: 'zizhi-tongjian', license: 'PD' }]);
    });

    it('@m1 dataset id keeps its dataset licence', () => {
      const datasetLicenses = new Map([
        ['ddbc-time', 'CC-BY-SA-3.0'],
        ['tgaz', 'CC-BY-NC-4.0'],
      ]);
      const result = usedSourceEntries(['tgaz', 'zizhi-tongjian'], datasetLicenses);
      expect(result).toEqual([
        { id: 'tgaz', license: 'CC-BY-NC-4.0' },
        { id: 'zizhi-tongjian', license: 'PD' },
      ]);
    });

    it('@m1 bibliography id gets PD', () => {
      const datasetLicenses = new Map([['tgaz', 'CC-BY-NC-4.0']]);
      const result = usedSourceEntries(['songshi', 'zizhi-tongjian'], datasetLicenses);
      expect(result).toEqual([
        { id: 'songshi', license: 'PD' },
        { id: 'zizhi-tongjian', license: 'PD' },
      ]);
    });

    it('@m1 sorted + deduped', () => {
      const datasetLicenses = new Map([['tgaz', 'CC-BY-NC-4.0']]);
      const result = usedSourceEntries(
        ['zizhi-tongjian', 'tgaz', 'songshi', 'tgaz'],
        datasetLicenses,
      );
      expect(result).toEqual([
        { id: 'songshi', license: 'PD' },
        { id: 'tgaz', license: 'CC-BY-NC-4.0' },
        { id: 'zizhi-tongjian', license: 'PD' },
      ]);
    });
  });
});
