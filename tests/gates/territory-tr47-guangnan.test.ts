import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { area, bbox, booleanPointInPolygon, featureCollection, intersect } from '@turf/turf';
import { loadTerritoryPieces } from '../../scripts/lib/regimes';
import { checkCctsVertexProvenance, checkPieceClaims } from '../../scripts/validate/territory';

/**
 * TR-47：北宋 1111 广南东 / 西路（fid 317–356）CCTS ad1111 z12 谭图面，共 40 州军
 * （东路 14 + 西路 26；平州见 TR-48 fid 357）。名单据 CCTS 州域注记与《宋史·地理志》卷 90。
 * 与已入库面重叠处按已入库面优先让出；与邻路缝（>0.04 km² 且 <5 km²）填入本面。
 * 邕州西缘 V3268 空纸阶梯边以东向贴墨差集切除（不西扩并羁縻）。
 * 新州 / 南恩州 / 钦州 raw≥1 且 off-ink=0（墨恰沿瓦片行，同 TR-45 辰州），sidecar grid_edge_check 记 pass。
 * 南澳岛未描。自检：spot_check 40×30/30；gridedge off-ink=0。
 */
const repo = resolve(__dirname, '../..');
const DIR = 'data-src/regimes/territory';
const SONG_TAN = `${DIR}/pieces-tan-northern-song.geojson`;
const UP_TAN = `${DIR}/upstream/tan-atlas`;
const GN = /^piece:northern-song-tan-gn-[a-z-]+-1111$/;
const gnId = (slug: string) => `piece:northern-song-tan-gn-${slug}-1111`;

