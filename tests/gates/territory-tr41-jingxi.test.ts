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
 * TR-41：北宋 1111 京西北路 9 块 CCTS ad1111 z12 谭图面（fid 203–211）+ 京畿路开封府西部 1 块（fid 212，细单元 63/59，补开封府 z11 与郑州之间的接缝）。
 * 州名据 CCTS 州域注记判读，并以 1111 年 CHGIS v6 治所核对（颍昌府治所取 CHGIS 许州点）。
 * 面积为入库几何（turf 球面面积，容差 0.5%）。河南府 fid 21（CCTS z11）整块落在新面内，按层级退役（fid 不复用，先例 TR-38 fid 22）；
 * 开封府 fid 23（z11）与 ikcest z9 陕州 / 虢州让出重叠处。
 */
const repo = resolve(__dirname, '../..');
const DIR = 'data-src/regimes/territory';
const SONG_TAN = `${DIR}/pieces-tan-northern-song.geojson`;
const UP_TAN = `${DIR}/upstream/tan-atlas`;
const SONG_TAN_CLAIMS = `${UP_TAN}/claims/pieces-tan-northern-song-claims.geojson`;
const HENANFU_Z11 = 'piece:northern-song-tan-henanfu-1111';
const KAIFENG = 'piece:northern-song-tan-kaifeng-1111';
const JX = /^piece:northern-song-tan-jx-[a-z-]+-1111$/;
const jxId = (slug: string) => `piece:northern-song-tan-jx-${slug}-1111`;

