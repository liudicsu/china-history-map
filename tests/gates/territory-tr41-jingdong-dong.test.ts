import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { area, bbox, booleanPointInPolygon, featureCollection, intersect } from '@turf/turf';
import { loadTerritoryPieces } from '../../scripts/lib/regimes';
import { checkCctsVertexProvenance, checkPieceClaims } from '../../scripts/validate/territory';

/**
 * TR-41：北宋 1111 京东东路 9 块 CCTS ad1111 z12 谭图面（fid 213–221）。
 * 州名据 CCTS 州域注记判读；有 1111 年 CHGIS v6 治所的以治所核对（潍州 CHGIS 未收，仅凭注记）。
 * 面积为入库几何（turf 球面面积，容差 0.5%）。本路无同政权低层级谭图面需让出（重叠只与已入库 z12 面——河北东路、京东西路——相接，按先入库者为准扣除）。
 */
const repo = resolve(__dirname, '../..');
const DIR = 'data-src/regimes/territory';
const SONG_TAN = `${DIR}/pieces-tan-northern-song.geojson`;
const UP_TAN = `${DIR}/upstream/tan-atlas`;
const JDD = /^piece:northern-song-tan-jdd-[a-z-]+-1111$/;
const jddId = (slug: string) => `piece:northern-song-tan-jdd-${slug}-1111`;

/** [fid, slug, 州名, 谭图注记, km², CHGIS v6 1111 治所 [lon, lat] | null]。 */
const JINGDONG_DONG: [number, string, string, string, number, [number, number] | null][] = [
  [213, 'qingzhou', '青州', '青州', 8220.2, [118.4783, 36.6879]],
  [214, 'mizhou', '密州', '密州', 16426.3, [119.395, 35.9954]],
  [215, 'qizhou', '齐州', '齊州', 8851.6, [116.9764, 36.666]],
  [216, 'yizhou', '沂州', '沂州', 19613.8, [118.3306, 35.0613]],
  [217, 'dengzhou', '登州', '登州', 13047.4, [120.752, 37.8097]],
  [218, 'laizhou', '莱州', '萊州', 13469.3, [119.9382, 37.1759]],
  [219, 'weizhou', '潍州', '濰州', 4303.6, null],
  [220, 'zizhou', '淄州', '淄州', 4699.7, [117.9606, 36.6461]],
  [221, 'huaiyangjun', '淮阳军', '淮陽軍', 9410.6, [117.8869, 34.1183]],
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
  const root = mkdtempSync(join(tmpdir(), 'chm-tr41-jdd-'));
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
const sidecarOf = (slug: string) => `${UP_TAN}/ad1111-jdd-${slug}-gcp.json`;
const provenance = (root: string) =>
  errors(checkCctsVertexProvenance(loadTerritoryPieces(root).items, root)).join('\n');

describe('@m1 territory data: 北宋 1111 京东东路 CCTS ad1111 z12 (TR-41)', () => {
  const song = read(repo, SONG_TAN);
  const jdd = song.features.filter((f) => JDD.test(f.properties.id));

  it('@m1 9 faces fid 213–221, names / areas / seats as traced', () => {
    expect(jdd).toHaveLength(9);
    expect(jdd.map(fidOf).sort((a, b) => a - b)).toEqual(JINGDONG_DONG.map((r) => r[0]));
    for (const [fid, slug, name, label, a, seat] of JINGDONG_DONG) {
      const f = byId(song, jddId(slug))!;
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

  it('@m1 潍州 has no CHGIS seat; the sidecar says it was named from the 谭图 label only', () => {
    const sc = readJson(repo, sidecarOf('weizhou'));
    expect(String(sc.trace_method)).toContain('仅凭谭图注记「濰州」判名');
    expect((sc.seat_checks as Json[]).some((c) => c.expected_inside === true)).toBe(false);
  });

  it('@m1 京东东路 faces do not overlap each other or other 1111 Song tan faces', () => {
    const others = song.features.filter(
      (f) => !JDD.test(f.properties.id) && f.properties.vf === 1111,
    );
    for (let i = 0; i < jdd.length; i++) {
      const a = jdd[i]!;
      for (const b of [...jdd.slice(i + 1), ...others])
        expect(overlapKm2(a, b), `${a.properties.id} × ${b.properties.id}`).toBeLessThan(0.01);
    }
  });

  it('@m1 real data: claims clean; CHGIS 北宋 1111 demoted pre-clip claim lists the 京东东路 faces', () => {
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
    const by = (pre.properties.clippedBy as string[]).filter((id) => JDD.test(id)).sort();
    expect(by).toEqual(CHGIS_CLIPPED.map(jddId).sort());
  });

  it('@m1 negative: missing vertex_method, missing spot_check or a failed spot_check on a 京东东路 sidecar is an error', () => {
    const rel = sidecarOf('yizhou');
    withCopy(
      (root) => {
        const sc = readJson(root, rel);
        delete sc.vertex_method;
        writeFileSync(join(root, rel), JSON.stringify(sc));
      },
      (root) => expect(provenance(root)).toMatch(/ad1111-jdd-yizhou-gcp\.json 缺 vertex_method/),
    );
    withCopy(
      (root) => {
        const sc = readJson(root, rel);
        delete sc.spot_check;
        writeFileSync(join(root, rel), JSON.stringify(sc));
      },
      (root) => expect(provenance(root)).toContain('ad1111-jdd-yizhou-gcp.json'),
    );
    withCopy(
      (root) => {
        const sc = readJson(root, rel);
        sc.spot_check = { ...(sc.spot_check as Json), passed: 29, result: 'fail' };
        writeFileSync(join(root, rel), JSON.stringify(sc));
      },
      (root) =>
        expect(provenance(root)).toMatch(/ad1111-jdd-yizhou-gcp\.json spot_check 未通过（29\/30）/),
    );
  });
});

/** CHGIS v6 北宋 1111 裁前 claim 的 clippedBy 中的京东东路批面（CHGIS v6 1111 府州面缺青 / 登 / 莱 / 潍 / 淄一带，其余 5 面补的是空白）。 */
const CHGIS_CLIPPED = ['mizhou', 'qizhou', 'yizhou', 'huaiyangjun'];
