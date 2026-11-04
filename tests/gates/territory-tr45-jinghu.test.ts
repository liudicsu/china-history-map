import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { area, bbox, booleanPointInPolygon, featureCollection, intersect } from '@turf/turf';
import { loadTerritoryPieces } from '../../scripts/lib/regimes';
import { checkCctsVertexProvenance, checkPieceClaims } from '../../scripts/validate/territory';

/**
 * TR-45：北宋 1111 荆湖北路（fid 286–299）/ 荆湖南路（fid 300–308）CCTS ad1111 z12 谭图面。
 * 州名据 CCTS 州域注记（1111 年名：安州 1119 方升德安府，桂阳监 1133 方升军）；22 州军有 CHGIS 1111 治所，
 * 全州 CHGIS 无 1111 面，据谭图正州注记与州界墨描出（无治所核对）。路界据谭图路界墨：
 * 岳州 / 鼎州 / 辰州 / 沅州 / 靖州归荆湖北路，潭州 / 邵州 / 武冈军归荆湖南路。羁縻 / 溪洞不描。
 * 与已入库面重叠处按已入库面优先让出（辰州让施州等，见 sidecar clip.ceded_to_existing_km2）；与川峡旧面之间的缝
 * （>0.04 km²）填入本面并记 sidecar clip.gap_filled_km2。面积为入库几何（turf 球面，容差 0.5%）。
 * 自检：每面沿 z12 瓦片网格线走的轴向边 < 1 km（防缺瓦 / 窗口边截断的阶梯边），与 spot_check 30/30 同为硬门槛。
 */
const repo = resolve(__dirname, '../..');
const DIR = 'data-src/regimes/territory';
const SONG_TAN = `${DIR}/pieces-tan-northern-song.geojson`;
const UP_TAN = `${DIR}/upstream/tan-atlas`;
const JH = /^piece:northern-song-tan-jh-[a-z-]+-1111$/;
const jhId = (slug: string) => `piece:northern-song-tan-jh-${slug}-1111`;

/** [fid, slug, 州名, 谭图注记, km²（turf）, CHGIS v6 1111 治所] */
export const JINGHU: [number, string, string, string, number, [number, number] | null][] = [
  [286, 'jiangling', '江陵府', '江陵府', 12111.3, [112.36829460090571, 30.08044295682116]],
  [287, 'ezhou', '鄂州', '鄂州', 11913.6, [114.20293196227057, 29.897097672387538]],
  [288, 'anzhou', '安州', '安州', 8564.3, [113.83444358683435, 31.329889673722253]],
  [289, 'fuzhou-jinghu', '复州', '復州', 8360.2, [113.34324154290242, 30.29858887894618]],
  [290, 'xiazhou', '峡州', '峽州', 11815.7, [111.15872511587287, 30.708953747544484]],
  [291, 'yuezhou', '岳州', '岳州', 13181.8, [113.29233803187309, 29.153951871016243]],
  [292, 'guizhou-jinghu', '归州', '歸州', 8144.8, [110.54652047364517, 31.067093022454927]],
  [293, 'chenzhou-jinghu', '辰州', '辰州', 32418.5, [110.09623844711896, 28.510560467372432]],
  [294, 'yuanzhou-jinghu', '沅州', '沅州', 10051.3, [109.7431656905166, 27.42838438439847]],
  [295, 'jingzhou-jinghu', '靖州', '靖州', 9766, [109.4743423401844, 26.65288353727143]],
  [296, 'lizhou', '澧州', '澧州', 18748.5, [110.97078280244081, 29.553574724930257]],
  [297, 'dingzhou', '鼎州', '鼎州', 12115.5, [111.76485670592072, 28.938155147872518]],
  [298, 'hanyang', '汉阳军', '漢陽軍', 3581.5, [113.88041991321255, 30.52533218963201]],
  [299, 'jingmen', '荆门军', '荊門軍', 8023.1, [112.111314446053, 30.9489432047295]],
  [300, 'tanzhou', '潭州', '潭州', 39632.1, [112.77738898332112, 27.973332568785644]],
  [301, 'hengzhou', '衡州', '衡州', 16268.5, [112.9715833084998, 26.65315186637489]],
  [302, 'daozhou', '道州', '道州', 13111.7, [111.74192570191678, 25.420429940022135]],
  [303, 'yongzhou', '永州', '永州', 9828.8, [111.68116671018103, 26.436176411980096]],
  [304, 'chenzhou', '郴州', '郴州', 12734.2, [113.33712354648725, 25.765983989839874]],
  [305, 'shaozhou', '邵州', '邵州', 13814.8, [111.2804680385081, 27.61269650443504]],
  [306, 'guiyang', '桂阳监', '桂陽監', 6225.3, [112.45921842627223, 25.601973489116588]],
  [307, 'wugang', '武冈军', '武岡軍', 14367.2, [110.5107050532966, 26.63964348630895]],
  [308, 'quanzhou', '全州', '全州', 7585.1, null],
];

