import { describe, expect, it } from 'vitest';
import {
  adminLodVisibility,
  adminYearFilter,
  detectMissingAdminLevels,
  indexHasAdminLevel,
  layerVisibilityForLod,
  lodLevelForZoom,
  opaqueFillIds,
  resolveAdminLod,
  withAdminUnits,
} from '../../src/map/admin-units';
import { labelTextForUnit, visibleAdminLabels } from '../../src/map/admin-labels';
import { basemapStyle } from '../../src/map/style';
import { checkStyleSources } from '../../src/map/style-sources';
import { withTerritory } from '../../src/map/territory';
import {
  buildSelectionFromHits,
  isReselectSameUnit,
  resolveUnitFeatureFid,
  rollUpSelection,
  type AdminFeatureHit,
} from '../../src/map/admin-selection';
import { formatUnitLabel, immediateParentId, type UnitIndex } from '../../src/map/unit-index';
import { buildUnitIndex, placeIdsFromCountyDissolve } from '../../scripts/build/unit-index';
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const APP_ORIGIN = 'http://localhost:4173';
const BASE_HREF = `${APP_ORIGIN}/china-history-map/`;

const INDEX: UnitIndex = {
  schema: 'unit-index/1',
  units: {
    'unit:county-a': {
      name: '钱塘县',
      level: 'county',
      vf: 907,
      vt: 1276,
      placeId: 'place:cn-330102',
      seat: { lng: 120.15, lat: 30.25 },
      parents: [
        { id: 'unit:pref-hang', from: 907, to: 1127 },
        { id: 'unit:pref-linan', from: 1127, to: 1276 },
      ],
    },
    'unit:pref-hang': {
      name: '杭州',
      level: 'r2',
      vf: 907,
      vt: 1127,
      seat: { lng: 120.16, lat: 30.27 },
      parents: [{ id: 'unit:circuit', from: 907, to: 1127 }],
    },
    'unit:pref-linan': {
      name: '临安府',
      level: 'r2',
      vf: 1127,
      vt: 1276,
      seat: { lng: 120.16, lat: 30.27 },
      parents: [{ id: 'unit:circuit', from: 1127, to: 1276 }],
    },
    'unit:circuit': {
      name: '两浙路',
      level: 'r1',
      vf: 907,
      vt: 1276,
      seat: { lng: 120.2, lat: 30.3 },
      parents: [],
    },
    'unit:late-parent': {
      name: '忠州',
      level: 'r2',
      vf: 1214,
      vt: 1265,
      parents: [],
    },
    'unit:child-early-link': {
      name: '子县',
      level: 'county',
      vf: 907,
      vt: 1265,
      parents: [{ id: 'unit:late-parent', from: 907, to: 1265 }],
    },
  },
  places: {
    'place:cn-330102': { name: '杭州市' },
  },
};

describe('admin units LOD / filter (M2 2.6)', () => {
  it('maps zoom breakpoints per DESIGN §4.1', () => {
    expect(lodLevelForZoom(4.49)).toBe('regime');
    expect(lodLevelForZoom(4.5)).toBe('r1');
    expect(lodLevelForZoom(5.9)).toBe('r1');
    expect(lodLevelForZoom(6)).toBe('r2');
    expect(lodLevelForZoom(7.49)).toBe('r2');
    expect(lodLevelForZoom(7.5)).toBe('county');
  });

  it('falls back when a level is missing and sets an honest legend hint', () => {
    expect(resolveAdminLod(8, 'auto', { county: true })).toBe('r2');
    expect(adminLodVisibility(8, 'auto', { county: true }).legendHint).toBe('县级数据缺（该时期）');
    expect(layerVisibilityForLod('county')['admin-r1-line']).toBe('visible');
    expect(layerVisibilityForLod('county')['admin-r2-fill']).toBe('visible');
    expect(opaqueFillIds('county').has('admin-county-fill')).toBe(true);
    expect(opaqueFillIds('county').has('admin-r2-fill')).toBe(false);
    expect(layerVisibilityForLod('regime')['admin-r1-fill']).toBe('none');
  });

  it('year filter is half-open [vf, vt)', () => {
    expect(adminYearFilter(1113)).toEqual([
      'all',
      ['<=', ['get', 'vf'], 1113],
      ['>', ['get', 'vt'], 1113],
    ]);
  });

  it('style sources stay same-origin pmtiles after withAdminUnits', () => {
    const style = withAdminUnits(
      withTerritory(basemapStyle(BASE_HREF), BASE_HREF, 1111),
      BASE_HREF,
      1111,
    );
    expect(checkStyleSources(style, APP_ORIGIN)).toEqual([]);
    expect(style.sources?.['admin-units']).toMatchObject({ type: 'vector' });
  });
});

