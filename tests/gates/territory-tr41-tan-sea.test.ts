import { describe, expect, it } from 'vitest';
import { resolve } from 'node:path';
import {
  NORTH_1111_SEAM_TAN_SEA_FILE,
  TAN_SEA_MIN_BASEMAP_SEA_KM2,
  TAN_SEA_ZOOM,
  applySeamTanSea,
  checkNorth1111SeamGaps,
  loadSeamLand,
  loadSeamTanSea,
  type SeamLand,
  type SeamTanSea,
  type ValidPiece,
} from '../../scripts/validate/territory';

/**
 * TR-41 胶州湾裁定（option ①）：116°E 以东接缝门禁的海面 = 底图海 ∪ 谭图 CCTS z12 所示海面。
 * 谭图只能把陆地改成海；只在已抓瓦片范围内生效；谭图海面须与底图海相连；无白名单。
 */
const repo = resolve(__dirname, '../..');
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
/** 两块北宋谭图方块，中间一条约 0.9 km 宽、5.5 km 长的缝（117.99–118.00°E，36.90–36.95°N）。 */
const pair = [
  piece('piece:test-west', rect(117.5, 36.9, 117.99, 36.95)),
  piece('piece:test-east', rect(118.0, 36.9, 118.49, 36.95)),
];
const multi = (...rings: Ring[]): SeamLand => ({
  type: 'MultiPolygon',
  coordinates: rings.map((r) => [r]),
});
const tileOf = (lon: number, lat: number, z = TAN_SEA_ZOOM): [number, number] => {
  const n = 2 ** z;
  const r = (lat * Math.PI) / 180;
  return [
    Math.floor(((lon + 180) / 360) * n),
    Math.floor(((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * n),
  ];
};
/** 覆盖 117.98–118.01°E、36.89–37.0°N 的 z12 瓦片（缝及其北侧海面）。 */
const tilesAround = (): [number, number][] => {
  const [x0, y0] = tileOf(117.98, 37.0);
  const [x1, y1] = tileOf(118.01, 36.89);
  const out: [number, number][] = [];
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out.push([x, y]);
  return out;
};
const sea = (
  rings: Ring[],
  opts: { kind?: unknown; tiles?: unknown; zoom?: unknown } = {},
): SeamTanSea => ({
  zoom: 'zoom' in opts ? opts.zoom : TAN_SEA_ZOOM,
  tiles: 'tiles' in opts ? opts.tiles : tilesAround(),
  features: rings.map((r) => ({
    kind: 'kind' in opts ? opts.kind : 'sea',
    geometry: { type: 'Polygon', coordinates: [r] },
  })),
});
const errors = (issues: { level: string; message: string }[]) =>
  issues.filter((i) => i.level === 'error').map((i) => i.message);
const seamErrors = (msgs: string[]) => msgs.filter((m) => m.includes('北方 1111 谭图接缝过大'));
const seaErrors = (msgs: string[]) => msgs.filter((m) => m.includes('谭图海面层'));

/** 底图：缝所在一带全算陆地，36.97°N 以北为底图海（模拟粗海岸把谭图海湾算成陆地）。 */
const coarseLand = multi(rect(117, 36, 119, 36.97));
/** 谭图海湾：盖住缝，并向北伸进底图海（与底图海相连）。 */
const bay = rect(117.985, 36.88, 118.005, 36.99);

describe('@m1 territory gate: seam sea mask = basemap sea ∪ 谭图 CCTS z12 sea (TR-41 胶州湾裁定)', () => {
  it('@m1 baseline: coarse basemap counts the bay as land → seam error', () => {
    const msgs = errors(checkNorth1111SeamGaps(pair, coarseLand, null));
    expect(seamErrors(msgs)).toHaveLength(1);
  });

  it('@m1 positive: 谭图 sea connected to basemap sea, inside fetched tiles → seam is sea, no error', () => {
    const msgs = errors(checkNorth1111SeamGaps(pair, coarseLand, sea([bay])));
    expect(msgs).toEqual([]);
  });

  it('@m1 negative: forged inland white block (not connected to basemap sea) → error and no effect', () => {
    const inland = rect(117.985, 36.88, 118.005, 36.96); // 全在底图陆地内
    const msgs = errors(checkNorth1111SeamGaps(pair, coarseLand, sea([inland])));
    expect(seaErrors(msgs).join('\n')).toMatch(/与底图海不相连/);
    expect(seamErrors(msgs)).toHaveLength(1);
    expect(TAN_SEA_MIN_BASEMAP_SEA_KM2).toBe(0.01);
  });

  it('@m1 negative: using 谭图 to create land (kind ≠ sea) → error; basemap sea stays sea', () => {
    // 底图把缝算海（陆地层在缝处断开）；谭图层企图标「land」→ 报错，且缝仍按海不计
    const landWithStrip = multi(rect(117, 36, 117.99, 38), rect(118.0, 36, 119, 38));
    const msgs = errors(checkNorth1111SeamGaps(pair, landWithStrip, sea([bay], { kind: 'land' })));
    expect(seaErrors(msgs).join('\n')).toMatch(/不得用谭图造陆/);
    expect(seamErrors(msgs)).toEqual([]);
    // 造陆要素不生效：在粗底图上也不会让缝消失
    const msgs2 = errors(checkNorth1111SeamGaps(pair, coarseLand, sea([bay], { kind: 'land' })));
    expect(seamErrors(msgs2)).toHaveLength(1);
  });

  it('@m1 negative: sea outside the fetched tiles → error, that part keeps the basemap coastline', () => {
    const far: [number, number][] = [tileOf(119.5, 36.5)];
    const msgs = errors(checkNorth1111SeamGaps(pair, coarseLand, sea([bay], { tiles: far })));
    expect(seaErrors(msgs).join('\n')).toMatch(/已抓瓦片.*范围之外/);
    expect(seamErrors(msgs)).toHaveLength(1);
  });

  it('@m1 negative: wrong zoom or missing tile list → whole layer rejected', () => {
    let msgs = errors(checkNorth1111SeamGaps(pair, coarseLand, sea([bay], { zoom: 11 })));
    expect(seaErrors(msgs).join('\n')).toMatch(/metadata\.zoom 须为 12/);
    expect(seamErrors(msgs)).toHaveLength(1);
    msgs = errors(checkNorth1111SeamGaps(pair, coarseLand, sea([bay], { tiles: undefined })));
    expect(seaErrors(msgs).join('\n')).toMatch(/metadata\.tiles 缺失/);
    expect(seamErrors(msgs)).toHaveLength(1);
  });

  it('@m1 west of 116°E unchanged: 谭图 sea is never applied there', () => {
    const w = [
      piece('piece:test-w1', rect(110.5, 36.9, 110.99, 36.95)),
      piece('piece:test-w2', rect(111.0, 36.9, 111.49, 36.95)),
    ];
    const [x0, y0] = tileOf(110.98, 37.0);
    const [x1, y1] = tileOf(111.01, 36.89);
    const tiles: [number, number][] = [];
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) tiles.push([x, y]);
    const land = multi(rect(110, 36, 112, 36.97));
    const s = sea([rect(110.985, 36.88, 111.005, 36.99)], { tiles });
    expect(seamErrors(errors(checkNorth1111SeamGaps(w, land, s)))).toHaveLength(1);
  });

  it('@m1 applySeamTanSea only ever removes land: accepted sea ⊆ fetched tiles', () => {
    const { sea: s, issues } = applySeamTanSea(
      coarseLand,
      sea([bay, rect(117.0, 36.0, 117.1, 36.1)]),
    );
    expect(errors(issues).join('\n')).toMatch(/与底图海不相连|已抓瓦片/);
    expect(s).not.toBeNull();
  });

  it('@m1 real data: committed 谭图 sea layer is valid (zoom 12, tile list, method recorded)', () => {
    const t = loadSeamTanSea(repo);
    expect(t, NORTH_1111_SEAM_TAN_SEA_FILE).not.toBeNull();
    expect(t!.zoom).toBe(12);
    expect(Array.isArray(t!.tiles) && (t!.tiles as unknown[]).length).toBeGreaterThan(100);
    expect(t!.features.every((f) => f.kind === 'sea')).toBe(true);
    const land = loadSeamLand(repo);
    expect(land, 'data-build/basemap/land.geojson（先运行 npm run data:build）').not.toBeNull();
    expect(errors(applySeamTanSea(land, t).issues)).toEqual([]);
  });
});
