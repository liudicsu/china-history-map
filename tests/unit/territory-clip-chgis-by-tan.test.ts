import { describe, expect, it } from 'vitest';
import jsts from 'jsts';
import {
  CLIP_NEIGHBOR_CHGIS_YEARS,
  clipChgisByTan,
  clippedByTanYearFromMatches,
  expectedClippedByTanYear,
  tanAppliesToChgisYear,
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

describe('tanAppliesToChgisYear', () => {
  it('matches overlapping year ranges', () => {
    expect(tanAppliesToChgisYear(1111, 1111, 1111, 1111, [])).toBe(true);
    expect(tanAppliesToChgisYear(1100, 1120, 1111, 1111, [])).toBe(true);
  });

  it('matches listed neighbor single-years when ranges miss', () => {
    expect(tanAppliesToChgisYear(1111, 1111, 1100, 1100, [1100])).toBe(true);
    expect(tanAppliesToChgisYear(1111, 1111, 1100, 1100, [])).toBe(false);
    expect(tanAppliesToChgisYear(1111, 1111, 1090, 1100, [1100])).toBe(false);
  });

  it('default neighbor list covers non-1111 song CHGIS years', () => {
    expect(CLIP_NEIGHBOR_CHGIS_YEARS).toEqual([1000, 1040, 1080, 1100, 1126]);
  });
});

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
    const { collection: out, report } = clipChgisByTan(chgis, tan, { neighborChgisYears: [] });
    const clipped = out.features[0]!;
    expect(report).toHaveLength(1);
    expect(report[0]!.id).toBe('piece:chgis-1111');
    expect(report[0]!.fid).toBe(19);
    expect(report[0]!.removedDeg2).toBeCloseTo(0.5, 9);
    expect(report[0]!.removedKm2).toBeGreaterThan(0);
    expect(clipped.properties.clippedByTanYear).toBe(1111);
    expect(overlapArea(clipped.geometry, tan.features[0]!.geometry)).toBeLessThanOrEqual(
      PIECE_OVERLAP_TOLERANCE_DEG2,
    );
    const reader = new jsts.io.GeoJSONReader();
    expect(reader.read(clipped.geometry).getArea()).toBeCloseTo(4 - 0.5, 4);
  });

  it('with neighborYears empty: keeps other years and regimes alone', () => {
    const { collection: out } = clipChgisByTan(chgis, tan, { neighborChgisYears: [] });
    expect(out.features[0]!.properties.clippedByTanYear).toBe(1111);
    expect(out.features[1]).toBe(chgis.features[1]);
    expect(out.features[1]!.properties.clippedByTanYear).toBeUndefined();
  });

  it('with default neighbor years: also clips listed neighbor CHGIS years', () => {
    const { collection: out, report } = clipChgisByTan(chgis, tan);
    expect(report.map((r) => r.id).sort()).toEqual(['piece:chgis-1100', 'piece:chgis-1111']);
    const clipped1100 = out.features[1]!;
    expect(clipped1100.properties.clippedByTanYear).toBe(1111);
    expect(out.features[0]!.properties.clippedByTanYear).toBe(1111);
    expect(overlapArea(clipped1100.geometry, tan.features[0]!.geometry)).toBeLessThanOrEqual(
      PIECE_OVERLAP_TOLERANCE_DEG2,
    );
    // other regime Tan still ignored
    expect(overlapArea(clipped1100.geometry, tan.features[1]!.geometry)).toBeGreaterThan(0.5);
  });

  it('does not modify the Tan input and is idempotent (including neighbors)', () => {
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

describe('expectedClippedByTanYear / clippedByTanYearFromMatches', () => {
  const tanMeta = [{ regimeId: 'regime:song', vf: 1111, vt: 1111 }];

  it('returns 1111 for same-year and listed neighbor years', () => {
    expect(expectedClippedByTanYear('regime:song', 1111, 1111, tanMeta)).toBe(1111);
    expect(expectedClippedByTanYear('regime:song', 1100, 1100, tanMeta)).toBe(1111);
    expect(expectedClippedByTanYear('regime:song', 1000, 1000, tanMeta)).toBe(1111);
  });

  it('returns null when no Tan match (other regime or non-neighbor year)', () => {
    expect(expectedClippedByTanYear('regime:liao', 1111, 1111, tanMeta)).toBeNull();
    expect(expectedClippedByTanYear('regime:song', 1050, 1050, tanMeta, [])).toBeNull();
  });

  it('clippedByTanYearFromMatches requires a single Tan year', () => {
    expect(clippedByTanYearFromMatches([{ vf: 1111, vt: 1111 }])).toBe(1111);
    expect(() => clippedByTanYearFromMatches([])).toThrow(/无匹配/);
    expect(() => clippedByTanYearFromMatches([{ vf: 1100, vt: 1120 }])).toThrow(/非单年/);
  });
});
