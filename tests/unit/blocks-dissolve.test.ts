import { describe, expect, it } from 'vitest';
import type { Feature, Polygon } from 'geojson';
import type { UnitVersion } from '../../schema/types';
import {
  assignBricksBySeat,
  buildHandPieceClip,
  buildLinkedBricks,
  clearConflictingAssignments,
  compressParentBreakpoints,
  dissolveAllYears,
  parentAtLevel,
  parentDissolveBreakpoints,
  yearBreakpoints,
  type CrosswalkBrick,
  type LinkedBrick,
} from '../../scripts/build/blocks';

function square(shapeId: string, x0: number, y0: number, x1: number, y1: number): Feature<Polygon> {
  return {
    type: 'Feature',
    properties: { shapeID: shapeId, shapeName: shapeId },
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [x0, y0],
          [x1, y0],
          [x1, y1],
          [x0, y1],
          [x0, y0],
        ],
      ],
    },
  };
}

function county(partial: Partial<UnitVersion> & Pick<UnitVersion, 'id' | 'name'>): UnitVersion {
  const base: UnitVersion = {
    id: partial.id,
    name: partial.name,
    type: 'unit',
    clusterId: 'c1',
    level: 'county',
    generic: '县',
    regimeId: 'regime:unassigned',
    parents: [],
    confidence: 'high',
    sources: [],
    aiGenerated: true,
    validFrom: 960,
    validTo: 1127,
    seat: { lng: 0.5, lat: 0.5, confidence: 'high' },
  };
  return {
    ...base,
    ...partial,
    confidence: partial.confidence ?? 'high',
    sources: partial.sources ?? [],
  };
}

