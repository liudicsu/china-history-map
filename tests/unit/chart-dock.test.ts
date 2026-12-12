import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, beforeEach } from 'vitest';
import { YEAR_RANGE } from '../../src/map/url';
import {
  breakIntoSegments,
  countPathSubpaths,
  gapLabelsForSegments,
  segmentsToSvgPath,
  yearFromPointerX,
} from '../../src/charts/path-segments';
import {
  buildGlobalSeriesCatalog,
  extractPlaceToken,
  findLocalSeriesForLabel,
  hasLocalSeriesForSelection,
  resolveVisibleSeries,
} from '../../src/charts/series-model';
import { SeriesChart } from '../../src/charts/SeriesChart';
import { ChartDock } from '../../src/charts/ChartDock';
import { useChartDock } from '../../src/store/chart-dock';
import type { Observation } from '../../schema/types';

function obs(partial: {
  dataset: string;
  y: number;
  value: number;
  unit?: string;
  coverage?: string;
  precision?: Observation['time']['precision'];
  locator?: string;
  confidence?: Observation['confidence'];
  definition?: Observation['definition'];
}): Observation {
  return {
    dataset: partial.dataset,
    time: { y: partial.y, precision: partial.precision ?? 'year' },
    value: { raw: partial.value, unit: partial.unit ?? '石', kind: 'estimate' },
    definition: partial.definition ?? 'scholar-estimate',
    coverage: partial.coverage ?? 'fixture',
    source: {
      id: 'fixture',
      license: 'CC0-1.0',
      kind: 'secondary-compilation',
      locator: partial.locator ?? 'fixture#1',
    },
    confidence: partial.confidence ?? 'medium',
    redistributable: true,
  };
}

describe('ChartDock path gaps @m5', () => {
  it('breaks the line at missing years (SVG path subpaths ≥ 2)', () => {
    const points = [
      { y: 1000, value: 1 },
      { y: 1010, value: 2 },
      // gap > decade threshold
      { y: 1100, value: 3 },
      { y: 1110, value: 4 },
    ];
    const segments = breakIntoSegments(points, 'decade');
    expect(segments.length).toBeGreaterThanOrEqual(2);
    const d = segmentsToSvgPath(
      segments,
      (y) => y,
      (v) => v,
    );
    expect(countPathSubpaths(d)).toBeGreaterThanOrEqual(2);
  });

  it('does not interpolate hukou cross-sections across 1080–1102', () => {
    const segments = breakIntoSegments(
      [
        { y: 1080, value: 100 },
        { y: 1102, value: 200 },
      ],
      'cross-section',
    );
    expect(segments).toHaveLength(2);
    expect(segments[0]).toHaveLength(1);
    expect(segments[1]).toHaveLength(1);
  });

  it('labels gaps as 无数据', () => {
    const segments = breakIntoSegments(
      [
        { y: 1000, value: 1 },
        { y: 1010, value: 2 },
        { y: 1200, value: 3 },
      ],
      'decade',
    );
    const gaps = gapLabelsForSegments(segments);
    expect(gaps.length).toBeGreaterThanOrEqual(1);
    const html = renderToStaticMarkup(
      createElement(SeriesChart, {
        series: {
          id: 'global:ge-temp-pls',
          title: '温度距平',
          unit: '°C',
          confidence: 'medium',
          sourceLabel: 'fixture',
          points: [
            { y: 1000, value: 0.1 },
            { y: 1010, value: 0.2 },
            { y: 1200, value: 0.3 },
          ],
          kind: 'decade',
        },
        year: 1111,
        onYearChange: () => {},
      }),
    );
    expect(html).toContain('无数据');
    expect(html).toContain('data-testid="series-gap-label"');
  });
});

