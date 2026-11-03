import { describe, expect, it } from 'vitest';
import jsts from 'jsts';
import { area as turfArea } from '@turf/turf';
import {
  CHGIS_FILE,
  CLIP_BUFFER_GROWTH_MAX_KM2,
  CLIP_ROUNDING_DRIFT_MAX_KM2,
  EXACT_AREA_EARTH_RADIUS_M,
  exactSphericalAreaKm2,
  TAN_FILE,
  clipChgisByTan,
  type PieceCollection,
  type PieceFeature,
} from '../../scripts/build/territory-clip-chgis-by-tan';
import {
  clipCrossRegime,
  type CrossRegimeClip,
} from '../../scripts/build/territory-clip-cross-regime';
import {
  checkCrossRegimeClipConsistency,
  dropPreclipClaims,
  reclipChgis,
} from '../../scripts/build/territory-reclip-chgis';

const rect = (x0: number, y0: number, w: number, h: number) => ({
  type: 'Polygon' as const,
  coordinates: [
    [
      [x0, y0],
      [x0 + w, y0],
      [x0 + w, y0 + h],
      [x0, y0 + h],
      [x0, y0],
    ],
  ],
});
const fc = (features: PieceFeature[]): PieceCollection => ({ type: 'FeatureCollection', features });
const piece = (id: string, regimeId: string, geometry: ReturnType<typeof rect>): PieceFeature => ({
  type: 'Feature',
  properties: { id, regimeId, vf: 1111, vt: 1111 },
  geometry,
});
const TARGET = 'piece:northern-song-chgis-1111';
const CLAIMS = 'data-src/regimes/territory/upstream/c.geojson';
const CLAIM_ID = 'northern-song-chgis-1111-geometry-preclip';
const clips: CrossRegimeClip[] = [
  {
    targetFile: CHGIS_FILE,
    targetId: TARGET,
    tanFile: 'liao.geojson',
    tanIds: ['piece:liao-a'],
    claimsFile: CLAIMS,
    sameRegimeTanFile: TAN_FILE,
    tr: 'TR-37',
  },
];
const fixture = (): Map<string, PieceCollection> =>
  new Map([
    [
      CHGIS_FILE,
      fc([
        {
          type: 'Feature',
          properties: {
            id: TARGET,
            regimeId: 'regime:northern-song',
            vf: 1111,
            vt: 1111,
            geomRef: { pkg: 'core', fid: 19 },
            sources: [{ id: 'chgis-v6' }],
          },
          geometry: rect(0, 0, 4, 1),
        },
      ]),
    ],
    ['liao.geojson', fc([piece('piece:liao-a', 'regime:khitan-liao', rect(3, 0, 1, 1))])],
    [TAN_FILE, fc([])],
  ]);
const reader = new jsts.io.GeoJSONReader();
const target = (files: Map<string, PieceCollection>) =>
  files.get(CHGIS_FILE)!.features.find((f) => f.properties.id === TARGET)!;
const areaOf = (files: Map<string, PieceCollection>) =>
  reader.read(target(files).geometry).getArea();
const claimOf = (files: Map<string, PieceCollection>) =>
  (target(files).properties.claims as { id: string; note: string }[]).find(
    (c) => c.id === CLAIM_ID,
  )!;
/** 加一块同政权谭图北宋面（新谭图面到来）。 */
const withSongTan = (files: Map<string, PieceCollection>) => {
  const out = new Map(files);
  out.set(TAN_FILE, fc([piece('piece:song-tan-b', 'regime:northern-song', rect(0, 0, 1, 1))]));
  return out;
};