describe('blocks dissolve (M2 2.5)', () => {
  it('assigns a seat that falls in exactly one linked brick', () => {
    const bricks: CrosswalkBrick[] = [
      {
        placeId: 'place:cn-110101',
        gbCode: '110101',
        name: '东城区',
        shapeId: 'S1',
        shapeName: 'Dongcheng',
      },
    ];
    const geom = new Map([['S1', square('S1', 0, 0, 1, 1)]]);
    const linked = buildLinkedBricks(bricks, geom as never);
    const versions = [
      county({
        id: 'unit:a',
        name: '测试县',
        tgazId: 'hvd_1',
        seat: { lng: 0.5, lat: 0.5, confidence: 'high' },
      }),
      county({
        id: 'unit:b',
        name: '域外县',
        tgazId: 'hvd_2',
        seat: { lng: 5, lat: 5, confidence: 'high' },
      }),
    ];
    const { assignments, seatMiss } = assignBricksBySeat(versions, linked, [907, 1369]);
    expect(assignments).toHaveLength(1);
    expect(assignments[0]?.shapeId).toBe('S1');
    expect(assignments[0]?.unitId).toBe('unit:a');
    expect(seatMiss).toBe(1);
  });

  it('clears all overlapping claimants of the same brick (no invented keep-one)', () => {
    const a = {
      shapeId: 'S1',
      placeId: 'place:cn-1',
      unitId: 'unit:a',
      vf: 960,
      vt: 1127,
      regimeId: 'regime:unassigned',
      parentR2Id: null,
      parentR1Id: null,
      relation: 'seat' as const,
      sources: [{ id: 'tgaz', license: 'CC-BY-NC-4.0' }],
    };
    const b = {
      ...a,
      unitId: 'unit:b',
      vf: 1000,
      vt: 1200,
    };
    const { kept, cleared } = clearConflictingAssignments([a, b]);
    expect(cleared).toBe(2);
    expect(kept).toEqual([]);
  });

  it('dissolves county faces at year breakpoints with vf/vt/fid/vid/level', () => {
    const bricks: CrosswalkBrick[] = [
      {
        placeId: 'place:cn-1',
        gbCode: '110101',
        name: '甲县',
        shapeId: 'S1',
        shapeName: 'A',
      },
    ];
    const geom = new Map([['S1', square('S1', 0, 0, 1, 1)]]);
    const linked: LinkedBrick[] = buildLinkedBricks(bricks, geom as never);
    const assignments = [
      {
        shapeId: 'S1',
        placeId: 'place:cn-1',
        unitId: 'unit:a',
        vf: 960,
        vt: 1127,
        regimeId: 'regime:northern-song',
        parentR2Id: 'unit:pref',
        parentR1Id: 'unit:circuit',
        relation: 'seat' as const,
        sources: [{ id: 'tgaz', license: 'CC-BY-NC-4.0' }],
      },
    ];
    expect(yearBreakpoints(assignments, [907, 1369])).toEqual([907, 960, 1127, 1369]);
    const byId = new Map<string, UnitVersion>([
      [
        'unit:a',
        {
          id: 'unit:a',
          name: '甲县',
          type: 'unit',
          clusterId: 'c1',
          level: 'county',
          generic: '县',
          regimeId: 'regime:northern-song',
          parents: [
            {
              id: 'unit:pref',
              from: 960,
              to: 1127,
              confidence: 'high',
              source: { id: 'tgaz', license: 'CC-BY-NC-4.0' },
            },
          ],
          confidence: 'high',
          sources: [],
          aiGenerated: true,
          validFrom: 960,
          validTo: 1127,
        },
      ],
      [
        'unit:pref',
        {
          id: 'unit:pref',
          name: '甲州',
          type: 'unit',
          clusterId: 'c2',
          level: 'r2',
          generic: '州',
          regimeId: 'regime:northern-song',
          parents: [
            {
              id: 'unit:circuit',
              from: 960,
              to: 1127,
              confidence: 'high',
              source: { id: 'tgaz', license: 'CC-BY-NC-4.0' },
            },
          ],
          confidence: 'high',
          sources: [],
          aiGenerated: true,
          validFrom: 960,
          validTo: 1127,
        },
      ],
      [
        'unit:circuit',
        {
          id: 'unit:circuit',
          name: '甲路',
          type: 'unit',
          clusterId: 'c3',
          level: 'r1',
          generic: '路',
          regimeId: 'regime:northern-song',
          parents: [],
          confidence: 'high',
          sources: [],
          aiGenerated: true,
          validFrom: 960,
          validTo: 1127,
        },
      ],
    ]);
    const { features, territory } = dissolveAllYears(assignments, linked, byId, [960, 1127]);
    const counties = features.filter((f) => f.properties?.level === 'county');
    expect(counties.length).toBeGreaterThan(0);
    expect(counties[0]?.properties?.fid).toBeGreaterThanOrEqual(1);
    expect(counties[0]?.properties?.vid).toMatch(/^county:/);
    expect(counties[0]?.properties?.vf).toBeDefined();
    expect(counties[0]?.properties?.vt).toBeDefined();
    expect(territory.some((t) => t.source === 'units-dissolve')).toBe(true);
    expect(territory[0]?.geomRef.pkg).toBe('admin');
  });

  it('hand-piece-clip hides overlapping hand pieces by regimeId', () => {
    const clip = buildHandPieceClip(
      [
        {
          id: 'territory:units-dissolve:regime:northern-song:960-1127',
          type: 'territory-piece',
          source: 'units-dissolve',
          method: 'algorithmic',
          regimeId: 'regime:northern-song',
          vf: 960,
          vt: 1127,
          confidence: 'low',
          aiGenerated: true,
          geomRef: { pkg: 'admin', fid: 1 },
          sources: [],
        },
      ],
      [{ id: 'territory:hand:ns-1', regimeId: 'regime:northern-song', vf: 960, vt: 1127 }],
    );
    expect(clip['territory:hand:ns-1']?.action).toBe('hide');
    expect(clip['territory:hand:ns-1']?.clipBy?.[0]).toContain('units-dissolve');
  });

  it('r2 window: after child ends, parent face must not keep its brick (湖州/长兴式)', () => {
    const bricks: CrosswalkBrick[] = [
      {
        placeId: 'place:cn-a',
        gbCode: '330522',
        name: '长兴县',
        shapeId: 'BRICK-A',
        shapeName: 'Changxing',
      },
      {
        placeId: 'place:cn-b',
        gbCode: '330523',
        name: '安吉县',
        shapeId: 'BRICK-B',
        shapeName: 'Anji',
      },
    ];
    const geom = new Map([
      ['BRICK-A', square('BRICK-A', 0, 0, 1, 1)],
      ['BRICK-B', square('BRICK-B', 2, 0, 3, 1)],
    ]);
    const linked = buildLinkedBricks(bricks, geom as never);
    const huzhou: UnitVersion = {
      id: 'unit:hvd_32341',
      name: '湖州',
      type: 'unit',
      clusterId: 'hz',
      level: 'r2',
      generic: '州',
      regimeId: 'regime:unassigned',
      parents: [],
      confidence: 'high',
      sources: [],
      aiGenerated: true,
      validFrom: 907,
      validTo: 1356,
    };
    const changxing: UnitVersion = {
      id: 'unit:hvd_40140',
      name: '长兴县',
      type: 'unit',
      clusterId: 'cx',
      level: 'county',
      generic: '县',
      regimeId: 'regime:unassigned',
      parents: [
        {
          id: 'unit:hvd_32341',
          from: 907,
          to: 1295,
          confidence: 'high',
          source: { id: 'tgaz', license: 'CC-BY-NC-4.0' },
        },
      ],
      confidence: 'high',
      sources: [],
      aiGenerated: true,
      validFrom: 907,
      validTo: 1295,
      seat: { lng: 0.5, lat: 0.5, confidence: 'high' },
    };
    const anji: UnitVersion = {
      id: 'unit:hvd_40150',
      name: '安吉县',
      type: 'unit',
      clusterId: 'aj',
      level: 'county',
      generic: '县',
      regimeId: 'regime:unassigned',
      parents: [
        {
          id: 'unit:hvd_32341',
          from: 907,
          to: 1356,
          confidence: 'high',
          source: { id: 'tgaz', license: 'CC-BY-NC-4.0' },
        },
      ],
      confidence: 'high',
      sources: [],
      aiGenerated: true,
      validFrom: 907,
      validTo: 1356,
      seat: { lng: 2.5, lat: 0.5, confidence: 'high' },
    };
    const byId = new Map([
      [huzhou.id, huzhou],
      [changxing.id, changxing],
      [anji.id, anji],
    ]);
    expect(parentAtLevel(changxing, byId, 1200, 'r2')).toBe('unit:hvd_32341');
    expect(parentAtLevel(changxing, byId, 1300, 'r2')).toBeNull();

    const assignments = [
      {
        shapeId: 'BRICK-A',
        placeId: 'place:cn-a',
        unitId: 'unit:hvd_40140',
        vf: 907,
        vt: 1295,
        regimeId: 'regime:unassigned',
        parentR2Id: 'unit:hvd_32341',
        parentR1Id: null,
        relation: 'seat' as const,
        sources: [{ id: 'tgaz', license: 'CC-BY-NC-4.0' }],
      },
      {
        shapeId: 'BRICK-B',
        placeId: 'place:cn-b',
        unitId: 'unit:hvd_40150',
        vf: 907,
        vt: 1356,
        regimeId: 'regime:unassigned',
        parentR2Id: 'unit:hvd_32341',
        parentR1Id: null,
        relation: 'seat' as const,
        sources: [{ id: 'tgaz', license: 'CC-BY-NC-4.0' }],
      },
    ];
    const bps = compressParentBreakpoints(assignments, byId, 'r2', [907, 1369]);
    expect(bps).toContain(1295);

    const { features } = dissolveAllYears(assignments, linked, byId, [907, 1369]);
    const r2 = features.filter(
      (f) => f.properties?.level === 'r2' && f.properties.unitId === 'unit:hvd_32341',
    );
    expect(r2.length).toBeGreaterThanOrEqual(2);
    const after = r2.filter((f) => (f.properties?.vf ?? 0) >= 1295);
    expect(after.length).toBeGreaterThan(0);
    for (const f of after) {
      const flat = JSON.stringify(f.geometry.coordinates);
      expect(flat.includes('[0,0]') || flat.includes('[0, 0]')).toBe(false);
      expect(f.properties?.vf).toBeGreaterThanOrEqual(1295);
    }
  });

  it('r2 cuts at parent-link reassignment year even when no assignment vf/vt falls there (苏州/平江式)', () => {
    // Counties assigned 907–1295; both reassign from Suzhou→Pingjiang at 1113.
    // 1113 is NOT any county assignment edge. An unrelated county starts at 1115
    // (would have been the only national breakpoint under the old logic).
    const bricks: CrosswalkBrick[] = [
      {
        placeId: 'place:cn-cs',
        gbCode: '320581',
        name: '常熟',
        shapeId: 'BRICK-CS',
        shapeName: 'Changshu',
      },
      {
        placeId: 'place:cn-ks',
        gbCode: '320583',
        name: '昆山',
        shapeId: 'BRICK-KS',
        shapeName: 'Kunshan',
      },
      {
        placeId: 'place:cn-x',
        gbCode: '999999',
        name: '无关县',
        shapeId: 'BRICK-X',
        shapeName: 'Other',
      },
    ];
    const geom = new Map([
      ['BRICK-CS', square('BRICK-CS', 0, 0, 1, 1)],
      ['BRICK-KS', square('BRICK-KS', 2, 0, 3, 1)],
      ['BRICK-X', square('BRICK-X', 10, 10, 11, 11)],
    ]);
    const linked = buildLinkedBricks(bricks, geom as never);
    const suzhou: UnitVersion = {
      id: 'unit:hvd_32071',
      name: '苏州',
      type: 'unit',
      clusterId: 'sz',
      level: 'r2',
      generic: '州',
      regimeId: 'regime:unassigned',
      parents: [],
      confidence: 'high',
      sources: [],
      aiGenerated: true,
      validFrom: 907,
      validTo: 1113,
    };
    const pingjiang: UnitVersion = {
      id: 'unit:hvd_32073',
      name: '平江府',
      type: 'unit',
      clusterId: 'pj',
      level: 'r2',
      generic: '府',
      regimeId: 'regime:unassigned',
      parents: [],
      confidence: 'high',
      sources: [],
      aiGenerated: true,
      validFrom: 1113,
      validTo: 1276,
    };
    const changshu: UnitVersion = {
      id: 'unit:hvd_40380',
      name: '常熟',
      type: 'unit',
      clusterId: 'cs',
      level: 'county',
      generic: '县',
      regimeId: 'regime:unassigned',
      parents: [
        {
          id: 'unit:hvd_32071',
          from: 907,
          to: 1113,
          confidence: 'high',
          source: { id: 'tgaz', license: 'CC-BY-NC-4.0' },
        },
        {
          id: 'unit:hvd_32073',
          from: 1113,
          to: 1295,
          confidence: 'high',
          source: { id: 'tgaz', license: 'CC-BY-NC-4.0' },
        },
      ],
      confidence: 'high',
      sources: [],
      aiGenerated: true,
      validFrom: 907,
      validTo: 1295,
      seat: { lng: 0.5, lat: 0.5, confidence: 'high' },
    };
    const kunshan: UnitVersion = {
      id: 'unit:hvd_40396',
      name: '昆山',
      type: 'unit',
      clusterId: 'ks',
      level: 'county',
      generic: '县',
      regimeId: 'regime:unassigned',
      parents: [
        {
          id: 'unit:hvd_32071',
          from: 907,
          to: 1113,
          confidence: 'high',
          source: { id: 'tgaz', license: 'CC-BY-NC-4.0' },
        },
        {
          id: 'unit:hvd_32073',
          from: 1113,
          to: 1295,
          confidence: 'high',
          source: { id: 'tgaz', license: 'CC-BY-NC-4.0' },
        },
      ],
      confidence: 'high',
      sources: [],
      aiGenerated: true,
      validFrom: 907,
      validTo: 1295,
      seat: { lng: 2.5, lat: 0.5, confidence: 'high' },
    };
    const other: UnitVersion = {
      id: 'unit:other',
      name: '无关县',
      type: 'unit',
      clusterId: 'ox',
      level: 'county',
      generic: '县',
      regimeId: 'regime:unassigned',
      parents: [],
      confidence: 'high',
      sources: [],
      aiGenerated: true,
      validFrom: 1115,
      validTo: 1200,
      seat: { lng: 10.5, lat: 10.5, confidence: 'high' },
    };
    const byId = new Map([
      [suzhou.id, suzhou],
      [pingjiang.id, pingjiang],
      [changshu.id, changshu],
      [kunshan.id, kunshan],
      [other.id, other],
    ]);

    // Assignment edges alone miss 1113
    const assignments = [
      {
        shapeId: 'BRICK-CS',
        placeId: 'place:cn-cs',
        unitId: changshu.id,
        vf: 907,
        vt: 1295,
        regimeId: 'regime:unassigned',
        parentR2Id: suzhou.id,
        parentR1Id: null,
        relation: 'seat' as const,
        sources: [{ id: 'tgaz', license: 'CC-BY-NC-4.0' }],
      },
      {
        shapeId: 'BRICK-KS',
        placeId: 'place:cn-ks',
        unitId: kunshan.id,
        vf: 907,
        vt: 1295,
        regimeId: 'regime:unassigned',
        parentR2Id: suzhou.id,
        parentR1Id: null,
        relation: 'seat' as const,
        sources: [{ id: 'tgaz', license: 'CC-BY-NC-4.0' }],
      },
      {
        shapeId: 'BRICK-X',
        placeId: 'place:cn-x',
        unitId: other.id,
        vf: 1115,
        vt: 1200,
        regimeId: 'regime:unassigned',
        parentR2Id: null,
        parentR1Id: null,
        relation: 'seat' as const,
        sources: [{ id: 'tgaz', license: 'CC-BY-NC-4.0' }],
      },
    ];
    expect(yearBreakpoints(assignments, [907, 1369])).toEqual([907, 1115, 1200, 1295, 1369]);
    expect(yearBreakpoints(assignments, [907, 1369])).not.toContain(1113);
    expect(parentDissolveBreakpoints(assignments, byId, [907, 1369])).toContain(1113);

    expect(parentAtLevel(changshu, byId, 1112, 'r2')).toBe(suzhou.id);
    expect(parentAtLevel(changshu, byId, 1113, 'r2')).toBe(pingjiang.id);

    const { features } = dissolveAllYears(assignments, linked, byId, [907, 1369]);
    const sz = features.filter(
      (f) => f.properties?.level === 'r2' && f.properties.unitId === suzhou.id,
    );
    const pj = features.filter(
      (f) => f.properties?.level === 'r2' && f.properties.unitId === pingjiang.id,
    );
    expect(sz.some((f) => f.properties?.vt === 1113)).toBe(true);
    expect(pj.some((f) => f.properties?.vf === 1113)).toBe(true);
    // 1113–1114 must not still be under Suzhou with Changshu/Kunshan bricks
    for (const f of sz) {
      const vf = f.properties?.vf ?? 0;
      const vt = f.properties?.vt ?? 0;
      if (vf <= 1113 && 1113 < vt) {
        throw new Error(`Suzhou face still covers 1113: ${vf}-${vt}`);
      }
      if (vf >= 1113) {
        const flat = JSON.stringify(f.geometry.coordinates);
        expect(flat.includes('[0,0]') || flat.includes('[0, 0]')).toBe(false);
        expect(flat.includes('[2,0]') || flat.includes('[2, 0]')).toBe(false);
      }
    }
  });

  it('parentAtLevel ignores parent unit not yet in force; no premature r2 face', () => {
    // Child parent-link points at r2 id from 907, but that r2 unit only starts 1214
    // (忠州-style). Must not emit a face before parent.validFrom.
    const bricks: CrosswalkBrick[] = [
      {
        placeId: 'place:cn-z',
        gbCode: '500101',
        name: '子县',
        shapeId: 'BRICK-Z',
        shapeName: 'Z',
      },
    ];
    const geom = new Map([['BRICK-Z', square('BRICK-Z', 0, 0, 1, 1)]]);
    const linked = buildLinkedBricks(bricks, geom as never);
    const zhongzhou: UnitVersion = {
      id: 'unit:hvd_95060',
      name: '忠州',
      type: 'unit',
      clusterId: 'zz',
      level: 'r2',
      generic: '州',
      regimeId: 'regime:unassigned',
      parents: [],
      confidence: 'high',
      sources: [],
      aiGenerated: true,
      validFrom: 1214,
      validTo: 1265,
    };
    const child: UnitVersion = {
      id: 'unit:child-z',
      name: '子县',
      type: 'unit',
      clusterId: 'cz',
      level: 'county',
      generic: '县',
      regimeId: 'regime:unassigned',
      parents: [
        {
          id: 'unit:hvd_95060',
          from: 907,
          to: 1265,
          confidence: 'high',
          source: { id: 'tgaz', license: 'CC-BY-NC-4.0' },
        },
      ],
      confidence: 'high',
      sources: [],
      aiGenerated: true,
      validFrom: 907,
      validTo: 1265,
      seat: { lng: 0.5, lat: 0.5, confidence: 'high' },
    };

    const byId = new Map([
      [zhongzhou.id, zhongzhou],
      [child.id, child],
    ]);
    expect(parentAtLevel(child, byId, 1000, 'r2')).toBeNull();
    expect(parentAtLevel(child, byId, 1214, 'r2')).toBe(zhongzhou.id);

    const assignments = [
      {
        shapeId: 'BRICK-Z',
        placeId: 'place:cn-z',
        unitId: child.id,
        vf: 907,
        vt: 1265,
        regimeId: 'regime:unassigned',
        parentR2Id: zhongzhou.id,
        parentR1Id: null,
        relation: 'seat' as const,
        sources: [{ id: 'tgaz', license: 'CC-BY-NC-4.0' }],
      },
    ];
    expect(parentDissolveBreakpoints(assignments, byId, [907, 1369])).toContain(1214);

    const { features } = dissolveAllYears(assignments, linked, byId, [907, 1369]);
    const r2 = features.filter(
      (f) => f.properties?.level === 'r2' && f.properties.unitId === zhongzhou.id,
    );
    expect(r2.length).toBeGreaterThan(0);
    for (const f of r2) {
      expect(f.properties?.vf).toBeGreaterThanOrEqual(1214);
      expect(f.properties?.vt).toBeLessThanOrEqual(1265);
    }
  });

});
