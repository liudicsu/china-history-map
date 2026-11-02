import { describe, expect, it } from 'vitest';
import {
  NORTH_1111_SEAM_BBOX,
  NORTH_1111_SEAM_CLOSING_KM,
  NORTH_1111_SEAM_GAP_TOLERANCE_KM2,
  NORTH_1111_SEAM_HAIRLINE_M,
  NORTH_1111_SEAM_LAND_ONLY_FROM_LON,
  checkNorth1111SeamGaps,
  north1111SeamGaps,
  type SeamLand,
  type ValidPiece,
} from '../../scripts/validate/territory';

/** TR-41（裁定 TR-40 待裁 (c)）：北方 1111 接缝门禁东扩到海岸，116°E 以东只计陆地上的缝。 */
type Ring = [number, number][];
const rect = (a: number, b: number, c: number, d: number): Ring => [
  [a, b],
  [c, b],
  [c, d],
  [a, d],
  [a, b],
];
const piece = (id: string, ring: Ring): ValidPiece =>
  ({
    id,
    regimeId: 'regime:northern-song',
    vf: 1100,
    vt: 1120,
    located: {
      file: 'data-src/regimes/territory/pieces-tan-northern-song.geojson',
      path: `$.features[?(@.properties.id=='${id}')]`,
      value: {
        props: { id, sources: [{ tracedFrom: 'tan-atlas' }] },
        geometry: { type: 'Polygon', coordinates: [ring] },
      },
    },
  }) as unknown as ValidPiece;
/** 两块北宋谭图方块，中间留一条约 0.9 km 宽、5.5 km 长的缝（经度 x0+0.49 … x0+0.50）。 */
const pair = (x0: number, y0 = 36.9) => [
  piece(`piece:test-west-${x0}`, rect(x0, y0, x0 + 0.49, y0 + 0.05)),
  piece(`piece:test-east-${x0}`, rect(x0 + 0.5, y0, x0 + 0.99, y0 + 0.05)),
];
const multi = (...rings: Ring[]): SeamLand => ({
  type: 'MultiPolygon',
  coordinates: rings.map((r) => [r]),
});
const errors = (issues: { level: string; message: string }[]) =>
  issues.filter((i) => i.level === 'error').map((i) => i.message);

describe('@m1 territory gate: north 1111 seam window to the coast, land only east of 116°E (TR-41)', () => {
  it('@m1 thresholds unchanged; window now reaches 123°E, land-only from 116°E', () => {
    expect(NORTH_1111_SEAM_BBOX).toEqual([100.0, 34.5, 123.0, 42.5]);
    expect(NORTH_1111_SEAM_LAND_ONLY_FROM_LON).toBe(116.0);
    expect(NORTH_1111_SEAM_GAP_TOLERANCE_KM2).toBe(1);
    expect(NORTH_1111_SEAM_HAIRLINE_M).toBe(200);
    expect(NORTH_1111_SEAM_CLOSING_KM).toBe(2);
  });

  it('@m1 positive: gap at 117.99°E on land → error (only land counted, still > 1 km²)', () => {
    const land = multi(rect(117, 36, 119, 38));
    const msgs = errors(checkNorth1111SeamGaps(pair(117.5), land));
    expect(msgs).toHaveLength(1);
    expect(msgs[0]).toMatch(/北方 1111 谭图接缝过大（TR-39）：117\.99\d°E, 36\.92\d°N/);
    expect(msgs[0]).toContain('只计陆地，TR-41');
  });

  it('@m1 positive: east of 116°E without a land layer → whole gap counted (stricter)', () => {
    const msgs = errors(checkNorth1111SeamGaps(pair(117.5), null));
    expect(msgs).toHaveLength(1);
    expect(msgs[0]).toContain('缺陆地层 data-build/basemap/land.geojson');
  });

  it('@m1 negative: same gap at 117.99°E but at sea (land layer excludes the strip) → no error', () => {
    const land = multi(rect(117, 36, 117.99, 38), rect(118.0, 36, 119, 38));
    expect(errors(checkNorth1111SeamGaps(pair(117.5), land))).toEqual([]);
    const gaps = north1111SeamGaps(pair(117.5), land);
    for (const g of gaps) expect(g.km2).toBeLessThan(NORTH_1111_SEAM_GAP_TOLERANCE_KM2);
  });

  it('@m1 negative: gap half on land → only the land part counted', () => {
    // 缝南北 36.90–36.95°N；陆地只到 36.91°N（约 1/5），陆地部分 < 1 km²
    const land = multi(rect(117, 36, 119, 36.91));
    const all = north1111SeamGaps(pair(117.5), null).filter((g) => g.pieceIds.length >= 2);
    const onLand = north1111SeamGaps(pair(117.5), land).filter((g) => g.pieceIds.length >= 2);
    expect(Math.max(...all.map((g) => g.km2))).toBeGreaterThan(3);
    expect(onLand.every((g) => g.km2 < all[0]!.km2 / 2)).toBe(true);
  });

  it('@m1 west of 116°E unchanged: gap at 110.99°E is an error even if the land layer calls it sea', () => {
    const land = multi(rect(110, 36, 110.99, 38), rect(111.0, 36, 112, 38));
    const msgs = errors(checkNorth1111SeamGaps(pair(110.5), land));
    expect(msgs).toHaveLength(1);
    expect(msgs[0]).toMatch(/110\.99\d°E/);
    expect(msgs[0]).not.toContain('TR-41');
  });

  it('@m1 hairline (< 200 m wide) still ignored east of 116°E', () => {
    const land = multi(rect(117, 36, 119, 38));
    const hair = [
      piece('piece:test-hw', rect(117.5, 36.9, 117.99, 36.95)),
      piece('piece:test-he', rect(117.9915, 36.9, 118.49, 36.95)),
    ];
    expect(errors(checkNorth1111SeamGaps(hair, land))).toEqual([]);
  });
});
