import { describe, expect, it } from 'vitest';
import {
  DEFAULT_VIEW,
  DEFAULT_YEAR,
  parseViewParams,
  parseYearParam,
  YEAR_RANGE,
} from '../../src/map/url';

describe('@m1 parseViewParams', () => {
  it('parses a fractional zoom and centre', () => {
    expect(parseViewParams('?z=3.5&c=105,35')).toEqual({
      center: [105, 35],
      zoom: 3.5,
    });
  });

  it('parses a regional zoom and centre', () => {
    expect(parseViewParams('?z=8&c=120.16,30.27')).toEqual({
      center: [120.16, 30.27],
      zoom: 8,
    });
  });

  it('falls back to the default view when params are missing', () => {
    expect(parseViewParams('')).toEqual(DEFAULT_VIEW);
  });

  it('falls back to the default zoom for a non-numeric z while keeping a valid centre', () => {
    expect(parseViewParams('?z=abc&c=105,35')).toEqual({
      center: [105, 35],
      zoom: DEFAULT_VIEW.zoom,
    });
  });

  it('falls back to the default centre for an out-of-range lon while keeping a valid zoom', () => {
    expect(parseViewParams('?z=8&c=999,1')).toEqual({
      center: DEFAULT_VIEW.center,
      zoom: 8,
    });
  });

  it('falls back to the default centre for a malformed c', () => {
    expect(parseViewParams('?z=8&c=1')).toEqual({
      center: DEFAULT_VIEW.center,
      zoom: 8,
    });
  });

  it('clamps z to 0..22', () => {
    expect(parseViewParams('?z=99&c=105,35').zoom).toBe(22);
    expect(parseViewParams('?z=-4&c=105,35').zoom).toBe(0);
  });
});

describe('@m1 parseYearParam', () => {
  it('defaults to 907 and covers 907..1279', () => {
    expect(DEFAULT_YEAR).toBe(907);
    expect(YEAR_RANGE).toEqual([907, 1279]);
  });

  it('parses a plain year', () => {
    expect(parseYearParam('?t=1127')).toBe(1127);
  });

  it('falls back to the default year when t is missing', () => {
    expect(parseYearParam('')).toBe(907);
    expect(parseYearParam('?z=3.5&c=105,35')).toBe(907);
  });

  it('falls back to the default year for a non-integer t', () => {
    expect(parseYearParam('?t=abc')).toBe(907);
    expect(parseYearParam('?t=1127.5')).toBe(907);
  });

  it('clamps t to 907..1279', () => {
    expect(parseYearParam('?t=100')).toBe(907);
    expect(parseYearParam('?t=2000')).toBe(1279);
  });
});
