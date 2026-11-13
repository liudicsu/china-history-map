import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { dateToJdn } from '../../src/lib/era/calendar';
import { ROOT_DIR } from '../../scripts/lib/io';
import { ganzhi, ordinalCn } from '../../src/lib/era/year';
import { toMonthRows } from '../../scripts/build/eras';
import {
  applyEraOverrides,
  applyMonthOverrides,
  buildAddEraMonthRows,
  eraNameOverrides,
  loadBibliographyIds,
  validateEraOverridesFile,
  type AddEraOverride,
  type EraOverride,
  type PatchEraOverride,
} from '../../scripts/build/eras-overrides';
import { checkRegimeContinuity } from '../../scripts/build/eras-continuity';
import {
  anchorYearForRows,
  buildEraTables,
  monthLabel,
  monthName,
  monthsLabelForRows,
  recomputeEraYearLabels,
  toSimplified,
  type EraMonthRow,
  type EraTables,
} from '../../scripts/build/eras-lib';
import { usedSourceEntries } from '../../scripts/build/eras';
import { loadDatasetLicenses } from '../../scripts/validate/refs';
import type { EraSpan, EraYear } from '../../schema/types';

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

const bibliographyIds = loadBibliographyIds(ROOT_DIR);

function validateFixture(folder: 'good' | 'bad', name: string) {
  return validateEraOverridesFile(
    join(ROOT_DIR, 'tests/fixtures', folder, 'eras-overrides', name),
    bibliographyIds,
    ROOT_DIR,
  );
}

function fixtureMessages(folder: 'good' | 'bad', name: string): string {
  return validateFixture(folder, name)
    .issues.map((issue) => issue.message)
    .join('\n');
}

describe('@m1 add-era months', () => {
  it('@m1 rejects months on a gregorian add-era', () => {
    expect(fixtureMessages('bad', 'add-era-months-gregorian.yaml')).toMatch(
      /公历 add-era 不得带 months/,
    );
  });

  it('@m1 rejects a month outside its year', () => {
    expect(fixtureMessages('bad', 'add-era-months-outside-year.yaml')).toMatch(
      /months\[0\] 超出该年 firstDay\.\.lastDay/,
    );
  });

  it('@m1 rejects months that are out of order or not contiguous', () => {
    expect(fixtureMessages('bad', 'add-era-months-not-contiguous.yaml')).toMatch(
      /months 未按序或不相接（须前月 lastDay\+1）/,
    );
  });

  it('@m1 rejects months that do not exactly cover the year', () => {
    expect(fixtureMessages('bad', 'add-era-months-not-exact-cover.yaml')).toMatch(
      /months 须恰好覆盖有月行的年份/,
    );
  });

  it('@m1 rejects a month whose length plus startFrom exceeds 30 days', () => {
    expect(fixtureMessages('bad', 'add-era-months-too-long.yaml')).toMatch(
      /months\[0\] 日数加 startFrom−1 超过 30/,
    );
  });

  it('@m1 rejects unknown keys in a month', () => {
    expect(fixtureMessages('bad', 'add-era-months-unknown-key.yaml')).toMatch(
      /months\[0\] 含未知字段：foo/,
    );
  });

  it('@m1 rejects a month whose number is outside the year firstMonth..lastMonth', () => {
    expect(fixtureMessages('bad', 'add-era-months-month-outside-range.yaml')).toMatch(
      /months\[1\]\.month 超出该年 firstMonth\.\.lastMonth/,
    );
  });

  it('@m1 requires a 陈垣 citation for add-era months', () => {
    expect(fixtureMessages('bad', 'add-era-months-no-chen.yaml')).toMatch(
      /add-era months 须引陈垣朔闰表（sha1\+page）/,
    );
  });

  it('@m1 rejects a yearOrdinal that is not in years', () => {
    expect(fixtureMessages('bad', 'add-era-months-bad-year-ordinal.yaml')).toMatch(
      /yearOrdinal 不在 years 中/,
    );
  });

  it('@m1 builds finished local rows with text id, unique negative eraId and startFrom', () => {
    const validation = validateFixture('good', 'add-era-months.yaml');
    expect(validation.issues).toEqual([]);
    const good = validation.overrides[0]!;
    if (good.op !== 'add-era') throw new Error('fixture is not add-era');
    const built = buildAddEraMonthRows([good]);
    expect(built.issues).toEqual([]);
    expect(built.rows).toHaveLength(2);
    expect(built.rows[0]).toMatchObject({
      monthId: -1000000,
      eraId: -1000000,
      eraIdText: 'era:local-fake-jia-months',
      dynastyId: 88,
      year: 1,
      month: 1,
      startFrom: 2,
    });
    expect(built.rows[1]).toMatchObject({ monthId: -1000001, year: 1, month: 2, startFrom: 1 });

    const months = toMonthRows(built.rows);
    expect(months[0]).toMatchObject({
      eraId: 'era:local-fake-jia-months',
      yearNo: 1,
      month: 1,
      startFrom: 2,
    });
    expect('startFrom' in months[1]!).toBe(false);
  });

  it('@m1 toMonthRows emits startFrom only when it is not 1', () => {
    const months = toMonthRows([row({ startFrom: 1 }), row({ monthId: 2, startFrom: 27 })]);
    expect('startFrom' in months[0]!).toBe(false);
    expect(months[1]).toMatchObject({ startFrom: 27 });
  });

  it('@m1 gives two local eras in one dynasty distinct ids so continuity does not merge them', () => {
    const validation = validateFixture('good', 'add-era-months.yaml');
    const first = validation.overrides[0]!;
    if (first.op !== 'add-era') throw new Error('fixture is not add-era');
    const second: AddEraOverride = {
      ...first,
      id: 'add-era-months-good-two',
      era: { ...first.era, slug: 'fake-jia-months-two' },
    };
    const built = buildAddEraMonthRows([first, second]);
    expect(built.issues).toEqual([]);
    expect(new Set(built.rows.map((item) => item.eraId)).size).toBe(2);
    expect(built.rows.filter((item) => item.eraIdText?.endsWith('-two'))[0]?.eraId).toBe(-1000001);

    const { overlaps } = checkRegimeContinuity(built.rows);
    expect(overlaps.length).toBeGreaterThan(0);
    for (const overlap of overlaps) expect(overlap.eraIds[0]).not.toBe(overlap.eraIds[1]);
  });
});

