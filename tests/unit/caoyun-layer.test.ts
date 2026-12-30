import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildEconBundle } from '../../scripts/lib/econ/load';
import {
  BIAN_HE_SOURCED_HUBS,
  buildCaoyunLegendSteps,
  buildParticleFeatures,
  CAOYUN_SPEED_BADGE,
  CAOYUN_THIN_DASHED_WIDTH_PX,
  CAOYUN_TRANSPORT_COLORS,
  caoyunFlowWidthPx,
  caoyunParticleCount,
  CaoyunPanel,
  extractBianCaoyunSeries,
  resolveCaoyunAtYear,
  shiToMetricTons,
} from '../../src/map/caoyun';

const repo = resolve(fileURLToPath(import.meta.url), '../../..');
const bundle = buildEconBundle(repo);

describe('M5 5.3 Bian River caoyun flow map @m5', () => {
  it('consumes song-caoyun-bian & unitconv-song and converts 石 to 公吨 range', () => {
    const series = extractBianCaoyunSeries(bundle.coreObservations, bundle.unitConv);
    expect(series.length).toBe(5);
    expect(series.map((p) => p.year)).toEqual([976, 981, 995, 1007, 1008]);

    // 1 Song shi = 100 sheng * 0.67 L = 67 L; rice density 0.75-0.85 kg/L -> 50.25-56.95 kg/shi
    const sixMillion = shiToMetricTons(6_000_000, 0.67);
    expect(sixMillion.lo).toBeCloseTo(301_500, 0);
    expect(sixMillion.hi).toBeCloseTo(341_700, 0);
    expect(sixMillion.mid).toBeCloseTo(321_600, 0);

    // Negative: non-positive / NaN shi -> 0
    expect(shiToMetricTons(0)).toEqual({ lo: 0, hi: 0, mid: 0 });
    expect(shiToMetricTons(-100)).toEqual({ lo: 0, hi: 0, mid: 0 });
    expect(shiToMetricTons(Number.NaN)).toEqual({ lo: 0, hi: 0, mid: 0 });
  });

  it('flow band width is strictly proportional to sqrt(metric tons) and legend labels both 石 and 公吨', () => {
    const w1 = caoyunFlowWidthPx(100_000, 400_000, 14);
    const w4 = caoyunFlowWidthPx(400_000, 400_000, 14);
    expect(w4 / w1).toBeCloseTo(2, 6);

    // Negative inputs
    expect(caoyunFlowWidthPx(0, 400_000, 14)).toBe(0);
    expect(caoyunFlowWidthPx(-10, 400_000, 14)).toBe(0);
    expect(caoyunFlowWidthPx(Number.NaN, 400_000, 14)).toBe(0);
    expect(caoyunFlowWidthPx(100_000, 0, 14)).toBe(0);

    const series = extractBianCaoyunSeries(bundle.coreObservations, bundle.unitConv);
    const legend = buildCaoyunLegendSteps(series, bundle.unitConv);
    expect(legend.length).toBe(3);
    for (const step of legend) {
      expect(step.shiLabel).toContain('万石');
      expect(step.tonsLabel).toContain('万公吨');
      expect(step.widthPx).toBeGreaterThan(0);
    }
    expect(legend[2]!.widthPx).toBeGreaterThan(legend[1]!.widthPx);
    expect(legend[1]!.widthPx).toBeGreaterThan(legend[0]!.widthPx);
  });

  it('particle density scales with volume and speed is conservatively labeled 示意 (no 唐六典 fabrication)', () => {
    const series = extractBianCaoyunSeries(bundle.coreObservations, bundle.unitConv);
    const at981 = resolveCaoyunAtYear(series, 981); // 300万石
    const at995 = resolveCaoyunAtYear(series, 995); // 580万石
    const at1008 = resolveCaoyunAtYear(series, 1008); // 700万石

    expect(at981.status).toBe('observed');
    expect(at995.status).toBe('observed');
    expect(at1008.status).toBe('observed');
    expect(at981.thinDashed).toBe(false);
    expect(at981.color).toBe(CAOYUN_TRANSPORT_COLORS.canal);

    expect(at1008.particleCount).toBeGreaterThan(at995.particleCount);
    expect(at995.particleCount).toBeGreaterThan(at981.particleCount);
    expect(at995.lineWidthPx).toBeGreaterThan(at981.lineWidthPx);

    expect(at995.speedBadge).toBe(CAOYUN_SPEED_BADGE);
    expect(at995.speedBadge).toBe('示意');
    expect(at995.speedNotice).toContain('宋代程限');
    expect(at995.speedNotice).toContain('唐六典');

    // Negative: non-positive volume -> 0 particles
    expect(caoyunParticleCount(0, 400_000)).toBe(0);
    expect(caoyunParticleCount(-1, 400_000)).toBe(0);
    expect(caoyunParticleCount(Number.NaN, 400_000)).toBe(0);

    const pts = buildParticleFeatures(
      [
        [118.46, 33.02],
        [114.34, 34.78],
      ],
      at995.particleCount,
      0.25,
    );
    expect(pts.features).toHaveLength(at995.particleCount);
  });

  it('negative: missing-volume years render thin dashed line with data-year label; 1128+ abandoned; <907 inactive', () => {
    const series = extractBianCaoyunSeries(bundle.coreObservations, bundle.unitConv);

    const at1100 = resolveCaoyunAtYear(series, 1100);
    expect(at1100.status).toBe('missing-volume');
    expect(at1100.thinDashed).toBe(true);
    expect(at1100.lineWidthPx).toBe(CAOYUN_THIN_DASHED_WIDTH_PX);
    expect(at1100.particleCount).toBe(0);
    expect(at1100.dataYearLabel).toContain('1008–1016');

    const at1128 = resolveCaoyunAtYear(series, 1128);
    expect(at1128.status).toBe('abandoned');
    expect(at1128.thinDashed).toBe(true);
    expect(at1128.particleCount).toBe(0);
    expect(at1128.color).toBe(CAOYUN_TRANSPORT_COLORS.abandoned);

    const at900 = resolveCaoyunAtYear(series, 900);
    expect(at900.status).toBe('inactive');
    expect(at900.thinDashed).toBe(true);
    expect(at900.particleCount).toBe(0);

    const emptySeriesRes = resolveCaoyunAtYear([], 1000);
    expect(emptySeriesRes.status).toBe('missing-volume');
    expect(emptySeriesRes.particleCount).toBe(0);
  });

  it('renders CaoyunPanel with dual-unit legend, schematic speed badge, and clicked detail table + hubs', () => {
    const series = extractBianCaoyunSeries(bundle.coreObservations, bundle.unitConv);
    const res = resolveCaoyunAtYear(series, 995);
    const legend = buildCaoyunLegendSteps(series, bundle.unitConv);

    const html = renderToStaticMarkup(
      createElement(CaoyunPanel, {
        resolution: res,
        series,
        legendSteps: legend,
        detailOpen: true,
        onToggleDetail: () => {},
        onClose: () => {},
      }),
    );
    expect(html).toContain('汴河漕运流图');
    expect(html).toContain('万石');
    expect(html).toContain('万公吨');
    expect(html).toContain('示意');
    expect(html).toContain('caoyun-series-table');
    expect(html).toContain('caoyun-hubs-list');
    for (const hub of BIAN_HE_SOURCED_HUBS) {
      expect(html).toContain(hub.name);
    }
  });
});
