import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { area, bbox, booleanPointInPolygon, featureCollection, intersect } from '@turf/turf';
import { loadTerritoryPieces } from '../../scripts/lib/regimes';
import { checkCctsVertexProvenance, checkPieceClaims } from '../../scripts/validate/territory';

/**
 * TR-43：北宋 1111 两浙路 CCTS ad1111 z12 谭图面（fid 252–265）。
 * 州名据 CCTS 州域注记（苏州 / 润州 / 睦州 1111 仍旧名；无江阴军注记，不设）；14 州均有 CHGIS 1111 治所。
 * 面积为入库几何（turf 球面，容差 0.5%）。
 */
const repo = resolve(__dirname, '../..');
const DIR = 'data-src/regimes/territory';
const SONG_TAN = `${DIR}/pieces-tan-northern-song.geojson`;
const UP_TAN = `${DIR}/upstream/tan-atlas`;
const LZ = /^piece:northern-song-tan-lz-[a-z-]+-1111$/;
const lzId = (slug: string) => `piece:northern-song-tan-lz-${slug}-1111`;

/** [fid, slug, 州名, 谭图注记, km²（turf）, CHGIS v6 1111 治所] */
export const LIANGZHE: [number, string, string, string, number, [number, number] | null][] = [
  [252, 'hangzhou', '杭州', '杭州', 7887.9, [119.74141229298289, 30.20812480586068]],
  [253, 'suzhou-liangzhe', '苏州', '蘇州', 5490.2, [120.74291600126185, 31.33951496245528]],
  [254, 'runzhou', '润州', '潤州', 3056.9, [119.55776409794231, 31.95948537626859]],
  [255, 'huzhou', '湖州', '湖州', 6388.9, [119.8877914699119, 30.760142568711547]],
  [256, 'changzhou', '常州', '常州', 6981.2, [120.06075372822066, 31.616639264166587]],
  [257, 'xiuzhou', '秀州', '秀州', 9348.6, [121.13076984599165, 30.886472560704355]],
  [258, 'yuezhou', '越州', '越州', 9065.2, [120.68455533056567, 29.80224484645295]],
  [259, 'mingzhou', '明州', '明州', 5003.9, [121.66953301991778, 29.772789376257023]],
  [260, 'wuzhou', '婺州', '婺州', 9991.5, [119.97273232587821, 29.167852468418804]],
  [261, 'muzhou', '睦州', '睦州', 8360.9, [119.15917067040445, 29.62163176197564]],
  [262, 'taizhou-liangzhe', '台州', '台州', 11137.5, [121.12370266078058, 28.89127455905922]],
  [263, 'wenzhou', '温州', '溫州', 11298.3, [120.48462766125162, 27.922687679051343]],
  [264, 'chuzhou-liangzhe', '处州', '處州', 17543.1, [119.5236279166031, 28.219685843310387]],
  [265, 'quzhou', '衢州', '衢州', 8942.5, [118.68893675766832, 28.93402010446326]],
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
  const root = mkdtempSync(join(tmpdir(), 'chm-tr43-lz-'));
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
const sidecarOf = (slug: string) => `${UP_TAN}/ad1111-lz-${slug}-gcp.json`;
const provenance = (root: string) =>
  errors(checkCctsVertexProvenance(loadTerritoryPieces(root).items, root)).join('\n');

describe('@m1 territory data: 北宋 1111 两浙路 CCTS ad1111 z12 (TR-43)', () => {
  const song = read(repo, SONG_TAN);
  const lz = song.features.filter((f) => LZ.test(f.properties.id));

  it('@m1 Liangzhe faces fid/names/areas/seats as traced', () => {
    expect(lz.length).toBe(LIANGZHE.length);
    for (const [fid, slug, name, label, a, seat] of LIANGZHE) {
      const f = byId(song, lzId(slug))!;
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

  it('@m1 1111 旧名：苏州 / 润州 / 睦州按谭图注记，无江阴军面', () => {
    for (const [slug, label] of [
      ['suzhou-liangzhe', '蘇州'],
      ['runzhou', '潤州'],
      ['muzhou', '睦州'],
    ] as const) {
      const sc = readJson(repo, sidecarOf(slug));
      expect(sc.region, slug).toBe(label);
    }
    expect(song.features.some((f) => /jiangyin/.test(f.properties.id))).toBe(false);
  });

  it('@m1 Liangzhe faces do not overlap each other or other 1111 Song tan faces', () => {
    const others = song.features.filter(
      (f) => !LZ.test(f.properties.id) && f.properties.vf === 1111,
    );
    for (let i = 0; i < lz.length; i++) {
      const a = lz[i]!;
      for (const b of [...lz.slice(i + 1), ...others])
        expect(overlapKm2(a, b), `${a.properties.id} × ${b.properties.id}`).toBeLessThan(0.01);
    }
  });

  it('@m1 claims clean; provenance ok', () => {
    expect(checkPieceClaims(loadTerritoryPieces(repo).items, repo)).toEqual([]);
    expect(provenance(repo)).toBe('');
  });

  it('@m1 negative: sidecar missing spot_check / failed spot → ERROR', () => {
    const slug = LIANGZHE[0]![1];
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
        const rel = sidecarOf(LIANGZHE[1]![1]);
        const sc = readJson(root, rel);
        sc.spot_check = { ...(sc.spot_check as Json), passed: 29 };
        writeFileSync(join(root, rel), JSON.stringify(sc));
      },
      (root) => expect(provenance(root)).not.toBe(''),
    );
  });
});