describe('@m1 add-era yearsAuto', () => {
  const AUTO_ERA_ID = 'era:local-fake-jia-years-auto';

  function yearsAutoTables(years: number[] = [1130, 1131, 1132]): EraTables {
    const first = years[0]!;
    const last = years.at(-1)!;
    const eras: EraSpan[] = [
      {
        id: 'era:ddbc-1',
        regimeId: 'regime:ddbc-1',
        rulerId: 'ruler:ddbc-1',
        kind: 'nianhao',
        name: '北元',
        startJdn: dateToJdn(first, 1, 1),
        endJdn: dateToJdn(last, 12, 31),
        startYear: first,
        endYear: last,
        firstYearNumber: 1,
        confidence: 'high',
        sources: [],
      },
    ];
    const eraYears: EraYear[] = years.map((y, index) => ({
      y,
      eraId: 'era:ddbc-1',
      ordinal: index + 1,
      label: '',
      firstMonth: 1,
      lastMonth: 12,
      startJdn: dateToJdn(y, 1, 1),
      endJdn: dateToJdn(y, 12, 31),
      primary: index === years.length - 1,
      displayOrder: 1,
    }));
    return {
      regimes: [{ id: 'regime:ddbc-1', name: '北', nameTrad: '北', ddbcDynastyId: 1 }],
      rulers: [],
      eras,
      eraYears,
      eraNames: {},
      droppedProlepsis: 0,
      anchorGanzhiMismatch: 0,
      warnings: [],
    };
  }

  function calendarMonthRows(years: number[] = [1130, 1131, 1132]): EraMonthRow[] {
    const rows: EraMonthRow[] = [];
    for (const y of years) {
      for (let month = 1; month <= 12; month += 1) {
        const first = dateToJdn(y, month, 1);
        const nextFirst = month === 12 ? dateToJdn(y + 1, 1, 1) : dateToJdn(y, month + 1, 1);
        rows.push(row({ eraId: 1, dynastyId: 1, year: y, month, first, last: nextFirst - 1 }));
      }
    }
    return rows;
  }

  function goodYearsAuto(): AddEraOverride {
    const validation = validateFixture('good', 'add-era-years-auto.yaml');
    expect(validation.issues).toEqual([]);
    const override = validation.overrides[0]!;
    if (override.op !== 'add-era') throw new Error('fixture is not add-era');
    return override;
  }

  function withYearsAuto(patch: Partial<NonNullable<AddEraOverride['yearsAuto']>>): AddEraOverride {
    const base = goodYearsAuto();
    return { ...base, yearsAuto: { ...base.yearsAuto!, ...patch } };
  }

  it('@m1 validates the good fixture with calendarRegime and a year range', () => {
    const override = goodYearsAuto();
    expect(override.years).toBeUndefined();
    expect(override.yearsAuto).toMatchObject({
      calendarRegime: 'regime:ddbc-1',
      firstY: 1130,
      lastY: 1132,
    });
  });

  it('@m1 expands yearsAuto into one full era-year per calendar year', () => {
    const tables = yearsAutoTables();
    const result = applyEraOverrides(tables, [goodYearsAuto()], undefined, calendarMonthRows());
    expect(result.issues).toEqual([]);
    expect(result.applied).toBe(1);
    expect(tables.eras.find((era) => era.id === AUTO_ERA_ID)).toMatchObject({
      startYear: 1130,
      startMonth: 1,
      endYear: 1132,
      endMonth: 12,
      firstYearNumber: 1,
      startJdn: dateToJdn(1130, 1, 1),
      endJdn: dateToJdn(1132, 12, 31),
    });
    const eraYears = tables.eraYears.filter((eraYear) => eraYear.eraId === AUTO_ERA_ID);
    expect(
      eraYears.map((eraYear) => [
        eraYear.y,
        eraYear.ordinal,
        eraYear.firstMonth,
        eraYear.lastMonth,
        eraYear.startJdn,
        eraYear.endJdn,
        eraYear.monthsLabel,
      ]),
    ).toEqual([
      [1130, 1, 1, 12, dateToJdn(1130, 1, 1), dateToJdn(1130, 12, 31), undefined],
      [1131, 2, 1, 12, dateToJdn(1131, 1, 1), dateToJdn(1131, 12, 31), undefined],
      [1132, 3, 1, 12, dateToJdn(1132, 1, 1), dateToJdn(1132, 12, 31), undefined],
    ]);
  });

  it('@m1 clips the first/last year to firstDay/lastDay with month labels', () => {
    const tables = yearsAutoTables();
    const clipped = withYearsAuto({ firstDay: '1130-10-04', lastDay: '1132-02-05' });
    const result = applyEraOverrides(tables, [clipped], undefined, calendarMonthRows());
    expect(result.issues).toEqual([]);
    expect(tables.eras.find((era) => era.id === AUTO_ERA_ID)).toMatchObject({
      startYear: 1130,
      startMonth: 10,
      endYear: 1132,
      endMonth: 2,
      startJdn: dateToJdn(1130, 10, 4),
      endJdn: dateToJdn(1132, 2, 5),
    });
    const eraYears = tables.eraYears.filter((eraYear) => eraYear.eraId === AUTO_ERA_ID);
    expect(eraYears[0]).toMatchObject({
      y: 1130,
      ordinal: 1,
      firstMonth: 10,
      lastMonth: 12,
      startJdn: dateToJdn(1130, 10, 4),
      endJdn: dateToJdn(1130, 12, 31),
      monthsLabel: '十月–十二月',
    });
    expect(eraYears[1]?.monthsLabel).toBeUndefined();
    expect(eraYears[2]).toMatchObject({
      y: 1132,
      ordinal: 3,
      firstMonth: 1,
      lastMonth: 2,
      startJdn: dateToJdn(1132, 1, 1),
      endJdn: dateToJdn(1132, 2, 5),
      monthsLabel: '正月–二月',
    });
  });

  it('@m1 takes firstOrdinal and skips year 0', () => {
    const tables = yearsAutoTables([-1, 1, 2]);
    const override = withYearsAuto({ firstY: -1, lastY: 2, firstOrdinal: 5 });
    const result = applyEraOverrides(tables, [override], undefined, calendarMonthRows([-1, 1, 2]));
    expect(result.issues).toEqual([]);
    const eraYears = tables.eraYears.filter((eraYear) => eraYear.eraId === AUTO_ERA_ID);
    expect(eraYears.map((eraYear) => [eraYear.y, eraYear.ordinal])).toEqual([
      [-1, 5],
      [1, 6],
      [2, 7],
    ]);
    expect(tables.eras.find((era) => era.id === AUTO_ERA_ID)?.firstYearNumber).toBe(5);
  });

  it('@m1 reports a calendarRegime year that has no eraYears', () => {
    const tables = yearsAutoTables();
    const result = applyEraOverrides(
      tables,
      [withYearsAuto({ lastY: 1133 })],
      undefined,
      calendarMonthRows(),
    );
    expect(result.applied).toBe(0);
    expect(result.issues.map((issue) => issue.message).join('\n')).toMatch(
      /yearsAuto 的 calendarRegime 在 1133 年无年份/,
    );
    expect(tables.eras.find((era) => era.id === AUTO_ERA_ID)).toBeUndefined();
  });

  it('@m1 reports an unknown calendarRegime', () => {
    const tables = yearsAutoTables();
    const result = applyEraOverrides(
      tables,
      [withYearsAuto({ calendarRegime: 'regime:ddbc-99' })],
      undefined,
      calendarMonthRows(),
    );
    expect(result.issues[0]?.message).toMatch(/yearsAuto 的 calendarRegime 在 1130 年无年份/);
  });

  it('@m1 reports firstDay outside the first year', () => {
    const tables = yearsAutoTables();
    const result = applyEraOverrides(
      tables,
      [withYearsAuto({ firstDay: '1129-12-31' })],
      undefined,
      calendarMonthRows(),
    );
    expect(result.applied).toBe(0);
    expect(result.issues[0]?.message).toMatch(
      /add-era yearsAuto firstDay 超出 firstY（1130）年范围/,
    );
  });

  it('@m1 reports lastDay outside the last year', () => {
    const tables = yearsAutoTables();
    const result = applyEraOverrides(
      tables,
      [withYearsAuto({ lastDay: '1133-01-01' })],
      undefined,
      calendarMonthRows(),
    );
    expect(result.applied).toBe(0);
    expect(result.issues[0]?.message).toMatch(/add-era yearsAuto lastDay 超出 lastY（1132）年范围/);
  });

  it('@m1 requires monthRows to resolve a clipped month', () => {
    const tables = yearsAutoTables();
    const result = applyEraOverrides(tables, [withYearsAuto({ firstDay: '1130-10-04' })]);
    expect(result.applied).toBe(0);
    expect(result.issues[0]?.message).toMatch(
      /add-era yearsAuto 裁剪日期 1130-10-04 不在 calendarRegime 的月表中/,
    );
  });

  it('@m1 reports firstY later than lastY at apply time', () => {
    const tables = yearsAutoTables();
    const result = applyEraOverrides(
      tables,
      [withYearsAuto({ firstY: 1132, lastY: 1130 })],
      undefined,
      calendarMonthRows(),
    );
    expect(result.applied).toBe(0);
    expect(result.issues[0]?.message).toMatch(/add-era yearsAuto firstY 晚于 lastY/);
  });

  it('@m1 rejects add-era with neither years nor yearsAuto', () => {
    expect(fixtureMessages('bad', 'add-era-years-auto-missing.yaml')).toMatch(
      /add-era 须且只能有 years 或 yearsAuto 之一/,
    );
  });

  it('@m1 rejects add-era with both years and yearsAuto', () => {
    expect(fixtureMessages('bad', 'add-era-years-auto-both.yaml')).toMatch(
      /add-era 须且只能有 years 或 yearsAuto 之一/,
    );
  });

  it('@m1 rejects yearsAuto with firstY later than lastY', () => {
    expect(fixtureMessages('bad', 'add-era-years-auto-order.yaml')).toMatch(
      /add-era yearsAuto firstY 晚于 lastY/,
    );
  });

  it('@m1 rejects yearsAuto with a non-positive firstOrdinal', () => {
    expect(fixtureMessages('bad', 'add-era-years-auto-ordinal.yaml')).toMatch(
      /add-era yearsAuto firstOrdinal 必须是正整数/,
    );
  });

  it('@m1 rejects yearsAuto together with months', () => {
    expect(fixtureMessages('bad', 'add-era-years-auto-months.yaml')).toMatch(
      /add-era yearsAuto 不得带 months/,
    );
  });

  it('@m1 rejects gregorian add-era with yearsAuto', () => {
    expect(fixtureMessages('bad', 'add-era-years-auto-gregorian.yaml')).toMatch(
      /公历 add-era 不得带 yearsAuto/,
    );
  });

  it('@m1 accepts calendarRegime as array: y1 from A, y2 union of A+B, y3,y4 from B', () => {
    const tablesA: EraTables = {
      regimes: [{ id: 'regime:A', name: 'A', nameTrad: 'A', ddbcDynastyId: 1 }],
      rulers: [],
      eras: [
        {
          id: 'era:ddbc-A',
          regimeId: 'regime:A',
          rulerId: 'ruler:A',
          kind: 'nianhao',
          name: 'A元',
          startJdn: dateToJdn(1, 1, 1),
          endJdn: dateToJdn(2, 6, 30),
          startYear: 1,
          endYear: 2,
          firstYearNumber: 1,
          confidence: 'high',
          sources: [],
        },
      ],
      eraYears: [
        {
          y: 1,
          eraId: 'era:ddbc-A',
          ordinal: 1,
          label: '',
          firstMonth: 1,
          lastMonth: 12,
          startJdn: dateToJdn(1, 1, 1),
          endJdn: dateToJdn(1, 12, 31),
          primary: false,
          displayOrder: 1,
        },
        {
          y: 2,
          eraId: 'era:ddbc-A',
          ordinal: 2,
          label: '',
          firstMonth: 1,
          lastMonth: 6,
          startJdn: dateToJdn(2, 1, 1),
          endJdn: dateToJdn(2, 6, 30),
          primary: true,
          displayOrder: 1,
        },
      ],
      eraNames: {},
      droppedProlepsis: 0,
      anchorGanzhiMismatch: 0,
      warnings: [],
    };
    const tablesB: EraTables = {
      regimes: [{ id: 'regime:B', name: 'B', nameTrad: 'B', ddbcDynastyId: 2 }],
      rulers: [],
      eras: [
        {
          id: 'era:ddbc-B',
          regimeId: 'regime:B',
          rulerId: 'ruler:B',
          kind: 'nianhao',
          name: 'B元',
          startJdn: dateToJdn(2, 7, 1),
          endJdn: dateToJdn(4, 12, 31),
          startYear: 2,
          endYear: 4,
          firstYearNumber: 1,
          confidence: 'high',
          sources: [],
        },
      ],
      eraYears: [
        {
          y: 2,
          eraId: 'era:ddbc-B',
          ordinal: 1,
          label: '',
          firstMonth: 7,
          lastMonth: 12,
          startJdn: dateToJdn(2, 7, 1),
          endJdn: dateToJdn(2, 12, 31),
          primary: false,
          displayOrder: 1,
        },
        {
          y: 3,
          eraId: 'era:ddbc-B',
          ordinal: 2,
          label: '',
          firstMonth: 1,
          lastMonth: 12,
          startJdn: dateToJdn(3, 1, 1),
          endJdn: dateToJdn(3, 12, 31),
          primary: false,
          displayOrder: 1,
        },
        {
          y: 4,
          eraId: 'era:ddbc-B',
          ordinal: 3,
          label: '',
          firstMonth: 1,
          lastMonth: 12,
          startJdn: dateToJdn(4, 1, 1),
          endJdn: dateToJdn(4, 12, 31),
          primary: true,
          displayOrder: 1,
        },
      ],
      eraNames: {},
      droppedProlepsis: 0,
      anchorGanzhiMismatch: 0,
      warnings: [],
    };
    const tables: EraTables = {
      ...tablesA,
      eras: [...tablesA.eras, ...tablesB.eras],
      eraYears: [...tablesA.eraYears, ...tablesB.eraYears],
    };
    const monthRows: EraMonthRow[] = [];
    for (const y of [1, 2, 3, 4]) {
      for (let month = 1; month <= 12; month += 1) {
        const first = dateToJdn(y, month, 1);
        const nextFirst = month === 12 ? dateToJdn(y + 1, 1, 1) : dateToJdn(y, month + 1, 1);
        monthRows.push(
          row({
            eraId: y <= 2 ? 1 : 2,
            dynastyId: y <= 2 ? 1 : 2,
            year: y,
            month,
            first,
            last: nextFirst - 1,
          }),
        );
      }
    }
    const base = goodYearsAuto();
    const override = {
      ...base,
      id: 'add-era-years-auto-array',
      era: { ...base.era, slug: 'fake-jia-years-auto-array' },
      yearsAuto: {
        calendarRegime: ['regime:A', 'regime:B'],
        firstY: 1,
        lastY: 4,
      },
    };
    const result = applyEraOverrides(tables, [override], undefined, monthRows);
    expect(result.issues).toEqual([]);
    expect(result.applied).toBe(1);
    const eraYears = tables.eraYears.filter(
      (eraYear) => eraYear.eraId === 'era:local-fake-jia-years-auto-array',
    );
    expect(
      eraYears.map((eraYear) => [
        eraYear.y,
        eraYear.ordinal,
        eraYear.firstMonth,
        eraYear.lastMonth,
      ]),
    ).toEqual([
      [1, 1, 1, 12],
      [2, 2, 1, 12],
      [3, 3, 1, 12],
      [4, 4, 1, 12],
    ]);
    // y1 from regime:A; y2 bounds are the union of A's and B's y2 bounds; y3,y4 from regime:B
    expect(eraYears[0]!.startJdn).toBe(dateToJdn(1, 1, 1));
    expect(eraYears[0]!.endJdn).toBe(dateToJdn(1, 12, 31));
    expect(eraYears[1]!.startJdn).toBe(dateToJdn(2, 1, 1));
    expect(eraYears[1]!.endJdn).toBe(dateToJdn(2, 12, 31));
    expect(eraYears[2]!.startJdn).toBe(dateToJdn(3, 1, 1));
    expect(eraYears[3]!.endJdn).toBe(dateToJdn(4, 12, 31));
  });

  it('@m1 rejects empty calendarRegime array', () => {
    expect(fixtureMessages('bad', 'add-era-years-auto-calendar-empty.yaml')).toMatch(
      /add-era yearsAuto calendarRegime 须为字符串或非空字符串数组/,
    );
  });

  it('@m1 rejects calendarRegime array with non-string element', () => {
    expect(fixtureMessages('bad', 'add-era-years-auto-calendar-nonstring.yaml')).toMatch(
      /add-era yearsAuto calendarRegime 须为字符串或非空字符串数组/,
    );
  });
});

