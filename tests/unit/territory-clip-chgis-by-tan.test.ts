import { describe, expect, it } from 'vitest';
import jsts from 'jsts';
import {
  clipChgisByTan,
  type PieceCollection,
  type PieceFeature,
} from '../../scripts/build/territory-clip-chgis-by-tan';
import { PIECE_OVERLAP_TOLERANCE_DEG2 } from '../../scripts/validate/territory';

const square = (x0: number, y0: number, size: number) => ({
  type: 'Polygon' as const,
  coordinates: [
    [
      [x0, y0],
      [x0 + size, y0],
      [x0 + size, y0 + size],
      [x0, y0 + size],
      [x0, y0],
    ],
  ],
});

const feature = (
  id: string,
  regimeId: string,
  vf: number,
  vt: number,
  fid: number,
  geometry: PieceFeature['geometry'],
): PieceFeature => ({
  type: 'Feature',
  properties: { id, regimeId, vf, vt, geomRef: { pkg: 'core', fid }, confidence: 'low' },
  geometry,
});

const collection = (...features: PieceFeature[]): PieceCollection => ({
  type: 'FeatureCollection',
  features,
});

const overlapArea = (a: unknown, b: unknown): number => {
  const reader = new jsts.io.GeoJSONReader();
  return reader.read(a).intersection(reader.read(b)).getArea();
};

describe('clipChgisByTan', () => {
  const chgis = collection(
    feature('piece:chgis-1111', 'regime:song', 1111, 1111, 19, square(100, 30, 2)),
    feature('piece:chgis-1100', 'regime:song', 1100, 1100, 18, square(100, 30, 2)),
  );
  const tan = collection(
    feature('piece:tan-1111', 'regime:song', 1111, 1111, 25, square(101.5, 30.5, 1)),
    feature('piece:other-1111', 'regime:liao', 1111, 1111, 99, square(100, 30, 1)),
  );

  it('removes the same-regime same-year Tan overlap and reports it', () => {
    const { collection: out, report } = clipChgisByTan(chgis, tan);
    const clipped = out.features[0]!;
    // Tan square [101.5,102.5]×[30.5,31.5] overlaps CHGIS [100,102]×[30,32] by 0.5×1 deg²
    expect(report).toHaveLength(1);
    expect(report[0]!.id).toBe('piece:chgis-1111');
    expect(report[0]!.fid).toBe(19);
    expect(report[0]!.removedDeg2).toBeCloseTo(0.5, 9);
    expect(report[0]!.removedKm2).toBeGreaterThan(0);
    expect(overlapArea(clipped.geometry, tan.features[0]!.geometry)).toBeLessThanOrEqual(
      PIECE_OVERLAP_TOLERANCE_DEG2,
    );
    const reader = new jsts.io.GeoJSONReader();
    expect(reader.read(clipped.geometry).getArea()).toBeCloseTo(4 - 0.5, 4);
  });

  it('keeps properties (fid) and order, and leaves other years and regimes alone', () => {
    const { collection: out } = clipChgisByTan(chgis, tan);
    expect(out.features.map((f) => f.properties)).toEqual(chgis.features.map((f) => f.properties));
    expect(out.features[1]).toBe(chgis.features[1]);
  });

  it('does not modify the Tan input and is idempotent', () => {
    const tanBefore = JSON.stringify(tan);
    const once = clipChgisByTan(chgis, tan);
    expect(JSON.stringify(tan)).toBe(tanBefore);
    const twice = clipChgisByTan(once.collection, tan);
    expect(twice.report).toEqual([]);
    expect(JSON.stringify(twice.collection)).toBe(JSON.stringify(once.collection));
  });

  it('throws when a CHGIS piece would become empty', () => {
    const covered = collection(
      feature('piece:chgis-1111', 'regime:song', 1111, 1111, 19, square(100, 30, 1)),
    );
    const cover = collection(
      feature('piece:tan-1111', 'regime:song', 1111, 1111, 25, square(99, 29, 3)),
    );
    expect(() => clipChgisByTan(covered, cover)).toThrow(/为空/);
  });
});