/** [fid, slug, 州名, 谭图注记, km²（turf）, CHGIS v6 1111 治所] */
export const GUANGNAN: [number, string, string, string, number, [number, number]][] = [
  [317, 'guang', '广州', '廣州', 26496.8, [113.2561, 23.1346]],
  [318, 'shao', '韶州', '韶州', 11222.6, [113.6034, 24.8102]],
  [319, 'xun', '循州', '循州', 12807.1, [115.1862, 24.06]],
  [320, 'chao', '潮州', '潮州', 14997.0, [116.6367, 23.6677]],
  [321, 'lian', '连州', '連州', 8138.9, [112.3781, 24.7797]],
  [322, 'mei', '梅州', '梅州', 5003.2, [116.1105, 24.3158]],
  [323, 'nanxiong', '南雄州', '南雄州', 4608.0, [114.3021, 25.1188]],
  [324, 'ying', '英州', '英州', 6494.2, [113.4021, 24.1729]],
  [325, 'feng', '封州', '封州', 2772.1, [111.5094, 23.4]],
  [326, 'duan', '端州', '端州', 8427.8, [112.4532, 23.0569]],
  [327, 'xin', '新州', '新州', 3231.1, [112.2251, 22.7029]],
  [328, 'kang', '康州', '康州', 10858.5, [111.771, 23.1468]],
  [329, 'nanen', '南恩州', '南恩州', 8923.4, [111.9589, 21.8454]],
  [330, 'hui', '惠州', '惠州', 22958.1, [114.415, 23.0898]],
  [331, 'he', '贺州', '賀州', 7748.4, [111.6589, 24.3368]],
  [332, 'gui', '桂州', '桂州', 16227.4, [110.2863, 25.2801]],
  [333, 'rong', '容州', '容州', 6334.7, [110.551, 22.8636]],
  [334, 'yong', '邕州', '邕州', 18467.4, [108.3121, 22.8061]],
  [335, 'rongz', '融州', '融州', 11411.2, [109.2485, 25.0654]], // TR-48 让出平州后
  [336, 'xiang', '象州', '象州', 6453.9, [109.6825, 23.9581]],
  [337, 'zhao', '昭州', '昭州', 9417.0, [110.6465, 24.6357]],
  [338, 'wu', '梧州', '梧州', 4585.0, [111.3086, 23.4869]],
  [339, 'teng', '藤州', '藤州', 5885.7, [110.9043, 23.3731]],
  [340, 'xunz', '浔州', '潯州', 8723.9, [110.0717, 23.3946]],
  [341, 'liu', '柳州', '柳州', 6581.4, [109.4044, 24.31]],
  [342, 'guiz', '贵州', '貴州', 3648.8, [109.6084, 23.0991]],
  [343, 'yi', '宜州', '宜州', 20530.0, [108.6559, 24.4907]],
  [344, 'bin', '宾州', '賓州', 5715.5, [108.8284, 23.2438]],
  [345, 'heng', '横州', '橫州', 4146.3, [109.267, 22.693]],
  [346, 'hua', '化州', '化州', 5448.3, [110.6253, 21.654]],
  [347, 'gao', '高州', '高州', 8456.4, [111.0035, 22.0165]],
  [348, 'lei', '雷州', '雷州', 7613.3, [110.0879, 20.902]],
  [349, 'qin', '钦州', '欽州', 11598.7, [109.2874, 22.4346]],
  [350, 'yulin', '郁林州', '鬱林州', 3713.8, [110.1459, 22.6321]],
  [351, 'lianz', '廉州', '廉州', 3751.2, [109.186, 21.682]],
  [352, 'qiong', '琼州', '瓊州', 14816.8, [110.3579, 20.0082]],
  [353, 'guan', '观州', '觀州', 8745.1, [107.5847, 24.8346]],
  [354, 'changhua', '昌化军', '昌化軍', 5549.4, [109.3416, 19.7487]],
  [355, 'wanan', '万安军', '萬安軍', 8465.0, [110.4075, 18.8006]],
  [356, 'zhuya', '朱崖军', '朱崖軍', 5373.6, [109.167, 18.3755]],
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
  const root = mkdtempSync(join(tmpdir(), 'chm-tr47-gn-'));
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
const fidOf = (f: Feature) => (f.properties.geomRef as { fid: number }).fid;
const sidecarOf = (slug: string) => `${UP_TAN}/ad1111-gn-${slug}-gcp.json`;
const provenance = (root: string) =>
  errors(checkCctsVertexProvenance(loadTerritoryPieces(root).items, root)).join('\n');

describe('@m1 territory data: 北宋 1111 广南东/西路 CCTS ad1111 z12 (TR-47)', () => {
  const song = read(repo, SONG_TAN);
  const gn = song.features.filter((f) => GN.test(f.properties.id));

  it('@m1 Guangnan faces fid/names/areas/seats as traced', () => {
    // TR-48 另增平州 fid 357；本闸只断言 TR-47 的 40 面
    const gn40 = gn.filter((f) => f.properties.id !== 'piece:northern-song-tan-gn-ping-1111');
    expect(gn40.length).toBe(GUANGNAN.length);
    for (const [fid, slug, name, label, a, seat] of GUANGNAN) {
      const f = byId(song, gnId(slug))!;
      expect(fidOf(f), slug).toBe(fid);
      const loc = String((f.properties.sources as Json[])[0]!.locator);
      expect(loc, slug).toContain('ccts-wmts=ad1111;z=12;');
      expect(loc, slug).toContain(`gcpFile=${sidecarOf(slug)};`);
      expect(loc, slug).toContain(`region=${label}`);
      // TR55 only: preserve TR47's historical 0.005 area threshold on the exact pre-TR55 Gui claim.
      // Current full geometry/source/transfer chain is independently tested in territory-tr55.test.ts.
      const historical =
        fid === 332
          ? byId(
              read(repo, `${UP_TAN}/claims/pieces-tan-northern-song-claims.geojson`),
              `${gnId(slug)}-pre-tr55`,
            )!
          : f;
      expect(Math.abs(km2(historical) - a) / a, slug).toBeLessThan(0.005);
      expect(booleanPointInPolygon(seat, f.geometry as never), `${name}治所`).toBe(true);
      const sc = readJson(repo, sidecarOf(slug));
      expect(sc.region, slug).toBe(label);
      expect(sc.vertex_method, slug).toBe('program-generated');
      expect(sc.spot_check, slug).toMatchObject({ sampled: 30, passed: 30, result: 'pass' });
      // hard gate = off-ink；raw≥1 且 off=0 可接受（新/南恩/钦，同 TR-45 辰州）
      expect(sc.grid_edge_check, slug).toMatchObject({ result: 'pass', off_ink_km: 0 });
      expect((sc.grid_edge_check as Json).raw_km as number, slug).toBeLessThan(5);
      expect(String(sc.note), slug).toMatch(/广南/);
    }
  });

  it('@m1 邕州西缘不并羁縻；南澳不在潮州面内', () => {
    const inFace = (slug: string, p: [number, number]) =>
      booleanPointInPolygon(p, byId(song, gnId(slug))!.geometry as never);
    // 邕州治所在；西侧羁縻区采样点（V3268 以西）不在邕州
    expect(inFace('yong', [108.3121, 22.8061])).toBe(true);
    expect(inFace('yong', [107.0, 23.0])).toBe(false);
    // 南澳岛未描
    expect(inFace('chao', [117.07, 23.44])).toBe(false);
  });

  it('@m1 Guangnan faces do not overlap each other or other 1111 Song tan faces', () => {
    const others = song.features.filter(
      (f) => !GN.test(f.properties.id) && f.properties.vf === 1111,
    );
    for (let i = 0; i < gn.length; i++) {
      const a = gn[i]!;
      for (const b of [...gn.slice(i + 1), ...others])
        expect(overlapKm2(a, b), `${a.properties.id} × ${b.properties.id}`).toBeLessThan(0.01);
    }
  });

  it('@m1 claims clean; provenance ok', () => {
    expect(checkPieceClaims(loadTerritoryPieces(repo).items, repo)).toEqual([]);
    expect(provenance(repo)).toBe('');
  });

  it('@m1 negative: sidecar missing spot_check / failed spot → ERROR', () => {
    withCopy(
      (root) => {
        const rel = sidecarOf(GUANGNAN[0]![1]);
        const sc = readJson(root, rel);
        delete sc.spot_check;
        writeFileSync(join(root, rel), JSON.stringify(sc));
      },
      (root) => expect(provenance(root)).toMatch(/spot_check/),
    );
    withCopy(
      (root) => {
        const rel = sidecarOf(GUANGNAN[0]![1]);
        const sc = readJson(root, rel);
        sc.spot_check = { ...(sc.spot_check as object), passed: 29, result: 'fail' };
        writeFileSync(join(root, rel), JSON.stringify(sc));
      },
      (root) => expect(provenance(root)).toMatch(/spot/),
    );
  });
});
