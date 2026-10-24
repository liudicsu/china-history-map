import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { dateToJdn, formatJdn, jdnToDate } from './calendar';
import { createEraIndex, type ErasData } from './index';
import { formatYear, fromAstro, ganzhi, ordinalCn, parseOrdinalCn, toAstro } from './year';

const here = dirname(fileURLToPath(import.meta.url));
const fixture = JSON.parse(
  readFileSync(resolve(here, '../../../tests/fixtures/eras/mini-eras.json'), 'utf8'),
) as ErasData;

describe('calendar', () => {
  it('converts the Gregorian reform boundary and a modern date', () => {
    expect(jdnToDate(2451545)).toMatchObject({
      year: 2000,
      month: 1,
      day: 1,
      calendar: 'gregorian',
    });
    expect(jdnToDate(2299161)).toMatchObject({
      year: 1582,
      month: 10,
      day: 15,
      calendar: 'gregorian',
    });
    expect(jdnToDate(2299160)).toMatchObject({ year: 1582, month: 10, day: 4, calendar: 'julian' });
    expect(dateToJdn(2000, 1, 1)).toBe(2451545);
    expect(dateToJdn(1582, 10, 15)).toBe(2299161);
    expect(dateToJdn(1582, 10, 4)).toBe(2299160);
  });

  it('round-trips every 1000th JDN in the DDBC range', () => {
    for (let jdn = 1641025; jdn <= 2419450; jdn += 1000) {
      const date = jdnToDate(jdn);
      expect(dateToJdn(date.year, date.month, date.day)).toBe(jdn);
    }
  });
});

describe('year arithmetic', () => {
  it('has no year zero and formats negative years', () => {
    expect(formatYear(-1)).toBe('前1年');
    expect(formatYear(1)).toBe('1年');
    expect(formatYear(-221, 'bc')).toBe('BC 221');
    expect(toAstro(-221)).toBe(-220);
    expect(fromAstro(-220)).toBe(-221);
    expect(() => toAstro(0)).toThrow();
  });

  it('computes ganzhi with true modulo for negative years', () => {
    expect(ganzhi(1582)).toBe('壬午');
    expect(ganzhi(955)).toBe('乙卯');
    expect(ganzhi(1127)).toBe('丁未');
    expect(ganzhi(-104)).toBe('丁丑');
  });

  it('formats and parses Chinese ordinals', () => {
    const values: [number, string][] = [
      [1, '元'],
      [2, '二'],
      [10, '十'],
      [11, '十一'],
      [20, '二十'],
      [25, '二十五'],
      [30, '三十'],
      [100, '一百'],
      [101, '一百零一'],
      [110, '一百一十'],
      [1001, '一千零一'],
    ];
    for (const [value, text] of values) {
      expect(ordinalCn(value)).toBe(text);
      expect(parseOrdinalCn(text)).toBe(value);
    }
    expect(parseOrdinalCn('一')).toBe(1);
    expect(parseOrdinalCn('正')).toBeNull();
  });
});

