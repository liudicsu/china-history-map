import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildEconBundle } from '../../scripts/lib/econ/load';
import type { UnitIndex } from '../../src/map/unit-index';
import {
  buildHukouSnapshotData,
  buildKouCircleGeoJson,
  CHONGNING_KOU_QUALITY_CLAIM,
  choroplethColorForRecord,
  extractHukouSnapshotYears,
  HUKOU_KOU_PER_HU_COLORS,
  HukouPanel,
  proportionalCircleRadius,
  selectHukouSnapshot,
} from '../../src/map/hukou';

const repo = resolve(fileURLToPath(import.meta.url), '../../..');
const bundle = buildEconBundle(repo);

const sampleUnitIndex: UnitIndex = {
  schema: 'unit-index/1',
  units: {
    'unit:hvd_kaifeng': {
      name: '开封府',
      level: 'r2',
      vf: 960,
      vt: 1128,
      parents: [],
      seat: { lng: 114.34333, lat: 34.78548 },
    },
    'unit:hvd_henan': {
      name: '河南府',
      level: 'r2',
      vf: 960,
      vt: 1128,
      parents: [],
      seat: { lng: 112.45, lat: 34.62 },
    },
    'unit:hvd_jingji': {
      name: '京畿路',
      level: 'r1',
      vf: 1055,
      vt: 1128,
      parents: [],
      seat: { lng: 114.34333, lat: 34.78548 },
    },
  },
  places: {},
};

