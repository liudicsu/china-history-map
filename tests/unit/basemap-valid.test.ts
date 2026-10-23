/** SPEC-V §6 unit tests for scripts/lib/basemap-valid.ts (jsts 2.7.1 helpers). */
import { area } from '@turf/turf';
import { describe, expect, it } from 'vitest';
import { countInteriorHoles, makeValid, validityError } from '../../scripts/lib/basemap-valid';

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
