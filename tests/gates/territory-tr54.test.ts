import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import jsts from 'jsts';
import { gunzipSync } from 'node:zlib';
import type { JstsGeometry } from 'jsts';
import { describe, expect, it } from 'vitest';
import { exactSphericalAreaKm2 } from '../../scripts/build/territory-clip-chgis-by-tan';
import { loadTerritoryPieces } from '../../scripts/lib/regimes';
import {
  checkCctsVertexProvenance,
  checkPieceClaims,
  checkPieceOverlaps,
  checkTanAtlasPieces,
  PIECE_OVERLAP_TOLERANCE_DEG2,
  type ValidPiece,
} from '../../scripts/validate/territory';

/**
 * TR-54：只把 4 处归州旧 gapfill 条带按同层 ad1111 z12 路界墨重新分配给夔州 / 施州。
 * 不预填旧档案8.079 km²；不动三面union真外环，不填既有发丝缝，不推广TR52特批。
 * 1/2/3→25，4→79；第3处止30.884843，严格不触夔/施/归三岔口。
 */
const repo = resolve(__dirname, '../..');
const DIR = 'data-src/regimes/territory';
const UP = `${DIR}/upstream/tan-atlas`;
const TAN = `${DIR}/pieces-tan-northern-song.geojson`;
const CLAIMS = `${UP}/claims/pieces-tan-northern-song-claims.geojson`;
const SC = `${UP}/ad1111-kuishi-gui-tr54-gcp.json`;
const ARCHIVE = `${UP}/tr54-kuishi-gui-seam.geojson`;
const IDS = [
  'piece:northern-song-tan-sc-kuizhou-1111',
  'piece:northern-song-tan-sc9-shizhou-1111',
  'piece:northern-song-tan-jh-guizhou-jinghu-1111',
];
const FIDS = [25, 79, 292];
type Json = Record<string, unknown>;
type Pos = [number, number];
interface Geometry {
  type: string;
  coordinates: unknown;
}
interface Feature {
  type: string;
  properties: Json & { id?: string; kind?: string; case?: number; target_fid?: number };
  geometry: Geometry;
}
interface Fc {
  features: Feature[];
}
const read = (rel: string) => JSON.parse(readFileSync(join(repo, rel), 'utf8')) as Fc;
const sc = JSON.parse(readFileSync(join(repo, SC), 'utf8')) as Json;
const song = read(TAN),
  claims = read(CLAIMS),
  arc = read(ARCHIVE);
const byId = (fc: Fc, id: string) => {
  const f = fc.features.find((f) => f.properties.id === id);
  if (!f) throw new Error(`missing ${id}`);
  return f;
};
const old = IDS.map((id) => byId(claims, `${id}-pre-tr54`));
const current = IDS.map((id) => byId(song, id));
const J = (g: unknown) => new jsts.io.GeoJSONReader().read(g);
interface JX {
  getNumGeometries(): number;
  getGeometryN(i: number): JstsGeometry;
  getDimension(): number;
  getExteriorRing(): JstsGeometry;
  getBoundary(): JstsGeometry;
  getLength(): number;
}
const jx = (g: JstsGeometry) => g as unknown as JstsGeometry & JX;
const parts = (g: JstsGeometry): JstsGeometry[] => {
  if (g.isEmpty()) return [];
  if (!/Multi|Collection/.test(g.getGeometryType())) return [g];
  return Array.from({ length: jx(g).getNumGeometries() }, (_, i) => jx(g).getGeometryN(i)).flatMap(
    parts,
  );
};
const area = (g: JstsGeometry): number =>
  parts(g).reduce(
    (s, p) =>
      s +
      (jx(p).getDimension() === 2
        ? exactSphericalAreaKm2(new jsts.io.GeoJSONWriter().write(p) as never)
        : 0),
    0,
  );
const union = (fs: Feature[]) => fs.map((f) => J(f.geometry)).reduce((a, b) => a.union(b));
const outer = (g: JstsGeometry) =>
  parts(g)
    .map((p) => jx(p).getExteriorRing())
    .reduce((a, b) => a.union(b));
const hausdorff = (a: JstsGeometry, b: JstsGeometry) =>
  (
    jsts as unknown as {
      algorithm: {
        distance: {
          DiscreteHausdorffDistance: { distance(a: JstsGeometry, b: JstsGeometry): number };
        };
      };
    }
  ).algorithm.distance.DiscreteHausdorffDistance.distance(a, b);
