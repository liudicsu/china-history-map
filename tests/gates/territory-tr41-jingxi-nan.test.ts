import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { area, bbox, booleanPointInPolygon, featureCollection, intersect } from '@turf/turf';
import { loadTerritoryPieces } from '../../scripts/lib/regimes';
import { checkCctsVertexProvenance, checkPieceClaims } from '../../scripts/validate/territory';

/**
 * TR-41：北宋 1111 京西南路 9 块 CCTS ad1111 z12 谭图面（fid 222–230）。
 * 州名据 CCTS 州域注记判读，并以 1111 年 CHGIS v6 治所核对（唐州无 CHGIS 治所点，仅凭谭图注记判名）。
 * 面积为入库几何（turf 球面面积，容差 0.5%）。ikcest m0525 z9 虢州 / 京兆府 / 商州让出与新面重叠处；
 * 川峡 hand-placed 面（达州 / 洋州 / 大寧監 / 夔州）补上与新面之间的缝（tr41_jxn_seam_fill）。
 */
const repo = resolve(__dirname, '../..');
const DIR = 'data-src/regimes/territory';
const SONG_TAN = `${DIR}/pieces-tan-northern-song.geojson`;
const UP_TAN = `${DIR}/upstream/tan-atlas`;
const SONG_TAN_CLAIMS = `${UP_TAN}/claims/pieces-tan-northern-song-claims.geojson`;
const JXN = /^piece:northern-song-tan-jxn-[a-z-]+-1111$/;
const jxnId = (slug: string) => `piece:northern-song-tan-jxn-${slug}-1111`;

