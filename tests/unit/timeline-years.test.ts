import './year-control-minidom';
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { YearControl } from '../../src/timeline/YearControl';
import { clampYear, selectableYears } from '../../src/timeline/years';
import { YEAR_RANGE } from '../../src/map/url';
import {
  findByAriaLabel,
  MiniEvent,
  miniDocument,
  setNativeValue,
  type MiniElement,
} from './year-control-minidom';

const SRC_DIR = join(dirname(fileURLToPath(import.meta.url)), '../../src');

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
    expect(clampYear(906, YEAR_RANGE[0], YEAR_RANGE[1])).toBe(907);
    expect(clampYear(1369, YEAR_RANGE[0], YEAR_RANGE[1])).toBe(1368);
    expect(clampYear(2000, YEAR_RANGE[0], YEAR_RANGE[1])).toBe(1368);
  });
});

describe('@m1 TR-84 year control markup', () => {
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

  it('maps slider index 0 / mid / max to 907 / 1111 / 1368', () => {
    const max = YEAR_RANGE[1] - YEAR_RANGE[0];
    const cases: [number, number][] = [
      [907, 0],
      [1111, 1111 - 907],
      [1368, max],
    ];
    for (const [year, index] of cases) {
      const html = renderToStaticMarkup(createElement(YearControl, { year, onChange: () => {} }));
      expect(html, String(year)).toContain(`aria-valuetext="${year} 年"`);
      expect(html, String(year)).toMatch(
        new RegExp(
          `type="range"[^]*max="${max}"[^]*value="${index}"|type="range"[^]*value="${index}"[^]*max="${max}"`,
        ),
      );
      expect(html, String(year)).toContain(`aria-label="年份数字" value="${year}"`);
    }
  });

  it('disables 上一年 at 907 and 下一年 at 1368, and leaves both enabled in between', () => {
    const start = renderToStaticMarkup(
      createElement(YearControl, { year: 907, onChange: () => {} }),
    );
    const mid = renderToStaticMarkup(
      createElement(YearControl, { year: 1111, onChange: () => {} }),
    );
    const end = renderToStaticMarkup(
      createElement(YearControl, { year: 1368, onChange: () => {} }),
    );
    expect(start).toContain('aria-label="上一年" disabled=""');
    expect(start).toContain('aria-label="下一年">');
    expect(start).not.toContain('aria-label="下一年" disabled=""');
    expect(mid).not.toContain('disabled=""');
    expect(end).toContain('aria-label="下一年" disabled=""');
    expect(end).toContain('aria-label="上一年">');
    expect(end).not.toContain('aria-label="上一年" disabled=""');
  });
});

const roots: Root[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  miniDocument.body.childNodes.splice(0);
});

function mountYear(year: number, onChange: (year: number) => void) {
  const host = miniDocument.createElement('div');
  miniDocument.body.appendChild(host);
  const root = createRoot(host as unknown as Element);
  roots.push(root);
  act(() => {
    root.render(createElement(YearControl, { year, onChange }));
  });
  return {
    host,
    number: () => findByAriaLabel(host, '年份数字'),
    slider: () => findByAriaLabel(host, '年份'),
    prev: () => findByAriaLabel(host, '上一年'),
    next: () => findByAriaLabel(host, '下一年'),
  };
}

function typeInto(input: MiniElement, raw: string) {
  act(() => {
    input.focus();
  });
  act(() => {
    setNativeValue(input, raw);
    input.dispatchEvent(new MiniEvent('input', { bubbles: true }));
    input.dispatchEvent(new MiniEvent('change', { bubbles: true }));
  });
}

function pressEnter(input: MiniElement) {
  act(() => {
    input.dispatchEvent(new MiniEvent('keydown', { bubbles: true, key: 'Enter' }));
  });
}