const U = union(old);
const transfers = arc.features.filter((f) => f.properties.kind === 'transfer');
const windows = arc.features.filter((f) => f.properties.kind === 'window');
const W = union(windows);
const err = (xs: { level: string; message: string }[]) =>
  xs.filter((x) => x.level === 'error').map((x) => x.message);
const valid = (fs: Feature[]): ValidPiece[] =>
  fs.map(
    (f) =>
      ({
        id: f.properties.id,
        regimeId: f.properties.regimeId,
        vf: f.properties.vf,
        vt: f.properties.vt,
        located: {
          file: TAN,
          path: '$.features',
          value: { props: f.properties, geometry: f.geometry },
        },
      }) as unknown as ValidPiece,
  );

/** 数值守恒误差守卫0.1m²（并非新增面积许可）：真增益/让出与平面面积同时检查。
 * 本数据old−new 6.86e-18 deg²、1.61e-10 km²，仅浮点退化三角；外环HD必须严格0。
 */
function seamIssues(fs: Feature[]): string[] {
  const xs: string[] = [];
  const v = union(fs);
  const gain = v.difference(U),
    loss = U.difference(v);
  if (gain.getArea() > 1e-14 || area(gain) > 1e-7) xs.push('union gain');
  if (loss.getArea() > 1e-14 || area(loss) > 1e-7) xs.push('union loss');
  if (hausdorff(outer(U), outer(v)) !== 0) xs.push('outer moved');
  for (let i = 0; i < 3; i++) {
    const before = J(old[i]!.geometry),
      after = J(fs[i]!.geometry);
    for (const g of [after.difference(before), before.difference(after)])
      if (g.difference(W).getArea() > 1e-14) xs.push(`outside four windows ${FIDS[i]}`);
    if (fs[i]!.properties.vf !== 1111 || fs[i]!.properties.vt !== 1111) xs.push('wrong year');
    if ((fs[i]!.properties.geomRef as Json).fid !== FIDS[i]) xs.push('wrong fid');
  }
  if (err(checkPieceOverlaps(valid(fs))).length) xs.push('overlap');
  // 每面逐一核对完整链 old + 对应transfer - 让出transfer = current，不能只看union。
  const expected = old.map((f) => J(f.geometry));
  for (const t of transfers) {
    const k = t.properties.target_fid === 25 ? 0 : 1;
    expected[k] = expected[k]!.union(J(t.geometry));
    expected[2] = expected[2]!.difference(J(t.geometry));
  }
  for (let i = 0; i < 3; i++) {
    const a = J(fs[i]!.geometry),
      b = expected[i]!;
    if (a.difference(b).getArea() > 1e-14 || b.difference(a).getArea() > 1e-14)
      xs.push(`wrong transfer ${FIDS[i]}`);
  }
  return xs;
}
const translate = (f: Feature, dx: number, dy: number): Feature => {
  const rec = (c: unknown): unknown => {
    const a = c as unknown[];
    return typeof a[0] === 'number' ? [Number(a[0]) + dx, Number(a[1]) + dy] : a.map(rec);
  };
  return { ...f, geometry: { ...f.geometry, coordinates: rec(f.geometry.coordinates) } };
};
function evidenceIssues(s: Json): string[] {
  const xs = [];
  if (s.layer !== 'ad1111' || s.zoom !== 12) xs.push('layer/year');
  if (!String(s.year_semantics).includes('推定')) xs.push('year disclosure');
  if (!String(s.gcp_kind).includes('不是地理配准精度')) xs.push('precision disclosure');
  if (s.vertex_method !== 'program-generated') xs.push('vertex method');
  const spot = (s.spot_check ?? {}) as Json;
  if (spot.sampled !== 30 || spot.passed !== 30 || spot.result !== 'pass') xs.push('spot check');
  const res = s.residuals as Json[] | undefined;
  if (!res?.length || res.length !== s.gcp_count) xs.push('residual count');
  if (
    res?.length &&
    Math.abs(
      Math.sqrt(res.reduce((a, r) => a + Number(r.snap_m) ** 2, 0) / res.length) - Number(s.rms_m),
    ) > 0.05
  )
    xs.push('RMS');
  return xs;
}

