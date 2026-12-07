/**
 * M2 2.7 — lookup worker pure query tests (no Worker runtime required).
 */
import { describe, expect, it } from 'vitest';
import type { UnitIndex } from '../../src/map/unit-index';
import {
  createLookupStore,
  deriveRenameChanges,
  findHomonyms,
  lookupEntity,
  lookupPoint,
  SEAT_LINEAGE_METERS,
} from '../../src/workers/lookup-query';
import {
  dissolveFacesFromGeoJsonFeatures,
  findFaceAtPoint,
  pointInRings,
} from '../../src/workers/lookup-spatial';
import type { DissolveFace } from '../../src/workers/lookup-types';

const INDEX: UnitIndex = {
  schema: 'unit-index/1',
  units: {
    'unit:county-qiangtang': {
      name: '钱塘县',
      level: 'county',
      vf: 907,
      vt: 1369,
      placeId: 'place:cn-330102',
      seat: { lng: 120.16862, lat: 30.29412 },
      parents: [
        { id: 'unit:pref-hang', from: 907, to: 1129 },
        { id: 'unit:pref-linan', from: 1129, to: 1278 },
      ],
    },
    'unit:county-qianjiang': {
      name: '钱江县',
      level: 'county',
      vf: 922,
      vt: 979,
      seat: { lng: 120.16862, lat: 30.29412 },
      parents: [{ id: 'unit:pref-hang', from: 922, to: 979 }],
    },
    'unit:county-renhe': {
      name: '仁和县',
      level: 'county',
      vf: 979,
      vt: 1369,
      seat: { lng: 120.16862, lat: 30.29412 },
      parents: [
        { id: 'unit:pref-hang', from: 979, to: 1129 },
        { id: 'unit:pref-linan', from: 1129, to: 1278 },
      ],
    },
    'unit:pref-hang': {
      name: '杭州',
      level: 'r2',
      vf: 907,
      vt: 1129,
      seat: { lng: 120.16862, lat: 30.29412 },
      parents: [{ id: 'unit:circuit', from: 907, to: 1129 }],
    },
    'unit:pref-linan': {
      name: '临安府',
      level: 'r2',
      vf: 1129,
      vt: 1278,
      seat: { lng: 120.16862, lat: 30.29412 },
      parents: [{ id: 'unit:circuit', from: 1129, to: 1278 }],
    },
    'unit:circuit': {
      name: '两浙路',
      level: 'r1',
      vf: 907,
      vt: 1278,
      seat: { lng: 120.2, lat: 30.3 },
      parents: [],
    },
    'unit:yanguan': {
      name: '盐官县',
      level: 'county',
      vf: 907,
      vt: 1295,
      placeId: 'place:cn-330481',
      seat: { lng: 120.5375, lat: 30.40628 },
      parents: [
        { id: 'unit:pref-hang', from: 907, to: 1129 },
        { id: 'unit:pref-linan', from: 1129, to: 1278 },
      ],
    },
    'unit:shanyin-zj': {
      name: '山阴县',
      level: 'county',
      vf: 907,
      vt: 1369,
      seat: { lng: 120.57826, lat: 30.00451 },
      parents: [{ id: 'unit:yue', from: 907, to: 1131 }],
    },
    'unit:kuaiji': {
      name: '会稽县',
      level: 'county',
      vf: 907,
      vt: 1369,
      seat: { lng: 120.57826, lat: 30.00451 },
      parents: [{ id: 'unit:yue', from: 907, to: 1131 }],
    },
    'unit:shanyin-sx': {
      name: '山阴县',
      level: 'county',
      vf: 1167,
      vt: 1214,
      placeId: 'place:cn-140621',
      seat: { lng: 112.94273, lat: 39.44044 },
      parents: [],
    },
    'unit:yue': {
      name: '越州',
      level: 'r2',
      vf: 907,
      vt: 1131,
      seat: { lng: 120.57826, lat: 30.00451 },
      parents: [],
    },
    'unit:shaoxing': {
      name: '绍兴府',
      level: 'r2',
      vf: 1131,
      vt: 1276,
      seat: { lng: 120.57826, lat: 30.00451 },
      parents: [],
    },
    'unit:bogus-zero-seat': {
      name: '杭州',
      level: 'r2',
      vf: 907,
      vt: 977,
      seat: { lng: 0, lat: 30.29412 },
      parents: [],
    },
    'unit:county-no-window': {
      name: '无年窗县',
      level: 'county',
      seat: { lng: 120.16862, lat: 30.29412 },
      parents: [],
    },
  },
  places: {
    'place:cn-330102': { name: '杭州市上城区' },
    'place:cn-330481': { name: '海宁市' },
    'place:cn-140621': { name: '山阴县' },
  },
};

