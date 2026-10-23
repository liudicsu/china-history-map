/** SPEC-V §6 unit tests for scripts/lib/basemap-valid.ts (jsts 2.7.1 helpers). */
import { area } from '@turf/turf';
import { describe, expect, it } from 'vitest';
import {
  countInteriorHoles,
  dropNearDuplicateVertices,
  makeValid,
  validityError,
} from '../../scripts/lib/basemap-valid';

/** 经典"倒置的洞"外环：外环在一个顶点自触，环内藏着一格水。 */
function selfTouchingRing(): [number, number][] {
  return [
    [0, 0],
    [4, 0],
    [4, 4],
    [0, 4],
    [0, 0],
    [1, 1],
    [1, 2],
    [2, 2],
    [2, 1],
    [1, 1],
    [0, 0],
  ];
}

/** 细长三角：[1,1]→[0.9999999,1] 顶点对只差 1e-7°、沿入边回退，构成微型自交。 */
function microSelfIntersectingRing(): [number, number][] {
  return [
    [0, 1],
    [1, 1],
    [0.9999999, 1],
    [0, 0],
    [0, 1],
  ];
}

/** 真实构建第 #205 块（CN-ZJ，面积约 1.4439 km²），jsts buffer(0) 会把它收缩到 ~0。 */
function realPiece205Ring(): [number, number][] {
  return [
    [121.8125829, 29.3290856],
    [121.8125828, 29.3290856],
    [121.7906979, 29.3294553],
    [121.7880945, 29.3333651],
    [121.7880945, 29.3333652],
    [121.788178, 29.328559],
    [121.799653, 29.318793],
    [121.804942, 29.323717],
    [121.8125829, 29.3290856],
  ];
}

describe('basemap-valid', () => {
  it('makeValid turns a self-touching ring into a valid polygon with the hidden hole, same area', () => {
    const geometry = { type: 'Polygon' as const, coordinates: [selfTouchingRing()] };
    const before = area(geometry);
    const result = makeValid(geometry, '测试面');
    expect(result).not.toBe(geometry);
    expect(validityError(result)).toBeNull();
    expect(countInteriorHoles(result)).toBe(1);
    expect(area(result)).toBeCloseTo(before, 4);
  });

  it('makeValid returns an already valid polygon unchanged', () => {
    const geometry = {
      type: 'Polygon' as const,
      coordinates: [
        [
          [70, 10],
          [71, 10],
          [71, 11],
          [70, 11],
          [70, 10],
        ],
      ],
    };
    expect(makeValid(geometry, '测试面')).toBe(geometry);
  });

  it('validityError reports the JSTS message and coordinate of a bow-tie', () => {
    const problem = validityError({
      type: 'Polygon' as const,
      coordinates: [
        [
          [0, 0],
          [2, 2],
          [2, 0],
          [0, 2],
          [0, 0],
        ],
      ],
    });
    expect(problem).not.toBeNull();
    expect(problem!.message).toContain('Self-intersection');
    expect(problem!.coordinate).toEqual([1, 1]);
  });

  it('validityError returns null, countInteriorHoles counts interior rings', () => {
    type Ring = [number, number][];
    const outer: Ring = [
      [0, 0],
      [4, 0],
      [4, 4],
      [0, 4],
      [0, 0],
    ];
    const second: Ring = [
      [10, 10],
      [14, 10],
      [14, 14],
      [10, 14],
      [10, 10],
    ];
    const hole: Ring = [
      [1, 1],
      [2, 1],
      [2, 2],
      [1, 2],
      [1, 1],
    ];
    const polygon = {
      type: 'Polygon' as const,
      coordinates: [outer, hole],
    };
    expect(validityError(polygon)).toBeNull();
    expect(countInteriorHoles(polygon)).toBe(1);
    const multiPolygon = {
      type: 'MultiPolygon' as const,
      coordinates: [polygon.coordinates, [second]],
    };
    expect(countInteriorHoles(multiPolygon)).toBe(1);
    expect(validityError(multiPolygon)).toBeNull();
    expect(makeValid(multiPolygon, '测试面')).toBe(multiPolygon);
  });
});