describe('@m1 territory data: TR54 夔/施—归四处内部共界', () => {
  it('@m1 exact union preserved; true outer Hausdorff 0; all transfers bound to four source windows', () => {
    expect(seamIssues(current)).toEqual([]);
    const V = union(current);
    expect(hausdorff(outer(U), outer(V))).toBe(0);
    expect(area(V.difference(U))).toBe(0);
    expect(area(U.difference(V))).toBeLessThan(1e-7);
    expect(Math.abs(area(V) - area(U))).toBeLessThan(1e-7);
    expect(J(current[0]!.geometry).intersection(J(current[2]!.geometry)).getArea()).toBeLessThan(
      PIECE_OVERLAP_TOLERANCE_DEG2,
    );
  });
  it('@m1 precise per-face chain and areas; not blindly transferring old 8.079 km²', () => {
    const delta = current.map(
      (f, i) => exactSphericalAreaKm2(f.geometry) - exactSphericalAreaKm2(old[i]!.geometry),
    );
    expect(delta[0]).toBeCloseTo(4.332959, 5);
    expect(delta[1]).toBeCloseTo(1.659948, 5);
    expect(delta[2]).toBeCloseTo(-5.992907, 5);
    // 面积和含double-count，union才是守恒对象；旧25×292阈值下重叠略减约0.26m²，须单列扣掉，不抬容差。
    const overlapSum = (fs: Feature[]) =>
      [
        [0, 1],
        [0, 2],
        [1, 2],
      ].reduce(
        (sum, [i, j]) => sum + area(J(fs[i!]!.geometry).intersection(J(fs[j!]!.geometry))),
        0,
      );
    expect(
      Math.abs(delta.reduce((a, b) => a + b, 0) - (overlapSum(current) - overlapSum(old))),
    ).toBeLessThan(1e-7);
    expect(transfers.map((f) => f.properties.target_fid)).toEqual([25, 25, 25, 79]);
    expect(transfers.map((f) => exactSphericalAreaKm2(f.geometry))).toEqual(
      expect.arrayContaining([
        expect.closeTo(1.674227, 5),
        expect.closeTo(0.731713, 5),
        expect.closeTo(1.927019, 5),
        expect.closeTo(1.659948, 5),
      ]),
    );
    const third = arc.features.find(
      (f) => f.properties.kind === 'new_chain' && f.properties.case === 3,
    )!;
    expect(Math.min(...(third.geometry.coordinates as Pos[]).map((p) => p[1]))).toBeGreaterThan(
      30.88,
    );
    expect(third.properties.target_fid).toBe(25);
    // 第一处北端短臂邻房州226：界型不是全弧夔州路/荆湖北路。
    // 只归还原归州gapfill中源墨西侧的夔州面积；不得误切或重描房州。
    const fang = byId(song, 'piece:northern-song-tan-jxn-fangzhou-1111');
    expect(createHash('sha256').update(JSON.stringify(fang)).digest('hex')).toBe(
      'c793bf884c90b3031f7dab7e8d98e8f4c6a4f075008fc6451aa0a71f8ba6ed3e',
    );
    for (const t of transfers) {
      expect(J(t.geometry).intersection(J(fang.geometry)).getArea()).toBe(0);
    }
    expect(String(sc.line_semantics)).toContain('京西南路');
    expect(String(sc.line_semantics)).toContain('房州226');
  });
  it('@m1 claims, legacy locator/tier and supplementary source evidence remain complete', () => {
    expect(checkPieceClaims(loadTerritoryPieces(repo).items, repo)).toEqual([]);
    expect(err(checkTanAtlasPieces(loadTerritoryPieces(repo).items, repo))).toEqual([]);
    for (let i = 0; i < 3; i++) {
      const f = current[i]!,
        c = old[i]!;
      expect(c.properties.claimOf).toBe(f.properties.id);
      expect(c.properties.geomRef).toBeUndefined();
      expect((f.properties.sources as Json[])[0]).toEqual((c.properties.sources as Json[])[0]);
      expect(String((f.properties.sources as Json[])[1]!.locator)).toContain(`gcpFile=${SC};`);
      const cl = (f.properties.claims as Json[]).find((p) =>
        String(p.id).endsWith('-geometry-pre-tr54'),
      )!;
      expect([cl.school, cl.method, cl.field]).toEqual(['source', 'derived', 'geometry']);
    }
    // 额外以补充source作为首source跑既有侧车/顶点溯源门禁，避免只验证旧source0。
    const items = loadTerritoryPieces(repo)
      .items.filter((p) => IDS.includes(String(p.value.props.id)))
      .map((p) => ({
        ...p,
        value: {
          ...p.value,
          props: { ...p.value.props, sources: [(p.value.props.sources as Json[])[1]] },
        },
      }));
    expect(err(checkTanAtlasPieces(items, repo))).toEqual([]);
    expect(err(checkCctsVertexProvenance(items, repo))).toEqual([]);
    expect(evidenceIssues(sc)).toEqual([]);
  });
  it('@m1 CHGIS all years / other-regime pieces and claims unchanged by hash; no reclip output churn', () => {
    const q = sc.qc as Json;
    const files = q.unchanged_files as Json[];
    expect(files.length).toBeGreaterThanOrEqual(8);
    for (const f of files) {
      expect(f.equal, String(f.file)).toBe(true);
      // TR55 legitimately re-clips Song CHGIS after this historical TR54 snapshot.
      // Keep TR54's exact original full-byte hashes against preserved predecessor bytes;
      // current source→removed/current chains for ALL affected years are tested by TR55.
      const snapshots = JSON.parse(
        readFileSync(join(repo, 'docs/review/tr55/predecessor/manifest.json'), 'utf8'),
      ) as Json[];
      const predecessor = snapshots.find((m) => m.file === f.file);
      const bytes = predecessor
        ? gunzipSync(readFileSync(join(repo, String(predecessor.predecessor_archive))))
        : readFileSync(join(repo, String(f.file)));
      const hash = createHash('sha256').update(bytes).digest('hex');
      expect(hash, String(f.file)).toBe(f.sha256);
    }
    expect(files.some((f) => f.file === `${DIR}/pieces-chgis-northern-song.geojson`)).toBe(true);
    expect(Number(q.gain_km2)).toBe(0);
    expect(Number(q.outer_hausdorff_deg)).toBe(0);
  });
  it('@m1 negative: moved / outward / out-of-window / excessive / overlapping geometry rejected', () => {
    for (const [dx, dy] of [
      [0.01, 0],
      [0, 0.01],
      [-0.05, -0.05],
    ]) {
      const fs = [translate(current[0]!, dx!, dy!), current[1]!, current[2]!];
      expect(seamIssues(fs).length).toBeGreaterThan(0);
      expect(seamIssues(fs)).toContain('outer moved');
    }
    // donor未扣/重复受领，二者union可不变，但重叠和逐面链必报。
    const noCede = [current[0]!, current[1]!, { ...current[2]!, geometry: old[2]!.geometry }];
    expect(seamIssues(noCede)).toContain('overlap');
    expect(seamIssues(noCede)).toContain('wrong transfer 292');
    // 丢掉施州获领的整个新分量：不容借口保外界而默许旧缝面积变化。
    const lost = [current[0]!, { ...current[1]!, geometry: old[1]!.geometry }, current[2]!];
    expect(seamIssues(lost)).toContain('union loss');
    expect(seamIssues(lost)).toContain('wrong transfer 79');
    // 把四处全交夔州（过量/错属）：union不变也必须失败。
    const excessive = [
      {
        ...current[0]!,
        geometry: new jsts.io.GeoJSONWriter().write(
          J(current[0]!.geometry).union(J(transfers[3]!.geometry)),
        ) as Geometry,
      },
      { ...current[1]!, geometry: old[1]!.geometry },
      current[2]!,
    ];
    expect(seamIssues(excessive)).toContain('wrong transfer 25');
  });
  it('@m1 negative: wrong year, source precision/year disclosure or missing/failed trace evidence', () => {
    const fs = structuredClone(current);
    fs[0]!.properties.vf = 1112;
    expect(seamIssues(fs)).toContain('wrong year');
    for (const [key, value, msg] of [
      ['layer', 'ad1189', 'layer/year'],
      ['year_semantics', '1111已核实', 'year disclosure'],
      ['gcp_kind', '635 independent GCPs, 2.9m registration', 'precision disclosure'],
      ['vertex_method', undefined, 'vertex method'],
      ['spot_check', undefined, 'spot check'],
      ['spot_check', { sampled: 30, passed: 29, result: 'fail' }, 'spot check'],
      ['residuals', [], 'residual count'],
      ['rms_m', 100, 'RMS'],
    ] as [string, unknown, string][]) {
      const s = { ...sc, [key]: value };
      expect(evidenceIssues(s)).toContain(msg);
    }
  });
});
