import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { area, difference, featureCollection, intersect } from '@turf/turf';

/** TR-41：TR-40 待裁 (a) 裁定——岚州 / 火山军 / 保德军沿河州界改贴河线（-pre-tr40a）。 */
const repo = resolve(__dirname, '../..');
const DIR = 'data-src/regimes/territory';
const SONG_TAN = `${DIR}/pieces-tan-northern-song.geojson`;
const UP_TAN = `${DIR}/upstream/tan-atlas`;
const SONG_TAN_CLAIMS = `${UP_TAN}/claims/pieces-tan-northern-song-claims.geojson`;
const SIDECAR_0525 = `${UP_TAN}/ikcest-m0525-song-yongxingjun-gcp.json`;
const SIDECAR_051B = `${UP_TAN}/ikcest-m051b-song-fuzhou-fengzhou-gcp.json`;

interface Feature {
  type?: string;
  properties: Record<string, unknown> & { id: string; claims?: Record<string, unknown>[] };
  geometry: unknown;
}
interface Fc {
  features: Feature[];
}
type Json = Record<string, unknown>;
const read = (rel: string) => JSON.parse(readFileSync(join(repo, rel), 'utf8')) as Fc;
const readJson = (rel: string) => JSON.parse(readFileSync(join(repo, rel), 'utf8')) as Json;
const byId = (fc: Fc, id: string) => fc.features.find((f) => f.properties.id === id)!;
const km2 = (f: Feature) => area(f as never) / 1e6;
const hd = (slug: string) => `piece:northern-song-tan-hd-${slug}-1111`;

/** [piece id, sidecar slug, 改前 km², 改后 km², 贴河顶点数]（WGS84 椭球；测试用 turf 球面面积，容差 0.5%）。 */
const SNAPPED: readonly [string, string, number, number, number][] = [
  [hd('lanzhou-yifang'), 'lanzhou-yifang', 5618.5, 5609.3, 151],
  [hd('huoshanjun'), 'huoshanjun', 846.6, 852.9, 68],
  [hd('baodejun'), 'baodejun', 1101.2, 1096.8, 85],
];
const NEIGHBOURS: readonly [string, string, string, number, number][] = [
  [
    'piece:northern-song-tan-m0525-linzhou-jinningjun-1111',
    SIDECAR_0525,
    '麟州·晋宁军',
    6954.4,
    6963.6,
  ],
  ['piece:northern-song-tan-m051b-fuzhou-fengzhou-1111', SIDECAR_051B, '府州·丰州', 3288.0, 3286.1],
];

describe('@m1 territory data: TR-40 (a) 沿河州界改贴河线 (TR-41)', () => {
  const song = read(SONG_TAN);
  const claims = read(SONG_TAN_CLAIMS);

  it('@m1 岚州 / 火山军 / 保德军: medial vertices snapped to the river, spot check 30/30 on ink with 0 medial', () => {
    for (const [id, slug, pre, post, n] of SNAPPED) {
      const f = byId(song, id);
      expect(Math.abs(km2(f) - post) / post, id).toBeLessThan(0.005);
      const sc = readJson(`${UP_TAN}/ad1111-${slug}-gcp.json`);
      expect(sc.vertex_method).toBe('program-generated');
      const d = sc.vertex_method_detail as Json;
      expect(String(d.ruling)).toContain('TR-40 待裁 (a)');
      expect(d.river_snapped).toBe(n);
      expect(d.snapped_vertices as unknown[]).toHaveLength(n);
      expect(d.area_km2_pre).toBe(pre);
      expect(d.area_km2_post).toBe(post);
      expect(sc.spot_check).toMatchObject({
        sampled: 30,
        passed: 30,
        on_ink: 30,
        medial: 0,
        result: 'pass',
      });
      expect((sc.clip as Json).area_km2_final).toBe(post);
      const pc = byId(claims, `${id}-pre-tr40a`);
      expect(pc.properties.claimOf).toBe(id);
      expect(Math.abs(km2(pc) - pre) / pre).toBeLessThan(0.005);
      const c = f.properties.claims!.find((x) => String(x.id).endsWith('-geometry-pre-tr40a'))!;
      expect(c.school).toBe('source');
      expect(String(c.note)).toContain('州界取河线本身');
    }
  });

  it('@m1 对岸 ikcest 面 92 / 137: strips exchanged, sidecar + claim recorded', () => {
    for (const [id, sidecar, region, pre, post] of NEIGHBOURS) {
      const f = byId(song, id);
      // TR-49：fid 92 主值已换 CCTS z12 面、fid 137 并入 92|137 接缝洞；TR-41 河界交换后的几何原样留在 -pre-tr49 claim，在其上量
      const atTr41 = claims.features.find((x) => x.properties.id === `${id}-pre-tr49`) ?? f;
      expect(Math.abs(km2(atTr41) - post) / post, id).toBeLessThan(0.005);
      const pc = byId(claims, `${id}-pre-tr40a`);
      expect(Math.abs(km2(pc) - pre) / pre).toBeLessThan(0.005);
      // TR-49 后现几何仍守 TR-40 (a) 河界：TR-41 换入的条带仍在本面（仅容 ≤0.1 km² 发丝级舍入），
      // 换出的条带不回到本面
      const gain = difference(featureCollection([atTr41 as never, pc as never]));
      const lost = difference(featureCollection([pc as never, atTr41 as never]));
      expect(gain, id).not.toBeNull();
      expect(lost, id).not.toBeNull();
      const gainKept = intersect(featureCollection([gain as never, f as never]));
      const lostBack = intersect(featureCollection([lost as never, f as never]));
      expect(km2(gain as never) - (gainKept ? km2(gainKept as never) : 0), id).toBeLessThan(0.1);
      expect(lostBack ? km2(lostBack as never) : 0, id).toBeLessThan(0.01);
      const c = f.properties.claims!.find((x) => String(x.id).endsWith('-geometry-pre-tr40a'))!;
      expect(c.school).toBe('source');
      expect(String(c.note).length).toBeGreaterThan(20);
      const tr = readJson(sidecar).trace as Json;
      expect((tr.tr40 as Json).river_snap).toBeDefined();
      const rec = (tr.per_piece_km2 as Record<string, Json>)[region]!;
      expect(rec.final_km2).toBe(post);
      expect(Object.keys(rec.river_snap_gain_km2 as Json).length).toBeGreaterThan(0);
    }
  });
});
