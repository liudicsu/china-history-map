import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  area,
  bbox,
  booleanPointInPolygon,
  difference,
  featureCollection,
  intersect,
} from '@turf/turf';
import { describe, expect, it } from 'vitest';
import { loadTerritoryPieces } from '../../scripts/lib/regimes';
import {
  checkCctsVertexProvenance,
  checkPieceClaims,
  checkTanAtlasPieces,
} from '../../scripts/validate/territory';

/**
 * TR-49：北宋 1111 永兴军路（m0525）21 面 + 秦凤路（m0526）24 面，主值由 ikcest z9 升为
 * CCTS ad1111 z12 重描（fid 92–136、piece id 不变），旧几何留 `-pre-tr49` claim。
 * fid 92 / 137 的 TR-40 河界不动；成州 CHGIS 治所点在谭图州界外（TR-37 OPEN）。
 * 接缝（负责人裁定 2026-11-07）：92|137 之间的 CCTS 府州墨线图斑空洞并入 fid 137（旧几何全保留、
 * 另留 -pre-tr49 claim）；宋夏缝按西夏墨线图斑补入西夏裁前面（见 ikcest-m0538 sidecar trace.tr49）。
 */
const repo = resolve(__dirname, '../..');
const DIR = 'data-src/regimes/territory';
const songPath = `${DIR}/pieces-tan-northern-song.geojson`;
const up = `${DIR}/upstream/tan-atlas`;
const claimsPath = `${up}/claims/pieces-tan-northern-song-claims.geojson`;
type Json = Record<string, unknown>;
interface Feature {
  type: 'Feature';
  properties: {
    id: string;
    geomRef: { fid: number };
    claimOf?: string;
    claims?: Json[];
    sources: Json[];
  };
  geometry: unknown;
}
const readFc = (root: string, rel: string) =>
  JSON.parse(readFileSync(join(root, rel), 'utf8')) as { features: Feature[] };
const readJson = (root: string, rel: string) =>
  JSON.parse(readFileSync(join(root, rel), 'utf8')) as Json;
const song = readFc(repo, songPath);
const claims = readFc(repo, claimsPath);
const F137 = 'piece:northern-song-tan-m051b-fuzhou-fengzhou-1111';
const XIA = 'piece:western-xia-tan-m0538-1111';
const xiaClaimsPath = `${up}/claims/pieces-tan-western-xia-claims.geojson`;
const SX = /^piece:northern-song-tan-m052[56]-/;
const faces = song.features.filter((f) => SX.test(f.properties.id));
const errors = (xs: { level: string; message: string }[]) =>
  xs.filter((x) => x.level === 'error').map((x) => x.message);