describe('M5 5.3 Hukou choropleth & proportional circles @m5', () => {
  it('selects real cross-section years without interpolation (t=1090 -> badge 1080)', () => {
    const years = extractHukouSnapshotYears(bundle.coreObservations);
    expect(years).toEqual([1080, 1102]);

    const at1080 = selectHukouSnapshot(1080, years);
    expect(at1080.snapshotYear).toBe(1080);
    expect(at1080.status).toBe('exact');
    expect(at1080.badgeText).toBe('数据年份：1080');

    // accept:m5 requirement: t=1090 must display snapshot badge 1080
    const at1090 = selectHukouSnapshot(1090, years);
    expect(at1090.snapshotYear).toBe(1080);
    expect(at1090.status).toBe('fallback');
    expect(at1090.badgeText).toBe('数据年份：1080');
    expect(at1090.reason).toContain('不插值');

    const at1102 = selectHukouSnapshot(1102, years);
    expect(at1102.snapshotYear).toBe(1102);
    expect(at1102.status).toBe('exact');
    expect(at1102.badgeText).toBe('数据年份：1102');

    const at1111 = selectHukouSnapshot(1111, years);
    expect(at1111.snapshotYear).toBe(1102);
    expect(at1111.status).toBe('fallback');
    expect(at1111.badgeText).toBe('数据年份：1102');
  });

  it('negative: out-of-range years and empty/invalid inputs return no-data without fabrication', () => {
    const years = [1080, 1102];
    for (const y of [960, 1000, 1079, 1128, 1200, Number.NaN]) {
      const sel = selectHukouSnapshot(y, years);
      expect(sel.snapshotYear).toBeNull();
      expect(sel.status).toBe('no-data');
      expect(sel.badgeText).toContain('无');
    }
    const empty = selectHukouSnapshot(1080, []);
    expect(empty.snapshotYear).toBeNull();
    expect(empty.status).toBe('no-data');
  });

  it('keeps 主户/客户 (1080) strictly separate from 总户/口 (1102) and omits circles when 口 is absent', () => {
    const snap1080 = buildHukouSnapshotData(bundle.coreObservations, 1080, sampleUnitIndex);
    expect(snap1080).not.toBeNull();
    expect(snap1080!.hasKouData).toBe(false);
    const kaifeng1080 = snap1080!.prefectures.find((p) => p.nameSimplified === '开封府');
    expect(kaifeng1080).toBeDefined();
    expect(kaifeng1080!.zhuhu).toBe(183770);
    expect(kaifeng1080!.kehu).toBe(51829);
    // 1080 prefecture must NOT mix zhuhu/kehu into 1102 totalHu or fabricate kou
    expect(kaifeng1080!.totalHu).toBeUndefined();
    expect(kaifeng1080!.kou).toBeUndefined();
    expect(kaifeng1080!.kouPerHu).toBeUndefined();
    expect(kaifeng1080!.unitIds).toContain('unit:hvd_kaifeng');

    // Negative: no kou -> zero proportional circles emitted
    const circles1080 = buildKouCircleGeoJson(snap1080);
    expect(circles1080.features).toHaveLength(0);
  });

  it('proportional circle area is strictly proportional to kou (r ∝ sqrt(kou)) and handles invalid kou', () => {
    const rSmall = proportionalCircleRadius(100_000, 1_000_000, 20);
    const rQuad = proportionalCircleRadius(400_000, 1_000_000, 20);
    expect(rQuad / rSmall).toBeCloseTo(2, 6);
    expect((rQuad * rQuad) / (rSmall * rSmall)).toBeCloseTo(4, 6);

    // Negative: zero, negative, NaN, undefined -> 0
    expect(proportionalCircleRadius(0, 1_000_000, 20)).toBe(0);
    expect(proportionalCircleRadius(-500, 1_000_000, 20)).toBe(0);
    expect(proportionalCircleRadius(Number.NaN, 1_000_000, 20)).toBe(0);
    expect(proportionalCircleRadius(undefined, 1_000_000, 20)).toBe(0);
    expect(proportionalCircleRadius(100_000, 0, 20)).toBe(0);
  });

  it('1102 snapshot preserves national/prefecture 总户 & 口, builds proportional circles, and flags 户均口数 < 2', () => {
    const snap1102 = buildHukouSnapshotData(bundle.coreObservations, 1102, sampleUnitIndex);
    expect(snap1102).not.toBeNull();
    expect(snap1102!.hasKouData).toBe(true);
    expect(snap1102!.national?.totalHu).toBe(20264307);
    expect(snap1102!.national?.kou).toBe(45324154);

    const kaifeng1102 = snap1102!.prefectures.find((p) => p.nameSimplified === '开封府');
    expect(kaifeng1102).toBeDefined();
    expect(kaifeng1102!.totalHu).toBe(261117);
    expect(kaifeng1102!.kou).toBe(442940);
    expect(kaifeng1102!.zhuhu).toBeUndefined();
    expect(kaifeng1102!.kehu).toBeUndefined();
    expect(kaifeng1102!.kouPerHu).toBeCloseTo(442940 / 261117, 4);
    expect(kaifeng1102!.lowKouPerHuFlag).toBe(true);
    expect(choroplethColorForRecord(kaifeng1102!, 'kou-per-hu', snap1102!.maxPrefectureHu)).toBe(
      HUKOU_KOU_PER_HU_COLORS.lowAlert,
    );

    expect(snap1102!.lowKouPerHuRecords.length).toBeGreaterThan(0);
    expect(CHONGNING_KOU_QUALITY_CLAIM).toContain('男口说');

    const circles = buildKouCircleGeoJson(snap1102);
    expect(circles.features.length).toBeGreaterThan(0);
    expect(circles.features.every((f) => Number(f.properties?.kou) > 0)).toBe(true);
    expect(circles.features.every((f) => Number(f.properties?.radius) > 0)).toBe(true);
  });

  it('renders HukouPanel badge for t=1090 (1080), quality warning for 1102, and no-data state for t=1000', () => {
    const years = [1080, 1102];
    const sel1090 = selectHukouSnapshot(1090, years);
    const snap1080 = buildHukouSnapshotData(bundle.coreObservations, 1080, sampleUnitIndex);
    const html1090 = renderToStaticMarkup(
      createElement(HukouPanel, {
        selection: sel1090,
        snapshot: snap1080,
        mode: 'households',
        onModeChange: () => {},
        onClose: () => {},
      }),
    );
    expect(html1090).toContain('数据年份：1080');
    expect(html1090).toContain('主户');
    expect(html1090).toContain('客户');

    const sel1102 = selectHukouSnapshot(1102, years);
    const snap1102 = buildHukouSnapshotData(bundle.coreObservations, 1102, sampleUnitIndex);
    const html1102 = renderToStaticMarkup(
      createElement(HukouPanel, {
        selection: sel1102,
        snapshot: snap1102,
        mode: 'kou-per-hu',
        onModeChange: () => {},
        onClose: () => {},
      }),
    );
    expect(html1102).toContain('数据年份：1102');
    expect(html1102).toContain('hukou-quality-warning');
    expect(html1102).toContain('男口说');

    const sel1000 = selectHukouSnapshot(1000, years);
    const html1000 = renderToStaticMarkup(
      createElement(HukouPanel, {
        selection: sel1000,
        snapshot: null,
        mode: 'households',
        onModeChange: () => {},
        onClose: () => {},
      }),
    );
    expect(html1000).toContain('无户口断面');
    expect(html1000).toContain('hukou-no-data');
  });
});