describe('@m1 territory-reclip-chgis (TR-37)', () => {
  it('@m1 clips by Liao, writes the preclip claim, and is consistent', () => {
    const { files } = reclipChgis(fixture(), clips);
    expect(areaOf(files)).toBeCloseTo(3, 4);
    expect(claimOf(files).note).toMatch(/重叠部分约 [\d.]+ km²（TR-37）$/);
    expect(files.get(CLAIMS)!.features.map((f) => f.properties.id)).toEqual([`${TARGET}-preclip`]);
    expect(checkCrossRegimeClipConsistency(files, clips)).toEqual([]);
  });

  it('@m1 is idempotent (byte-identical on rerun)', () => {
    const once = reclipChgis(fixture(), clips).files;
    const twice = reclipChgis(once, clips).files;
    for (const rel of [CHGIS_FILE, CLAIMS])
      expect(JSON.stringify(twice.get(rel))).toBe(JSON.stringify(once.get(rel)));
  });

  it('@m1 dropPreclipClaims restores the preclip geometry and removes claim + preclip face', () => {
    const once = reclipChgis(fixture(), clips).files;
    const { files, pre, removed } = dropPreclipClaims(once, clips);
    expect(removed).toEqual([TARGET]);
    expect(areaOf(files)).toBeCloseTo(4, 4);
    expect(target(files).properties.claims).toBeUndefined();
    expect(files.get(CLAIMS)!.features).toEqual([]);
    expect(reader.read(pre.get(TARGET)).getArea()).toBeCloseTo(4, 4);
  });

  it('@m1 wrong order: only clip-chgis-by-tan after a new Song Tan piece → gate fails', () => {
    const state = withSongTan(reclipChgis(fixture(), clips).files);
    state.set(CHGIS_FILE, clipChgisByTan(state.get(CHGIS_FILE)!, state.get(TAN_FILE)!).collection);
    const errors = checkCrossRegimeClipConsistency(state, clips);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.join('\n')).toMatch(/过期|不符/);
  });

  it('@m1 clip-cross-regime alone re-clips from the stored preclip face but skips clippedByTanYear', () => {
    const state = withSongTan(reclipChgis(fixture(), clips).files);
    const { files } = clipCrossRegime(state, clips);
    expect(checkCrossRegimeClipConsistency(files, clips)).toEqual([]);
    expect(target(files).properties.clippedByTanYear).toBeUndefined();
    expect(target(reclipChgis(state, clips).files).properties.clippedByTanYear).toBe(1111);
  });

  it('@m1 fixed-order rerun after a new Song Tan piece fixes everything', () => {
    const state = withSongTan(reclipChgis(fixture(), clips).files);
    const { files } = reclipChgis(state, clips);
    expect(areaOf(files)).toBeCloseTo(2, 4);
    const pre = files.get(CLAIMS)!.features.find((f) => f.properties.id === `${TARGET}-preclip`)!;
    expect(pre.properties.clippedBy).toEqual(['piece:liao-a', 'piece:song-tan-b']);
    expect(claimOf(files).note).toContain('同政权谭图面 1 块');
    expect(checkCrossRegimeClipConsistency(files, clips)).toEqual([]);
  });

  it('@m1 note without 「重叠部分约 X km²」 is rejected', () => {
    const { files } = reclipChgis(fixture(), clips);
    claimOf(files).note = '谭图优先裁切前';
    expect(checkCrossRegimeClipConsistency(files, clips).join('\n')).toMatch(/note 缺/);
  });

  it('@m1 overlap with Tan but no preclip claim is rejected', () => {
    expect(checkCrossRegimeClipConsistency(fixture(), clips).join('\n')).toMatch(/没有裁前 claim/);
  });

  it('@m1 TR-43: gate compares unrounded exact areas from the shared clip helper', () => {
    const { files, report } = reclipChgis(fixture(), clips);
    expect(checkCrossRegimeClipConsistency(files, clips)).toEqual([]);
    const e = report.find((x) => x.targetId === TARGET)!.exact!;
    expect(Math.abs(e.beforeKm2 - e.afterRawKm2 - e.removedKm2)).toBeLessThan(1e-4);
    expect(Math.abs(e.afterRoundedKm2 - e.afterRawKm2)).toBeLessThan(CLIP_ROUNDING_DRIFT_MAX_KM2);
    expect(e.removedKm2 - e.removedRawKm2).toBeGreaterThanOrEqual(0);
    expect(e.removedKm2 - e.removedRawKm2).toBeLessThan(CLIP_BUFFER_GROWTH_MAX_KM2);
  });

  it('@m1 TR-43: exactSphericalAreaKm2 is additive under a diagonal cut (turf is not)', () => {
    // 大四边形（底边斜）沿斜线 (112.5,22.5)-(115,45) 切成两块；切点在原斜底边中点，
    // 两块的底边是原边被切分后的两段——turf 的逐边近似在此不可加，精确积分可加。
    const whole = {
      type: 'Polygon' as const,
      coordinates: [
        [
          [100, 20],
          [125, 25],
          [125, 45],
          [100, 45],
          [100, 20],
        ],
      ],
    };
    const a = {
      type: 'Polygon' as const,
      coordinates: [
        [
          [100, 20],
          [112.5, 22.5],
          [115, 45],
          [100, 45],
          [100, 20],
        ],
      ],
    };
    const b = {
      type: 'Polygon' as const,
      coordinates: [
        [
          [112.5, 22.5],
          [125, 25],
          [125, 45],
          [115, 45],
          [112.5, 22.5],
        ],
      ],
    };
    const exactRes =
      exactSphericalAreaKm2(whole) - exactSphericalAreaKm2(a) - exactSphericalAreaKm2(b);
    expect(Math.abs(exactRes)).toBeLessThan(1e-4);
    const t = (g: typeof whole) =>
      turfArea({ type: 'Feature', properties: null, geometry: g }) / 1e6;
    // 仅记录 turf 的不可加性，不断言。
    console.log(
      `TR-43 turf 切分残差 ${(t(whole) - t(a) - t(b)).toFixed(3)} km²；精确 ${exactRes.toExponential(2)} km²`,
    );
  });

  it('@m1 TR-43: exactSphericalAreaKm2 matches R²·Δλ·(sinφ2−sinφ1) on a graticule rectangle', () => {
    // 半径 R = EXACT_AREA_EARTH_RADIUS_M = 6371008.8 m（与 turf earthRadius 一致）。
    const R = EXACT_AREA_EARTH_RADIUS_M;
    expect(R).toBe(6371008.8);
    const rad = Math.PI / 180;
    const analytic = (R * R * (10 * rad) * (Math.sin(40 * rad) - Math.sin(30 * rad))) / 1e6;
    expect(Math.abs(exactSphericalAreaKm2(rect(110, 30, 10, 10)) - analytic)).toBeLessThan(1e-6);
  });

  it('@m1 TR-43 negative: an inflated eps trips the buffer-growth guard', () => {
    const { files } = reclipChgis(fixture(), clips);
    expect(checkCrossRegimeClipConsistency(files, clips, { epsDeg: 0.05 }).join('\n')).toMatch(
      /外扩.*保护上限/,
    );
  });

  it('@m1 TR-43 negative: 3-digit rounding trips the rounding-drift guard', () => {
    const input = fixture();
    input.set(
      'liao.geojson',
      fc([piece('piece:liao-a', 'regime:khitan-liao', rect(2.6004, 0, 1.3996, 1))]),
    );
    const { files } = reclipChgis(input, clips);
    expect(checkCrossRegimeClipConsistency(files, clips)).toEqual([]);
    expect(checkCrossRegimeClipConsistency(files, clips, { roundDigits: 3 }).join('\n')).toMatch(
      /舍入漂移.*保护上限/,
    );
  });
});