/** Unit square around 盐官-ish point for PIP tests. */
function squareFace(
  unitId: string,
  level: 'county' | 'r2' | 'r1',
  vf: number,
  vt: number,
  cx: number,
  cy: number,
  half = 0.2,
  extra?: Partial<DissolveFace>,
): DissolveFace {
  const rings: [number, number][][] = [
    [
      [cx - half, cy - half],
      [cx + half, cy - half],
      [cx + half, cy + half],
      [cx - half, cy + half],
      [cx - half, cy - half],
    ],
  ];
  return {
    unitId,
    level,
    vf,
    vt,
    placeId: extra?.placeId ?? null,
    regimeId: extra?.regimeId ?? null,
    fid: extra?.fid ?? 1,
    bbox: [cx - half, cy - half, cx + half, cy + half],
    rings,
    ...extra,
  };
}

describe('lookup-spatial PIP', () => {
  it('@m1 pointInRings accepts interior and rejects exterior', () => {
    const rings: [number, number][][] = [
      [
        [0, 0],
        [2, 0],
        [2, 2],
        [0, 2],
        [0, 0],
      ],
    ];
    expect(pointInRings(1, 1, rings)).toBe(true);
    expect(pointInRings(3, 3, rings)).toBe(false);
  });

  it('@m1 dissolveFacesFromGeoJsonFeatures reads sourced props', () => {
    const faces = dissolveFacesFromGeoJsonFeatures([
      {
        properties: {
          unitId: 'unit:yanguan',
          level: 'county',
          vf: 907,
          vt: 1295,
          placeId: 'place:cn-330481',
          regimeId: 'regime:unassigned',
          fid: 19,
        },
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [120.4, 30.3],
              [120.8, 30.3],
              [120.8, 30.5],
              [120.4, 30.5],
              [120.4, 30.3],
            ],
          ],
        },
      },
    ]);
    expect(faces).toHaveLength(1);
    expect(faces[0]!.unitId).toBe('unit:yanguan');
    expect(findFaceAtPoint(faces, 120.6, 30.44, 1100, 'county')?.unitId).toBe('unit:yanguan');
  });

  it('@m1 honest empty when no face covers the point (no seat snap)', () => {
    const faces = [squareFace('unit:yanguan', 'county', 907, 1295, 120.6, 30.44)];
    // conflict-ish point far north of fixture square
    expect(findFaceAtPoint(faces, 120.6, 31.3, 1100, 'county')).toBeNull();
    const store = createLookupStore(INDEX, faces);
    const result = lookupPoint(store, { lng: 120.6, lat: 31.3, t: 1100 });
    expect(result.units.county).toBeNull();
    expect(result.units.r2).toBeNull();
    expect(result.units.r1).toBeNull();
  });
});