describe('@m1 M4 patch-month new moon', () => {
  function applyFixture(folder: 'good' | 'bad', name: string) {
    const validation = validateFixture(folder, name);
    expect(validation.issues).toEqual([]);
    const rows = [
      row({
        monthId: 7,
        first: dateToJdn(100, 1, 1),
        last: dateToJdn(100, 1, 29),
        startFrom: 1,
      }),
    ];
    return applyMonthOverrides(rows, validation.overrides);
  }

  it('@m1 rejects a firstDay change without 陈垣', () => {
    const result = applyFixture('bad', 'patch-month-new-moon-no-chen.yaml');
    expect(result.issues.map((issue) => issue.message).join('\n')).toMatch(
      /patch-month 改动朔日须引陈垣朔闰表（sha1\+page）：patch-month-new-moon-no-chen/,
    );
    expect(result.applied).toBe(0);
  });

  it('@m1 accepts a firstDay change citing 陈垣', () => {
    const result = applyFixture('good', 'patch-month-new-moon-with-chen.yaml');
    expect(result.issues).toEqual([]);
    expect(result.applied).toBe(1);
    expect(result.rows[0]).toMatchObject({ first: dateToJdn(100, 1, 2) });
  });

  it('@m1 accepts moving firstDay and startFrom together (same implied new moon)', () => {
    const result = applyFixture('good', 'patch-month-new-moon-split.yaml');
    expect(result.issues).toEqual([]);
    expect(result.applied).toBe(1);
    expect(result.rows[0]).toMatchObject({ first: dateToJdn(100, 1, 2), startFrom: 2 });
  });
});