const gcpOf = (f: Feature) => /gcpFile=([^;]+)/.exec(String(f.properties.sources[0]!.locator))![1]!;
const withCopy = (mutate: (root: string) => void, fn: (root: string) => void) => {
  const root = mkdtempSync(join(tmpdir(), 'chm-tr49-sx-'));
  try {
    cpSync(join(repo, DIR), join(root, DIR), { recursive: true });
    mutate(root);
    fn(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
};
const km2 = (g: unknown) => area(g as never) / 1e6;
const overlapKm2 = (a: Feature, b: Feature) => {
  const [ax0, ay0, ax1, ay1] = bbox(a as never);
  const [bx0, by0, bx1, by1] = bbox(b as never);
  if (!(ax0 <= bx1 && bx0 <= ax1 && ay0 <= by1 && by0 <= ay1)) return 0;
  const g = intersect(featureCollection([a as never, b as never]));
  return g ? km2(g) : 0;
};

describe('@m1 TR-49 北宋1111永兴军/秦凤 CCTS ad1111 z12', () => {
  it('45 faces keep ids and fids 92–136; locator → CCTS z12 sidecar with measured checks', () => {
    expect(faces).toHaveLength(45);
    expect(faces.map((f) => f.properties.geomRef.fid).sort((a, b) => a - b)).toEqual(
      Array.from({ length: 45 }, (_, i) => i + 92),
    );
    for (const f of faces) {
      const loc = String(f.properties.sources[0]!.locator);
      expect(loc, f.properties.id).toContain('ccts-wmts=ad1111;z=12;');
      expect(loc, f.properties.id).not.toContain('ikcest-tan-raster');
      const sc = readJson(repo, gcpOf(f));
      expect(sc.vertex_method, f.properties.id).toBe('program-generated');
      expect(sc.spot_check, f.properties.id).toMatchObject({
        sampled: 30,
        passed: 30,
        result: 'pass',
      });
      expect(sc.grid_edge_check, f.properties.id).toMatchObject({ result: 'pass', off_ink_km: 0 });
      expect((sc.grid_edge_check as Json).raw_km as number, f.properties.id).toBeLessThan(1);
      expect((sc.residuals as unknown[]).length, f.properties.id).toBe(sc.gcp_count);
      const kv = Object.fromEntries(loc.split(';').map((x) => x.split('=') as [string, string]));
      expect(Number(kv.gcp)).toBe(sc.gcp_count);
      expect(Number(kv.rms_m)).toBe(sc.rms_m);
    }
  });

  it('every face keeps a -pre-tr49 school:source claim of its old ikcest geometry; old claims kept', () => {
    const old = claims.features.filter((f) => f.properties.id.endsWith('-pre-tr49'));
    // 45 个升级面 + fid 137（TR-49 接缝），恰好各一个，别无他面
    expect(old.map((q) => q.properties.claimOf).sort()).toEqual(
      [...faces.map((f) => f.properties.id), F137].sort(),
    );
    for (const f of faces) {
      const p = f.properties;
      const c = old.find((q) => q.properties.claimOf === p.id);
      expect(c, p.id).toBeDefined();
      expect(String(c!.properties.sources[0]!.locator)).toContain('ikcest-tan-raster=m052');
      const ref = p.claims?.find((x) => String(x.id).endsWith('-geometry-pre-tr49'));
      expect(ref?.school, p.id).toBe('source');
      expect((ref?.value as Json).pieceId, p.id).toBe(c!.properties.id);
    }
    const jz = faces.find((f) => f.properties.geomRef.fid === 111)!;
    expect(jz.properties.claims?.map((c) => c.id)).toContain(
      'northern-song-tan-jingzhao-1111-geometry-preclip',
    );
    const items = loadTerritoryPieces(repo).items;
    expect(errors(checkPieceClaims(items, repo))).toEqual([]);
    expect(errors(checkTanAtlasPieces(items, repo))).toEqual([]);
    expect(errors(checkCctsVertexProvenance(items, repo))).toEqual([]);
  });

  it('TR-40: fid 137 keeps all old geometry (+ TR-49 seam hole only), fid 92 keeps 麟州 seat; CHGIS seats inside except 成州 (OPEN)', () => {
    const f92 = faces.find((f) => f.properties.geomRef.fid === 92)!;
    expect(booleanPointInPolygon([110.4821, 38.9495], f92.geometry as never)).toBe(true);
    const f137 = song.features.find((f) => f.properties.geomRef.fid === 137)!;
    expect(String(f137.properties.sources[0]!.locator)).toContain('ikcest-tan-raster=m051b');
    const ids137 = f137.properties.claims!.map((c) => String(c.id));
    for (const k of ['-pre-tr40', '-pre-tr40-hb', '-pre-tr40a', '-pre-tr49'])
      expect(
        ids137.some((c) => c.endsWith(`-geometry${k}`)),
        k,
      ).toBe(true);
    const old137 = claims.features.find((q) => q.properties.id === `${F137}-pre-tr49`)!;
    expect(old137.properties.claimOf).toBe(F137);
    // 旧几何（含 TR-40 沿河界条带）一点不丢：旧面 − 新面 ≈ 0
    const kept = intersect(featureCollection([old137 as never, f137 as never]));
    expect(km2(old137) - (kept ? km2(kept) : 0)).toBeLessThan(0.01);
    // 新增只有 sidecar 记录的 92|137 空洞，且落在记录的 bbox 内，不与 fid 92 重叠
    const sc051b = readJson(repo, gcpOf(f137)) as { trace: { tr49: Json } };
    const tr49 = sc051b.trace.tr49;
    const added = difference(featureCollection([f137 as never, old137 as never]))!;
    expect(km2(added)).toBeCloseTo((tr49.ink_unit_gain_km2 as Record<string, number>).fid92!, 1);
    const [x0, y0, x1, y1] = tr49.bbox as number[];
    const [a0, b0, a1, b1] = bbox(added);
    expect([a0 >= x0! - 1e-4, b0 >= y0! - 1e-4, a1 <= x1! + 1e-4, b1 <= y1! + 1e-4]).toEqual([
      true,
      true,
      true,
      true,
    ]);
    expect(overlapKm2(f137, f92)).toBeLessThan(0.01);
    expect(String(f137.properties.sources[1]!.locator)).toContain('ccts-wmts=ad1111;z=12;');
    expect(String(f137.properties.sources[1]!.locator)).toContain('#trace.tr49');
    const seats: Record<number, [number, number]> = {
      93: [110.256, 37.5009],
      94: [107.8504, 36.9902],
      95: [108.7643, 36.8217],
      96: [109.4848, 36.5857],
      97: [107.2991, 36.5741],
      98: [110.1667, 36.0488],
      99: [107.8745, 36.0092],
      100: [109.3672, 35.9956],
      101: [107.9226, 35.5014],
      102: [109.2575, 35.5837],
      103: [110.8554, 34.9118],
      104: [108.078, 35.0397],
      105: [110.3323, 34.8351],
      106: [109.939, 34.7972],
      107: [108.9715, 34.9133],
      108: [111.145, 34.7961],
      109: [109.7619, 34.5153],
      110: [110.8682, 34.5209],
      111: [108.9372, 34.318],
      112: [109.9325, 33.8699],
      113: [104.8787, 36.197],
      114: [101.7852, 36.6185],
      115: [106.2712, 36.5718],
      116: [101.9861, 36.0342],
      117: [105.5582, 36.3686],
      118: [102.3981, 36.4815],
      119: [106.28, 36.0069],
      120: [103.8471, 36.047],
      121: [107.1594, 35.9028],
      122: [101.4287, 35.8883],
      123: [105.7267, 35.5213],
      124: [106.6974, 35.53],
      125: [103.3458, 35.4239],
      126: [107.3521, 35.35],
      127: [103.8588, 35.3766],
      128: [104.6362, 34.9984],
      129: [106.8544, 34.895],
      130: [105.7199, 34.5812],
      131: [107.3894, 34.5237],
      132: [103.3508, 34.6882],
      133: [104.0302, 34.4365],
      135: [106.6472, 33.9644],
      136: [104.9455, 33.3801],
    };
    for (const f of faces) {
      const fid = f.properties.geomRef.fid;
      if (fid === 92 || fid === 134) continue;
      expect(booleanPointInPolygon(seats[fid]!, f.geometry as never), `fid ${fid} 治所`).toBe(true);
    }
    const f134 = faces.find((f) => f.properties.geomRef.fid === 134)!;
    expect(booleanPointInPolygon([105.1221, 34.092], f134.geometry as never)).toBe(false);
  });

  it('areas match the reviewed TR-49 table; no overlap within batch or with other 1111 tan faces', () => {
    const expected = readJson(repo, `${up}/tr49-areas.json`) as Record<string, number>;
    expect(Object.keys(expected)).toHaveLength(45);
    const others = song.features.filter(
      (f) => !SX.test(f.properties.id) && (f.properties as Json).vf === 1111,
    );
    for (let i = 0; i < faces.length; i++) {
      const a = faces[i]!;
      const fid = String(a.properties.geomRef.fid);
      expect(km2(a), fid).toBeCloseTo(expected[fid]!, 3);
      for (const b of [...faces.slice(i + 1), ...others])
        expect(overlapKm2(a, b), `${fid}×${b.properties.geomRef.fid}`).toBeLessThan(0.01);
    }
  });

  it('宋夏接缝：西夏裁前面只增不减，旧裁前面留 -pre-tr49 claim，CCTS 来源与 sidecar 记录一致', () => {
    const xc = readFc(repo, xiaClaimsPath);
    const pre = xc.features.find((q) => q.properties.id === `${XIA}-preclip`)!;
    const old = xc.features.find((q) => q.properties.id === `${XIA}-pre-tr49`)!;
    expect(old.properties.claimOf).toBe(XIA);
    const kept = intersect(featureCollection([old as never, pre as never]));
    expect(km2(old) - (kept ? km2(kept) : 0)).toBeLessThan(0.01);
    const sc = readJson(repo, `${up}/ikcest-m0538-western-xia-gcp.json`) as {
      trace: { tr49: { gain_km2: number; seams: { gate: number; filled_km2: number }[] } };
    };
    const tr49 = sc.trace.tr49;
    expect(tr49.seams.map((x) => x.gate)).toEqual([2, 3, 4, 5]);
    expect(tr49.seams.reduce((s, x) => s + x.filled_km2, 0)).toBeCloseTo(tr49.gain_km2, 2);
    expect(km2(pre) - km2(old)).toBeCloseTo(tr49.gain_km2, 0);
    const xia = readFc(repo, `${DIR}/pieces-tan-western-xia.geojson`).features.find(
      (f) => f.properties.id === XIA,
    )!;
    const ref = xia.properties.claims!.find(
      (c) => c.id === 'western-xia-tan-m0538-1111-geometry-pre-tr49',
    )!;
    expect([ref.school, (ref.value as Json).pieceId]).toEqual(['source', `${XIA}-pre-tr49`]);
    expect(String(xia.properties.sources[1]!.locator)).toContain('ccts-wmts=ad1111;z=12;');
    // 宋界外不补进宋：本批新面不与西夏重叠
    for (const f of faces) expect(overlapKm2(f, xia), f.properties.id).toBeLessThan(0.01);
  });

  it('negative: failed spot / missing pre-tr49 claim / locator rms mismatch → ERROR', () => {
    const f = faces[0]!;
    withCopy(
      (root) => {
        const sc = readJson(root, gcpOf(f));
        sc.spot_check = { ...(sc.spot_check as object), passed: 29, result: 'fail' };
        writeFileSync(join(root, gcpOf(f)), JSON.stringify(sc));
      },
      (root) =>
        expect(
          errors(checkCctsVertexProvenance(loadTerritoryPieces(root).items, root)).join('\n'),
        ).toMatch(/spot/),
    );
    withCopy(
      (root) => {
        const fc = readFc(root, claimsPath);
        fc.features = fc.features.filter((q) => q.properties.id !== `${f.properties.id}-pre-tr49`);
        writeFileSync(join(root, claimsPath), JSON.stringify(fc));
      },
      (root) =>
        expect(
          errors(checkPieceClaims(loadTerritoryPieces(root).items, root)).length,
        ).toBeGreaterThan(0),
    );
    for (const pid of [F137, XIA])
      withCopy(
        (root) => {
          const rel = pid === XIA ? xiaClaimsPath : claimsPath;
          const fc = readFc(root, rel);
          fc.features = fc.features.filter((q) => q.properties.id !== `${pid}-pre-tr49`);
          writeFileSync(join(root, rel), JSON.stringify(fc));
        },
        (root) =>
          expect(
            errors(checkPieceClaims(loadTerritoryPieces(root).items, root)).join('\n'),
            pid,
          ).toContain(`${pid}-pre-tr49`),
      );
    withCopy(
      (root) => {
        const sc = readJson(root, gcpOf(f));
        sc.rms_m = (sc.rms_m as number) + 5;
        writeFileSync(join(root, gcpOf(f)), JSON.stringify(sc));
      },
      (root) =>
        expect(
          errors(checkTanAtlasPieces(loadTerritoryPieces(root).items, root)).length,
        ).toBeGreaterThan(0),
    );
  });
});
