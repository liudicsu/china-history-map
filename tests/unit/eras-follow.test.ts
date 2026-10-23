import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { dateToJdn } from '../../src/lib/era/calendar';
import { ganzhi } from '../../src/lib/era/year';
import { ROOT_DIR } from '../../scripts/lib/io';
import {
  applyEraOverrides,
  loadBibliographyIds,
  validateEraOverridesData,
  validateEraOverridesFile,
  OVERRIDES_PATH,
} from '../../scripts/build/eras-overrides';
import { buildEraTables, type EraMonthRow } from '../../scripts/build/eras-lib';

function eraRow(
  eraId: number,
  eraName: string,
  altNames: string[],
  year: number,
  month: number,
  monthNameTrad: string,
  first: number,
  last: number,
): EraMonthRow {
  return {
    monthId: eraId * 100 + month,
    eraId,
    eraName,
    eraAltNames: altNames,
    emperorId: 730,
    emperorName: '朱温',
    emperorAltNames: [],
    dynastyId: 73,
    dynastyName: '梁',
    year,
    month,
    leap: false,
    monthNameTrad,
    first,
    last,
    ganzhi: ganzhi(eraId === 100 ? 900 : 901),
    startFrom: 1,
    status: 'S',
  };
}

function ddbcRows(): EraMonthRow[] {
  return [
    eraRow(100, '甲元', ['甲一'], 1, 1, '正', dateToJdn(900, 1, 1), dateToJdn(900, 1, 29)),
    eraRow(100, '甲元', ['甲一'], 1, 2, '二', dateToJdn(900, 1, 30), dateToJdn(900, 2, 28)),
    eraRow(101, '乙元', ['乙一'], 1, 1, '正', dateToJdn(901, 1, 1), dateToJdn(901, 1, 29)),
    eraRow(101, '乙元', ['乙一'], 1, 2, '二', dateToJdn(901, 1, 30), dateToJdn(901, 2, 28)),
    eraRow(101, '乙元', ['乙一'], 1, 3, '三', dateToJdn(901, 3, 1), dateToJdn(901, 3, 29)),
  ];
}

const bibliographyIds = loadBibliographyIds(ROOT_DIR);
const GOOD_FOLLOW_FIXTURE = join(ROOT_DIR, 'tests/fixtures/good/eras-overrides/follow-eras.yaml');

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