describe('ChartDock timeline alignment @m5', () => {
  it('x-axis domain matches YEAR_RANGE (same ticks as timeline)', () => {
    expect(YEAR_RANGE).toEqual([907, 1368]);
    const html = renderToStaticMarkup(
      createElement(SeriesChart, {
        series: {
          id: 'global:caoyun',
          title: '全国漕粮',
          unit: '石',
          confidence: 'low',
          sourceLabel: 'fixture',
          points: [
            { y: 976, value: 4e6 },
            { y: 1008, value: 7e6 },
          ],
          kind: 'sparse',
        },
        year: 1000,
        onYearChange: () => {},
      }),
    );
    expect(html).toContain('>907<');
    expect(html).toContain('>1368<');
  });

  it('draws vertical cursor at t', () => {
    const html = renderToStaticMarkup(
      createElement(SeriesChart, {
        series: {
          id: 'global:caoyun',
          title: '全国漕粮',
          unit: '石',
          confidence: 'low',
          sourceLabel: 'fixture',
          points: [{ y: 1000, value: 1 }],
          kind: 'sparse',
        },
        year: 1127,
        onYearChange: () => {},
      }),
    );
    expect(html).toContain('data-testid="chart-t-cursor"');
    expect(html).toContain('data-year="1127"');
  });

  it('maps pointer x to year within timeline range (click/drag scrub)', () => {
    expect(yearFromPointerX(0, 100, YEAR_RANGE[0], YEAR_RANGE[1])).toBe(907);
    expect(yearFromPointerX(100, 100, YEAR_RANGE[0], YEAR_RANGE[1])).toBe(1368);
    const mid = yearFromPointerX(50, 100, YEAR_RANGE[0], YEAR_RANGE[1]);
    expect(mid).toBeGreaterThan(1000);
    expect(mid).toBeLessThan(1300);
  });
});

describe('ChartDock pin + Yangzhou empty state @m5', () => {
  beforeEach(() => {
    useChartDock.setState({ open: true, pinnedSeriesIds: [], hoverEntityId: null });
  });

  const fixtureCore: Observation[] = [
    obs({
      dataset: 'song-caoyun-bian',
      y: 976,
      value: 4_000_000,
      coverage: '太平兴国初岁漕',
      locator: 'DATA §9.2',
    }),
    obs({
      dataset: 'song-caoyun-bian',
      y: 1008,
      value: 7_000_000,
      coverage: '大中祥符初',
      locator: 'DATA §9.2',
    }),
    obs({
      dataset: 'ge-2013-temp',
      y: 1005,
      value: 0.1,
      unit: '°C anomaly vs 1851–1950',
      coverage: 'Ge et al. 2013 China composite temperature (PLS); decade mid-year',
      precision: 'decade',
      locator: 'ge2013.txt',
    }),
    obs({
      dataset: 'ge-2013-temp',
      y: 1015,
      value: 0.2,
      unit: '°C anomaly vs 1851–1950',
      coverage: 'Ge et al. 2013 China composite temperature (PLS); decade mid-year',
      precision: 'decade',
      locator: 'ge2013.txt',
    }),
    obs({
      dataset: 'maddison-2023-china',
      y: 1000,
      value: 1225,
      unit: '2011 intl. $/capita',
      coverage: 'China gdppc',
      locator: 'maddison year=1000',
    }),
    obs({
      dataset: 'song-hukou-yuanfeng-1080',
      y: 1080,
      value: 183770,
      unit: '户',
      coverage: '元丰九域志（仅卷001）主户；路=南路北路；府州=開封府',
      definition: 'zhuhu',
      locator: '元丰九域志/卷001',
    }),
  ];

  it('pins 全国漕粮 and 温度距平 into visible series', () => {
    const catalog = buildGlobalSeriesCatalog(fixtureCore);
    useChartDock.getState().pin('global:caoyun');
    useChartDock.getState().pin('global:ge-temp-pls');
    const visible = resolveVisibleSeries({
      catalog,
      local: [],
      pinnedIds: useChartDock.getState().pinnedSeriesIds,
    });
    expect(visible.map((s) => s.id)).toEqual(['global:caoyun', 'global:ge-temp-pls']);
    const html = renderToStaticMarkup(
      createElement(ChartDock, {
        year: 1111,
        onYearChange: () => {},
        selectionLabel: null,
        coreObservations: fixtureCore,
        econNcObservations: [],
        open: true,
      }),
    );
    expect(html).toContain('data-testid="chart-pin-global:caoyun"');
    expect(html).toContain('data-testid="chart-pin-global:ge-temp-pls"');
    expect(html).toContain('全国漕粮');
    expect(html).toContain('温度距平');
  });

  it('扬州 selection with dock open shows 该地暂无序列数据 (no fabricated local series)', () => {
    expect(extractPlaceToken('扬州（今扬州市）')).toBe('扬州');
    const local = findLocalSeriesForLabel(fixtureCore, '扬州');
    expect(local).toHaveLength(0);
    expect(hasLocalSeriesForSelection(local, '扬州')).toBe(false);
    const html = renderToStaticMarkup(
      createElement(ChartDock, {
        year: 1111,
        onYearChange: () => {},
        selectionLabel: '扬州',
        coreObservations: fixtureCore,
        econNcObservations: [],
        open: true,
      }),
    );
    expect(html).toContain('该地暂无序列数据');
    expect(html).toContain('data-testid="chart-dock-empty-local"');
    expect(html).not.toContain('扬州 · 户口');
  });
});
