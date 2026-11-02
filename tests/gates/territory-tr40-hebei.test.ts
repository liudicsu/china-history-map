import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { area, bbox, booleanPointInPolygon, featureCollection, intersect } from '@turf/turf';
import { loadTerritoryPieces } from '../../scripts/lib/regimes';
import {
  checkCctsVertexProvenance,
  checkTanAssemblyPriority,
} from '../../scripts/validate/territory';
import {
  LIAO_NANJING_1111_ID,
  SONG_1111_HEBEI_CCTS_PATTERN,
} from '../../scripts/build/territory-clip-cross-regime';

/**
 * TR-40：北宋 1111 河北西路 / 东路 34 块 CCTS ad1111 z12 谭图面（fid 159–192）。
 * 州名据 CCTS 州域注记判读、以 CHGIS v6 治所核对；面积为入库几何（WGS84 椭球，km²），
 * 测试用 turf 球面面积，容差 0.5%。
 */
const repo = resolve(__dirname, '../..');
const DIR = 'data-src/regimes/territory';
const SONG_TAN = `${DIR}/pieces-tan-northern-song.geojson`;
const LIAO_TAN = `${DIR}/pieces-tan-liao.geojson`;
const UP_TAN = `${DIR}/upstream/tan-atlas`;
const LIAO_CLAIMS = `${UP_TAN}/claims/pieces-tan-liao-claims.geojson`;
const SONG_TAN_CLAIMS = `${UP_TAN}/claims/pieces-tan-northern-song-claims.geojson`;
const SIDECAR_051B = `${UP_TAN}/ikcest-m051b-song-fuzhou-fengzhou-gcp.json`;
const LIAO_XIJING_1111_ID = 'piece:khitan-liao-tan-m051b-xijing-1111';
const FUFENG = 'piece:northern-song-tan-m051b-fuzhou-fengzhou-1111';
const HEDONG = /^piece:northern-song-tan-hd-[a-z-]+-1111$/;