describe('dropNearDuplicateVertices', () => {
  it('drops a 1e-7° near-duplicate pair that micro self-intersects, area within 1000 m²', () => {
    const geometry = { type: 'Polygon' as const, coordinates: [microSelfIntersectingRing()] };
    expect(validityError(geometry)).not.toBeNull();
    const result = dropNearDuplicateVertices(geometry);
    expect(validityError(result)).toBeNull();
    expect(Math.abs(area(result) - area(geometry))).toBeLessThanOrEqual(1000);
  });

  it('fixes the real build piece #205 (CN-ZJ) and stays valid through makeValid', () => {
    const geometry = { type: 'Polygon' as const, coordinates: [realPiece205Ring()] };
    expect(validityError(geometry)).not.toBeNull();
    const result = dropNearDuplicateVertices(geometry);
    expect(validityError(result)).toBeNull();
    expect(countInteriorHoles(result)).toBe(0);
    expect(Math.abs(area(result) - area(geometry))).toBeLessThanOrEqual(1000);
    expect(() => makeValid(result, 'gaps-restored #205 CN-ZJ')).not.toThrow();
  });

  it('keeps vertices 1e-5° apart (output equals the input geometry)', () => {
    const geometry = {
      type: 'Polygon' as const,
      coordinates: [
        [
          [0, 0],
          [2, 0],
          [2, 2],
          [0, 0],
        ],
      ],
    };
    expect(validityError(geometry)).toBeNull();
    expect(dropNearDuplicateVertices(geometry)).toBe(geometry);
  });

  it('re-closes the ring exactly against the first vertex', () => {
    const openPolygon = {
      type: 'Polygon' as const,
      coordinates: [
        [
          [0, 0],
          [2, 0],
          [1, 2],
        ],
      ],
    };
    const opened = dropNearDuplicateVertices(openPolygon);
    expect(opened.coordinates[0]).toEqual([
      [0, 0],
      [2, 0],
      [1, 2],
      [0, 0],
    ]);
    const nearClosedPolygon = {
      type: 'Polygon' as const,
      coordinates: [
        [
          [0, 0],
          [2, 0],
          [2, 2],
          [0, 0.0000001],
        ],
      ],
    };
    const closed = dropNearDuplicateVertices(nearClosedPolygon);
    expect(closed.coordinates[0]).toEqual([
      [0, 0],
      [2, 0],
      [2, 2],
      [0, 0],
    ]);
  });

  it('cleans a hole ring with a 1e-7° near-duplicate pair while the exterior stays unchanged', () => {
    const exterior: [number, number][] = [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
      [0, 0],
    ];
    const hole: [number, number][] = [
      [2, 2],
      [4, 2],
      [4.0000001, 2],
      [4, 4],
      [2, 4],
      [2, 2],
    ];
    const geometry = { type: 'Polygon' as const, coordinates: [exterior, hole] };
    const result = dropNearDuplicateVertices(geometry);
    expect(result.coordinates[0]).toEqual(exterior);
    expect(result.coordinates[1]).toEqual([
      [2, 2],
      [4, 2],
      [4, 4],
      [2, 4],
      [2, 2],
    ]);
    expect(countInteriorHoles(result)).toBe(1);
    expect(validityError(result)).toBeNull();
  });

  it('preserves the z coordinate when closing a ring with 3D positions', () => {
    const open = {
      type: 'Polygon' as const,
      coordinates: [
        [
          [0, 0, 5],
          [2, 0, 6],
          [1, 2, 7],
        ],
      ],
    };
    expect(dropNearDuplicateVertices(open).coordinates[0]).toEqual([
      [0, 0, 5],
      [2, 0, 6],
      [1, 2, 7],
      [0, 0, 5],
    ]);
    const nearClosed = {
      type: 'Polygon' as const,
      coordinates: [
        [
          [0, 0, 5],
          [2, 0, 6],
          [2, 2, 7],
          [0, 0.0000001, 99],
        ],
      ],
    };
    expect(dropNearDuplicateVertices(nearClosed).coordinates[0]).toEqual([
      [0, 0, 5],
      [2, 0, 6],
      [2, 2, 7],
      [0, 0, 5],
    ]);
  });

  it('returns a ring unchanged when it would collapse below 4 positions', () => {
    const tinyRing: [number, number][] = [
      [0, 0],
      [0.0000005, 0],
      [0, 0.0000005],
      [0, 0],
    ];
    const geometry = { type: 'Polygon' as const, coordinates: [tinyRing] };
    expect(dropNearDuplicateVertices(geometry).coordinates[0]).toBe(tinyRing);
  });

  it('does not mutate the input', () => {
    const geometry = {
      type: 'MultiPolygon' as const,
      coordinates: [
        [
          [
            [10, 10],
            [12, 10],
            [12, 12],
            [10, 10],
          ],
        ],
        [microSelfIntersectingRing()],
      ],
    };
    const snapshot = structuredClone(geometry);
    dropNearDuplicateVertices(geometry);
    expect(geometry).toEqual(snapshot);
  });

  it('handles a MultiPolygon: fixes the invalid part, keeps the clean part', () => {
    const geometry = {
      type: 'MultiPolygon' as const,
      coordinates: [
        [
          [
            [10, 10],
            [12, 10],
            [12, 12],
            [10, 10],
          ],
        ],
        [microSelfIntersectingRing()],
      ],
    };
    expect(validityError(geometry)).not.toBeNull();
    const result = dropNearDuplicateVertices(geometry);
    expect(result.type).toBe('MultiPolygon');
    expect(validityError(result)).toBeNull();
    expect(result.coordinates[0]).toEqual(geometry.coordinates[0]);
    expect(result.coordinates[1][0]).toEqual([
      [0, 1],
      [1, 1],
      [0, 0],
      [0, 1],
    ]);
  });
});
