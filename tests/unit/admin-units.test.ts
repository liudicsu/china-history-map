import { describe, expect, it } from 'vitest';
import {
  adminLodVisibility,
  adminYearFilter,
  layerVisibilityForLod,
  lodLevelForZoom,
  resolveAdminLod,
  withAdminUnits,
} from '../../src/map/admin-units';
import { basemapStyle } from '../../src/map/style';
import { checkStyleSources } from '../../src/map/style-sources';
import { withTerritory } from '../../src/map/territory';
import {
  buildSelectionFromHits,
  isReselectSameUnit,
  rollUpSelection,
  type AdminFeatureHit,
} from '../../src/map/admin-selection';
import { formatUnitLabel, immediateParentId, type UnitIndex } from '../../src/map/unit-index';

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
      parents: [{ id: 'unit:circuit', from: 907, to: 1127 }],
    },
    'unit:pref-linan': {
      name: '临安府',
      level: 'r2',
      vf: 1127,
      vt: 1276,
      parents: [{ id: 'unit:circuit', from: 1127, to: 1276 }],
    },
    'unit:circuit': {
      name: '两浙路',
      level: 'r1',
      vf: 907,
      vt: 1276,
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
    expect(layerVisibilityForLod('county')['admin-county-fill']).toBe('visible');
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
  });

  it('click then re-click rolls up to sourced parent at year', () => {
    const countyHit: AdminFeatureHit = {
      fid: 1,
      unitId: 'unit:county-a',
      level: 'county',
      placeId: 'place:cn-330102',
    };
    const sel = buildSelectionFromHits([countyHit], INDEX);
    expect(sel?.items[0]?.label).toBe('钱塘县（今杭州市）');
    expect(isReselectSameUnit(sel, countyHit)).toBe(true);
    const rolled = rollUpSelection(sel!, INDEX, 1100);
    expect(rolled?.items[0]?.unitId).toBe('unit:pref-hang');
    expect(rolled?.items[0]?.label).toBe('杭州');
    const rolled2 = rollUpSelection(rolled!, INDEX, 1100);
    expect(rolled2?.items[0]?.unitId).toBe('unit:circuit');
  });

  it('does not treat a not-yet-started parent as current', () => {
    expect(immediateParentId(INDEX.units['unit:child-early-link'], INDEX, 1000)).toBeNull();
    expect(immediateParentId(INDEX.units['unit:child-early-link'], INDEX, 1214)).toBe(
      'unit:late-parent',
    );
  });
});