describe('@m1 patch-month month/leap fields', () => {
  it('@m1 applies a patch-month changing month 12 to 10 and rewrites the month label', () => {
    const rows = [
      row({
        monthId: 9,
        month: 12,
        first: dateToJdn(100, 1, 1),
        last: dateToJdn(100, 1, 29),
      }),
    ];
    const overrides: EraOverride[] = [
      {
        id: 'patch-month-month-post',
        op: 'patch-month',
        reason: 'test',
        sources: [],
        target: { monthId: 9 },
        was: { month: 12 },
        set: { month: 10 },
      },
    ];
    const result = applyMonthOverrides(rows, overrides);
    expect(result.issues).toEqual([]);
    expect(result.applied).toBe(1);
    expect(result.rows[0]).toMatchObject({ month: 10, leap: false, monthNameTrad: '十' });
  });

  it('@m1 rewrites the month label with 閏 when the patch turns the month into a leap month', () => {
    const rows = [row({ monthId: 9, month: 10 })];
    const overrides: EraOverride[] = [
      {
        id: 'patch-month-leap-post',
        op: 'patch-month',
        reason: 'test',
        sources: [],
        target: { monthId: 9 },
        was: { leap: false },
        set: { leap: true },
      },
    ];
    const result = applyMonthOverrides(rows, overrides);
    expect(result.issues).toEqual([]);
    expect(result.applied).toBe(1);
    expect(result.rows[0]).toMatchObject({ month: 10, leap: true, monthNameTrad: '閏十' });
  });

  it('@m1 skips a patch-month whose was month mismatches DDBC', () => {
    const rows = [row({ monthId: 9, month: 12 })];
    const overrides: EraOverride[] = [
      {
        id: 'patch-was-month-mismatch',
        op: 'patch-month',
        reason: 'test',
        sources: [],
        target: { monthId: 9 },
        was: { month: 10 },
        set: { month: 10 },
      },
    ];
    const result = applyMonthOverrides(rows, overrides);
    expect(result.issues).toHaveLength(1);
    expect(result.applied).toBe(0);
    expect(result.issues[0]?.message).toMatch(
      /patch-month month 的 was（10）与 DDBC 原值（12）不符/,
    );
    expect(result.rows[0]).toMatchObject({ month: 12, monthNameTrad: '十二' });
  });

  it('@m1 rejects a patch-month set.month outside 1–12', () => {
    expect(fixtureMessages('bad', 'patch-month-month-13.yaml')).toMatch(
      /patch-month month 须为 1–12 的整数/,
    );
  });

  it('@m1 rejects a patch-month set.leap that is not a boolean', () => {
    expect(fixtureMessages('bad', 'patch-month-month-leap-yes.yaml')).toMatch(
      /patch-month leap 须为布尔值/,
    );
  });

  it('@m1 rejects a patch-month was.month outside 1–12', () => {
    expect(fixtureMessages('bad', 'patch-month-month-was-type.yaml')).toMatch(
      /patch-month was month 须为 1–12 的整数/,
    );
  });

  it('@m1 rejects a patch-month was.leap that is not a boolean', () => {
    expect(fixtureMessages('bad', 'patch-month-month-was-leap-type.yaml')).toMatch(
      /patch-month was leap 须为布尔值/,
    );
  });

  it('@m1 applies the patch-month month/leap good fixture end to end', () => {
    const validation = validateFixture('good', 'patch-month-month-leap.yaml');
    expect(validation.issues).toEqual([]);
    const result = applyMonthOverrides([row({ monthId: 7, month: 12 })], validation.overrides);
    expect(result.issues).toEqual([]);
    expect(result.applied).toBe(1);
    expect(result.rows[0]).toMatchObject({ month: 10, leap: true, monthNameTrad: '閏十' });
  });
});

