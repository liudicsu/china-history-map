import { describe, expect, it } from 'vitest';
import {
  DEFAULT_VIEW,
  DEFAULT_YEAR,
  parseLessonParam,
  parseViewParams,
  parseYearParam,
  withLessonParam,
  withYearParam,
  YEAR_RANGE,
} from '../../src/map/url';
import { withViewParams } from '../../src/map/url-deferred';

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
  it('defaults to 1111 and covers 907..1368', () => {
    expect(DEFAULT_YEAR).toBe(1111);
    expect(YEAR_RANGE).toEqual([907, 1368]);
  });

  it('parses a plain year, including gap years with no territory', () => {
    expect(parseYearParam('?t=1127')).toBe(1127);
    expect(parseYearParam('?t=1278')).toBe(1278);
    expect(parseYearParam('?t=1279')).toBe(1279);
    expect(parseYearParam('?t=1280')).toBe(1280);
    expect(parseYearParam('?t=1368')).toBe(1368);
  });

  it('falls back to the default year when t is missing', () => {
    expect(parseYearParam('')).toBe(1111);
    expect(parseYearParam('?z=3.5&c=105,35')).toBe(1111);
  });

  it('falls back to the default year for a non-integer t', () => {
    expect(parseYearParam('?t=abc')).toBe(1111);
    expect(parseYearParam('?t=1127.5')).toBe(1111);
  });

  it('clamps t to 907..1368', () => {
    expect(parseYearParam('?t=100')).toBe(907);
    expect(parseYearParam('?t=2000')).toBe(1368);
  });

  it('@m1 withYearParam writes t= and keeps other params', () => {
    expect(withYearParam('', 1111)).toBe('?t=1111');
    expect(withYearParam('?z=3.5&c=105,35', 1142)).toBe('?z=3.5&c=105,35&t=1142');
    expect(withYearParam('?t=907&z=3.5', 1111)).toBe('?t=1111&z=3.5');
  });
});

describe('@m1 withViewParams', () => {
  it("writes c= and z= while keeping other params' original spelling", () => {
    expect(withViewParams('?t=1111&foo=bar', { center: [105, 35], zoom: 3.5 })).toBe(
      '?t=1111&foo=bar&c=105,35&z=3.5',
    );
    expect(withViewParams('?c=1,2&z=4&t=1142', { center: [120.16, 30.27], zoom: 8 })).toBe(
      '?c=120.16,30.27&z=8&t=1142',
    );
  });

  it('clamps out-of-range centre and zoom on write to the same read ranges', () => {
    expect(withViewParams('', { center: [999, 1], zoom: 99 })).toBe('?c=180,1&z=22');
    expect(withViewParams('', { center: [-200, -90], zoom: -4 })).toBe('?c=-180,-85&z=0');
  });

  it('formats compact numbers (no trailing zeros)', () => {
    expect(withViewParams('', { center: [114.34028, 34.79361], zoom: 7 })).toBe(
      '?c=114.34028,34.79361&z=7',
    );
  });
});

describe('@m1 lesson query param', () => {
  const known = new Set(['liao-song-xia-1111', 'xia-1227']);

  it('parseLessonParam accepts known ids and ignores illegal or empty', () => {
    expect(parseLessonParam('?lesson=liao-song-xia-1111', known)).toBe('liao-song-xia-1111');
    expect(parseLessonParam('?t=1111&lesson=xia-1227', known)).toBe('xia-1227');
    expect(parseLessonParam('?lesson=not-a-lesson', known)).toBeNull();
    expect(parseLessonParam('?lesson=', known)).toBeNull();
    expect(parseLessonParam('?t=1111', known)).toBeNull();
    expect(parseLessonParam('?lesson=%20', known)).toBeNull();
  });

  it('withLessonParam writes and clears lesson without rewriting other params', () => {
    expect(withLessonParam('?t=1111&c=105,35', 'liao-song-xia-1111')).toBe(
      '?t=1111&c=105,35&lesson=liao-song-xia-1111',
    );
    expect(withLessonParam('?lesson=xia-1227&t=1227&z=3.5', null)).toBe('?t=1227&z=3.5');
    expect(withLessonParam('?t=1111', '  liao-song-xia-1111  ')).toBe(
      '?t=1111&lesson=liao-song-xia-1111',
    );
  });

  it('year / view / lesson writers compose without destroying t/c/z spelling', () => {
    const base = '?z=3.5&c=105,35&t=1111';
    const withLesson = withLessonParam(base, 'liao-song-xia-1111');
    expect(withLesson).toBe('?z=3.5&c=105,35&t=1111&lesson=liao-song-xia-1111');
    expect(withYearParam(withLesson, 1142)).toBe(
      '?z=3.5&c=105,35&t=1142&lesson=liao-song-xia-1111',
    );
    expect(withViewParams(withLesson, { center: [120.16, 30.27], zoom: 8 })).toBe(
      '?z=8&c=120.16,30.27&t=1111&lesson=liao-song-xia-1111',
    );
  });
});