interface Feature {
  type?: string;
  properties: Record<string, unknown> & { id: string; claims?: Record<string, unknown>[] };
  geometry: unknown;
}
interface Fc {
  features: Feature[];
}
type Json = Record<string, unknown>;
const read = (root: string, rel: string) => JSON.parse(readFileSync(join(root, rel), 'utf8')) as Fc;
const readJson = (root: string, rel: string) =>
  JSON.parse(readFileSync(join(root, rel), 'utf8')) as Json;
const withCopy = (mutate: (root: string) => void, fn: (root: string) => void) => {
  const root = mkdtempSync(join(tmpdir(), 'chm-tr45-jh-'));
  try {
    cpSync(join(repo, DIR), join(root, DIR), { recursive: true });
    mutate(root);
    fn(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
};
const errors = (issues: { level: string; message: string }[]) =>
  issues.filter((i) => i.level === 'error').map((i) => i.message);
const byId = (fc: Fc, id: string) => fc.features.find((f) => f.properties.id === id);
const km2 = (g: unknown) => area(g as never) / 1e6;
const overlapKm2 = (a: Feature, b: Feature) => {
  const [ax0, ay0, ax1, ay1] = bbox(a as never);
  const [bx0, by0, bx1, by1] = bbox(b as never);
  if (!(ax0 <= bx1 && bx0 <= ax1 && ay0 <= by1 && by0 <= ay1)) return 0;
  const g = intersect(featureCollection([a as never, b as never]));
  return g ? km2(g) : 0;
};
/** 沿 z12 瓦片网格线（经线 x=k·360/4096−180、墨卡托行线）的轴向边总长（km）。 */
const gridEdgeKm = (g: unknown) => {
  const n = 4096;
  const tx = (x: number) => ((x + 180) / 360) * n;
  const ty = (y: number) => {
    const r = (y * Math.PI) / 180;
    return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n;
  };
  const geom = g as { type: string; coordinates: number[][][] | number[][][][] };
  const polys = (geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates) as number[][][][];
  let km = 0;
  for (const poly of polys)
    for (const ring of poly)
      for (let i = 1; i < ring.length; i++) {
        const [ax, ay] = ring[i - 1]! as [number, number];
        const [bx, by] = ring[i]! as [number, number];
        const onX = ax === bx && Math.abs(tx(ax) - Math.round(tx(ax))) < 2e-4;
        const onY = ay === by && Math.abs(ty(ay) - Math.round(ty(ay))) < 2e-3;
        if (!onX && !onY) continue;
        const k = Math.cos((((ay + by) / 2) * Math.PI) / 180);
        km += ((Math.hypot((ax - bx) * k, ay - by) * Math.PI) / 180) * 6371.0088;
      }
  return km;
};
const fidOf = (f: Feature) => (f.properties.geomRef as { fid: number }).fid;
const sidecarOf = (slug: string) => `${UP_TAN}/ad1111-jh-${slug}-gcp.json`;
const provenance = (root: string) =>
  errors(checkCctsVertexProvenance(loadTerritoryPieces(root).items, root)).join('\n');

describe('@m1 territory data: 北宋 1111 荆湖南 / 北路 CCTS ad1111 z12 (TR-45)', () => {
  const song = read(repo, SONG_TAN);
  const jh = song.features.filter((f) => JH.test(f.properties.id));

  it('@m1 Jinghu faces fid/names/areas/seats as traced', () => {
    expect(jh.length).toBe(JINGHU.length);
    for (const [fid, slug, name, label, a, seat] of JINGHU) {
      const f = byId(song, jhId(slug))!;
      expect(fidOf(f), slug).toBe(fid);
      const loc = String((f.properties.sources as Json[])[0]!.locator);
      expect(loc, slug).toContain('ccts-wmts=ad1111;z=12;');
      expect(loc, slug).toContain(`gcpFile=${sidecarOf(slug)};`);
      expect(loc, slug).toContain(`region=${label}`);
      expect(Math.abs(km2(f) - a) / a, slug).toBeLessThan(0.005);
      if (seat) expect(booleanPointInPolygon(seat, f.geometry as never), `${name}治所`).toBe(true);
      const sc = readJson(repo, sidecarOf(slug));
      expect(sc.region, slug).toBe(label);
      expect((sc.validation as Json).expected_checks_ok, slug).toBe(true);
      expect(sc.vertex_method, slug).toBe('program-generated');
      expect(sc.spot_check, slug).toMatchObject({ sampled: 30, passed: 30, result: 'pass' });
      expect(gridEdgeKm(f.geometry), `${slug} 瓦片网格边`).toBeLessThan(1);
      expect(sc.grid_edge_check, slug).toMatchObject({ result: 'pass' });
    }
  });

  it('@m1 路属据谭图路界墨：岳 / 鼎 / 辰 / 沅 / 靖州归荆湖北路，潭 / 邵州 / 武冈军 / 全州归荆湖南路；辰州让出施州记入 sidecar', () => {
    const route = (slug: string) =>
      String((readJson(repo, sidecarOf(slug)).note as string).match(/（(荆湖[南北]路)）/)?.[1]);
    for (const s of [
      'yuezhou',
      'dingzhou',
      'chenzhou-jinghu',
      'yuanzhou-jinghu',
      'jingzhou-jinghu',
      'ezhou',
    ])
      expect(route(s), s).toBe('荆湖北路');
    for (const s of ['tanzhou', 'shaozhou', 'wugang', 'quanzhou'])
      expect(route(s), s).toBe('荆湖南路');
    const clip = readJson(repo, sidecarOf('chenzhou-jinghu')).clip as Json;
    const ceded = clip.ceded_to_existing_km2 as Record<string, number>;
    expect(ceded['piece:northern-song-tan-sc9-shizhou-1111']).toBeGreaterThan(4);
    const gap = (readJson(repo, sidecarOf('guizhou-jinghu')).clip as Json).gap_filled_km2 as Json;
    expect(gap.count).toBe(16);
    expect((gap.over_1km2 as unknown[]).length).toBe(4);
  });

  it('@m1 Jinghu faces do not overlap each other or other 1111 Song tan faces', () => {
    const others = song.features.filter(
      (f) => !JH.test(f.properties.id) && f.properties.vf === 1111,
    );
    for (let i = 0; i < jh.length; i++) {
      const a = jh[i]!;
      for (const b of [...jh.slice(i + 1), ...others])
        expect(overlapKm2(a, b), `${a.properties.id} × ${b.properties.id}`).toBeLessThan(0.01);
    }
  });

  it('@m1 claims clean; provenance ok', () => {
    expect(checkPieceClaims(loadTerritoryPieces(repo).items, repo)).toEqual([]);
    expect(provenance(repo)).toBe('');
  });

  it('@m1 negative: sidecar missing spot_check / failed spot → ERROR', () => {
    const slug = JINGHU[0]![1];
    withCopy(
      (root) => {
        const rel = sidecarOf(slug);
        const sc = readJson(root, rel);
        delete sc.spot_check;
        writeFileSync(join(root, rel), JSON.stringify(sc));
      },
      (root) => expect(provenance(root)).toMatch(/spot_check|vertex_method|抽查/),
    );
    withCopy(
      (root) => {
        const rel = sidecarOf(JINGHU[1]![1]);
        const sc = readJson(root, rel);
        sc.spot_check = { ...(sc.spot_check as Json), passed: 29 };
        writeFileSync(join(root, rel), JSON.stringify(sc));
      },
      (root) => expect(provenance(root)).not.toBe(''),
    );
  });
});