describe('@m1 follow-eras', () => {
  it('@m1 accepts the good follow-eras fixture', () => {
    const validation = validateFixture('good', 'follow-eras.yaml');
    expect(validation.issues).toEqual([]);
    expect(validation.overrides[0]).toMatchObject({
      op: 'follow-eras',
      regime: { id: 'regime:chu-ma', name: '楚' },
      follows: { ddbcEraIds: [100, 101] },
    });
  });

  it('@m1 creates clipped spans, years, names, regime and ruler for every followed era', () => {
    const rows = ddbcRows();
    const validation = validateFixture('good', 'follow-eras.yaml');
    expect(validation.issues).toEqual([]);
    const tables = buildEraTables(rows);
    expect(tables.eras.map((era) => era.id).sort()).toEqual(['era:ddbc-100', 'era:ddbc-101']);

    const result = applyEraOverrides(tables, validation.overrides, OVERRIDES_PATH, rows);
    expect(result.issues).toEqual([]);
    expect(result.applied).toBe(1);

    const first = tables.eras.find((era) => era.id === 'era:local-follow-eras-good-100')!;
    const second = tables.eras.find((era) => era.id === 'era:local-follow-eras-good-101')!;
    expect(first).toMatchObject({
      regimeId: 'regime:chu-ma',
      rulerId: 'ruler:local-follow-eras-good',
      kind: 'nianhao',
      name: '甲元',
      startJdn: dateToJdn(900, 1, 15),
      endJdn: dateToJdn(900, 2, 28),
      startYear: 900,
      endYear: 900,
      startMonth: 1,
      endMonth: 2,
      firstYearNumber: 1,
      followsEraOf: 'era:ddbc-100',
      confidence: 'medium',
      note: '合成测试',
      sources: [],
    });
    expect(second).toMatchObject({
      startJdn: dateToJdn(901, 1, 1),
      endJdn: dateToJdn(901, 2, 10),
      startYear: 901,
      endYear: 901,
      startMonth: 1,
      endMonth: 2,
      followsEraOf: 'era:ddbc-101',
    });

    const firstYear = tables.eraYears.find(
      (eraYear) => eraYear.eraId === 'era:local-follow-eras-good-100',
    )!;
    const secondYear = tables.eraYears.find(
      (eraYear) => eraYear.eraId === 'era:local-follow-eras-good-101',
    )!;
    expect(firstYear).toMatchObject({
      y: 900,
      ordinal: 1,
      firstMonth: 1,
      lastMonth: 2,
      monthsLabel: '正月–二月',
      startJdn: dateToJdn(900, 1, 15),
      endJdn: dateToJdn(900, 2, 28),
      displayOrder: 9999,
    });
    expect(secondYear).toMatchObject({
      y: 901,
      ordinal: 1,
      firstMonth: 1,
      lastMonth: 2,
      monthsLabel: '正月–二月',
      startJdn: dateToJdn(901, 1, 1),
      endJdn: dateToJdn(901, 2, 10),
      displayOrder: 9999,
    });

    expect(tables.regimes.find((regime) => regime.id === 'regime:chu-ma')).toMatchObject({
      name: '楚',
      nameTrad: '楚',
    });
    expect(
      tables.rulers.find((ruler) => ruler.id === 'ruler:local-follow-eras-good'),
    ).toMatchObject({
      regimeId: 'regime:chu-ma',
      name: '马殷',
      nameTrad: '馬殷',
    });
    expect(tables.eraNames['era:local-follow-eras-good-100']).toEqual({
      nameTrad: '甲元',
      altNames: ['甲一'],
    });
    expect(tables.eraNames['era:local-follow-eras-good-101']).toEqual({
      nameTrad: '乙元',
      altNames: ['乙一'],
    });
  });

  it('@m1 warns and keeps the original month range when month rows are absent', () => {
    const validation = validateFixture('good', 'follow-eras.yaml');
    const tables = buildEraTables(ddbcRows());
    const result = applyEraOverrides(tables, validation.overrides);
    expect(result.issues).toEqual([]);
    expect(result.warnings.join('\n')).toMatch(/未提供月行，无法重算裁剪年份/);
    const firstYear = tables.eraYears.find(
      (eraYear) => eraYear.eraId === 'era:local-follow-eras-good-100',
    )!;
    expect(firstYear.startJdn).toBe(dateToJdn(900, 1, 15));
    expect(firstYear.lastMonth).toBe(2);
  });

  it('@m1 selects followed eras by regimeId', () => {
    const validation = validateFixture('good', 'follow-eras.yaml');
    const override = {
      ...validation.overrides[0]!,
      id: 'follow-by-regime',
      follows: { regimeId: 'regime:ddbc-73' },
    };
    const tables = buildEraTables(ddbcRows());
    const result = applyEraOverrides(tables, [override], OVERRIDES_PATH, ddbcRows());
    expect(result.issues).toEqual([]);
    expect(tables.eras.map((era) => era.id)).toContain('era:local-follow-by-regime-100');
    expect(tables.eras.map((era) => era.id)).toContain('era:local-follow-by-regime-101');
  });

  it('@m1 rejects follows with both or neither keys', () => {
    expect(fixtureMessages('bad', 'follow-eras-follows-both.yaml')).toMatch(
      /follow-eras 的 follows 必须且只能提供 ddbcEraIds 或 regimeId/,
    );
    expect(fixtureMessages('bad', 'follow-eras-follows-neither.yaml')).toMatch(
      /follow-eras 的 follows 必须且只能提供 ddbcEraIds 或 regimeId/,
    );
  });

  it('@m1 rejects from after to', () => {
    expect(fixtureMessages('bad', 'follow-eras-from-after-to.yaml')).toMatch(
      /follow-eras from 晚于 to/,
    );
  });

  it('@m1 requires a well-formed non-DDBC regime id, rulerName and sources', () => {
    expect(fixtureMessages('bad', 'follow-eras-bad-regime-id.yaml')).toMatch(
      /follow-eras 的 regime\.id 不能是 DDBC 政权 id/,
    );
    expect(fixtureMessages('bad', 'follow-eras-missing-ruler.yaml')).toMatch(
      /follow-eras 缺少 rulerName/,
    );
    expect(fixtureMessages('bad', 'follow-eras-missing-sources.yaml')).toMatch(/缺少 sources/);
  });

  it('@m1 rejects a follow-eras regime id that is not well-formed', () => {
    const data = parse(readFileSync(GOOD_FOLLOW_FIXTURE, 'utf8')) as Record<string, unknown>;
    const overrides = data.overrides as Record<string, unknown>[];
    (overrides[0]!.regime as Record<string, unknown>).id = 'regime:Bad_Id';
    const result = validateEraOverridesData(data, bibliographyIds);
    const text = result.issues.map((issue) => issue.message).join('\n');
    expect(result.issues).toHaveLength(1);
    expect(text).toMatch(/follow-eras 的 regime\.id 必须形如 regime:/);
  });

  it('@m1 accepts a PR #16 regime id instead of a regime:local- id (prefix requirement relaxed)', () => {
    const data = parse(readFileSync(GOOD_FOLLOW_FIXTURE, 'utf8')) as Record<string, unknown>;
    const overrides = data.overrides as Record<string, unknown>[];
    expect((overrides[0]!.regime as Record<string, unknown>).id).toBe('regime:chu-ma');
    expect(validateEraOverridesData(data, bibliographyIds).issues).toEqual([]);
  });

  it('@m1 rejects overlapping windows for the same regime', () => {
    expect(fixtureMessages('bad', 'follow-eras-overlap.yaml')).toMatch(
      /follow-eras 同一政权 regime:chu-ma 的窗口重叠/,
    );
  });

  it('@m1 reports unknown ddbc era ids at apply time', () => {
    const validation = validateFixture('bad', 'follow-eras-unknown-ddbc-era.yaml');
    expect(validation.issues).toEqual([]);
    const result = applyEraOverrides(
      buildEraTables(ddbcRows()),
      validation.overrides,
      OVERRIDES_PATH,
      ddbcRows(),
    );
    expect(result.issues.map((issue) => issue.message).join('\n')).toMatch(
      /follow-eras 未知 ddbcEraId：999/,
    );
  });

  it('@m1 reports windows that intersect no followed era', () => {
    const validation = validateFixture('bad', 'follow-eras-no-intersection.yaml');
    expect(validation.issues).toEqual([]);
    const result = applyEraOverrides(
      buildEraTables(ddbcRows()),
      validation.overrides,
      OVERRIDES_PATH,
      ddbcRows(),
    );
    expect(result.issues.map((issue) => issue.message).join('\n')).toMatch(
      /follow-eras 的窗口与所奉年号无交集/,
    );
  });

  it('@m1 firstYearNumber is ordinal of first copied year when window clips early years', () => {
    // Create an era with 3 years: ordinal 1 (900), ordinal 2 (901), ordinal 3 (902)
    function ddbcRowsMultiYear(): EraMonthRow[] {
      return [
        // Era 100, year 1 (ordinal 1): 900-01-01 to 900-12-31
        eraRow(100, '甲元', ['甲一'], 1, 1, '正', dateToJdn(900, 1, 1), dateToJdn(900, 1, 29)),
        eraRow(100, '甲元', ['甲一'], 1, 2, '二', dateToJdn(900, 1, 30), dateToJdn(900, 2, 28)),
        eraRow(100, '甲元', ['甲一'], 1, 3, '三', dateToJdn(900, 3, 1), dateToJdn(900, 3, 29)),
        // Era 100, year 2 (ordinal 2): 901-01-01 to 901-12-31
        eraRow(100, '甲元', ['甲一'], 2, 1, '正', dateToJdn(901, 1, 1), dateToJdn(901, 1, 29)),
        eraRow(100, '甲元', ['甲一'], 2, 2, '二', dateToJdn(901, 1, 30), dateToJdn(901, 2, 28)),
        eraRow(100, '甲元', ['甲一'], 2, 3, '三', dateToJdn(901, 3, 1), dateToJdn(901, 3, 29)),
        // Era 100, year 3 (ordinal 3): 902-01-01 to 902-12-31
        eraRow(100, '甲元', ['甲一'], 3, 1, '正', dateToJdn(902, 1, 1), dateToJdn(902, 1, 29)),
        eraRow(100, '甲元', ['甲一'], 3, 2, '二', dateToJdn(902, 1, 30), dateToJdn(902, 2, 28)),
        eraRow(100, '甲元', ['甲一'], 3, 3, '三', dateToJdn(902, 3, 1), dateToJdn(902, 3, 29)),
      ];
    }

    const override = {
      id: 'follow-clips-early-years',
      op: 'follow-eras' as const,
      reason: '测试裁剪早期年份',
      sources: [
        {
          id: 'chen-yuan-shuorunbiao',
          locator: 'test',
          sha1: '6b3c72dddde02d3f79cf255b424d62627d6a348a',
          page: '1',
        },
      ],
      regime: { id: 'regime:local-test', name: '测试' },
      rulerName: '测试君主',
      follows: { ddbcEraIds: [100] },
      from: '0901-01-01',
      to: '0902-12-31',
      confidence: 'high' as const,
    };

    const rows = ddbcRowsMultiYear();
    const tables = buildEraTables(rows);
    const result = applyEraOverrides(tables, [override], OVERRIDES_PATH, rows);
    expect(result.issues).toEqual([]);

    const createdEra = tables.eras.find((e) => e.id === 'era:local-follow-clips-early-years-100')!;
    // firstYearNumber should be 2 (ordinal of first copied year), not 1 (original followed era's firstYearNumber)
    expect(createdEra.firstYearNumber).toBe(2);

    const firstCopiedYear = tables.eraYears.find(
      (ey) => ey.eraId === createdEra.id && ey.ordinal === 2,
    )!;
    expect(firstCopiedYear.ordinal).toBe(2);
  });
});
