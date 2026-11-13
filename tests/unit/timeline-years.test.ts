import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { YearControl } from '../../src/timeline/YearControl';
import { indexedYears, snapToIndexedYear } from '../../src/timeline/years';
import type { TerritoryIndex } from '../../src/map/territory';

describe('@m1 TR-84 indexed years', () => {
  const index = {
    schema: 'territory-hand/1',
    range: [907, 1280],
    pieces: [
      { id: 'a', regimeId: 'regime:wuyue', vf: 907, vt: 907 },
      { id: 'b', regimeId: 'regime:wuyue', vf: 920, vt: 920 },
      { id: 'c', regimeId: 'regime:northern-song', vf: 1111, vt: 1111 },
    ],
    missing: [],
    capitals: [],
    tribal: [],
    regimes: [],
    borrows: [
      {
        regimeId: 'regime:northern-song',
        tanYear: 1111,
        years: [1000],
        windows: [{ from: 960, to: 978 }],
        label: '借 1111 谭图（非本年实测）',
      },
    ],
  } as unknown as TerritoryIndex;

  it('@m1 collects piece years, borrow key years and inclusive windows', () => {
    const years = indexedYears(index);
    expect(years).toContain(907);
    expect(years).toContain(920);
    expect(years).toContain(1000);
    expect(years).toContain(1111);
    expect(years).toContain(960);
    expect(years).toContain(978);
    expect(years).not.toContain(908);
    expect(years).not.toContain(979);
    expect(years).not.toContain(1279);
  });

  it('@m1 snaps to the nearest indexed year, earlier on a tie', () => {
    const years = [907, 920, 955];
    expect(snapToIndexedYear(908, years)).toBe(907);
    expect(snapToIndexedYear(919, years)).toBe(920);
    expect(snapToIndexedYear(937, years)).toBe(920); // 17 vs 18
    expect(snapToIndexedYear(937.5, [920, 955])).toBe(920);
    expect(snapToIndexedYear(800, years)).toBe(907);
    expect(snapToIndexedYear(1200, years)).toBe(955);
  });
});

describe('@m1 TR-84 year control', () => {
  it('@m1 renders a slider, a year field and prev/next, bound to indexed years', () => {
    const html = renderToStaticMarkup(
      createElement(YearControl, { year: 1111, years: [907, 1111, 1142], onChange: () => {} }),
    );
    expect(html).toContain('data-testid="year-control"');
    expect(html).toContain('aria-label="年份"');
    expect(html).toContain('aria-label="年份数字"');
    expect(html).toContain('aria-label="上一年"');
    expect(html).toContain('aria-label="下一年"');
    expect(html).toContain('value="1111"');
    expect(html).toContain('1111 年');
  });
});
