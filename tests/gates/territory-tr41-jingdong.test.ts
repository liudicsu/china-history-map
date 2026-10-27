import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { area, bbox, booleanPointInPolygon, featureCollection, intersect } from '@turf/turf';
import { loadTerritoryPieces } from '../../scripts/lib/regimes';
import {
  checkCctsVertexProvenance,
  checkNorth1111SeamGaps,
  checkPieceClaims,
  loadSeamLand,
  type ValidPiece,
} from '../../scripts/validate/territory';

/**
 * TR-41：北宋 1111 京东西路 9 块 CCTS ad1111 z12 谭图面（fid 193–201）与开封府 z12 部分 1 块（fid 202，京畿路：本马赛克细单元 64/52 + 西缘以外的开封府北部细单元）。
 * 州名据 CCTS 州域注记判读；有 1111 年 CHGIS v6 治所的以治所核对（单州、广济军 CHGIS 无 1111 年治所，仅凭注记）。
 * 面积为入库几何（turf 球面面积，容差 0.5%）。开封府 fid 23（CCTS z11）按层级让出与兴仁府、开封府 z12 部分重叠处。
 */
const repo = resolve(__dirname, '../..');
const DIR = 'data-src/regimes/territory';
const SONG_TAN = `${DIR}/pieces-tan-northern-song.geojson`;
const UP_TAN = `${DIR}/upstream/tan-atlas`;
const SONG_TAN_CLAIMS = `${UP_TAN}/claims/pieces-tan-northern-song-claims.geojson`;
const KAIFENG = 'piece:northern-song-tan-kaifeng-1111';
const JD = /^piece:northern-song-tan-jd-[a-z-]+-1111$/;

/** [fid, slug, 州名, 谭图注记, km², CHGIS v6 治所 [lon, lat] | null]。 */
const JINGDONG_XI: [number, string, string, string, number, [number, number] | null][] = [
  [193, 'yingtianfu', '应天府', '應天府', 6849.1, [115.6036, 34.3657]],
  [194, 'yanzhou', '兖州', '兗州', 10611.8, [116.8235, 35.5531]],
  [195, 'xuzhou', '徐州', '徐州', 11001.0, [117.1877, 34.2696]],
  [196, 'jizhou-jingdong', '济州', '濟州', 4530.9, [116.0847, 35.3912]],
  [197, 'shanzhou', '单州', '單州', 5526.6, null],
  [198, 'puzhou-jingdong', '濮州', '濮州', 4112.7, [115.5049, 35.668]],
  [199, 'yunzhou', '郓州', '鄆州', 7932.8, [116.3895, 35.9726]],
  [200, 'xingrenfu', '兴仁府', '興仁府', 3256.2, [115.4318, 35.0412]],
  [201, 'guangjijun', '广济军', '廣濟軍', 925.8, null],
  [202, 'kaifeng-dong', '开封府', '開封府', 6945.8, null],
];
/** 开封府 z12 部分（京畿路）：CHGIS 治所在该面南侧河线以南，不做内含核对，与无治所的两块分开断言。 */
const KAIFENG_DONG = 'piece:northern-song-tan-jd-kaifeng-dong-1111';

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
  const root = mkdtempSync(join(tmpdir(), 'chm-tr41-jd-'));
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
const overlapKm2 = (a: Feature, b: Feature) => {
  const [ax0, ay0, ax1, ay1] = bbox(a as never);
  const [bx0, by0, bx1, by1] = bbox(b as never);
  if (!(ax0 <= bx1 && bx0 <= ax1 && ay0 <= by1 && by0 <= ay1)) return 0;
  const g = intersect(featureCollection([a as never, b as never]));
  return g ? km2(g) : 0;
};
const fidOf = (f: Feature) => (f.properties.geomRef as { fid: number }).fid;
const sidecarOf = (slug: string) => `${UP_TAN}/ad1111-jd-${slug}-gcp.json`;
const provenance = (root: string) =>
  errors(checkCctsVertexProvenance(loadTerritoryPieces(root).items, root)).join('\n');