/** [fid, slug, 州名, 谭图注记（locator / sidecar region）, km², CHGIS v6 治所 [lon, lat]]；159–175 河北西路，176–192 河北东路。 */
const HEBEI: [number, string, string, string, number, [number, number]][] = [
  [159, 'zhendingfu', '真定府', '真定府', 11829.0, [114.5636, 38.1401]],
  [160, 'xiangzhou', '相州', '相州', 5444.8, [114.3457, 36.1013]],
  [161, 'dingzhou', '定州', '定州', 5823.0, [114.975, 38.5201]],
  [162, 'xingzhou', '邢州', '邢州', 4355.3, [114.4943, 37.0664]],
  [163, 'huaizhou', '怀州', '懷州', 3455.1, [112.9387, 35.0886]],
  [164, 'weizhou', '卫州', '衛州', 4096.3, [114.0688, 35.416]],
  [165, 'mingzhou', '洺州', '洺州', 3703.7, [114.7231, 36.701]],
  [166, 'shenzhou', '深州', '深州', 3711.0, [115.5368, 37.8812]],
  [167, 'cizhou-hebei', '磁州', '磁州', 3804.5, [114.3745, 36.3586]],
  [168, 'qizhou', '祁州', '祁州', 1086.4, [115.3168, 38.4117]],
  [169, 'zhaozhou', '赵州', '趙州', 6299.3, [114.7722, 37.7529]],
  [170, 'baozhou', '保州', '保州', 1513.0, [115.5021, 38.8557]],
  [171, 'ansujun', '安肃军', '安肅軍', 488.6, [115.6501, 39.0201]],
  [172, 'yongningjun', '永宁军', '永寧軍', 1058.6, [115.4606, 38.4575]],
  [173, 'guangxinjun', '广信军', '廣信軍', 424.6, [115.5341, 39.0491]],
  [174, 'shunanjun', '顺安军', '順安軍', 880.6, [115.9183, 38.6776]],
  [175, 'anlijun', '安利军', '安利軍', 1065.4, [114.5969, 35.6843]],
  [176, 'damingfu', '大名府', '大名府', 9655.2, [115.2056, 36.2964]],
  [177, 'kaidefu', '开德府', '開德府', 2586.3, [115.0132, 35.7663]],
  // TR-41 (c)：沧州并入無棣单元（12126.3 → 13134.8）、清州并入當城寨单元与国界以南窄带（1751.7 → 1905.1），改前几何见 -pre-tr41c claim
  [178, 'cangzhou', '沧州', '滄州', 13134.8, [117.026, 38.2046]],
  [179, 'jizhou', '冀州', '冀州', 5453.8, [115.5638, 37.566]],
  [180, 'hejianfu', '河间府', '河間府', 6361.2, [116.0855, 38.4357]],
  [181, 'bozhou', '博州', '博州', 3283.1, [115.9721, 36.4537]],
  [182, 'dizhou', '棣州', '棣州', 3431.4, [117.5027, 37.4827]],
  [183, 'mozhou', '莫州', '莫州', 1090.2, [116.104, 38.6921]],
  [184, 'xiongzhou', '雄州', '雄州', 1362.5, [116.0934, 38.9755]],
  [185, 'bazhou', '霸州', '霸州', 1376.9, [116.3953, 39.1015]],
  [186, 'dezhou', '德州', '德州', 2663.2, [116.567, 37.3353]],
  [187, 'binzhou', '滨州', '濱州', 3265.0, [117.9616, 37.4798]],
  [188, 'enzhou', '恩州', '恩州', 1866.0, [115.6241, 37.073]],
  [189, 'qingzhou-hebei', '清州', '清州', 1905.1, [116.8361, 38.5769]],
  [190, 'yongjingjun', '永静军', '永靜軍', 1875.8, [116.5275, 37.8838]],
  [191, 'xinanjun', '信安军', '信安軍', 509.7, [116.6442, 39.1459]],
  [192, 'baodingjun', '保定军', '保定軍', 87.3, [116.3569, 39.0027]],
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
const write = (root: string, rel: string, value: unknown) =>
  writeFileSync(join(root, rel), JSON.stringify(value));
const withCopy = (mutate: (root: string) => void, fn: (root: string) => void) => {
  const root = mkdtempSync(join(tmpdir(), 'chm-tr40-hb-'));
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
const byId = (fc: Fc, id: string) => fc.features.find((f) => f.properties.id === id)!;
const km2 = (g: unknown) => area(g as never) / 1e6;
const boxesMeet = (a: Feature, b: Feature) => {
  const [ax0, ay0, ax1, ay1] = bbox(a as never);
  const [bx0, by0, bx1, by1] = bbox(b as never);
  return ax0 <= bx1 && bx0 <= ax1 && ay0 <= by1 && by0 <= ay1;
};
const overlapKm2 = (a: Feature, b: Feature) => {
  if (!boxesMeet(a, b)) return 0;
  const g = intersect(featureCollection([a as never, b as never]));
  return g ? km2(g) : 0;
};
const fidOf = (f: Feature) => (f.properties.geomRef as { fid: number }).fid;
const sidecarOf = (slug: string) => `${UP_TAN}/ad1111-hb-${slug}-gcp.json`;
const provenance = (root: string) =>
  errors(checkCctsVertexProvenance(loadTerritoryPieces(root).items, root)).join('\n');

describe('@m1 territory data: 北宋 1111 河北西路 / 东路 CCTS ad1111 z12 (TR-40)', () => {
  const song = read(repo, SONG_TAN);
  const hebei = song.features.filter((f) => SONG_1111_HEBEI_CCTS_PATTERN.test(f.properties.id));

  it('@m1 34 faces fid 159–192 (西路 17 + 东路 17), names / areas / seats as traced', () => {
    expect(hebei).toHaveLength(34);
    expect(hebei.map(fidOf).sort((a, b) => a - b)).toEqual(HEBEI.map((r) => r[0]));
    expect(HEBEI.filter((r) => r[0] <= 175)).toHaveLength(17);
    expect(HEBEI.filter((r) => r[0] >= 176)).toHaveLength(17);
    for (const [fid, slug, name, label, a, seat] of HEBEI) {
      const f = byId(song, `piece:northern-song-tan-hb-${slug}-1111`);
      expect(fidOf(f), slug).toBe(fid);
      const loc = String((f.properties.sources as Json[])[0]!.locator);
      expect(loc, slug).toContain('ccts-wmts=ad1111;z=12;');
      expect(loc, slug).toContain(`gcpFile=${sidecarOf(slug)};`);
      expect(loc, slug).toContain(`region=${label}`);
      expect(Math.abs(km2(f) - a) / a, slug).toBeLessThan(0.005);
      expect(booleanPointInPolygon(seat, f.geometry as never), `${name}治所`).toBe(true);
      const sc = readJson(repo, sidecarOf(slug));
      expect(sc.region, slug).toBe(label);
      expect((sc.validation as Json).seat_inside, slug).toBe(true);
      expect(sc.vertex_method, slug).toBe('program-generated');
      expect(sc.spot_check, slug).toMatchObject({ sampled: 30, passed: 30, result: 'pass' });
    }
  });

  it('@m1 河北 faces do not overlap each other, other Song tan faces, or 辽 1111 faces', () => {
    const others = song.features.filter(
      (f) => !SONG_1111_HEBEI_CCTS_PATTERN.test(f.properties.id) && f.properties.vf === 1111,
    );
    const liao = read(repo, LIAO_TAN).features.filter((f) =>
      [LIAO_NANJING_1111_ID, LIAO_XIJING_1111_ID].includes(f.properties.id),
    );
    expect(liao).toHaveLength(2);
    for (let i = 0; i < hebei.length; i++) {
      const a = hebei[i]!;
      for (const b of [...hebei.slice(i + 1), ...others, ...liao])
        expect(overlapKm2(a, b), `${a.properties.id} × ${b.properties.id}`).toBeLessThan(0.01);
    }
  });

  it('@m1 辽 南京道 fid 85 / 西京道 fid 86 clipped by the CCTS 河北 faces, pre-clip claims kept', () => {
    const liao = read(repo, LIAO_TAN);
    const claims = read(repo, LIAO_CLAIMS);
    const nj = byId(liao, LIAO_NANJING_1111_ID);
    expect(fidOf(nj)).toBe(85);
    const c85 = nj.properties.claims!.find((c) => String(c.id).endsWith('-geometry-preclip'))!;
    expect([c85.school, c85.method]).toEqual(['source', 'derived']);
    expect(String(c85.note)).toContain('CCTS z12 > ikcest z9');
    // TR-41 (c)：清州取到 CCTS 国界墨后辽 85 多裁约 28 km²（571 → 600）
    expect(String(c85.note)).toMatch(/约 599\.\d km²（TR-40）$/);
    const pre85 = byId(claims, `${LIAO_NANJING_1111_ID}-preclip`);
    const by85 = pre85.properties.clippedBy as string[];
    expect(by85.length).toBeGreaterThan(0);
    for (const id of by85) expect(id).toMatch(SONG_1111_HEBEI_CCTS_PATTERN);
    expect(Math.abs(km2(pre85) - km2(nj) - 600)).toBeLessThan(3);

    const xj = byId(liao, LIAO_XIJING_1111_ID);
    const c86 = xj.properties.claims!.find((c) => String(c.id).endsWith('-geometry-preclip'))!;
    expect(String(c86.note)).toMatch(/约 934\.\d km²（TR-39 \/ TR-40）$/);
    const by86 = byId(claims, `${LIAO_XIJING_1111_ID}-preclip`).properties.clippedBy as string[];
    expect(by86.filter((id) => HEDONG.test(id))).toHaveLength(21);
    // 跨政权反裁按模式列出全部 34 块（与河东 21 块同例）；实际重叠的是真定府 / 定州西北段
    expect(by86.filter((id) => SONG_1111_HEBEI_CCTS_PATTERN.test(id))).toHaveLength(34);
    expect(by85).toHaveLength(34);
  });

  it('@m1 府州·丰州 fid 137 (ikcest z9) ceded 2.404 km² to 真定府 fid 159 (tier first), pre geometry kept', () => {
    const ff = byId(song, FUFENG);
    const c = ff.properties.claims!.find((x) => String(x.id).endsWith('-geometry-pre-tr40-hb'))!;
    expect(c.school).toBe('source');
    expect(String(c.note)).toContain('真定府（fid 159）2.404 km²');
    const pre = byId(read(repo, SONG_TAN_CLAIMS), `${FUFENG}-pre-tr40-hb`);
    expect(pre.properties.claimOf).toBe(FUFENG);
    // 其后府州·丰州又因火山军 / 保德军州界改贴河线（TR-40 (a)）有进出，取 -pre-tr40a 几何量河北让出
    const postHb = byId(read(repo, SONG_TAN_CLAIMS), `${FUFENG}-pre-tr40a`);
    expect(Math.abs(km2(pre) - km2(postHb) - 2.445)).toBeLessThan(0.05);
    const tr40 = (readJson(repo, SIDECAR_051B).trace as Json).tr40 as Json;
    expect((tr40.hebei as Json).ceded_km2).toEqual({ fid159: 2.404 });
  });

  it('@m1 CHGIS 北宋 pre-clip notes name the CCTS 河北 faces', () => {
    const fc = read(repo, `${DIR}/pieces-chgis-northern-song.geojson`);
    const notes = fc.features.flatMap((f) =>
      (f.properties.claims ?? [])
        .filter((x) => String(x.id).endsWith('-geometry-preclip'))
        .map((x) => String(x.note)),
    );
    expect(notes).toHaveLength(6);
    for (const n of notes) expect(n).toContain('CCTS ad1111 z12 河北路面，TR-40');
  });

  it('@m1 repo is clean under the tier-first priority and vertex-provenance gates', () => {
    const pieces = loadTerritoryPieces(repo).items;
    expect(errors(checkTanAssemblyPriority(pieces, repo))).toEqual([]);
    expect(errors(checkCctsVertexProvenance(pieces, repo))).toEqual([]);
  });

  it('@m1 negative: 河北 sidecar with failed / missing spot-check or vertex_method → error', () => {
    const cases: [string, (sc: Json) => void, RegExp][] = [
      [
        'zhendingfu',
        (sc) => ((sc.spot_check as Json).passed = 28),
        /ad1111-hb-zhendingfu-gcp\.json spot_check 未通过（28\/30）/,
      ],
      [
        'damingfu',
        (sc) => delete sc.vertex_method,
        /ad1111-hb-damingfu-gcp\.json 缺 vertex_method/,
      ],
      [
        'baodingjun',
        (sc) => delete sc.spot_check,
        /ad1111-hb-baodingjun-gcp\.json vertex_method=program-generated 但缺合法 spot_check/,
      ],
    ];
    for (const [slug, mutate, re] of cases) {
      withCopy(
        (root) => {
          const sc = readJson(root, sidecarOf(slug));
          mutate(sc);
          write(root, sidecarOf(slug), sc);
        },
        (root) => expect(provenance(root)).toMatch(re),
      );
    }
  });

  it('@m1 negative: 府州·丰州 recorded as clipping 真定府 (lower tier over CCTS z12) → error', () => {
    withCopy(
      (root) => {
        const sc = readJson(root, SIDECAR_051B);
        const rec = ((sc.trace as Json).per_piece_km2 as Record<string, Json>)['府州·丰州']!;
        rec.clips_km2 = { ...(rec.clips_km2 as Json), fid159: 2.4 };
        write(root, SIDECAR_051B, sc);
      },
      (root) =>
        expect(
          errors(checkTanAssemblyPriority(loadTerritoryPieces(root).items, root)).join('\n'),
        ).toContain(`记录裁去 piece:northern-song-tan-hb-zhendingfu-1111（CCTS z12`),
    );
  });
});