describe('admin selection roll-up / labels (M2 2.6)', () => {
  it('formats 古名（今名） only when placeId resolves', () => {
    expect(formatUnitLabel('临安府', '杭州')).toBe('临安府（今杭州）');
    expect(formatUnitLabel('临安府', null)).toBe('临安府');
    expect(labelTextForUnit(INDEX, 'unit:county-a', '钱塘县', 'place:cn-330102')).toBe(
      '钱塘县（今杭州市）',
    );
  });

  it('HTML-visible labels for LOD include 古名（今名） text nodes would render', () => {
    const countyLabels = visibleAdminLabels(INDEX, 1100, 'county');
    const county = countyLabels.find((l) => l.unitId === 'unit:county-a');
    expect(county).toBeDefined();
    expect(county?.label).toBe('钱塘县（今杭州市）');
    expect(county?.historicalName).toBe('钱塘县');
    expect(county?.modernName).toBe('杭州市');
    // County LOD must not show prefecture labels
    expect(countyLabels.some((l) => l.level === 'r2')).toBe(false);

    const r2Labels = visibleAdminLabels(INDEX, 1200, 'r2');
    const linan = r2Labels.find((l) => l.unitId === 'unit:pref-linan');
    expect(linan?.label).toBe('临安府');
    expect(linan?.modernName).toBeNull();

    expect(visibleAdminLabels(INDEX, 1100, 'regime')).toEqual([]);
  });

  it('missing levels come from unit-index, never from empty tile queries', () => {
    expect(detectMissingAdminLevels(INDEX, 1100, { sourceReady: false })).toEqual({});
    expect(indexHasAdminLevel(INDEX, 1100, 'county')).toBe(true);
    const missingOk = detectMissingAdminLevels(INDEX, 1100, { sourceReady: true });
    expect(missingOk.county).toBe(false);
    expect(missingOk.r2).toBe(false);

    const noCounty: typeof INDEX = {
      ...INDEX,
      units: {
        'unit:pref-hang': INDEX.units['unit:pref-hang']!,
        'unit:circuit': INDEX.units['unit:circuit']!,
      },
    };
    expect(indexHasAdminLevel(noCounty, 1100, 'county')).toBe(false);
    expect(detectMissingAdminLevels(noCounty, 1100, { sourceReady: true }).county).toBe(true);
    // empty index / not ready must not invent missing
    expect(detectMissingAdminLevels(null, 1100, { sourceReady: true })).toEqual({});
  });

  it('click then re-click rolls up with resolved numeric parent fid (not unitId string)', () => {
    const countyHit: AdminFeatureHit = {
      fid: 1,
      unitId: 'unit:county-a',
      level: 'county',
      placeId: 'place:cn-330102',
    };
    const sel = buildSelectionFromHits([countyHit], INDEX);
    expect(sel?.items[0]?.label).toBe('钱塘县（今杭州市）');
    expect(isReselectSameUnit(sel, countyHit)).toBe(true);

    const fakeSourceFeatures = [
      {
        id: 42,
        properties: { unitId: 'unit:pref-hang', fid: 42, vf: 907, vt: 1127, level: 'r2' },
      },
      {
        id: 99,
        properties: { unitId: 'unit:pref-hang', fid: 99, vf: 800, vt: 900, level: 'r2' },
      },
    ];
    const fid = resolveUnitFeatureFid(fakeSourceFeatures, 'unit:pref-hang', 1100);
    expect(fid).toBe(42);
    expect(typeof fid).toBe('number');

    const rolled = rollUpSelection(sel!, INDEX, 1100, fid);
    expect(rolled?.items[0]?.unitId).toBe('unit:pref-hang');
    expect(rolled?.items[0]?.fid).toBe(42);
    expect(rolled?.items[0]?.fid).not.toBe('unit:pref-hang');
    expect(rolled?.items[0]?.label).toBe('杭州');

    const rolledNull = rollUpSelection(sel!, INDEX, 1100, null);
    expect(rolledNull?.items[0]?.fid).toBeNull();
  });

  it('does not treat a not-yet-started parent as current', () => {
    expect(immediateParentId(INDEX.units['unit:child-early-link'], INDEX, 1000)).toBeNull();
    expect(immediateParentId(INDEX.units['unit:child-early-link'], INDEX, 1214)).toBe(
      'unit:late-parent',
    );
  });
});

describe('unit-index build script (M2 2.6)', () => {
  it('builds index from versions + places and joins county placeId without inventing', () => {
    const dir = join(tmpdir(), `chm-unit-index-${process.pid}`);
    mkdirSync(dir, { recursive: true });
    const versions = [
      {
        id: 'unit:a',
        name: '甲县',
        level: 'county',
        validFrom: 960,
        validTo: 1127,
        parents: [{ id: 'unit:p', from: 960, to: 1127 }],
        seat: { lng: 1, lat: 2 },
      },
      {
        id: 'unit:p',
        name: '甲州',
        level: 'r2',
        validFrom: 960,
        validTo: 1127,
        parents: [],
        seat: { lng: 1.1, lat: 2.1 },
      },
    ];
    const places = {
      notice: '今界为 2017 年近似，名称为 2024 年',
      places: [{ id: 'place:cn-1', name: '今甲' }],
    };
    const county = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { unitId: 'unit:a', placeId: 'place:cn-1', vf: 960, vt: 1127 },
          geometry: { type: 'Polygon', coordinates: [] },
        },
      ],
    };
    const versionsPath = join(dir, 'versions.json');
    const placesPath = join(dir, 'places.json');
    const countyPath = join(dir, 'county.geojson');
    writeFileSync(versionsPath, JSON.stringify(versions));
    writeFileSync(placesPath, JSON.stringify(places));
    writeFileSync(countyPath, JSON.stringify(county));
    const index = buildUnitIndex({
      versionsPath,
      placesPath,
      countyDissolvePath: countyPath,
    });
    expect(index.schema).toBe('unit-index/1');
    expect(index.units['unit:a']?.placeId).toBe('place:cn-1');
    expect(index.units['unit:p']?.placeId).toBeUndefined();
    expect(index.places['place:cn-1']?.name).toBe('今甲');
    expect(placeIdsFromCountyDissolve(countyPath)).toEqual({ 'unit:a': 'place:cn-1' });
    rmSync(dir, { recursive: true, force: true });
  });
});