describe('TR-123 YearControl year field', () => {
  it('discards empty, decimal and text drafts on Enter or blur and does not submit', () => {
    const submitted: number[] = [];
    const view = mountYear(1111, (year) => submitted.push(year));
    const input = view.number();
    for (const invalid of ['', '   ', '1111.5', 'abc', '1111abc', '+1111', '1e3']) {
      typeInto(input, invalid);
      pressEnter(input);
      typeInto(input, invalid);
      act(() => {
        input.blur();
      });
    }
    expect(submitted).toEqual([]);
  });

  it('restores the current year in the field after Enter or blur discards an illegal draft', () => {
    const submitted: number[] = [];
    const view = mountYear(1111, (year) => submitted.push(year));
    const input = view.number();
    expect(input.value).toBe('1111');
    for (const invalid of ['', '   ', '1111.5', 'abc', '1111abc', '+1111', '1e3']) {
      typeInto(input, invalid);
      pressEnter(input);
      expect(input.value, `enter:${JSON.stringify(invalid)}`).toBe('1111');
      typeInto(input, invalid);
      act(() => {
        input.blur();
      });
      expect(input.value, `blur:${JSON.stringify(invalid)}`).toBe('1111');
    }
    expect(submitted).toEqual([]);
  });

  it('submits trimmed integers on Enter or blur without clamping in YearControl', () => {
    const submitted: number[] = [];
    const view = mountYear(1111, (year) => submitted.push(year));
    const input = view.number();

    typeInto(input, '  1142  ');
    pressEnter(input);
    typeInto(input, '  1004');
    act(() => {
      input.blur();
    });
    typeInto(input, '800');
    pressEnter(input);
    typeInto(input, '2000');
    act(() => {
      input.blur();
    });
    typeInto(input, '-1');
    pressEnter(input);

    expect(submitted).toEqual([1142, 1004, 800, 2000, -1]);
  });

  it('moves the slider by index and calls onChange with the matching year', () => {
    const submitted: number[] = [];
    const view = mountYear(1111, (year) => submitted.push(year));
    const slider = view.slider();
    act(() => {
      setNativeValue(slider, '0');
      slider.dispatchEvent(new MiniEvent('input', { bubbles: true }));
      slider.dispatchEvent(new MiniEvent('change', { bubbles: true }));
    });
    act(() => {
      setNativeValue(slider, String(1368 - 907));
      slider.dispatchEvent(new MiniEvent('input', { bubbles: true }));
      slider.dispatchEvent(new MiniEvent('change', { bubbles: true }));
    });
    expect(submitted).toEqual([907, 1368]);
  });

  it('prev/next change the year by one and do not fire at the 907 / 1368 ends', () => {
    const submitted: number[] = [];
    const mid = mountYear(1111, (year) => submitted.push(year));
    act(() => {
      mid.prev().click();
    });
    act(() => {
      mid.next().click();
    });
    const start = mountYear(907, (year) => submitted.push(year));
    expect(start.prev().disabled).toBe(true);
    act(() => {
      start.prev().click();
    });
    act(() => {
      start.next().click();
    });
    const end = mountYear(1368, (year) => submitted.push(year));
    expect(end.next().disabled).toBe(true);
    act(() => {
      end.next().click();
    });
    act(() => {
      end.prev().click();
    });
    expect(submitted).toEqual([1110, 1112, 908, 1367]);
  });
});

describe('TR-123 YearControl hands raw integers to onChange; MapView setYear clamps', () => {
  it('keeps clamping in MapView.applyYear via clampYear, not inside YearControl', () => {
    expect(clampYear(800, YEAR_RANGE[0], YEAR_RANGE[1])).toBe(907);
    expect(clampYear(2000, YEAR_RANGE[0], YEAR_RANGE[1])).toBe(1368);
    const yearControl = readFileSync(join(SRC_DIR, 'timeline/YearControl.tsx'), 'utf8');
    const mapView = readFileSync(join(SRC_DIR, 'map/MapView.tsx'), 'utf8');
    expect(yearControl).not.toMatch(/clampYear/);
    expect(yearControl).toMatch(/onChange\(Number\(raw\.trim\(\)\)\)/);
    expect(mapView).toMatch(
      /const applyYear = useCallback\(\(next: number, writeUrl: boolean\) => \{\s*const clamped = clampYear\(next, YEAR_RANGE\[0\], YEAR_RANGE\[1\]\);/s,
    );
    expect(mapView).toMatch(
      /const setYear = useCallback\(\s*\(next: number\) => \{\s*applyYear\(next, true\);/s,
    );
    expect(mapView).toMatch(/<YearControl year=\{year\} onChange=\{setYear\} \/>/);
  });
});