describe('lookupPoint', () => {
  const faces: DissolveFace[] = [
    squareFace('unit:yanguan', 'county', 907, 1295, 120.6, 30.44, 0.2, {
      placeId: 'place:cn-330481',
      regimeId: 'regime:unassigned',
      fid: 19,
    }),
    squareFace('unit:pref-hang', 'r2', 907, 1129, 120.6, 30.44, 0.5, {
      regimeId: 'regime:unassigned',
      fid: 100,
    }),
    squareFace('unit:circuit', 'r1', 907, 1278, 120.6, 30.44, 1, {
      fid: 200,
    }),
  ];
  const store = createLookupStore(INDEX, faces);

  it('@m1 returns county/r2/r1 hits inside sourced faces at t', () => {
    const result = lookupPoint(store, { lng: 120.6, lat: 30.44, t: 1100 });
    expect(result.units.county?.unitId).toBe('unit:yanguan');
    expect(result.units.county?.modernName).toBe('海宁市');
    expect(result.units.r2?.unitId).toBe('unit:pref-hang');
    expect(result.units.r2?.name).toBe('杭州');
    expect(result.units.r1?.unitId).toBe('unit:circuit');
    expect(result.regimeId).toBe('regime:unassigned');
  });

  it('@m1 year outside face window yields empty at that level', () => {
    const result = lookupPoint(store, { lng: 120.6, lat: 30.44, t: 1300 });
    expect(result.units.county).toBeNull(); // vt 1295
    expect(result.units.r2).toBeNull();
    expect(result.units.r1).toBeNull();
  });

  it('@m1 without faces loaded, point lookup is always empty', () => {
    const empty = createLookupStore(INDEX, []);
    const result = lookupPoint(empty, { lng: 120.6, lat: 30.44, t: 1100 });
    expect(result.units).toEqual({ county: null, r2: null, r1: null });
  });
});