describe('@m1 continuity sees local add-era rows', () => {
  it('@m1 a gap between DDBC rows disappears once the local rows fill it', () => {
    const before = row({ monthId: 1, eraId: 1, month: 1, first: 100, last: 128 });
    const after = row({ monthId: 2, eraId: 1, month: 3, first: 158, last: 186 });
    const local = row({ monthId: -1000000, eraId: -1000000, month: 2, first: 129, last: 157 });
    expect(checkRegimeContinuity([before, after]).gaps).toHaveLength(1);
    expect(checkRegimeContinuity([before, local, after]).gaps).toEqual([]);
  });
});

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

    const single = [row({ month: 1, first: dateToJdn(100, 1, 1), last: dateToJdn(100, 1, 29) })];
    expect(monthsLabelForRows(single)).toBe('正月–正月');
    expect(buildEraTables(single).eraYears[0]?.monthsLabel).toBe('正月');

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

  it('reports the 正月 row ganzhi it compared, not the first row of a year spanning two ganzhi years (唐肃宗元年)', () => {
    // 肃宗元年：renumber-year 把上元二年末的建戌、建亥月（辛丑 761）并入元年，正月为建子月（761-12，壬寅 762）。
    const xu = dateToJdn(761, 10, 23);
    const zi = dateToJdn(761, 12, 2);
    const result = anchorYearForRows([
      row({ year: 1, month: 9, first: xu, last: xu + 9, ganzhi: ganzhi(761) }),
      row({ year: 1, month: 10, first: xu + 10, last: zi - 1, ganzhi: ganzhi(761) }),
      row({ year: 1, month: 1, first: zi, last: zi + 28, ganzhi: ganzhi(762) }),
    ]);
    expect(ganzhi(761)).toBe('辛丑');
    expect(result).toEqual({ year: 762, mismatch: true, usedGanzhiFallback: true, ganzhi: '壬寅' });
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

  it('@m1 patches a month first/last, startFrom and year', () => {
    const rows = [
      row({
        monthId: 7,
        year: 1,
        month: 1,
        first: dateToJdn(100, 1, 1),
        last: dateToJdn(100, 1, 29),
      }),
    ];
    const overrides: EraOverride[] = [
      {
        id: 'patch-month',
        op: 'patch-month',
        reason: 'test',
        sources: [
          {
            id: 'chen-yuan-shuorunbiao',
            locator: '勵耘書屋本（Commons SSID-12410173）第1頁',
            sha1: '6b3c72dddde02d3f79cf255b424d62627d6a348a',
            page: '1',
          },
        ],
        target: { monthId: 7 },
        was: {
          firstDay: '0100-01-01',
          lastDay: '0100-01-29',
          startFrom: 1,
          yearNo: 1,
        },
        set: {
          firstDay: '0100-02-01',
          lastDay: '0100-02-29',
          startFrom: 3,
          yearNo: 2,
        },
      },
    ];
    const result = applyMonthOverrides(rows, overrides);
    expect(result.issues).toEqual([]);
    expect(result.applied).toBe(1);
    expect(result.rows[0]).toMatchObject({
      first: dateToJdn(100, 2, 1),
      last: dateToJdn(100, 2, 29),
      startFrom: 3,
      year: 2,
    });
  });

  it('@m1 applies a patch-month whose was matches the DDBC original', () => {
    const rows = [
      row({
        monthId: 7,
        year: 1,
        month: 1,
        first: dateToJdn(100, 1, 1),
        last: dateToJdn(100, 1, 29),
      }),
    ];
    const overrides: EraOverride[] = [
      {
        id: 'patch-was-match',
        op: 'patch-month',
        reason: 'test',
        sources: [
          {
            id: 'chen-yuan-shuorunbiao',
            locator: '勵耘書屋本（Commons SSID-12410173）第1頁',
            sha1: '6b3c72dddde02d3f79cf255b424d62627d6a348a',
            page: '1',
          },
        ],
        target: { monthId: 7 },
        was: { firstDay: '0100-01-01', lastDay: '0100-01-29', startFrom: 1 },
        set: { firstDay: '0100-02-01', lastDay: '0100-02-28', startFrom: 2 },
      },
    ];
    const result = applyMonthOverrides(rows, overrides);
    expect(result.issues).toEqual([]);
    expect(result.applied).toBe(1);
    expect(result.rows[0]).toMatchObject({
      first: dateToJdn(100, 2, 1),
      last: dateToJdn(100, 2, 28),
      startFrom: 2,
    });
  });

  it('@m1 skips a patch-month whose was firstDay mismatches DDBC', () => {
    const rows = [
      row({
        monthId: 7,
        first: dateToJdn(100, 1, 1),
        last: dateToJdn(100, 1, 29),
      }),
    ];
    const overrides: EraOverride[] = [
      {
        id: 'patch-was-first-mismatch',
        op: 'patch-month',
        reason: 'test',
        sources: [],
        target: { monthId: 7 },
        was: { firstDay: '0100-01-02' },
        set: { firstDay: '0100-02-01' },
      },
    ];
    const result = applyMonthOverrides(rows, overrides);
    expect(result.issues).toHaveLength(1);
    expect(result.applied).toBe(0);
    expect(result.issues[0]?.message).toMatch(
      /patch-month firstDay 的 was（0100-01-02）与 DDBC 原值（0100-01-01）不符/,
    );
    expect(result.rows[0]).toMatchObject({ first: dateToJdn(100, 1, 1) });
  });

  it('@m1 skips a patch-month whose was lastDay mismatches DDBC', () => {
    const rows = [
      row({
        monthId: 7,
        first: dateToJdn(100, 1, 1),
        last: dateToJdn(100, 1, 29),
      }),
    ];
    const overrides: EraOverride[] = [
      {
        id: 'patch-was-last-mismatch',
        op: 'patch-month',
        reason: 'test',
        sources: [],
        target: { monthId: 7 },
        was: { lastDay: '0100-01-30' },
        set: { lastDay: '0100-02-28' },
      },
    ];
    const result = applyMonthOverrides(rows, overrides);
    expect(result.issues).toHaveLength(1);
    expect(result.applied).toBe(0);
    expect(result.issues[0]?.message).toMatch(
      /patch-month lastDay 的 was（0100-01-30）与 DDBC 原值（0100-01-29）不符/,
    );
    expect(result.rows[0]).toMatchObject({ last: dateToJdn(100, 1, 29) });
  });

  it('@m1 skips a patch-month whose was startFrom mismatches DDBC', () => {
    const rows = [row({ monthId: 7, startFrom: 1 })];
    const overrides: EraOverride[] = [
      {
        id: 'patch-was-startfrom-mismatch',
        op: 'patch-month',
        reason: 'test',
        sources: [],
        target: { monthId: 7 },
        was: { startFrom: 2 },
        set: { startFrom: 3 },
      },
    ];
    const result = applyMonthOverrides(rows, overrides);
    expect(result.issues).toHaveLength(1);
    expect(result.applied).toBe(0);
    expect(result.issues[0]?.message).toMatch(
      /patch-month startFrom 的 was（2）与 DDBC 原值（1）不符/,
    );
    expect(result.rows[0]).toMatchObject({ startFrom: 1 });
  });

  it('@m1 skips a patch-month whose was yearNo mismatches DDBC', () => {
    const rows = [row({ monthId: 7, year: 1 })];
    const overrides: EraOverride[] = [
      {
        id: 'patch-was-yearno-mismatch',
        op: 'patch-month',
        reason: 'test',
        sources: [],
        target: { monthId: 7 },
        was: { yearNo: 2 },
        set: { yearNo: 3 },
      },
    ];
    const result = applyMonthOverrides(rows, overrides);
    expect(result.issues).toHaveLength(1);
    expect(result.applied).toBe(0);
    expect(result.issues[0]?.message).toMatch(
      /patch-month yearNo 的 was（2）与 DDBC 原值（1）不符/,
    );
    expect(result.rows[0]).toMatchObject({ year: 1 });
  });

  it('@m1 skips a patch-month whose was is missing at apply time', () => {
    const overrides = [
      {
        id: 'patch-was-missing-apply',
        op: 'patch-month',
        reason: 'test',
        sources: [],
        target: { monthId: 7 },
        set: { startFrom: 2 },
      },
    ] as unknown as EraOverride[];
    const result = applyMonthOverrides([row({ monthId: 7, startFrom: 1 })], overrides);
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]?.message).toMatch(/patch-month 缺少 was（DDBC 原值）/);
    expect(result.applied).toBe(0);
    expect(result.rows[0]).toMatchObject({ startFrom: 1 });
  });

  it('@m1 skips a patch-month whose was date is invalid at apply time', () => {
    const overrides: EraOverride[] = [
      {
        id: 'patch-was-invalid-apply',
        op: 'patch-month',
        reason: 'test',
        sources: [],
        target: { monthId: 7 },
        was: { firstDay: '0100-00-01' },
        set: { firstDay: '0100-01-02' },
      },
    ];
    const result = applyMonthOverrides([row({ monthId: 7 })], overrides);
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]?.message).toMatch(/patch-month was firstDay 不是有效日期：0100-00-01/);
    expect(result.applied).toBe(0);
    expect(result.rows[0]).toMatchObject({ first: dateToJdn(100, 1, 1) });
  });

  it('@m1 skips a patch-month whose was key set differs from set at apply time', () => {
    const overrides: EraOverride[] = [
      {
        id: 'patch-was-keyset-mismatch-apply',
        op: 'patch-month',
        reason: 'test',
        sources: [],
        target: { monthId: 7 },
        was: { firstDay: '0100-01-01' },
        set: { lastDay: '0100-01-28' },
      },
    ];
    const result = applyMonthOverrides([row({ monthId: 7 })], overrides);
    expect(result.applied).toBe(0);
    expect(result.rows[0]).toMatchObject({
      first: dateToJdn(100, 1, 1),
      last: dateToJdn(100, 1, 29),
    });
    const text = result.issues.map((issue) => issue.message).join('\n');
    expect(text).toMatch(/patch-month was 缺少字段：lastDay/);
    expect(text).toMatch(/patch-month was 有多余字段：firstDay/);
  });

  it('@m1 reports a patch-month with an unknown monthId', () => {
    const overrides: EraOverride[] = [
      {
        id: 'patch-missing',
        op: 'patch-month',
        reason: 'test',
        sources: [],
        target: { monthId: 999 },
        was: { startFrom: 1 },
        set: { startFrom: 2 },
      },
    ];
    const result = applyMonthOverrides([row({ monthId: 1 })], overrides);
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]?.message).toMatch(/找不到目标 monthId/);
  });

  it('@m1 renumbers an era-year so buildEraTables yields one era-year', () => {
    const rows = [
      row({
        monthId: 1,
        year: 1,
        month: 1,
        first: dateToJdn(100, 1, 1),
        last: dateToJdn(100, 1, 29),
      }),
      row({
        monthId: 2,
        year: 1,
        month: 2,
        first: dateToJdn(100, 2, 1),
        last: dateToJdn(100, 2, 29),
      }),
    ];
    const overrides: EraOverride[] = [
      {
        id: 'renumber',
        op: 'renumber-year',
        reason: 'test',
        sources: [],
        target: { ddbcEraId: 1, yearNo: 1 },
        set: { yearNo: 2 },
      },
    ];
    const result = applyMonthOverrides(rows, overrides);
    expect(result.issues).toEqual([]);
    expect(result.rows.map((item) => item.year)).toEqual([2, 2]);
    expect(buildEraTables(result.rows).eraYears).toHaveLength(1);
  });

  it('@m1 applies patch-month, then renumber-year, then add-months in order', () => {
    const rows = [
      row({
        monthId: 1,
        eraId: 5,
        year: 1,
        month: 1,
        first: dateToJdn(100, 1, 1),
        last: dateToJdn(100, 1, 29),
      }),
    ];
    const overrides: EraOverride[] = [
      {
        id: 'patch-before-renumber',
        op: 'patch-month',
        reason: 'test',
        sources: [],
        target: { monthId: 1 },
        was: { yearNo: 1 },
        set: { yearNo: 2 },
      },
      {
        id: 'renumber-patched-year',
        op: 'renumber-year',
        reason: 'test',
        sources: [],
        target: { ddbcEraId: 5, yearNo: 2 },
        set: { yearNo: 3 },
      },
      {
        id: 'add-to-renumbered-year',
        op: 'add-months',
        reason: 'test',
        sources: [],
        target: { ddbcEraId: 5 },
        months: [
          {
            yearNo: 3,
            month: 2,
            monthNameTrad: '二',
            firstDay: '0100-02-01',
            lastDay: '0100-02-29',
          },
        ],
      },
    ];
    const result = applyMonthOverrides(rows, overrides);
    expect(result.issues).toEqual([]);
    expect(result.rows.map((item) => [item.year, item.month])).toEqual([
      [3, 1],
      [3, 2],
    ]);
    expect(result.rows[1]?.ganzhi).toBe(ganzhi(100));
  });

  it('@m1 inserts add-months rows with negative ids and copied fields', () => {
    const rows = [
      row({
        monthId: 1,
        eraId: 5,
        emperorId: 9,
        dynastyId: 3,
        year: 1,
        month: 1,
        first: dateToJdn(100, 1, 1),
        last: dateToJdn(100, 1, 29),
      }),
    ];
    const overrides: EraOverride[] = [
      {
        id: 'add-months',
        op: 'add-months',
        reason: 'test',
        sources: [],
        target: { ddbcEraId: 5 },
        months: [
          {
            yearNo: 1,
            month: 2,
            monthNameTrad: '二',
            firstDay: '0100-02-01',
            lastDay: '0100-02-29',
          },
        ],
      },
    ];
    const result = applyMonthOverrides(rows, overrides);
    expect(result.issues).toEqual([]);
    expect(result.rows).toHaveLength(2);
    expect(result.rows[1]).toMatchObject({
      monthId: -1001,
      eraId: 5,
      eraName: '甲元',
      emperorId: 9,
      emperorName: '甲祖',
      dynastyId: 3,
      dynastyName: '甲国',
      year: 1,
      month: 2,
      monthNameTrad: '二',
      first: dateToJdn(100, 2, 1),
      last: dateToJdn(100, 2, 29),
      ganzhi: ganzhi(100),
      startFrom: 1,
      status: 'S',
    });
  });

  it('@m1 reports a patch that makes first later than last', () => {
    const rows = [
      row({
        monthId: 1,
        first: dateToJdn(100, 1, 1),
        last: dateToJdn(100, 1, 29),
      }),
    ];
    const overrides: EraOverride[] = [
      {
        id: 'patch-order',
        op: 'patch-month',
        reason: 'test',
        sources: [],
        target: { monthId: 1 },
        was: { firstDay: '0100-01-01' },
        set: { firstDay: '0100-03-01' },
      },
    ];
    const result = applyMonthOverrides(rows, overrides);
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]?.message).toMatch(/first 晚于 last/);
  });

  it('@m1 maps name-era names and ruler names by era id', () => {
    const overrides: EraOverride[] = [
      {
        id: 'name-era',
        op: 'name-era',
        reason: 'test',
        sources: [],
        target: { ddbcEraId: 11 },
        set: { name: '甲元', rulerName: '甲祖' },
      },
      {
        id: 'name-era-ruler',
        op: 'name-era',
        reason: 'test',
        sources: [],
        target: { ddbcEraId: 12 },
        set: { rulerName: '乙祖' },
      },
    ];
    const result = eraNameOverrides(overrides);
    expect(result.eraNames.get(11)).toBe('甲元');
    expect(result.eraNames.has(12)).toBe(false);
    expect(result.rulerNames.get(11)).toBe('甲祖');
    expect(result.rulerNames.get(12)).toBe('乙祖');
  });

  it('@m1 does not append any add-months rows when one month fails', () => {
    const rows = [
      row({
        monthId: 1,
        eraId: 5,
        year: 1,
        month: 1,
        first: dateToJdn(100, 1, 1),
        last: dateToJdn(100, 1, 29),
      }),
    ];
    const overrides: EraOverride[] = [
      {
        id: 'add-months-partial',
        op: 'add-months',
        reason: 'test',
        sources: [],
        target: { ddbcEraId: 5 },
        months: [
          {
            yearNo: 1,
            month: 2,
            monthNameTrad: '二',
            firstDay: '0100-02-01',
            lastDay: '0100-02-29',
          },
          {
            yearNo: 99,
            month: 3,
            monthNameTrad: '三',
            firstDay: '0100-03-01',
            lastDay: '0100-03-29',
          },
        ],
      },
    ];
    const result = applyMonthOverrides(rows, overrides);
    expect(result.rows).toHaveLength(1);
    expect(result.applied).toBe(0);
    expect(result.issues.length).toBeGreaterThan(0);
  });

  it('@m1 reports add-months when the target era has no rows', () => {
    const overrides: EraOverride[] = [
      {
        id: 'add-months-missing-era',
        op: 'add-months',
        reason: 'test',
        sources: [],
        target: { ddbcEraId: 5 },
        months: [
          {
            yearNo: 1,
            month: 2,
            monthNameTrad: '二',
            firstDay: '0100-02-01',
            lastDay: '0100-02-29',
          },
        ],
      },
    ];
    const result = applyMonthOverrides([row({ eraId: 1 })], overrides);
    expect(result.rows).toHaveLength(1);
    expect(result.issues[0]?.message).toMatch(/找不到 era 5 的现有月行/);
  });

  it('@m1 reports add-months when the target era-year has no rows', () => {
    const overrides: EraOverride[] = [
      {
        id: 'add-months-missing-year',
        op: 'add-months',
        reason: 'test',
        sources: [],
        target: { ddbcEraId: 5 },
        months: [
          {
            yearNo: 3,
            month: 3,
            monthNameTrad: '三',
            firstDay: '0100-03-01',
            lastDay: '0100-03-29',
          },
        ],
      },
    ];
    const result = applyMonthOverrides([row({ eraId: 5, year: 1 })], overrides);
    expect(result.rows).toHaveLength(1);
    expect(result.applied).toBe(0);
    expect(result.issues[0]?.message).toMatch(/需该年已有行以取年干支/);
  });

  it('@m1 opens the next year of an era with the following ganzhi', () => {
    const rows = [
      row({
        monthId: 1,
        eraId: 5,
        year: 12,
        month: 12,
        ganzhi: '乙丑',
        first: dateToJdn(100, 12, 1),
        last: dateToJdn(100, 12, 29),
      }),
    ];
    const overrides: EraOverride[] = [
      {
        id: 'add-months-open-year',
        op: 'add-months',
        reason: 'test',
        sources: [],
        target: { ddbcEraId: 5 },
        months: [
          {
            yearNo: 13,
            month: 1,
            monthNameTrad: '正',
            firstDay: '0101-01-01',
            lastDay: '0101-01-29',
          },
        ],
      },
    ];
    const result = applyMonthOverrides(rows, overrides);
    expect(result.issues).toEqual([]);
    expect(result.rows).toHaveLength(2);
    expect(result.rows[1]).toMatchObject({ eraId: 5, year: 13, month: 1, ganzhi: '丙寅' });
  });

  it('@m1 wraps the ganzhi after 癸亥 to 甲子 when opening a year', () => {
    const rows = [
      row({
        monthId: 1,
        eraId: 5,
        year: 12,
        month: 12,
        ganzhi: '癸亥',
        first: dateToJdn(100, 12, 1),
        last: dateToJdn(100, 12, 29),
      }),
    ];
    const overrides: EraOverride[] = [
      {
        id: 'add-months-wrap-ganzhi',
        op: 'add-months',
        reason: 'test',
        sources: [],
        target: { ddbcEraId: 5 },
        months: [
          {
            yearNo: 13,
            month: 1,
            monthNameTrad: '正',
            firstDay: '0101-01-01',
            lastDay: '0101-01-29',
          },
        ],
      },
    ];
    const result = applyMonthOverrides(rows, overrides);
    expect(result.issues).toEqual([]);
    expect(result.rows[1]?.ganzhi).toBe('甲子');
  });

  it('@m1 rejects opening a year when the previous ganzhi is malformed', () => {
    const rows = [
      row({
        monthId: 1,
        eraId: 5,
        year: 12,
        month: 12,
        ganzhi: '乙寅',
        first: dateToJdn(100, 12, 1),
        last: dateToJdn(100, 12, 29),
      }),
    ];
    const overrides: EraOverride[] = [
      {
        id: 'add-months-bad-previous-ganzhi',
        op: 'add-months',
        reason: 'test',
        sources: [],
        target: { ddbcEraId: 5 },
        months: [
          {
            yearNo: 13,
            month: 1,
            monthNameTrad: '正',
            firstDay: '0101-01-01',
            lastDay: '0101-01-29',
          },
        ],
      },
    ];
    const result = applyMonthOverrides(rows, overrides);
    expect(result.rows).toHaveLength(1);
    expect(result.applied).toBe(0);
    expect(result.issues[0]?.message).toMatch(/add-months 上一年年干支无法顺推：5\/12（乙寅）/);
  });

  it('@m1 rejects opening a year when the previous rows disagree on ganzhi', () => {
    const rows = [
      row({
        monthId: 1,
        eraId: 5,
        year: 12,
        month: 11,
        ganzhi: '乙丑',
        first: dateToJdn(100, 11, 1),
        last: dateToJdn(100, 11, 29),
      }),
      row({
        monthId: 2,
        eraId: 5,
        year: 12,
        month: 12,
        ganzhi: '丙寅',
        first: dateToJdn(100, 12, 1),
        last: dateToJdn(100, 12, 29),
      }),
    ];
    const overrides: EraOverride[] = [
      {
        id: 'add-months-inconsistent-previous-ganzhi',
        op: 'add-months',
        reason: 'test',
        sources: [],
        target: { ddbcEraId: 5 },
        months: [
          {
            yearNo: 13,
            month: 1,
            monthNameTrad: '正',
            firstDay: '0101-01-01',
            lastDay: '0101-01-29',
          },
        ],
      },
    ];
    const result = applyMonthOverrides(rows, overrides);
    expect(result.rows).toHaveLength(2);
    expect(result.applied).toBe(0);
    expect(result.issues[0]?.message).toMatch(
      /add-months 上一年各行年干支不一致：5\/12（乙丑、丙寅）/,
    );
  });

  it('@m1 rejects a new year month that does not start after the previous year', () => {
    const rows = [
      row({
        monthId: 1,
        eraId: 5,
        year: 12,
        month: 12,
        ganzhi: '乙丑',
        first: dateToJdn(100, 12, 1),
        last: dateToJdn(100, 12, 29),
      }),
    ];
    const overrides: EraOverride[] = [
      {
        id: 'add-months-too-early',
        op: 'add-months',
        reason: 'test',
        sources: [],
        target: { ddbcEraId: 5 },
        months: [
          {
            yearNo: 13,
            month: 1,
            monthNameTrad: '正',
            firstDay: '0100-12-29',
            lastDay: '0101-01-29',
          },
        ],
      },
    ];
    const result = applyMonthOverrides(rows, overrides);
    expect(result.rows).toHaveLength(1);
    expect(result.applied).toBe(0);
    expect(result.issues[0]?.message).toMatch(/add-months 新开年份 5\/13 的月份须在上一年末月之后/);
  });

  it('@m1 adds multiple new-year months mixed with an existing year', () => {
    const rows = [
      row({
        monthId: 1,
        eraId: 5,
        year: 12,
        month: 1,
        ganzhi: '乙丑',
        first: dateToJdn(100, 1, 1),
        last: dateToJdn(100, 1, 29),
      }),
    ];
    const overrides: EraOverride[] = [
      {
        id: 'add-months-mixed-years',
        op: 'add-months',
        reason: 'test',
        sources: [],
        target: { ddbcEraId: 5 },
        months: [
          {
            yearNo: 12,
            month: 2,
            monthNameTrad: '二',
            firstDay: '0100-02-01',
            lastDay: '0100-02-29',
          },
          {
            yearNo: 13,
            month: 1,
            monthNameTrad: '正',
            firstDay: '0101-01-01',
            lastDay: '0101-01-29',
          },
          {
            yearNo: 13,
            month: 2,
            monthNameTrad: '二',
            firstDay: '0101-02-01',
            lastDay: '0101-02-28',
          },
        ],
      },
    ];
    const result = applyMonthOverrides(rows, overrides);
    expect(result.issues).toEqual([]);
    expect(result.rows.map((item) => [item.year, item.month, item.ganzhi])).toEqual([
      [12, 1, '乙丑'],
      [12, 2, '乙丑'],
      [13, 1, '丙寅'],
      [13, 2, '丙寅'],
    ]);
  });

  it('@m1 keeps a name-skipped era row in the months output', () => {
    const skipped = row({
      monthId: 42,
      eraId: 798,
      eraName: '',
      emperorName: '',
      dynastyName: '',
      status: 'S',
    });
    const months = toMonthRows([skipped, row({ monthId: 43, eraId: 1 })]);
    expect(months).toHaveLength(2);
    expect(months[0]).toMatchObject({
      eraId: 'era:ddbc-798',
      yearNo: 1,
      month: 1,
      leap: false,
      firstJdn: skipped.first,
      lastJdn: skipped.last,
    });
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

describe('patch-era shared rulers', () => {
  function span(id: string, rulerId: string): EraSpan {
    return {
      id,
      regimeId: 'regime:old',
      rulerId,
      kind: 'nianhao',
      name: '甲元',
      startJdn: dateToJdn(100, 1, 1),
      endJdn: dateToJdn(101, 12, 31),
      startYear: 100,
      endYear: 101,
      firstYearNumber: 1,
      confidence: 'medium',
      sources: [],
    };
  }

  function tables(eras: EraSpan[]): EraTables {
    return {
      regimes: [
        { id: 'regime:old', name: '乙国', nameTrad: '乙國', ddbcDynastyId: null },
        { id: 'regime:new', name: '丙国', nameTrad: '丙國', ddbcDynastyId: null },
      ],
      rulers: [
        {
          id: 'ruler:ddbc-1',
          regimeId: 'regime:old',
          name: '甲祖',
          nameTrad: '甲祖',
          altNames: ['甲公'],
          ddbcEmperorId: 42,
        },
      ],
      eras,
      eraYears: [],
      eraNames: {},
      droppedProlepsis: 0,
      anchorGanzhiMismatch: 0,
      warnings: [],
    };
  }

  function patch(target: number, set: PatchEraOverride['set']): PatchEraOverride {
    return {
      id: `patch-${target}`,
      op: 'patch-era',
      reason: 'test',
      sources: [],
      target: { ddbcEraId: target },
      set,
    };
  }

  it('clones a shared ruler when another era stays in another regime', () => {
    const state = tables([span('era:ddbc-1', 'ruler:ddbc-1'), span('era:ddbc-2', 'ruler:ddbc-1')]);
    const result = applyEraOverrides(state, [patch(1, { regimeId: 'regime:new' })]);
    expect(result.issues).toEqual([]);
    expect(result.applied).toBe(1);
    expect(state.rulers).toHaveLength(2);
    expect(state.rulers.find((ruler) => ruler.id === 'ruler:ddbc-1@regime:new')).toMatchObject({
      regimeId: 'regime:new',
      name: '甲祖',
      nameTrad: '甲祖',
      altNames: ['甲公'],
      ddbcEmperorId: 42,
    });
    expect(state.eras.find((era) => era.id === 'era:ddbc-1')?.rulerId).toBe(
      'ruler:ddbc-1@regime:new',
    );
    expect(state.eras.find((era) => era.id === 'era:ddbc-2')?.rulerId).toBe('ruler:ddbc-1');
    expect(state.rulers.find((ruler) => ruler.id === 'ruler:ddbc-1')?.regimeId).toBe('regime:old');
  });

  it('moves an unshared ruler wholesale', () => {
    const state = tables([span('era:ddbc-1', 'ruler:ddbc-1')]);
    const result = applyEraOverrides(state, [patch(1, { regimeId: 'regime:new' })]);
    expect(result.issues).toEqual([]);
    expect(result.applied).toBe(1);
    expect(state.rulers).toHaveLength(1);
    expect(state.rulers[0]).toMatchObject({ id: 'ruler:ddbc-1', regimeId: 'regime:new' });
    expect(state.eras[0]?.rulerId).toBe('ruler:ddbc-1');
  });

  it('two eras of the same ruler moved to the same regime share one clone', () => {
    const state = tables([span('era:ddbc-1', 'ruler:ddbc-1'), span('era:ddbc-2', 'ruler:ddbc-1')]);
    const result = applyEraOverrides(state, [
      patch(1, { regimeId: 'regime:new' }),
      patch(2, { regimeId: 'regime:new' }),
    ]);
    expect(result.issues).toEqual([]);
    expect(result.applied).toBe(2);
    expect(state.rulers.filter((ruler) => ruler.id === 'ruler:ddbc-1@regime:new')).toHaveLength(1);
    expect(state.eras.find((era) => era.id === 'era:ddbc-1')?.rulerId).toBe(
      'ruler:ddbc-1@regime:new',
    );
    expect(state.eras.find((era) => era.id === 'era:ddbc-2')?.rulerId).toBe(
      'ruler:ddbc-1@regime:new',
    );
    expect(state.rulers.find((ruler) => ruler.id === 'ruler:ddbc-1')?.regimeId).toBe('regime:old');
  });

  it('applies set.rulerName to the clone when cloned', () => {
    const state = tables([span('era:ddbc-1', 'ruler:ddbc-1'), span('era:ddbc-2', 'ruler:ddbc-1')]);
    const result = applyEraOverrides(state, [
      patch(1, { regimeId: 'regime:new', rulerName: '丙帝' }),
    ]);
    expect(result.issues).toEqual([]);
    expect(state.rulers.find((ruler) => ruler.id === 'ruler:ddbc-1@regime:new')).toMatchObject({
      name: '丙帝',
      nameTrad: '丙帝',
      regimeId: 'regime:new',
    });
    expect(state.rulers.find((ruler) => ruler.id === 'ruler:ddbc-1')?.name).toBe('甲祖');
  });
});

describe('add-era optional fields', () => {
  function tables(): EraTables {
    return {
      regimes: [{ id: 'regime:fake-target', name: '甲国', nameTrad: '甲國', ddbcDynastyId: null }],
      rulers: [],
      eras: [
        {
          id: 'era:ddbc-1',
          regimeId: 'regime:fake-target',
          rulerId: 'ruler:ddbc-9',
          kind: 'nianhao',
          name: '甲舊',
          startJdn: dateToJdn(606, 1, 1),
          endJdn: dateToJdn(607, 12, 31),
          startYear: 606,
          endYear: 607,
          firstYearNumber: 1,
          confidence: 'medium',
          sources: [],
        },
      ],
      eraYears: [],
      eraNames: {},
      droppedProlepsis: 0,
      anchorGanzhiMismatch: 0,
      warnings: [],
    };
  }

  it('creates an era with followsEraOf, retroactive, approx and labelSuffix', () => {
    const validation = validateFixture('good', 'add-era-fields.yaml');
    expect(validation.issues).toEqual([]);
    const state = tables();
    const result = applyEraOverrides(state, validation.overrides);
    expect(result.issues).toEqual([]);
    expect(result.applied).toBe(1);
    const added = state.eras.find((era) => era.id === 'era:local-fake-jia-fields');
    expect(added).toMatchObject({
      regimeId: 'regime:fake-jia-fields',
      followsEraOf: 'era:ddbc-1',
      retroactive: true,
      approx: true,
    });
    expect(state.eraYears).toEqual([expect.objectContaining({ y: 1644 })]);
    expect(state.eraYears[0]).toMatchObject({ eraId: 'era:local-fake-jia-fields' });
    expect(state.eraYears[0]?.label).toBe('甲元元年（福王监国）');
  });

  it('keeps labelSuffix when era year labels are recomputed again', () => {
    const validation = validateFixture('good', 'add-era-fields.yaml');
    const state = tables();
    const result = applyEraOverrides(state, validation.overrides);
    expect(result.issues).toEqual([]);
    recomputeEraYearLabels(state.eraYears, state.eras);
    recomputeEraYearLabels(state.eraYears, state.eras);
    expect(state.eraYears[0]?.label).toBe('甲元元年（福王监国）');
  });

  it('reports a followsEraOf pointing at a missing era', () => {
    const validation = validateFixture('bad', 'add-era-follows-eraof-missing.yaml');
    expect(validation.issues).toEqual([]);
    const state = tables();
    const result = applyEraOverrides(state, validation.overrides);
    const messages = result.issues.map((item) => item.message).join('\n');
    expect(messages).toMatch(/add-era followsEraOf 指向不存在的纪年：era:ddbc-999999/);
    expect(result.applied).toBe(0);
    expect(state.eras.some((era) => era.id === 'era:local-fake-jia-no-target')).toBe(false);
  });

  it('rejects wrong types for the optional fields', () => {
    expect(fixtureMessages('bad', 'add-era-follows-eraof-number.yaml')).toMatch(
      /add-era era\.followsEraOf 必须是非空字符串/,
    );
    expect(fixtureMessages('bad', 'add-era-retroactive-type.yaml')).toMatch(
      /add-era era\.retroactive 必须是布尔值/,
    );
    expect(fixtureMessages('bad', 'add-era-approx-type.yaml')).toMatch(
      /add-era era\.approx 必须是布尔值/,
    );
    expect(fixtureMessages('bad', 'add-era-labelsuffix-empty.yaml')).toMatch(
      /years\[0\]\.labelSuffix 必须是非空字符串/,
    );
    expect(fixtureMessages('bad', 'add-era-labelsuffix-number.yaml')).toMatch(
      /years\[0\]\.labelSuffix 必须是非空字符串/,
    );
  });
});
