import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { area, bbox, booleanPointInPolygon, featureCollection, intersect } from '@turf/turf';
import { loadTerritoryPieces } from '../../scripts/lib/regimes';
import { checkCctsVertexProvenance, checkPieceClaims } from '../../scripts/validate/territory';

/**
 * TR-46：北宋 1111 福建路（fid 309–316）CCTS ad1111 z12 谭图面：福州、建州（绍兴 1162 方升建宁府，1111 仍建州）、
 * 泉州、南剑州、漳州、汀州、邵武军、兴化军，共 8 州军，名单据 CCTS 州域注记与《宋史·地理志》，均有 CHGIS 1111 治所。
 * 与两浙 / 江南已入库面重叠处按已入库面优先让出（sidecar clip.ceded_to_existing_km2），与其间的缝（>0.04 km²）填入本面
 * （clip.gap_filled_km2）。海岛：谭图标「泉州」的金门、标「福州」的海坛（平潭）随本州；闽江南台岛两岸皆福州并入福州；
 * 厦门岛→泉州、东山岛→漳州、南日岛→兴化军、琅岐→福州为 lead 裁定（TR-47 附带，轮廓取 CHGIS 余面分量或 GS 海岸线）；
 * 其余无注记海岛不描；澎湖谭图注记「流求」，不描。
 * 自检：每面沿 z12 瓦片网格线的轴向边 < 1 km，spot_check 30/30。
 */
const repo = resolve(__dirname, '../..');
const DIR = 'data-src/regimes/territory';
const SONG_TAN = `${DIR}/pieces-tan-northern-song.geojson`;
const UP_TAN = `${DIR}/upstream/tan-atlas`;
const FJ = /^piece:northern-song-tan-fj-[a-z-]+-1111$/;
const fjId = (slug: string) => `piece:northern-song-tan-fj-${slug}-1111`;

/** [fid, slug, 州名, 谭图注记, km²（turf）, CHGIS v6 1111 治所] */
export const FUJIAN: [number, string, string, string, number, [number, number]][] = [
  [309, 'fuzhou-fujian', '福州', '福州', 22765.8, [119.10218714616221, 26.387648151056105]],
  [310, 'jianzhou', '建州', '建州', 18265.9, [118.25276857910927, 27.48108202375502]],
  [311, 'quanzhou-fujian', '泉州', '泉州', 12479.8, [118.12938225637527, 25.210673999153798]],
  [312, 'nanjian', '南剑州', '南劍州', 18486.4, [118.0638500409836, 26.333562139383332]],
  [313, 'zhangzhou', '漳州', '漳州', 18155.9, [117.47732370500785, 24.71751537710589]],
  [314, 'tingzhou', '汀州', '汀州', 19125.9, [116.5732174861524, 25.568902069885535]],
  [315, 'shaowu', '邵武军', '邵武軍', 7987.4, [117.41747364164422, 27.24695501527117]],
  [316, 'xinghua', '兴化军', '興化軍', 3677.4, [118.79582453522744, 25.432522668599812]],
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
  const root = mkdtempSync(join(tmpdir(), 'chm-tr46-fj-'));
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
const sidecarOf = (slug: string) => `${UP_TAN}/ad1111-fj-${slug}-gcp.json`;
const provenance = (root: string) =>
  errors(checkCctsVertexProvenance(loadTerritoryPieces(root).items, root)).join('\n');

describe('@m1 territory data: 北宋 1111 福建路 CCTS ad1111 z12 (TR-46)', () => {
  const song = read(repo, SONG_TAN);
  const fj = song.features.filter((f) => FJ.test(f.properties.id));

  it('@m1 Fujian faces fid/names/areas/seats as traced', () => {
    expect(fj.length).toBe(FUJIAN.length);
    for (const [fid, slug, name, label, a, seat] of FUJIAN) {
      const f = byId(song, fjId(slug))!;
      expect(fidOf(f), slug).toBe(fid);
      const loc = String((f.properties.sources as Json[])[0]!.locator);
      expect(loc, slug).toContain('ccts-wmts=ad1111;z=12;');
      expect(loc, slug).toContain(`gcpFile=${sidecarOf(slug)};`);
      expect(loc, slug).toContain(`region=${label}`);
      expect(Math.abs(km2(f) - a) / a, slug).toBeLessThan(0.005);
      expect(booleanPointInPolygon(seat, f.geometry as never), `${name}治所`).toBe(true);
      const sc = readJson(repo, sidecarOf(slug));
      expect(sc.region, slug).toBe(label);
      expect((sc.validation as Json).expected_checks_ok, slug).toBe(true);
      expect(sc.vertex_method, slug).toBe('program-generated');
      expect(sc.spot_check, slug).toMatchObject({ sampled: 30, passed: 30, result: 'pass' });
      expect(gridEdgeKm(f.geometry), `${slug} 瓦片网格边`).toBeLessThan(1);
      expect(sc.grid_edge_check, slug).toMatchObject({ result: 'pass' });
      expect(String(sc.note), slug).toContain('（福建路）');
    }
  });

  it('@m1 海岛：金门随泉州、海坛随福州；澎湖（谭图注记流求）不在任何福建面内', () => {
    const inFace = (slug: string, p: [number, number]) =>
      booleanPointInPolygon(p, byId(song, fjId(slug))!.geometry as never);
    expect(inFace('quanzhou-fujian', [118.393, 24.454])).toBe(true);
    expect(inFace('fuzhou-fujian', [119.81, 25.522])).toBe(true);
    // lead 裁定（TR-47 附带）：厦门岛→泉州、东山岛→漳州、南日岛→兴化军、琅岐→福州
    expect(inFace('quanzhou-fujian', [118.12, 24.48])).toBe(true);
    expect(inFace('zhangzhou', [117.42, 23.68])).toBe(true);
    expect(inFace('xinghua', [119.48, 25.22])).toBe(true);
    expect(inFace('fuzhou-fujian', [119.61, 26.09])).toBe(true);
    for (const [, slug] of FUJIAN) expect(inFace(slug, [119.58, 23.57]), slug).toBe(false);
    const clip = readJson(repo, sidecarOf('tingzhou')).clip as Json;
    const ceded = clip.ceded_to_existing_km2 as Record<string, number>;
    expect(ceded['piece:northern-song-tan-jn-qianzhou-1111']).toBeGreaterThan(2);
  });

  it('@m1 Fujian faces do not overlap each other or other 1111 Song tan faces', () => {
    const others = song.features.filter(
      (f) => !FJ.test(f.properties.id) && f.properties.vf === 1111,
    );
    for (let i = 0; i < fj.length; i++) {
      const a = fj[i]!;
      for (const b of [...fj.slice(i + 1), ...others])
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
        const rel = sidecarOf(FUJIAN[0]![1]);
        const sc = readJson(root, rel);
        delete sc.spot_check;
        writeFileSync(join(root, rel), JSON.stringify(sc));
      },
      (root) => expect(provenance(root)).toMatch(/spot_check|vertex_method|抽查/),
    );
    withCopy(
      (root) => {
        const rel = sidecarOf(FUJIAN[1]![1]);
        const sc = readJson(root, rel);
        sc.spot_check = { ...(sc.spot_check as Json), passed: 29 };
        writeFileSync(join(root, rel), JSON.stringify(sc));
      },
      (root) => expect(provenance(root)).not.toBe(''),
    );
  });
});
