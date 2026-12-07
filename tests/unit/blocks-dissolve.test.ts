import { describe, expect, it } from 'vitest';
import type { Feature, Polygon } from 'geojson';
import type { UnitVersion } from '../../schema/types';
import {
  assignBricksBySeat,
  buildHandPieceClip,
  buildLinkedBricks,
  clearConflictingAssignments,
  dissolveAllYears,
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
    const { features, territory } = dissolveAllYears(assignments, linked, [960, 1127]);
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
});
