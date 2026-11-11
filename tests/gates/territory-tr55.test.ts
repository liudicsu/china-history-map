import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import jsts from 'jsts';
import type { JstsGeometry } from 'jsts';
import { describe, expect, it } from 'vitest';
import { exactSphericalAreaKm2 as ex } from '../../scripts/build/territory-clip-chgis-by-tan';
import { loadTerritoryPieces } from '../../scripts/lib/regimes';
import {
  checkPieceClaims,
  checkCctsVertexProvenance,
  checkTanAtlasPieces,
} from '../../scripts/validate/territory';
type Json = Record<string, unknown>;
interface Geometry {
  type: string;
  coordinates: unknown;
}
interface Feature {
  type: string;
  properties: Json & { id?: string; kind?: string };
  geometry: Geometry;
}
interface Fc {
  features: Feature[];
}
const root = resolve(__dirname, '../..'),
  DIR = 'data-src/regimes/territory',
  UP = DIR + '/upstream/tan-atlas',
  TAN = DIR + '/pieces-tan-northern-song.geojson',
  SC = UP + '/ad1111-gn-gui-tr55-gcp.json',
  AR = UP + '/tr55-guizhou-east.geojson',
  ID = 'piece:northern-song-tan-gn-gui-1111';
const read = (p: string) => JSON.parse(readFileSync(join(root, p), 'utf8')) as Json;
const fc = (p: string) => read(p) as unknown as Fc;
const song = fc(TAN),
  claims = fc(UP + '/claims/pieces-tan-northern-song-claims.geojson'),
  arc = fc(AR),
  sc = read(SC);
const current = song.features.find((f) => f.properties.id === ID)!,
  old = claims.features.find((f) => f.properties.id === ID + '-pre-tr55')!;
const byKind = (k: string) => arc.features.find((f) => f.properties.kind === k)!;
const hash = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex');
const J = (g: unknown) => new jsts.io.GeoJSONReader().read(g);
const write = (g: JstsGeometry) => new jsts.io.GeoJSONWriter().write(g) as Geometry;
interface X {
  covers(g: JstsGeometry): boolean;
  getNumGeometries(): number;
  getGeometryN(i: number): JstsGeometry;
  getDimension(): number;
  getBoundary(): JstsGeometry;
  getLength(): number;
}
const x = (g: JstsGeometry) => g as JstsGeometry & X;
const parts = (g: JstsGeometry): JstsGeometry[] =>
  g.isEmpty()
    ? []
    : /Multi|Collection/.test(g.getGeometryType())
      ? Array.from({ length: x(g).getNumGeometries() }, (_, i) => x(g).getGeometryN(i)).flatMap(
          parts,
        )
      : [g];
const area = (g: JstsGeometry): number =>
  parts(g).reduce((a, p) => a + (x(p).getDimension() === 2 ? ex(write(p)) : 0), 0);
const B = J(old.geometry),
  A = J(current.geometry),
  P = J(byKind('source_cell').geometry),
  W = J(byKind('window').geometry),
  G = A.difference(B);
const neighbors = [308, 337].map((fid) =>
  song.features.find((f) => (f.properties.geomRef as Json).fid === fid)!,
);
const N = neighbors.map((f) => J(f.geometry)).reduce((a, b) => a.union(b));
const expected = B.union(P.difference(N));
const issues = (f: Feature, ns = neighbors) => {
  const out: string[] = [],
    a = J(f.geometry),
    g = a.difference(B);
  if (area(B.difference(a)) > 1e-7) out.push('old loss');
  if (g.difference(P).getArea() > 1e-14) out.push('outside source');
  if (a.difference(expected).getArea() > 1e-14 || expected.difference(a).getArea() > 1e-14)
    out.push('source chain');
  if (g.intersection(N).getArea() > 1e-14) out.push('overlap neighbor');
  if (f.properties.vf !== 1111 || f.properties.vt !== 1111) out.push('year');
  const hashes = [
    '77d462d7bc98c22f564966928d312a66a44cd683c7d7db3fd7fdd52940fd45e9',
    'f33d853e10044fc224ed6aed6de7b7e9ab529c178c0d875a3ac453666990ff96',
  ];
  for (let i = 0; i < 2; i++)
    if (hash(ns[i]) !== hashes[i]) out.push('cut neighbor ' + [308, 337][i]);
  return out;
};
const evidence = (s: Json) => {
  const xs: string[] = [],
    r = s.residuals as Json[] | undefined,
    spot = (s.spot_check ?? {}) as Json;
  if (s.layer !== 'ad1111' || s.zoom !== 12) xs.push('source layer');
  if (!String(s.year_semantics).includes('推定')) xs.push('year authority');
  if (
    !String(s.gcp_kind).includes('不是地理配准精度') ||
    !String(s.gcp_kind).includes('NOT independent GCP')
  )
    xs.push('precision');
  if (s.vertex_method !== 'program-generated') xs.push('method');
  if (spot.sampled !== 30 || spot.passed !== 30 || spot.result !== 'pass') xs.push('spot');
  if (!r?.length || r.length !== s.gcp_count) xs.push('residuals');
  if (
    r?.length &&
    Math.abs(
      Math.sqrt(r.reduce((a, p) => a + Number(p.snap_m) ** 2, 0) / r.length) - Number(s.rms_m),
    ) > 0.05
  )
    xs.push('RMS');
  return xs;
};
const errors = (xs: { level: string; message: string }[]) =>
  xs.filter((x) => x.level === 'error').map((x) => x.message);
