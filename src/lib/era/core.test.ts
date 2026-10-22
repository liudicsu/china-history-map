import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { dateToJdn, jdnToDate } from './calendar';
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