describe('createEraIndex on synthetic data', () => {
  const index = createEraIndex(fixture);

  it('orders regimes by focus and policy, and marks only the first regime primary', () => {
    const plain = index.getYearLabels(101);
    expect(plain.entries.map((entry) => entry.label)).toEqual(['甲元二年', '甲新元年', '甲元二年']);
    expect(plain.entries.map((entry) => entry.primary)).toEqual([false, true, false]);

    const focused = index.getYearLabels(101, { focusRegimeId: 'regime:fake-yi' });
    expect(focused.entries.map((entry) => entry.regime)).toEqual(['乙国', '甲国', '甲国']);
    expect(focused.entries[0]?.primary).toBe(true);
    expect(focused.entries[0]?.followsEraOf).toBe('era:ddbc-1');
  });

  it('@m1 includes the last selfName segment end year only', () => {
    const data = JSON.parse(JSON.stringify(fixture)) as ErasData;
    data.regimes[0]!.selfName = [
      { name: '大蒙古国', from: 1206, to: 1271 },
      { name: '大元', from: 1271, to: 1368 },
    ];
    const base = data.eraYears[0]!;
    data.eraYears = [1270, 1271, 1368].map((y) => ({ ...base, y }));
    const selfNameIndex = createEraIndex(data);
    expect(selfNameIndex.getYearLabels(1270).entries[0]?.regime).toBe('大蒙古国');
    expect(selfNameIndex.getYearLabels(1271).entries[0]?.regime).toBe('大元');
    expect(selfNameIndex.getYearLabels(1368).entries[0]?.regime).toBe('大元');
  });

  it('includes regnal eras and their optional fields', () => {
    const labels = index.getYearLabels(102);
    expect(labels.approx).toBe(false);
    expect(labels.entries[0]).toMatchObject({
      era: null,
      label: '甲王元年',
      ordinal: 1,
      retroactive: true,
    });
  });

  it('parses traditional and simplified era names with optional regime prefixes', () => {
    const matches = index.parseTraditional('甲元二年');
    expect(matches.map((match) => match.y)).toEqual([101, 101]);
    expect(matches.map((match) => match.era.regimeId)).toContain('regime:fake-yi');
    expect(index.parseTraditional('乙国甲元二年')).toHaveLength(1);
    expect(index.parseTraditional('甲初元年')[0]).toMatchObject({ y: 100 });
    expect(index.parseTraditional('甲王元年')[0]?.era.eraId).toBe('era:ddbc-4');
    expect(index.parseTraditional('甲元')).toEqual([]);
  });

  it('parses numeric and era year inputs', () => {
    expect(index.parseYearInput('1582')).toEqual({ y: 1582 });
    expect(index.parseYearInput('前221年')).toEqual({ y: -221 });
    expect(index.parseYearInput('-221')).toEqual({ y: -221 });
    expect(index.parseYearInput('0')).toEqual({ error: '历史纪年没有 0 年' });
    expect(index.parseYearInput('甲元二年')).toMatchObject({ y: 101 });
    const result = index.parseYearInput('甲元二年');
    expect('candidates' in result ? result.candidates : []).toHaveLength(2);
    expect(index.parseYearInput('未知元年')).toEqual({ error: '无法识别的年份' });
  });
});

