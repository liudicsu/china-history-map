import { describe, expect, it } from 'vitest';
import { dateToJdn } from '../../src/lib/era/calendar';
import { ganzhi } from '../../src/lib/era/year';
import {
  applyMergeEras,
  loadBibliographyIds,
  remapMergeEraRows,
  validateEraOverridesData,
  type EraOverride,
  type MergeEraOverride,
} from '../../scripts/build/eras-overrides';
import { buildEraTables, monthName, type EraMonthRow } from '../../scripts/build/eras-lib';
import { filterUnimportedEras, toMonthRows } from '../../scripts/build/eras';
import { ROOT_DIR } from '../../scripts/lib/io';

function row(partial: Partial<EraMonthRow> = {}): EraMonthRow {
  const month = partial.month ?? 1;
  const leap = partial.leap ?? false;
  return {
    monthId: 1,
    eraId: 1,
    eraName: '至元',
    eraAltNames: [],
    emperorId: 1,
    emperorName: '世祖',
    emperorAltNames: [],
    dynastyId: 89,
    dynastyName: '元',
    year: 1,
    month,
    leap,
    monthNameTrad: monthName(month, leap).replace(/^闰/, '閏').replace(/月$/, ''),
    first: dateToJdn(1264, month, 1),
    last: dateToJdn(1264, month, 29),
    ganzhi: ganzhi(1264),
    startFrom: 1,
    status: 'S',
    ...partial,
  };
}

function yearRow(eraId: number, dynastyId: number, year: number, ordinal: number): EraMonthRow {
  return row({
    monthId: year,
    eraId,
    dynastyId,
    year: ordinal,
    first: dateToJdn(year, 1, 15),
    last: dateToJdn(year, 1, 29),
    ganzhi: ganzhi(year),
  });
}

function mergeOverride(
  target: number,
  into: number,
  id = `merge-${target}-into-${into}`,
): MergeEraOverride {
  return {
    id,
    op: 'merge-era',
    reason: '测试',
    sources: [],
    target: { ddbcEraId: target },
    into: { ddbcEraId: into },
  };
}

describe('@m1 merge-era', () => {
  it('@m1 remaps target month rows to the canonical era and records the alias', () => {
    const rows = [
      row({ monthId: 1, eraId: 1508, year: 1 }),
      row({ monthId: 2, eraId: 616, year: 8 }),
    ];
    const result = applyMergeEras(rows, [mergeOverride(1508, 616)]);
    expect(result.issues).toEqual([]);
    expect(result.applied).toBe(1);
    expect(result.rows.map((item) => item.eraId)).toEqual([616, 616]);
    expect(result.rows.map((item) => item.monthId)).toEqual([1, 2]);
    expect(result.aliases.get('era:ddbc-1508')).toBe('era:ddbc-616');
  });

  it('@m1 filters unimported DDBC era rows before merge-era remaps them', () => {
    const rows = [yearRow(1508, 122, 1264, 1), yearRow(616, 89, 1271, 8)];
    const filtered = filterUnimportedEras(rows, new Set([1508]));
    expect(filtered.map((item) => item.eraId)).toEqual([616]);
    const merged = applyMergeEras(filtered, [mergeOverride(1508, 616)]);
    expect(merged.rows.map((item) => item.eraId)).toEqual([616]);
    expect(merged.rows.map((item) => item.monthId)).toEqual([1271]);
    expect(merged.issues.map((issue) => issue.message).join('\n')).toMatch(
      /找不到目标 era 月行：1508/,
    );
  });

  it('@m1 keeps unimported-era months while remapping merged rows in the months output', () => {
    const unimported = yearRow(798, 190, 779, 1);
    const rows = [yearRow(1508, 122, 1264, 1), unimported, yearRow(616, 89, 1271, 8)];
    const overrides = [mergeOverride(1508, 616)];

    const merged = applyMergeEras(filterUnimportedEras(rows, new Set([798])), overrides);
    expect(merged.rows.map((item) => item.eraId)).toEqual([616, 616]);

    const monthsRows = remapMergeEraRows(rows, overrides);
    expect(monthsRows.map((item) => item.eraId)).toEqual([616, 798, 616]);
    expect(toMonthRows(monthsRows).map((month) => month.eraId)).toEqual([
      'era:ddbc-616',
      'era:ddbc-798',
      'era:ddbc-616',
    ]);
  });

  it('@m1 reports a merge-era override whose target has no month rows', () => {
    const result = applyMergeEras([row({ eraId: 616 })], [mergeOverride(1508, 616)]);
    expect(result.applied).toBe(0);
    expect(result.aliases.size).toBe(0);
    expect(result.issues.map((issue) => issue.message).join('\n')).toMatch(
      /找不到目标 era 月行：1508/,
    );
  });

  it('@m1 validates merge-era target and into ids', () => {
    const bibliographyIds = loadBibliographyIds(ROOT_DIR);
    const result = validateEraOverridesData(
      {
        version: 1,
        overrides: [
          {
            id: 'merge-same',
            op: 'merge-era',
            reason: '测试',
            sources: [
              {
                id: 'zizhi-tongjian',
                locator: '合成测试卷',
                textBasis: 'wikisource@7908334',
              },
            ],
            target: { ddbcEraId: 616 },
            into: { ddbcEraId: 616 },
          },
          {
            id: 'merge-missing',
            op: 'merge-era',
            reason: '测试',
            sources: [
              {
                id: 'zizhi-tongjian',
                locator: '合成测试卷',
                textBasis: 'wikisource@7908334',
              },
            ],
            target: {},
            into: { ddbcEraId: 616 },
          },
        ],
      },
      bibliographyIds,
    );
    const text = result.issues.map((issue) => issue.message).join('\n');
    expect(text).toMatch(/merge-era target 与 into 不能相同/);
    expect(text).toMatch(/merge-era 缺少 target\.ddbcEraId/);
  });

  it('@m1 builds a single canonical era spanning 1264 to 1294 after merging', () => {
    const rows: EraMonthRow[] = [
      yearRow(1508, 122, 1264, 1),
      yearRow(616, 89, 1271, 8),
      yearRow(616, 89, 1294, 31),
    ];
    const overrides: EraOverride[] = [mergeOverride(1508, 616)];
    const merged = applyMergeEras(rows, overrides);
    expect(merged.issues).toEqual([]);
    const tables = buildEraTables(merged.rows, {
      regimeIdForDynasty: (dynastyId) =>
        dynastyId === 89 || dynastyId === 122 ? 'regime:mongol-yuan' : `regime:ddbc-${dynastyId}`,
    });
    const eras = tables.eras.filter((era) => era.id === 'era:ddbc-616');
    expect(eras).toHaveLength(1);
    expect(tables.eras.some((era) => era.id === 'era:ddbc-1508')).toBe(false);
    expect(eras[0]).toMatchObject({ startYear: 1264, endYear: 1294 });
    expect(
      tables.eraYears
        .filter((eraYear) => eraYear.eraId === 'era:ddbc-616')
        .map((eraYear) => eraYear.y),
    ).toEqual([1264, 1271, 1294]);
    expect(tables.regimes.filter((regime) => regime.id === 'regime:mongol-yuan')).toHaveLength(1);
  });
});