describe('@m1 territory data: 北宋 1111 京东西路 CCTS ad1111 z12 (TR-41)', () => {
  const song = read(repo, SONG_TAN);
  const jd = song.features.filter((f) => JD.test(f.properties.id));

  it('@m1 10 faces fid 193–202, names / areas / seats as traced', () => {
    expect(jd).toHaveLength(10);
    expect(jd.map(fidOf).sort((a, b) => a - b)).toEqual(JINGDONG_XI.map((r) => r[0]));
    for (const [fid, slug, name, label, a, seat] of JINGDONG_XI) {
      const f = byId(song, `piece:northern-song-tan-jd-${slug}-1111`);
      expect(fidOf(f), slug).toBe(fid);
      const loc = String((f.properties.sources as Json[])[0]!.locator);
      expect(loc, slug).toContain('ccts-wmts=ad1111;z=12;');
      expect(loc, slug).toContain(`gcpFile=${sidecarOf(slug)};`);
      expect(loc, slug).toContain(`region=${label}`);
      expect(Math.abs(km2(f) - a) / a, slug).toBeLessThan(0.005);
      if (seat) expect(booleanPointInPolygon(seat, f.geometry as never), `${name}治所`).toBe(true);
      const sc = readJson(repo, sidecarOf(slug));
      expect(sc.region, slug).toBe(label);
      expect((sc.validation as Json).seat_inside, slug).toBe(true);
      expect(sc.vertex_method, slug).toBe('program-generated');
      expect(sc.spot_check, slug).toMatchObject({ sampled: 30, passed: 30, result: 'pass' });
      if (!seat && slug !== 'kaifeng-dong')
        expect(String(sc.trace_method), slug).toContain('无 1111 年有效治所');
      if (slug === 'kaifeng-dong') {
        expect(String(sc.trace_method)).toContain('马赛克西缘（114.43°E）');
        expect(String(sc.note)).toContain('京畿路');
      }
    }
  });

  it('@m1 京东西路 faces do not overlap each other or other 1111 Song tan faces', () => {
    const others = song.features.filter(
      (f) => !JD.test(f.properties.id) && f.properties.vf === 1111,
    );
    for (let i = 0; i < jd.length; i++) {
      const a = jd[i]!;
      for (const b of [...jd.slice(i + 1), ...others])
        expect(overlapKm2(a, b), `${a.properties.id} × ${b.properties.id}`).toBeLessThan(0.01);
    }
  });

  it('@m1 开封府 z11 cedes to 兴仁府 / 开封府 z12 部分 z12 (ADR 0007 tier-first), pre-tr41-jd claim kept', () => {
    const kf = byId(song, KAIFENG);
    const c = kf.properties.claims!.find((x) => String(x.id).endsWith('-geometry-pre-tr41-jd'))!;
    expect([c.school, c.method, c.field]).toEqual(['source', 'derived', 'geometry']);
    expect(String(c.note)).toContain('CCTS z12 > CCTS z11');
    const pre = byId(read(repo, SONG_TAN_CLAIMS), `${KAIFENG}-pre-tr41-jd`);
    expect(pre.properties.claimOf).toBe(KAIFENG);
    expect(pre.properties.clippedBy).toEqual([
      'piece:northern-song-tan-jd-xingrenfu-1111',
      KAIFENG_DONG,
    ]);
    // TR-41 京西北路批又让出郑州 / 开封府西部：本批让出量以京西北路裁前几何（-pre-tr41-jx）为基准
    const preJx = byId(read(repo, SONG_TAN_CLAIMS), `${KAIFENG}-pre-tr41-jx`);
    expect(Math.abs(km2(pre) - km2(preJx) - (8.449 + 3663.962))).toBeLessThan(5);
    const sc = readJson(repo, `${UP_TAN}/ad1111-kaifeng-gcp.json`);
    expect(((sc.tr41 as Json).jingdong_xi as Json).ceded_km2).toEqual({
      fid200: 8.449,
      fid202: 3663.962,
    });
  });

  it('@m1 real data: claims clean; CHGIS 北宋 1111 demoted pre-clip claim lists the 京东西路 faces', () => {
    expect(checkPieceClaims(loadTerritoryPieces(repo).items, repo)).toEqual([]);
    expect(provenance(repo)).toBe('');
    const ch = read(
      repo,
      `${DIR}/upstream/chgis-v6/claims/pieces-chgis-northern-song-claims.geojson`,
    );
    const pre = byId(ch, 'piece:northern-song-chgis-1111-preclip');
    const by = (pre.properties.clippedBy as string[]).filter((id) => JD.test(id)).sort();
    // 兖州 / 济州 / 广济军 处 CHGIS v6 1111 本无府州面（谭图面补空），故不在 clippedBy 内
    const clipped = ['yingtianfu', 'xuzhou', 'shanzhou', 'puzhou-jingdong', 'yunzhou', 'xingrenfu'];
    expect(by).toEqual(clipped.map((s) => `piece:northern-song-tan-jd-${s}-1111`).sort());
  });

  it('@m1 negative: dropping spot_check or a failed spot_check on a 京东西路 sidecar is an error', () => {
    const rel = sidecarOf('yunzhou');
    withCopy(
      (root) => {
        const sc = readJson(root, rel);
        delete sc.spot_check;
        writeFileSync(join(root, rel), JSON.stringify(sc));
      },
      (root) => expect(provenance(root)).toContain('ad1111-jd-yunzhou-gcp.json'),
    );
    withCopy(
      (root) => {
        const sc = readJson(root, rel);
        sc.spot_check = { ...(sc.spot_check as Json), passed: 29, result: 'fail' };
        writeFileSync(join(root, rel), JSON.stringify(sc));
      },
      (root) =>
        expect(provenance(root)).toMatch(/ad1111-jd-yunzhou-gcp\.json spot_check 未通过（29\/30）/),
    );
  });

  it('@m1 开封府 z12 部分 closes the 开封府 z11 / 兴仁府 seam (114.875°E, 34.988°N); without it the gate errors', () => {
    const land = loadSeamLand(repo);
    const near = /114\.8\d\d°E, 3[45]\.\d+°N/;
    // 门禁当初报错时的开封府：z11 面只让出兴仁府、未让开封府 z12 部分——用 -pre-tr41-jd 裁前几何（与兴仁府 8.449 km² 重叠不影响此缝）
    const preKf = byId(read(repo, SONG_TAN_CLAIMS), `${KAIFENG}-pre-tr41-jd`);
    const pick = (ids: string[]) =>
      ids.map((id) => {
        const f = id === `${KAIFENG}-pre` ? preKf : byId(song, id);
        return {
          id,
          regimeId: 'regime:northern-song',
          vf: 1111,
          vt: 1111,
          located: {
            file: SONG_TAN,
            path: `$.features[?(@.properties.id=='${id}')]`,
            value: { props: f.properties, geometry: f.geometry },
          },
        } as unknown as ValidPiece;
      });
    const pair = [`${KAIFENG}-pre`, 'piece:northern-song-tan-jd-xingrenfu-1111'];
    const without = errors(checkNorth1111SeamGaps(pick(pair), land)).filter((m) => near.test(m));
    expect(without.join('\n')).toMatch(/北方 1111 谭图接缝过大/);
    // 正向：该处所有 1111 北宋谭图面（含开封府 z12 部分）一起量，两处缝（114.875°E；以及西缘 114.427°E, 35.143°N）都不再报
    const nearIds = song.features
      .filter((f) => f.properties.vf === 1111)
      .filter((f) => {
        const [x0, y0, x1, y1] = bbox(f as never);
        return x0 < 115.6 && x1 > 113.6 && y0 < 35.6 && y1 > 34.3;
      })
      .map((f) => f.properties.id);
    expect(nearIds).toContain(KAIFENG_DONG);
    const withDong = errors(checkNorth1111SeamGaps(pick(nearIds), land));
    expect(withDong.filter((m) => /114\.[48]\d\d°E, 3[45]\.\d+°N/.test(m))).toEqual([]);
  });
});
