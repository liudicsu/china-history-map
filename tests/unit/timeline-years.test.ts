import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { YearControl } from '../../src/timeline/YearControl';
import { clampYear, selectableYears } from '../../src/timeline/years';
import { YEAR_RANGE } from '../../src/map/url';

describe('@m1 TR-84 selectable years', () => {
  it('@m1 every year in 907–1368 is selectable, including gap years with no territory', () => {
    const years = selectableYears();
    expect(YEAR_RANGE).toEqual([907, 1368]);
    expect(years[0]).toBe(907);
    expect(years[years.length - 1]).toBe(1368);
    expect(years).toHaveLength(1368 - 907 + 1);
    expect(years).toContain(908);
    expect(years).toContain(979);
    expect(years).toContain(1111);
    expect(years).toContain(1278);
    expect(years).toContain(1279);
    expect(years).toContain(1280);
    expect(years).toContain(1368);
    for (let year = 907; year <= 1368; year += 1) {
      expect(years).toContain(year);
    }
  });

  it('@m1 does not snap; out-of-range years only clamp to 907..1368', () => {
    expect(clampYear(1278, YEAR_RANGE[0], YEAR_RANGE[1])).toBe(1278);
    expect(clampYear(1279, YEAR_RANGE[0], YEAR_RANGE[1])).toBe(1279);
    expect(clampYear(1280, YEAR_RANGE[0], YEAR_RANGE[1])).toBe(1280);
    expect(clampYear(1368, YEAR_RANGE[0], YEAR_RANGE[1])).toBe(1368);
    expect(clampYear(908, YEAR_RANGE[0], YEAR_RANGE[1])).toBe(908);
    expect(clampYear(1111, YEAR_RANGE[0], YEAR_RANGE[1])).toBe(1111);
    expect(clampYear(800, YEAR_RANGE[0], YEAR_RANGE[1])).toBe(907);
    expect(clampYear(2000, YEAR_RANGE[0], YEAR_RANGE[1])).toBe(1368);
  });
});

describe('@m1 TR-84 year control', () => {
  it('@m1 renders a slider, a year field and prev/next over the full 907–1368 range', () => {
    const html = renderToStaticMarkup(
      createElement(YearControl, { year: 1368, onChange: () => {} }),
    );
    expect(html).toContain('data-testid="year-control"');
    expect(html).toContain('aria-label="年份"');
    expect(html).toContain('aria-label="年份数字"');
    expect(html).toContain('aria-label="上一年"');
    expect(html).toContain('aria-label="下一年"');
    expect(html).toContain('value="1368"');
    expect(html).toContain(`max="${1368 - 907}"`);
    expect(html).toContain(`value="${1368 - 907}"`);
    expect(html).toContain('1368 年');
  });
});