/** [fid, slug, 州名, 谭图注记, km², CHGIS v6 1111 治所 [lon, lat]]。 */
const JINGXI_BEI: [number, string, string, string, number, [number, number]][] = [
  [203, 'henanfu', '河南府', '河南府', 16417.9, [112.4562, 34.6799]],
  [204, 'mengzhou', '孟州', '孟州', 2955.1, [112.7849, 34.9004]],
  [205, 'zhengzhou', '郑州', '鄭州', 3940.3, [113.6597, 34.7529]],
  [206, 'yingchangfu', '颍昌府', '潁昌府', 7207.9, [113.8136, 34.0274]],
  [207, 'ruzhou', '汝州', '汝州', 9713.4, [112.8383, 34.1635]],
  [208, 'chenzhou', '陈州', '陳州', 6346.9, [114.8855, 33.7504]],
  [209, 'caizhou', '蔡州', '蔡州', 16038.3, [114.3575, 33.0037]],
  [210, 'yingzhou', '颍州', '潁州', 7789.3, [115.809, 32.9031]],
  [211, 'xinyangjun', '信阳军', '信陽軍', 5018.5, [114.0717, 32.128]],
  [212, 'kaifeng-xi', '开封府', '開封府', 1474.6, [114.3462, 34.7901]],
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
  const root = mkdtempSync(join(tmpdir(), 'chm-tr41-jx-'));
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
const sidecarOf = (slug: string) => `${UP_TAN}/ad1111-jx-${slug}-gcp.json`;
const provenance = (root: string) =>
  errors(checkCctsVertexProvenance(loadTerritoryPieces(root).items, root)).join('\n');

describe('@m1 territory data: 北宋 1111 京西北路 CCTS ad1111 z12 (TR-41)', () => {
  const song = read(repo, SONG_TAN);
  const claims = read(repo, SONG_TAN_CLAIMS);
  // TR-53 滑州（fid 358，同 jx- 前缀）不属 TR-41 京西北路批，另见 territory-tr53.test.ts
  const TR53 = new Set(['piece:northern-song-tan-jx-huazhou-1111']);
  const jx = song.features.filter((f) => JX.test(f.properties.id) && !TR53.has(f.properties.id));

  it('@m1 10 faces fid 203–212, names / areas / seats as traced', () => {
    expect(jx).toHaveLength(10);
    expect(jx.map(fidOf).sort((a, b) => a - b)).toEqual(JINGXI_BEI.map((r) => r[0]));
    for (const [fid, slug, name, label, a, seat] of JINGXI_BEI) {
      const f = byId(song, jxId(slug))!;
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

  it('@m1 京西北路 faces do not overlap each other or other 1111 Song tan faces', () => {
    const others = song.features.filter(
      (f) => (!JX.test(f.properties.id) || TR53.has(f.properties.id)) && f.properties.vf === 1111,
    );
    for (let i = 0; i < jx.length; i++) {
      const a = jx[i]!;
      for (const b of [...jx.slice(i + 1), ...others])
        expect(overlapKm2(a, b), `${a.properties.id} × ${b.properties.id}`).toBeLessThan(0.01);
    }
  });

  it('@m1 河南府 z11 fid 21 is retired (fully inside z12 faces); geometry kept only as a source claim', () => {
    expect(byId(song, HENANFU_Z11)).toBeUndefined();
    expect(song.features.some((f) => fidOf(f) === 21)).toBe(false);
    const heir = byId(song, jxId('henanfu'))!;
    const c = heir.properties.claims!.find((x) =>
      String(x.id).endsWith('-geometry-retired-z11-fid21'),
    )!;
    expect([c.school, c.method, c.field]).toEqual(['source', 'derived', 'geometry']);
    expect(String(c.note)).toContain('整块退役，fid 21 不复用');
    const retired = byId(claims, `${HENANFU_Z11}-retired-tr41-jx`)!;
    expect(retired.properties.claimOf).toBe(jxId('henanfu'));
    expect(retired.properties.clippedBy).toEqual([
      jxId('henanfu'),
      jxId('mengzhou'),
      jxId('ruzhou'),
    ]);
    expect(Math.abs(km2(retired) - 4123.2)).toBeLessThan(5);
    const sc = readJson(repo, `${UP_TAN}/ad1111-henanfu-gcp.json`);
    expect((sc.tr41 as Json).jingxi_bei).toMatchObject({
      retired: true,
      ceded_km2: { fid203: 4048.799, fid204: 35.548, fid207: 38.835 },
    });
  });

  it('@m1 开封府 z11 and ikcest 陕州 / 虢州 cede to z12 faces; pre-tr41-jx claims kept', () => {
    const cases: [string, string[], number][] = [
      [KAIFENG, [jxId('zhengzhou'), jxId('kaifeng-xi')], 10.642 + 1358.25],
      ['piece:northern-song-tan-m0525-shanzhou-1111', [jxId('henanfu')], 146.817],
      ['piece:northern-song-tan-m0525-guozhou-1111', [jxId('henanfu')], 215.95],
    ];
    for (const [id, by, ceded] of cases) {
      const f = byId(song, id)!;
      const c = f.properties.claims!.find((x) => String(x.id).endsWith('-geometry-pre-tr41-jx'))!;
      expect([c.school, c.method, c.field], id).toEqual(['source', 'derived', 'geometry']);
      const pre = byId(claims, `${id}-pre-tr41-jx`)!;
      expect(pre.properties.claimOf, id).toBe(id);
      expect(pre.properties.clippedBy, id).toEqual(by);
      // 京西南路（TR-41 ⑧）随后又从虢州让出给邓州：京西北路让出量在 -pre-tr41-jxn 几何上量（量的仍是当时的移交）
      // TR-49：陕 / 虢主值已换 CCTS z12 面，TR-41 后几何留在 -pre-tr49 claim
      // TR-53：开封府 z11 又让出滑州 3.019 km²，TR-41 后几何留在 -pre-tr53 claim
      const after =
        byId(claims, `${id}-pre-tr41-jxn`) ??
        byId(claims, `${id}-pre-tr49`) ??
        byId(claims, `${id}-pre-tr53`) ??
        f;
      expect(Math.abs(km2(pre) - km2(after) - ceded), id).toBeLessThan(2);
    }
    const kf = readJson(repo, `${UP_TAN}/ad1111-kaifeng-gcp.json`);
    expect(((kf.tr41 as Json).jingxi_bei as Json).ceded_km2).toEqual({
      fid205: 10.642,
      fid212: 1358.25,
    });
    const ik = readJson(repo, `${UP_TAN}/ikcest-m0525-song-yongxingjun-gcp.json`);
    expect((((ik.trace as Json).tr41 as Json).jingxi_bei as Json).ceded_km2).toEqual({
      陕州: { fid203: 146.817 },
      虢州: { fid203: 215.95 },
    });
  });

  it('@m1 real data: claims clean; CHGIS 北宋 1111 demoted pre-clip claim lists the 京西北路 faces', () => {
    expect(checkPieceClaims(loadTerritoryPieces(repo).items, repo)).toEqual([]);
    expect(provenance(repo)).toBe('');
    const ch = read(
      repo,
      `${DIR}/upstream/chgis-v6/claims/pieces-chgis-northern-song-claims.geojson`,
    );
    const pre = byId(ch, 'piece:northern-song-chgis-1111-preclip')!;
    const by = (pre.properties.clippedBy as string[])
      .filter((id) => JX.test(id) && !TR53.has(id))
      .sort();
    expect(by).toEqual(CHGIS_CLIPPED.map(jxId).sort());
  });

  it('@m1 negative: retired claim with a dangling claimOf, or a missing / failed spot_check, is an error', () => {
    withCopy(
      (root) => {
        const fc = read(root, SONG_TAN_CLAIMS);
        byId(fc, `${HENANFU_Z11}-retired-tr41-jx`)!.properties.claimOf = HENANFU_Z11;
        writeFileSync(join(root, SONG_TAN_CLAIMS), JSON.stringify(fc));
      },
      (root) =>
        expect(
          errors(checkPieceClaims(loadTerritoryPieces(root).items, root)).length,
        ).toBeGreaterThan(0),
    );
    const rel = sidecarOf('caizhou');
    withCopy(
      (root) => {
        const sc = readJson(root, rel);
        delete sc.spot_check;
        writeFileSync(join(root, rel), JSON.stringify(sc));
      },
      (root) => expect(provenance(root)).toContain('ad1111-jx-caizhou-gcp.json'),
    );
    withCopy(
      (root) => {
        const sc = readJson(root, rel);
        sc.spot_check = { ...(sc.spot_check as Json), passed: 29, result: 'fail' };
        writeFileSync(join(root, rel), JSON.stringify(sc));
      },
      (root) =>
        expect(provenance(root)).toMatch(/ad1111-jx-caizhou-gcp\.json spot_check 未通过（29\/30）/),
    );
  });

  it('@m1 开封府西部 z12 closes the 开封府 z11 / 郑州 seam (113.831°E, 34.688°N); without it the gate errors', () => {
    const land = loadSeamLand(repo);
    const near = /113\.[78]\d\d°E, 34\.[67]\d+°N/;
    const preKf = byId(claims, `${KAIFENG}-pre-tr41-jx`)!;
    const pick = (ids: string[]) =>
      ids.map((id) => {
        const f = id === `${KAIFENG}-pre` ? preKf : byId(song, id)!;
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
    // 门禁当初报错时：开封府 z11 只让出郑州（10.642 km²），没有开封府西部 z12 面
    const without = errors(
      checkNorth1111SeamGaps(pick([`${KAIFENG}-pre`, jxId('zhengzhou')]), land),
    ).filter((m) => near.test(m));
    expect(without.join('\n')).toMatch(/北方 1111 谭图接缝过大/);
    const nearIds = song.features
      .filter((f) => f.properties.vf === 1111)
      .filter((f) => {
        const [x0, y0, x1, y1] = bbox(f as never);
        return x0 < 114.2 && x1 > 113.4 && y0 < 35 && y1 > 34.4;
      })
      .map((f) => f.properties.id);
    expect(nearIds).toContain(jxId('kaifeng-xi'));
    expect(errors(checkNorth1111SeamGaps(pick(nearIds), land)).filter((m) => near.test(m))).toEqual(
      [],
    );
  });
});

/** CHGIS v6 北宋 1111 裁前 claim 的 clippedBy 中的京西北路批面（郑州、颍昌府、汝州、开封府西部处 CHGIS 1111 余面不与之相交，不在内）。 */
const CHGIS_CLIPPED = ['caizhou', 'chenzhou', 'henanfu', 'mengzhou', 'xinyangjun', 'yingzhou'];