/** [fid, slug, 州名, 谭图注记, km², CHGIS v6 1111 治所 [lon, lat] | null]。 */
const JINGXI_NAN: [number, string, string, string, number, [number, number] | null][] = [
  [222, 'xiangzhou', '襄州', '襄州', 10854.3, [112.1587, 32.0265]],
  [223, 'dengzhou-jingxi', '邓州', '鄧州', 18817.2, [112.0802, 32.6833]],
  [224, 'suizhou', '随州', '隨州', 11843.0, [113.3698, 31.7151]],
  [225, 'jinzhou', '金州', '金州', 20627.9, [109.022, 32.6993]],
  [226, 'fangzhou', '房州', '房州', 17362.5, [110.7272, 32.059]],
  [227, 'junzhou', '均州', '均州', 9646.0, [111.1656, 32.6682]],
  [228, 'yingzhou-jingxi', '郢州', '郢州', 7435.5, [112.5893, 31.1698]],
  [229, 'tangzhou', '唐州', '唐州', 8909.6, null],
  [230, 'guanghuajun', '光化军', '光化軍', 2288.3, [111.6238, 32.4627]],
];
const FID_SLUG: Record<string, string> = Object.fromEntries(
  JINGXI_NAN.map(([fid, slug]) => [`fid${fid}`, slug]),
);
/** ikcest m0525 z9 面让给 z12 新面的面积（km²，sidecar trace.tr41.jingxi_nan.ceded_km2）。 */
const IKCEST_CEDED: [string, string, Record<string, number>][] = [
  ['piece:northern-song-tan-m0525-guozhou-1111', '虢州', { fid223: 128.226 }],
  ['piece:northern-song-tan-m0525-jingzhaofu-1111', '京兆府', { fid225: 279.504 }],
  [
    'piece:northern-song-tan-m0525-shangzhou-1111',
    '商州',
    { fid223: 71.464, fid225: 194.053, fid227: 234.51 },
  ],
];
/** 川峡 hand-placed 面补缝（sidecar tr41_jxn_seam_fill.added_km2）。 */
const SEAM_FILLED: [string, string, number][] = [
  ['piece:northern-song-tan-sc2-dazhou-1111', 'dazhou', 19.482],
  ['piece:northern-song-tan-sc8-yangzhou-xingdao-1111', 'yangzhou-xingdao', 8.442],
  ['piece:northern-song-tan-sc9-daning-1111', 'daning', 4.95],
  ['piece:northern-song-tan-sc-kuizhou-1111', 'kuizhou', 0.244],
];
/** CHGIS 北宋 1111 裁前 claim 的 clippedBy 中京西南路面（实测 reclip）。 */
/** 实测（2026-10-27 重裁）：9 州军全部落在 CHGIS 1111 预裁面上，均进 clippedBy；1111 重裁 1 495 664.1 → 1 199 696.6 km²。 */
const CHGIS_CLIPPED: string[] = [
  'dengzhou-jingxi',
  'fangzhou',
  'guanghuajun',
  'jinzhou',
  'junzhou',
  'suizhou',
  'tangzhou',
  'xiangzhou',
  'yingzhou-jingxi',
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
  const root = mkdtempSync(join(tmpdir(), 'chm-tr41-jxn-'));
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
const sidecarOf = (slug: string) => `${UP_TAN}/ad1111-jxn-${slug}-gcp.json`;
const provenance = (root: string) =>
  errors(checkCctsVertexProvenance(loadTerritoryPieces(root).items, root)).join('\n');

describe('@m1 territory data: 北宋 1111 京西南路 CCTS ad1111 z12 (TR-41)', () => {
  const song = read(repo, SONG_TAN);
  const claims = read(repo, SONG_TAN_CLAIMS);
  const jxn = song.features.filter((f) => JXN.test(f.properties.id));

  it('@m1 9 faces fid 222–230, names / areas / seats as traced', () => {
    expect(jxn).toHaveLength(9);
    expect(jxn.map(fidOf).sort((a, b) => a - b)).toEqual(JINGXI_NAN.map((r) => r[0]));
    for (const [fid, slug, name, label, a, seat] of JINGXI_NAN) {
      const f = byId(song, jxnId(slug))!;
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
    }
  });

  it('@m1 唐州 has no CHGIS seat; the sidecar says it was named from the 谭图 label only', () => {
    const sc = readJson(repo, sidecarOf('tangzhou'));
    expect(String(sc.trace_method)).toContain('仅凭谭图注记「唐州」判名');
    expect((sc.seat_checks as Json[]).some((c) => c.expected_inside === true)).toBe(false);
  });

  it('@m1 京西南路 faces do not overlap each other or other 1111 Song tan faces', () => {
    const others = song.features.filter(
      (f) => !JXN.test(f.properties.id) && f.properties.vf === 1111,
    );
    for (let i = 0; i < jxn.length; i++) {
      const a = jxn[i]!;
      for (const b of [...jxn.slice(i + 1), ...others])
        expect(overlapKm2(a, b), `${a.properties.id} × ${b.properties.id}`).toBeLessThan(0.01);
    }
  });

  it('@m1 ikcest m0525 虢州 / 京兆府 / 商州 cede to z12 faces; pre-tr41-jxn claims kept', () => {
    const ik = readJson(repo, `${UP_TAN}/ikcest-m0525-song-yongxingjun-gcp.json`);
    const tr = ((ik.trace as Json).tr41 as Json).jingxi_nan as Json;
    for (const [id, region, ceded] of IKCEST_CEDED) {
      const f = byId(song, id)!;
      const c = f.properties.claims!.find((x) => String(x.id).endsWith('-geometry-pre-tr41-jxn'))!;
      expect([c.school, c.method, c.field], id).toEqual(['source', 'derived', 'geometry']);
      expect(String(c.note).length, id).toBeGreaterThan(0);
      const pre = byId(claims, `${id}-pre-tr41-jxn`)!;
      expect(pre.properties.claimOf, id).toBe(id);
      expect(pre.properties.clippedBy, id).toEqual(
        Object.keys(ceded).map((k) => jxnId(FID_SLUG[k]!)),
      );
      const total = Object.values(ceded).reduce((s, v) => s + v, 0);
      // TR-49：主值已换 CCTS z12 面，TR-41 京西南路让出后的几何留在 -pre-tr49 claim，在其上量
      const after = byId(claims, `${id}-pre-tr49`) ?? f;
      expect(Math.abs(km2(pre) - km2(after) - total), id).toBeLessThan(2);
      expect((tr.ceded_km2 as Json)[region], id).toEqual(ceded);
    }
  });

  it('@m1 川峡 hand-placed faces filled the seam to the 京西南路 ink edge; pre-tr41-jxn claims kept', () => {
    for (const [id, slug, added] of SEAM_FILLED) {
      const f = byId(song, id)!;
      const sc = readJson(repo, `${UP_TAN}/ad1111-${slug}-gcp.json`);
      const fill = sc.tr41_jxn_seam_fill as Json;
      expect(fill.added_km2, id).toBe(added);
      expect(fill.claim, id).toBe(`${id}-pre-tr41-jxn`);
      const pre = byId(claims, `${id}-pre-tr41-jxn`)!;
      expect(pre.properties.claimOf, id).toBe(id);
      // TR54：夔州后又重分配归州旧gapfill；TR41当时补缝后几何留-pre-tr54。
      // 容差不变；当前面与TR54转移的完整链另由territory-tr54.test.ts核对。
      const after = byId(claims, `${id}-pre-tr54`) ?? f;
      expect(Math.abs(km2(after) - km2(pre) - added), id).toBeLessThan(0.5);
      const c = f.properties.claims!.find((x) => String(x.id).endsWith('-geometry-pre-tr41-jxn'))!;
      expect([c.school, c.method, c.field], id).toEqual(['source', 'derived', 'geometry']);
    }
  });

  it('@m1 real data: claims clean; CHGIS 北宋 1111 demoted pre-clip claim lists the 京西南路 faces', () => {
    expect(checkPieceClaims(loadTerritoryPieces(repo).items, repo)).toEqual([]);
    expect(provenance(repo)).toBe('');
    const ch = read(
      repo,
      `${DIR}/upstream/chgis-v6/claims/pieces-chgis-northern-song-claims.geojson`,
    );
    const pre = byId(ch, 'piece:northern-song-chgis-1111-preclip')!;
    const chgis = byId(
      read(repo, `${DIR}/pieces-chgis-northern-song.geojson`),
      'piece:northern-song-chgis-1111',
    )!;
    const demoted = (
      chgis.properties.claims as { school: string; note: string; value: { pieceId: string } }[]
    ).find((c) => c.value.pieceId === pre.properties.id)!;
    expect(demoted.school).toBe('source');
    expect(demoted.note.length).toBeGreaterThan(0);
    const by = (pre.properties.clippedBy as string[]).filter((id) => JXN.test(id)).sort();
    expect(by).toEqual(CHGIS_CLIPPED.map(jxnId).sort());
  });

  it('@m1 negative: missing vertex_method, missing spot_check or a failed spot_check on a 京西南路 sidecar is an error', () => {
    const rel = sidecarOf('xiangzhou');
    withCopy(
      (root) => {
        const sc = readJson(root, rel);
        delete sc.vertex_method;
        writeFileSync(join(root, rel), JSON.stringify(sc));
      },
      (root) => expect(provenance(root)).toMatch(/ad1111-jxn-xiangzhou-gcp\.json 缺 vertex_method/),
    );
    withCopy(
      (root) => {
        const sc = readJson(root, rel);
        delete sc.spot_check;
        writeFileSync(join(root, rel), JSON.stringify(sc));
      },
      (root) => expect(provenance(root)).toContain('ad1111-jxn-xiangzhou-gcp.json'),
    );
    withCopy(
      (root) => {
        const sc = readJson(root, rel);
        sc.spot_check = { ...(sc.spot_check as Json), passed: 29, result: 'fail' };
        writeFileSync(join(root, rel), JSON.stringify(sc));
      },
      (root) =>
        expect(provenance(root)).toMatch(
          /ad1111-jxn-xiangzhou-gcp\.json spot_check 未通过（29\/30）/,
        ),
    );
  });

  it('@m1 negative: a pre-tr41-jxn claim whose claimOf dangles is an error', () => {
    withCopy(
      (root) => {
        const fc = read(root, SONG_TAN_CLAIMS);
        byId(fc, `${IKCEST_CEDED[2]![0]}-pre-tr41-jxn`)!.properties.claimOf =
          'piece:northern-song-tan-m0525-no-such-1111';
        writeFileSync(join(root, SONG_TAN_CLAIMS), JSON.stringify(fc));
      },
      (root) =>
        expect(errors(checkPieceClaims(loadTerritoryPieces(root).items, root))).not.toEqual([]),
    );
  });
});
