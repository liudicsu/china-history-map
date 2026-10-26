import { describe, expect, it } from 'vitest';
import jsts from 'jsts';
import {
  CHGIS_FILE,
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
});