describe('@m1 era label de-duplication', () => {
  function mergeData(): ErasData {
    const firstStart = dateToJdn(200, 1, 1);
    const firstEnd = dateToJdn(200, 5, 29);
    const secondStart = dateToJdn(200, 6, 1);
    const secondEnd = dateToJdn(200, 9, 29);
    return {
      version: 1,
      builtAt: '2000-01-01T00:00:00.000Z',
      source: { id: 'test', commit: 'test', sha256: 'test' },
      regimes: [
        { id: 'regime:merge-jia', name: '甲国', nameTrad: '甲國', ddbcDynastyId: 1 },
        { id: 'regime:merge-yi', name: '乙国', nameTrad: '乙國', ddbcDynastyId: 2 },
      ],
      rulers: [
        {
          id: 'ruler:merge-a',
          regimeId: 'regime:merge-jia',
          name: 'A',
          nameTrad: 'A',
          altNames: [],
          ddbcEmperorId: 1,
        },
        {
          id: 'ruler:merge-b',
          regimeId: 'regime:merge-jia',
          name: 'B',
          nameTrad: 'B',
          altNames: [],
          ddbcEmperorId: 2,
        },
      ],
      eras: [
        {
          id: 'era:merge-1',
          regimeId: 'regime:merge-jia',
          rulerId: 'ruler:merge-a',
          kind: 'nianhao',
          name: '宣和',
          startJdn: firstStart,
          endJdn: firstEnd,
          startYear: 200,
          startMonth: 2,
          endYear: 200,
          endMonth: 5,
          firstYearNumber: 7,
          confidence: 'high',
          sources: [],
        },
        {
          id: 'era:merge-2',
          regimeId: 'regime:merge-jia',
          rulerId: 'ruler:merge-b',
          kind: 'nianhao',
          name: '宣和',
          startJdn: secondStart,
          endJdn: secondEnd,
          startYear: 200,
          startMonth: 6,
          endYear: 200,
          endMonth: 9,
          firstYearNumber: 7,
          confidence: 'high',
          sources: [],
        },
      ],
      eraNames: {
        'era:merge-1': { nameTrad: '宣和', altNames: [] },
        'era:merge-2': { nameTrad: '宣和', altNames: [] },
      },
      eraYears: [
        {
          y: 200,
          eraId: 'era:merge-1',
          ordinal: 7,
          label: '宣和七年',
          firstMonth: 2,
          lastMonth: 5,
          monthsLabel: '二月–五月',
          startJdn: firstStart,
          endJdn: firstEnd,
          primary: false,
          displayOrder: 1,
        },
        {
          y: 200,
          eraId: 'era:merge-2',
          ordinal: 7,
          label: '宣和七年',
          firstMonth: 6,
          lastMonth: 9,
          monthsLabel: '六月–九月',
          startJdn: secondStart,
          endJdn: secondEnd,
          primary: true,
          displayOrder: 1,
        },
      ],
    };
  }

  it('@m1 merges same-regime entries with the same label', () => {
    const labels = createEraIndex(mergeData()).getYearLabels(200);
    expect(labels.entries).toHaveLength(1);
    expect(labels.entries[0]).toMatchObject({
      regimeId: 'regime:merge-jia',
      label: '宣和七年',
      ruler: 'A、B',
      months: '二月–九月',
      startDate: formatJdn(dateToJdn(200, 1, 1)),
      endDate: formatJdn(dateToJdn(200, 9, 29)),
      primary: true,
    });
  });

  it('@m1 collapses a single-month range instead of repeating it', () => {
    const data = mergeData();
    data.eraYears[0]!.monthsLabel = '正月';
    data.eraYears[1]!.monthsLabel = '正月';
    const labels = createEraIndex(data).getYearLabels(200);
    expect(labels.entries).toHaveLength(1);
    expect(labels.entries[0]?.months).toBe('正月');
  });

  it('@m1 does not merge the same label across different regimes', () => {
    const data = mergeData();
    data.eras[1]!.regimeId = 'regime:merge-yi';
    const labels = createEraIndex(data).getYearLabels(200);
    expect(labels.entries).toHaveLength(2);
  });

  it('@m1 does not merge different labels within one regime', () => {
    const data = mergeData();
    data.eras[1]!.name = '靖康';
    data.eraNames['era:merge-2'] = { nameTrad: '靖康', altNames: [] };
    data.eraYears[1]!.label = '靖康元年';
    data.eraYears[1]!.ordinal = 1;
    const labels = createEraIndex(data).getYearLabels(200);
    expect(labels.entries).toHaveLength(2);
    expect(labels.entries.map((entry) => entry.label)).toEqual(['宣和七年', '靖康元年']);
  });

  it('@m1 keeps months on a single unmerged entry', () => {
    const data = mergeData();
    data.eraYears = [data.eraYears[0]!];
    data.eraYears[0]!.monthsLabel = '正月–十二月';
    const labels = createEraIndex(data).getYearLabels(200);
    expect(labels.entries).toHaveLength(1);
    expect(labels.entries[0]?.months).toBe('正月–十二月');
  });

  it('@m1 drops months when a merged pair covers 正月–十二月', () => {
    const data = mergeData();
    data.eraYears[0]!.monthsLabel = '正月–六月';
    data.eraYears[1]!.monthsLabel = '七月–十二月';
    const labels = createEraIndex(data).getYearLabels(200);
    expect(labels.entries).toHaveLength(1);
    expect(labels.entries[0]).not.toHaveProperty('months');
  });

  it('@m1 drops months when one side of a merged pair lacks them', () => {
    const data = mergeData();
    delete data.eraYears[1]!.monthsLabel;
    const labels = createEraIndex(data).getYearLabels(200);
    expect(labels.entries).toHaveLength(1);
    expect(labels.entries[0]).not.toHaveProperty('months');
  });
});