describe('lookupEntity', () => {
  const store = createLookupStore(INDEX, []);

  it('@m1 unknown id returns found=false and empty lists', () => {
    const result = lookupEntity(store, { id: 'unit:does-not-exist', t: 1100 });
    expect(result.found).toBe(false);
    expect(result.lineage).toEqual([]);
    expect(result.homonyms).toEqual([]);
    expect(result.changes).toEqual([]);
    expect(result.parentChainAtT).toBeNull();
  });

  it('@m1 lineage is same-level seat-near versions (杭州→临安府)', () => {
    const result = lookupEntity(store, { id: 'unit:pref-hang' });
    const names = result.lineage.map((s) => s.name);
    expect(names).toContain('杭州');
    expect(names).toContain('临安府');
    expect(names).not.toContain('钱塘县'); // different level
    expect(names).not.toContain('越州');
    // bogus lng=0 seat must not join lineage
    expect(result.lineage.some((s) => s.unitId === 'unit:bogus-zero-seat')).toBe(false);
  });

  it('@m1 parentChainAtT walks county → r2 → r1', () => {
    const result = lookupEntity(store, { id: 'unit:county-qiangtang', t: 1100 });
    expect(result.parentChainAtT?.map((s) => s.unitId)).toEqual([
      'unit:county-qiangtang',
      'unit:pref-hang',
      'unit:circuit',
    ]);
    const atLinan = lookupEntity(store, { id: 'unit:county-qiangtang', t: 1200 });
    expect(atLinan.parentChainAtT?.map((s) => s.name)).toEqual(['钱塘县', '临安府', '两浙路']);
  });

  it('@m1 year outside unit window yields null parentChainAtT', () => {
    const result = lookupEntity(store, { id: 'unit:pref-hang', t: 1200 });
    expect(result.parentChainAtT).toBeNull();
  });

  it('@m1 rename change 钱江→仁和 at 979 from seat-lineage abut', () => {
    const result = lookupEntity(store, { id: 'unit:county-qianjiang' });
    const rename = result.changes.find(
      (c) => c.kind === 'rename' && c.year === 979 && c.to.includes('unit:county-renhe'),
    );
    expect(rename).toBeTruthy();
    expect(rename?.from).toContain('unit:county-qianjiang');
    expect(rename?.derivedFrom).toBe('seat-lineage-abut');
  });

  it('@m1 rename 杭州→临安府 at 1129', () => {
    const lineage = lookupEntity(store, { id: 'unit:pref-hang' }).lineage;
    const renames = deriveRenameChanges(lineage);
    expect(renames.some((c) => c.year === 1129 && c.note?.includes('杭州→临安府'))).toBe(true);
  });

  it('@m1 reparent at 1129 for 钱塘县 parents hang→linan', () => {
    const result = lookupEntity(store, { id: 'unit:county-qiangtang' });
    const reparent = result.changes.find(
      (c) =>
        c.kind === 'reparent' &&
        c.year === 1129 &&
        c.from.includes('unit:pref-hang') &&
        c.to.includes('unit:pref-linan'),
    );
    expect(reparent).toBeTruthy();
  });

  it('@m1 homonyms: 山阴县 Zhejiang vs Shanxi', () => {
    const result = lookupEntity(store, { id: 'unit:shanyin-zj' });
    expect(result.homonyms.map((h) => h.unitId)).toContain('unit:shanyin-sx');
    expect(result.homonyms.every((h) => (h.seatDistanceM ?? 0) > SEAT_LINEAGE_METERS)).toBe(true);
  });

  it('@m1 no homonyms when name is unique', () => {
    expect(findHomonyms(store, 'unit:yanguan')).toEqual([]);
  });

  it('@m1 same-place different names: 山阴/会稽 at shared seat', () => {
    const result = lookupEntity(store, { id: 'unit:shanyin-zj', t: 1100 });
    expect(result.samePlaceDifferentNames.map((s) => s.name)).toContain('会稽县');
  });

  it('@m1 附郭 钱塘/仁和 listed as same-place different names when overlapping at t', () => {
    const result = lookupEntity(store, { id: 'unit:county-qiangtang', t: 1100 });
    expect(result.samePlaceDifferentNames.map((s) => s.unitId)).toContain('unit:county-renhe');
  });

  it('@m1 钱塘 lineage excludes overlapping 附郭 钱江/仁和; no 钱江→仁和 rename', () => {
    const result = lookupEntity(store, { id: 'unit:county-qiangtang', t: 1100 });
    expect(result.lineage.map((s) => s.unitId)).toEqual(['unit:county-qiangtang']);
    expect(result.lineage.map((s) => s.name)).not.toContain('仁和县');
    expect(result.lineage.map((s) => s.name)).not.toContain('钱江县');
    expect(
      result.changes.some(
        (c) => c.kind === 'rename' && c.year === 979 && c.note?.includes('钱江县→仁和县'),
      ),
    ).toBe(false);
    expect(result.samePlaceDifferentNames.map((s) => s.unitId)).toContain('unit:county-renhe');
  });

  it('@m1 山阴 lineage excludes concurrent 会稽; samePlace still lists 会稽', () => {
    const result = lookupEntity(store, { id: 'unit:shanyin-zj', t: 1100 });
    expect(result.lineage.map((s) => s.unitId)).toEqual(['unit:shanyin-zj']);
    expect(result.lineage.map((s) => s.name)).not.toContain('会稽县');
    expect(result.samePlaceDifferentNames.map((s) => s.name)).toContain('会稽县');
  });

  it('@m1 杭州 lineage still includes 临安府 and rename@1129', () => {
    const result = lookupEntity(store, { id: 'unit:pref-hang' });
    expect(result.lineage.map((s) => s.name)).toContain('杭州');
    expect(result.lineage.map((s) => s.name)).toContain('临安府');
    expect(
      result.changes.some(
        (c) => c.kind === 'rename' && c.year === 1129 && c.note?.includes('杭州→临安府'),
      ),
    ).toBe(true);
  });

  it('@m1 钱江 still derives rename@979 to 仁和', () => {
    const result = lookupEntity(store, { id: 'unit:county-qianjiang' });
    const rename = result.changes.find(
      (c) => c.kind === 'rename' && c.year === 979 && c.to.includes('unit:county-renhe'),
    );
    expect(rename).toBeTruthy();
    expect(rename?.from).toContain('unit:county-qianjiang');
  });

  it('@m1 seed without vf/vt returns only itself; candidates without windows are omitted', () => {
    const noWindow = lookupEntity(store, { id: 'unit:county-no-window' });
    expect(noWindow.lineage.map((s) => s.unitId)).toEqual(['unit:county-no-window']);
    const qiantang = lookupEntity(store, { id: 'unit:county-qiangtang' });
    expect(qiantang.lineage.some((s) => s.unitId === 'unit:county-no-window')).toBe(false);
  });
});