const shift = (f: Feature, dx: number, dy: number): Feature => {
  const rec = (v: unknown): unknown => {
    const a = v as unknown[];
    return typeof a[0] === 'number' ? [Number(a[0]) + dx, Number(a[1]) + dy] : a.map(rec);
  };
  return { ...f, geometry: { ...f.geometry, coordinates: rec(f.geometry.coordinates) } };
};
describe('@m1 TR55 桂州东部同源细单元补面（非旧洞形、非TR52特批）', () => {
  it('@m1 full old+source chain / areas; no lost cell, neighbor cut, cap or source overflow', () => {
    expect(issues(current)).toEqual([]);
    expect(area(B.difference(A))).toBe(0);
    expect(G.difference(P).getArea()).toBe(0);
    expect(x(G).getBoundary().intersection(x(W).getBoundary()).isEmpty()).toBe(true);
    expect(ex(old.geometry)).toBeCloseTo(16260.869513, 5);
    expect(ex(current.geometry)).toBeCloseTo(19553.155121, 5);
    expect(area(G)).toBeCloseTo(3292.285608, 5);
    expect(ex(byKind('internal_union_gain').geometry)).toBeCloseTo(3078.547518, 5);
    const q = sc.qc as Json;
    expect(Number(q.internal_union_gain_km2) + 213.7380897454233).toBeCloseTo(area(G), 5);
    for (const pt of [
      [110.61, 25.28],
      [110.6, 25.1],
      [110.65, 25.35],
    ]) {
      const p = J({ type: 'Point', coordinates: pt });
      expect(x(A).covers(p), String(pt)).toBe(true);
    }
  });
  it('@m1 new internal river cut ink assignment is not arbitrary original Song hole fill', () => {
    const ink = J(byKind('internal_cut_ink_assignment').geometry),
      raw = J(byKind('raw_source_cell').geometry),
      assembly = B.union(raw.difference(N));
    const geom = write(assembly),
      polys =
        geom.type === 'Polygon'
          ? [geom.coordinates as unknown[]]
          : (geom.coordinates as unknown[][]);
    const rings = polys
      .flatMap((p) => p.slice(1))
      .map((r) => J({ type: 'Polygon', coordinates: [r] }));
    expect(rings).toHaveLength(456);
    const holes = rings.reduce((a, b) => a.union(b));
    expect(holes.difference(ink).getArea()).toBeLessThan(1e-14);
    expect(ink.difference(holes).getArea()).toBeLessThan(1e-14);
    expect(ink.intersection(N).getArea()).toBe(0);
    expect(ink.difference(W).getArea()).toBe(0);
    expect(area(ink)).toBeCloseTo(1.43735444, 6);
    const proof = read('docs/review/tr55/internal-cut-source-proof.json');
    expect(proof.old_gui_interiors).toBe(0);
    expect(proof.new_raw_assembly_holes).toBe(456);
    expect(proof.samples).toBe(13680);
    expect(proof.blue_samples).toBe(13680);
    expect(Number(proof.max_dist_px)).toBeLessThan(3);
    for (const r of proof.records as Json[]) {
      expect(r.samples).toBe(30);
      expect(r.blue_samples).toBe(30);
      expect(Number(r.max_dist_px)).toBeLessThan(3);
    }
    const currentPolys =
      current.geometry.type === 'Polygon'
        ? [current.geometry.coordinates as unknown[]]
        : (current.geometry.coordinates as unknown[][]);
    expect(currentPolys.every((p) => p.length === 1)).toBe(true);
  });
  it('@m1 source/tier/claims and historical primary preserved, new drawing evidence truthful', () => {
    const items = loadTerritoryPieces(root).items;
    expect(checkPieceClaims(items, root)).toEqual([]);
    expect(errors(checkTanAtlasPieces(items, root))).toEqual([]);
    expect(errors(checkCctsVertexProvenance(items, root))).toEqual([]);
    const supplemental = items
      .filter((p) => p.value.props.id === ID)
      .map((p) => ({
        ...p,
        value: {
          ...p.value,
          props: { ...p.value.props, sources: [(p.value.props.sources as Json[])[1]] },
        },
      }));
    expect(errors(checkCctsVertexProvenance(supplemental, root))).toEqual([]);
    expect(errors(checkTanAtlasPieces(supplemental, root))).toEqual([]);
    expect(evidence(sc)).toEqual([]);
    expect(sc.gcp_count).toBe(742);
    expect(sc.rms_m).toBe(24.4);
    expect((current.properties.sources as Json[])[0]).toEqual(
      (old.properties.sources as Json[])[0],
    );
    expect(old.properties.claimOf).toBe(ID);
    expect(old.properties.geomRef).toBeUndefined();
    const pri = read(UP + '/ad1111-gn-gui-gcp.json');
    expect(pri.gcp_count).toBe(2284);
    expect(pri.rms_m).toBe(25.8);
    expect(String(sc.line_semantics)).toContain('蓝色漓江');
    expect(String(sc.line_semantics)).toContain('不作为新州界');
  });
  it('@m1 predecessor full-byte evidence and every other Tan feature unchanged; true exterior proof bound to inputs', () => {
    const inv = read('docs/review/tr55/input-equivalence.json');
    for (const r of inv.other_tan as Json[]) {
      expect(hash(song.features.find((f) => f.properties.id === r.id)), String(r.id)).toBe(
        r.sha256,
      );
    }
    expect(hash(old.geometry)).toBe(inv.old_gui_geometry_sha256);
    for (const m of JSON.parse(
      readFileSync(join(root, 'docs/review/tr55/predecessor/manifest.json'), 'utf8'),
    ) as Json[]) {
      const b = gunzipSync(readFileSync(join(root, String(m.predecessor_archive))));
      expect(createHash('sha256').update(b).digest('hex')).toBe(m.sha256);
    }
    const proof = read('docs/review/tr55/true-exterior-proof.json');
    expect(proof.old_true_exterior_in_source_window_empty).toBe(true);
    expect(proof.gain_outside_old_true_exterior_deg2).toBe(0);
    expect(proof.gain_contact_true_exterior_empty).toBe(true);
    expect(proof.base_tan_sha256).toBe(inv.base_tan_sha256);
    // 证明输入：档案前 N 个源要素（重裁后只在末尾追加实际账本要素，见 proof.archive_sha256_note）
    const arc = read(AR) as { features: Json[] };
    const n = proof.source_feature_count as number;
    expect(n).toBe(6);
    expect(
      createHash('sha256')
        .update(JSON.stringify(arc.features.slice(0, n)))
        .digest('hex'),
    ).toBe(proof.source_features_canonical_sha256);
    const LEDGER_KIND =
      /^(chgis_removed_(1000|1040|1080|1100|1111|1126)|song_actual_union_(gain|loss)|neighbor_year_missing_(1100|1126))$/;
    const tail = arc.features.slice(n);
    expect(tail.length).toBe(10);
    for (const f of tail) {
      const pr = f.properties as Json;
      expect(Object.keys(pr).sort()).toEqual(['kind', 'note', 'year']);
      expect(String(pr.kind)).toMatch(LEDGER_KIND);
    }
  });
  it('@m1 negative: omitted source cell, shifted/outward/excess gain/overlap and neighbor cuts rejected', () => {
    expect(issues({ ...current, geometry: old.geometry })).toContain('source chain');
    for (const [dx, dy] of [
      [0.01, 0],
      [0, 0.01],
      [-0.05, -0.05],
    ])
      expect(issues(shift(current, dx!, dy!)).length).toBeGreaterThan(0);
    const excessive = { ...current, geometry: write(A.union(N)) };
    expect(issues(excessive)).toContain('outside source');
    expect(issues(excessive)).toContain('overlap neighbor');
    for (let i = 0; i < 2; i++) {
      const ns = structuredClone(neighbors);
      ns[i] = shift(ns[i]!, 0.001, 0);
      expect(issues(current, ns)).toContain('cut neighbor ' + [308, 337][i]);
    }
    expect(issues({ ...current, properties: { ...current.properties, vf: 1100 } })).toContain(
      'year',
    );
  });
  it('@m1 negative: wrong source/year/false GCP precision/trace omission rejected', () => {
    for (const [k, v, msg] of [
      ['layer', 'ad1189', 'source layer'],
      ['year_semantics', '1111 verified', 'year authority'],
      ['gcp_kind', '742 independent GCPs accuracy24.4m', 'precision'],
      ['vertex_method', undefined, 'method'],
      ['spot_check', undefined, 'spot'],
      ['residuals', [], 'residuals'],
      ['rms_m', 500, 'RMS'],
    ] as [string, unknown, string][])
      expect(evidence({ ...sc, [k]: v })).toContain(msg);
  });
});
