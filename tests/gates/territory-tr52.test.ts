import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  area,
  booleanPointInPolygon,
  buffer,
  lineString,
  point,
  pointToLineDistance,
} from '@turf/turf';
import jsts from 'jsts';
import type { JstsGeometry } from 'jsts';
import { describe, expect, it } from 'vitest';
import { exactSphericalAreaKm2 } from '../../scripts/build/territory-clip-chgis-by-tan';
import { loadTerritoryPieces } from '../../scripts/lib/regimes';
import {
  checkNorth1111SeamGaps,
  checkPieceClaims,
  checkPieceOverlaps,
  checkTanAssemblyPriority,
  checkTanAtlasPieces,
  type ValidPiece,
} from '../../scripts/validate/territory';

/**
 * TR-52：辽 1111 上京道（fid 88，m0517 z7）| 东京道（fid 87，m0519 z7）共界在 m0518 图廓窗口外
 * （含图廓内 20 km 旧带）改取 CCTS ad1111 z10 道界金棕线（负责人 2026-11-08 裁定：CCTS 只作内部共界
 * 补充依据；主 locator 仍为第六册 sidecar、z7 层级不变）。只换 87 | 88 共弧：两面同一弧，辽外界
 * 顶点不动；南端插在 W 边（与 fid 89 | 90 相接的水平边）上，北端在 CCTS 线与旧辽外界首个交点截止。
 * 旧几何留 `-pre-tr52` claim。
 */
const repo = resolve(__dirname, '../..');
const DIR = 'data-src/regimes/territory';
const LIAO = `${DIR}/pieces-tan-liao.geojson`;
const UP = `${DIR}/upstream/tan-atlas`;
const CLAIMS = `${UP}/claims/pieces-tan-liao-claims.geojson`;
const SC17 = `${UP}/ikcest-m0517-liao-shangjing-gcp.json`;
const SC19 = `${UP}/ikcest-m0519-liao-dongjing-gcp.json`;
const SJ7 = 'piece:khitan-liao-tan-m0517-shangjing-1111';
const DJ7 = 'piece:khitan-liao-tan-m0519-dongjing-1111';
const SJ = 'piece:khitan-liao-tan-m0518-shangjing-1111';
type Json = Record<string, unknown>;
type Pos = [number, number];
interface Feature {
  type: 'Feature';
  properties: { id: string; claimOf?: string; claims?: Json[]; sources: Json[] };
  geometry: { type: 'Polygon' | 'MultiPolygon'; coordinates: unknown };
}
const read = (root: string, rel: string) =>
  JSON.parse(readFileSync(join(root, rel), 'utf8')) as { features: Feature[] } & Json;
const readJson = (root: string, rel: string) =>
  JSON.parse(readFileSync(join(root, rel), 'utf8')) as Json;
const byId = (fc: { features: Feature[] }, id: string) => {
  const f = fc.features.find((x) => x.properties.id === id);
  if (!f) throw new Error(`missing ${id}`);
  return f;
};
const km2 = (g: unknown) => area(g as never) / 1e6;
const errors = (xs: { level: string; message: string }[]) =>
  xs.filter((x) => x.level === 'error').map((x) => x.message);
const rings = (g: Feature['geometry']): Pos[][] =>
  g.type === 'Polygon'
    ? (g.coordinates as Pos[][])
    : (g.coordinates as Pos[][][]).flatMap((p) => p);
const key = (c: Pos) => `${c[0]},${c[1]}`;
const vset = (g: Feature['geometry']) => new Set(rings(g).flatMap((r) => r.map(key)));
const validPieces = (root: string): ValidPiece[] =>
  loadTerritoryPieces(root).items.map((located) => {
    const p = located.value.props as { id: string; regimeId: string; vf: number; vt: number };
    return { id: p.id, regimeId: p.regimeId, vf: p.vf, vt: p.vt, located } as ValidPiece;
  });
const liaoValid = (root: string) =>
  validPieces(root).filter((p) => p.regimeId === 'regime:khitan-liao');
const withCopy = (mutate: (root: string) => void, fn: (root: string) => void) => {
  const root = mkdtempSync(join(tmpdir(), 'chm-tr52-'));
  try {
    cpSync(join(repo, DIR), join(root, DIR), { recursive: true });
    mutate(root);
    fn(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
};
const liao = read(repo, LIAO);
const claims = read(repo, CLAIMS);
const s17 = readJson(repo, SC17);
const s19 = readJson(repo, SC19);
const tr52 = (s17.trace as Json).tr52 as Json;
const arc = tr52.arc as { start: Pos; end: Pos; vertices: number; spot: Json };
const pre = (id: string) => byId(claims, `${id}-pre-tr52`);

const CRACK = `${UP}/tr52-liao-1111-seam-crack.geojson`;
/** 负责人裁定的局部增益上限 0.032 km²；精确球面积实测 0.0314245 km²，取 0.0315 */
const CRACK_MAX_KM2 = 0.0315;
/** 裂缝 H 最大宽 7.24e-7°：内缩 4e-7° 后必须为空 */
const CRACK_HALF_WIDTH_DEG = 4e-7;
const CHAIN_BUFFER_DEG = 1e-6;
const J = (g: unknown) => new jsts.io.GeoJSONReader().read(g);
const exJ = (g: JstsGeometry) =>
  g.isEmpty() ? 0 : exactSphericalAreaKm2(new jsts.io.GeoJSONWriter().write(g) as never);
const crack = JSON.parse(readFileSync(join(repo, CRACK), 'utf8')) as {
  features: { properties: Json; geometry: unknown }[];
};
const crackFeature = (id: string) => {
  const f = crack.features.find((x) => x.properties.id === id);
  if (!f) throw new Error(`missing ${id}`);
  return f;
};
/** jsts 2.7 运行时有、但 scripts/types/jsts.d.ts 未声明的几个方法（只在本测试用） */
interface JX {
  getBoundary(): JstsGeometry;
  getDimension(): number;
  getLength(): number;
  getNumGeometries(): number;
  getGeometryN(i: number): JstsGeometry;
  getCoordinate(): { x: number; y: number };
  getCoordinates(): { x: number; y: number }[];
  distance(other: JstsGeometry): number;
}
const jx = (g: JstsGeometry) => g as unknown as JX & JstsGeometry;
const hausdorff = (a: JstsGeometry, b: JstsGeometry): number =>
  (
    jsts as unknown as {
      algorithm: {
        distance: { DiscreteHausdorffDistance: { distance(a: unknown, b: unknown): number } };
      };
    }
  ).algorithm.distance.DiscreteHausdorffDistance.distance(a, b);
const parts = (g: JstsGeometry): JstsGeometry[] => {
  const n = jx(g).getNumGeometries();
  if (g.isEmpty()) return [];
  if (n === 1 && !/Collection|Multi/.test(g.getGeometryType())) return [g];
  return Array.from({ length: n }, (_, i) => jx(g).getGeometryN(i)).flatMap(parts);
};
const box = (
  e: { getMinX(): number; getMinY(): number; getMaxX(): number; getMaxY(): number },
  pad: number,
) =>
  J({
    type: 'Polygon',
    coordinates: [
      [
        [e.getMinX() - pad, e.getMinY() - pad],
        [e.getMaxX() + pad, e.getMinY() - pad],
        [e.getMaxX() + pad, e.getMaxY() + pad],
        [e.getMinX() - pad, e.getMaxY() + pad],
        [e.getMinX() - pad, e.getMinY() - pad],
      ],
    ],
  });
/** 线段 seg 未被 boundary 精确覆盖的长度（JTS 精确叠置差集，无缓冲、无采样） */
const uncoveredLength = (seg: JstsGeometry, boundary: JstsGeometry): number =>
  jx(seg.difference(boundary)).getLength();
const isLiao1111 = (p: ValidPiece) =>
  p.regimeId === 'regime:khitan-liao' && p.vf <= 1111 && 1111 <= p.vt;
/**
 * 当前 87 | 88 相对 -pre-tr52 的增益分类：增益 H = union(now) − union(pre) 只能是存档的旧内部裂缝——
 * 落在两条旧共界链各 1e-6° 缓冲的交集内、宽 < 8e-7°、精确面积 ≤ 0.0315 km²、与存档 H 一致、
 * 不与任何其他 piece 有面积相交；union 不得让出（精确 ≤ 1e-6 km²）。
 * 外界（负责人裁定的唯一例外：H 与真实辽外界只许存档的两个零维端点相接）：真实辽外界 = 全部辽 1111
 * piece（87 / 88 取 -pre-tr52）并集边界去掉两条旧链；H ∩ 它的点只能是存档两点，线段只能落在其他辽
 * piece 的边界上（南口门与 fid 89 相邻，属辽内部）；走廊外新旧全辽边界 Hausdorff 必须为 0。
 * 返回违例列表（空 = 合规）。
 */
const crackIssues = (now87: unknown, now88: unknown, others: ValidPiece[]): string[] => {
  const issues: string[] = [];
  const oldU = J(pre(DJ7).geometry).union(J(pre(SJ7).geometry));
  const newU = J(now87).union(J(now88));
  const gain = newU.difference(oldU);
  if (exJ(oldU.difference(newU)) > 1e-6) issues.push('loss');
  if (exJ(gain) > CRACK_MAX_KM2) issues.push('excess');
  const chain88 = J(crackFeature('tr52-old-chain-fid88').geometry);
  const chain87 = J(crackFeature('tr52-old-chain-fid87').geometry);
  const corridor = chain88.buffer(CHAIN_BUFFER_DEG).intersection(chain87.buffer(CHAIN_BUFFER_DEG));
  if (gain.difference(corridor).getArea() > 1e-14) issues.push('outside-crack');
  if (!gain.buffer(-CRACK_HALF_WIDTH_DEG).isEmpty()) issues.push('too-wide');
  const archived = J(crackFeature('tr52-crack-H').geometry);
  if (gain.difference(archived).union(archived.difference(gain)).getArea() > 1e-14)
    issues.push('not-archived-crack');
  for (const p of others) {
    if (p.id === SJ7 || p.id === DJ7) continue;
    const g = J(p.located.value.geometry);
    if (!g.getEnvelopeInternal().intersects(gain.getEnvelopeInternal())) continue;
    if (g.intersection(gain).getArea() > 0) issues.push(`overlap:${p.id}`);
  }
  // —— 真实辽外界 ——
  const liaoOthers = others.filter((p) => isLiao1111(p) && p.id !== SJ7 && p.id !== DJ7);
  const otherU = liaoOthers.reduce<JstsGeometry | null>((u, p) => {
    const g = J(p.located.value.geometry);
    return u ? u.union(g) : g;
  }, null)!;
  const oldFull = oldU.union(otherU);
  const newFull = newU.union(otherU);
  const outer = jx(oldFull).getBoundary().difference(chain88.union(chain87));
  const contact = gain.intersection(outer);
  const allowed = (crackFeature('tr52-crack-H').properties.outer_contact as { points: Pos[] })
    .points;
  const pts: Pos[] = [];
  const otherBoundary = jx(otherU).getBoundary();
  for (const c of parts(contact)) {
    const dim = jx(c).getDimension();
    if (dim === 0) {
      const k = jx(c).getCoordinate();
      pts.push([k.x, k.y]);
    } else if (dim === 1) {
      // 线段只许与其他辽 piece 边界精确共边（辽内部），且不长于南口门：按其他边界精确差集，残段长度必须为 0
      if (uncoveredLength(c, otherBoundary) > 0 || jx(c).getLength() > 5e-7)
        issues.push('outer-contact-segment');
    } else issues.push('outer-contact-area');
  }
  const ptKeys = pts.map(key).sort();
  if (ptKeys.join(';') !== allowed.map(key).sort().join(';')) issues.push('outer-contact-points');
  // 走廊外新旧全辽边界：只在改动范围（新旧 87 ∪ 88 对称差外包框 + 0.05°）内比，范围外两边 piece 原样
  const changed = newU.difference(oldU).union(oldU.difference(newU));
  if (!changed.isEmpty()) {
    const win = box(changed.getEnvelopeInternal() as never, 0.05).difference(corridor);
    const ob = jx(oldFull).getBoundary().intersection(win);
    const nb = jx(newFull).getBoundary().intersection(win);
    if (hausdorff(ob, nb) > 1e-9) issues.push('outer-hausdorff');
  }
  return issues;
};
const geomOf = (g: JstsGeometry) => new jsts.io.GeoJSONWriter().write(g);

describe('@m1 TR-52 辽 1111 上京 | 东京道共弧（CCTS ad1111 z10 补充依据）', () => {
  it('main locator stays the vol.6 z7 sidecar; CCTS is sources[1] with evidence → trace.tr52; sheet year still unverified', () => {
    for (const [id, sc, map, region, side] of [
      [SJ7, SC17, 'm0517', '上京道', s17],
      [DJ7, SC19, 'm0519', '东京道', s19],
    ] as const) {
      const f = byId(liao, id);
      const [first, second] = f.properties.sources;
      expect(String(first!.locator)).toContain(`ikcest-tan-raster=${map};z=7;gcpFile=${sc};`);
      expect(String(first!.locator)).toContain(`region=${region}`);
      expect(second!.locator).toBe(
        `tan-atlas-6:ccts-wmts=ad1111;z=10;georef=wmts-tile-schema-epsg4326;evidence=${sc}#trace.tr52;region=${region}（TR-52 上京 | 东京道共弧）`,
      );
      expect(f.properties.sources).toHaveLength(2);
      expect(side.sheet_year).toMatchObject({ year: 1111, verified: false });
      expect((side.trace as Json).tr52).toBeDefined();
      expect(pre(id).properties.sources).toEqual([first]);
    }
    expect(errors(checkTanAtlasPieces(loadTerritoryPieces(repo).items, repo))).toEqual([]);
    expect(errors(checkTanAssemblyPriority(loadTerritoryPieces(repo).items, repo))).toEqual([]);
  });

  it('87 and 88 share one arc: the recorded endpoints and all arc vertices are in both rings; arc on CCTS ink', () => {
    const v87 = vset(byId(liao, DJ7).geometry);
    const v88 = vset(byId(liao, SJ7).geometry);
    expect(v87.has(key(arc.start)) && v88.has(key(arc.start))).toBe(true);
    expect(v87.has(key(arc.end)) && v88.has(key(arc.end))).toBe(true);
    const shared = [...v88].filter((k) => v87.has(k));
    // 共弧顶点（含两端）全部共用；另可有旧环在南 / 北旧节点处的近重合点
    expect(shared.length).toBeGreaterThanOrEqual(arc.vertices);
    expect(shared.length).toBeLessThanOrEqual(arc.vertices + 4);
    expect(arc.spot).toMatchObject({ within_1px: 1, max_px: 1 });
  });

  it('Liao outer boundary unchanged: every non-seam vertex of the pre-tr52 rings survives; exact area Δ = closed crack only', () => {
    const p87 = pre(DJ7).geometry;
    const p88 = pre(SJ7).geometry;
    const now = new Set([...vset(byId(liao, DJ7).geometry), ...vset(byId(liao, SJ7).geometry)]);
    const nearOther = (c: Pos, other: Feature['geometry']) =>
      rings(other).some(
        (r) => pointToLineDistance(point(c), lineString(r), { units: 'kilometers' }) < 0.001,
      );
    let dropped = 0;
    for (const [g, other] of [
      [p87, p88],
      [p88, p87],
    ] as const) {
      for (const c of rings(g).flat()) {
        if (now.has(key(c))) continue;
        dropped += 1;
        // 删去的只能是旧 87 | 88 共界链上的顶点（贴着对方旧环 ≤ 1 m）
        expect(nearOther(c, other), key(c)).toBe(true);
      }
    }
    expect(dropped).toBeGreaterThan(150);
    // 小面定量用 exactSphericalAreaKm2（turf 梯形近似在插点后不可加）；增量 = 闭合的旧内部裂缝 H，见下方 describe
    const ex = (g: unknown) => exactSphericalAreaKm2(g as never);
    const delta = ex(byId(liao, DJ7).geometry) + ex(byId(liao, SJ7).geometry) - ex(p87) - ex(p88);
    expect(delta).toBeGreaterThan(0.031);
    expect(delta).toBeLessThanOrEqual(CRACK_MAX_KM2);
  });

  it('transfer record matches the faces (≤ 0.5%); labels and a probe point fall on the CCTS side', () => {
    const t = tr52.transfer_km2 as Record<string, number>;
    const a = tr52.area_km2_wgs84 as Record<string, { before: number; after: number }>;
    const d88 = km2(byId(liao, SJ7).geometry) - km2(pre(SJ7).geometry);
    const net = t.fid87_to_fid88! - t.fid88_to_fid87!;
    expect(Math.abs(d88 - net) / net).toBeLessThan(0.005);
    expect(Math.abs(a.fid88!.after - a.fid88!.before - net)).toBeLessThan(0.05);
    expect(t.fid87_to_fid88!).toBeGreaterThan(10000);
    const lab = (tr52.semantics as Json).labels as Record<string, Pos>;
    const inF = (id: string, p: Pos) => booleanPointInPolygon(p, byId(liao, id).geometry as never);
    expect(inF(SJ7, lab['上京道']!)).toBe(true);
    expect(inF(DJ7, lab['東京道']!)).toBe(true);
    // 47.0°N：旧 z7 缝（≈123.47°E）以东、CCTS 线（≈123.75°E）以西，现归上京道
    expect(inF(SJ7, [123.6, 47.0])).toBe(true);
    expect(inF(DJ7, [123.6, 47.0])).toBe(false);
    expect(booleanPointInPolygon([123.6, 47.0], pre(DJ7).geometry as never)).toBe(true);
  });

  it('claims: -pre-tr50 kept, -pre-tr52 added (school source, derived, note TR-52) and resolvable', () => {
    for (const id of [SJ7, DJ7]) {
      const cs = byId(liao, id).properties.claims!;
      expect(cs.some((c) => String(c.id).endsWith('-geometry-pre-tr50'))).toBe(true);
      const c = cs.find((x) => String(x.id).endsWith('-geometry-pre-tr52'))!;
      expect([c.school, c.method, c.field]).toEqual(['source', 'derived', 'geometry']);
      expect(String(c.note)).toContain('TR-52');
      expect(pre(id).properties.claimOf).toBe(id);
    }
    expect(errors(checkPieceClaims(loadTerritoryPieces(repo).items, repo))).toEqual([]);
  });

  it('real data: Liao pieces do not overlap; north 1111 seam gate is clean', () => {
    expect(errors(checkPieceOverlaps(liaoValid(repo)))).toEqual([]);
    expect(errors(checkNorth1111SeamGaps(liaoValid(repo)))).toEqual([]);
  });

  it('negative: restoring the pre-tr52 上京道 face (88) overlaps the new 东京道 (87)', () => {
    withCopy(
      (root) => {
        const fc = read(root, LIAO);
        byId(fc, SJ7).geometry = pre(SJ7).geometry;
        writeFileSync(join(root, LIAO), JSON.stringify(fc));
      },
      (root) => {
        const msgs = errors(checkPieceOverlaps(liaoValid(root))).join('\n');
        expect(msgs).toContain(SJ7);
        expect(msgs).toContain(DJ7);
        expect(msgs).toContain('同政权同年 piece 重叠');
      },
    );
  });

  it('negative: restoring the pre-tr52 东京道 face (87) overlaps 88 by the ≈17 503 km² transfer', () => {
    withCopy(
      (root) => {
        const fc = read(root, LIAO);
        byId(fc, DJ7).geometry = pre(DJ7).geometry;
        writeFileSync(join(root, LIAO), JSON.stringify(fc));
      },
      (root) => {
        const msgs = errors(checkPieceOverlaps(liaoValid(root)));
        const m = msgs.find((x) => x.includes(SJ7) && x.includes(DJ7));
        expect(m).toBeDefined();
        expect(Number(/约 ([\d.]+) km²/.exec(m!)![1])).toBeGreaterThan(17000);
      },
    );
  });

  it('negative: dropping the -pre-tr52 claim face from the claims file fails the claims gate', () => {
    withCopy(
      (root) => {
        const fc = read(root, CLAIMS);
        fc.features = fc.features.filter((f) => f.properties.id !== `${SJ7}-pre-tr52`);
        writeFileSync(join(root, CLAIMS), JSON.stringify(fc));
      },
      (root) => {
        const msgs = errors(checkPieceClaims(loadTerritoryPieces(root).items, root)).join('\n');
        expect(msgs).toContain(`指向的 claim 面 ${SJ7}-pre-tr52 不在`);
      },
    );
  });

  it('negative: pulling 87 back 1 km from its borders opens Liao seams > 1 km²', () => {
    withCopy(
      (root) => {
        const fc = read(root, LIAO);
        const f = byId(fc, DJ7);
        f.geometry = (buffer(f as never, -1, { units: 'kilometers' }) as { geometry: unknown })
          .geometry as Feature['geometry'];
        writeFileSync(join(root, LIAO), JSON.stringify(fc));
      },
      (root) => {
        const msgs = errors(checkNorth1111SeamGaps(liaoValid(root))).join('\n');
        expect(msgs).toContain(DJ7);
        expect(msgs).toContain('北方 1111 谭图接缝过大');
      },
    );
  });

  it('m0518 fid 89 is untouched by TR-52 (no -pre-tr52 claim, one source)', () => {
    const f = byId(liao, SJ);
    expect((f.properties.claims ?? []).some((c) => String(c.id).includes('pre-tr52'))).toBe(false);
    expect(f.properties.sources).toHaveLength(1);
  });
});

describe('@m1 TR-52 闭合的旧内部裂缝 H（负责人裁定：有限内部旧裂缝修复；外界只许存档两零维端点例外）', () => {
  const all = validPieces(repo);
  const now87 = byId(liao, DJ7).geometry;
  const now88 = byId(liao, SJ7).geometry;

  it('archive: H polygon, both old chains (= the -pre-tr52 seam chains) with their locators', () => {
    const h = crackFeature('tr52-crack-H').properties;
    expect(h.area_m2_exact_spherical as number).toBeGreaterThan(31000);
    expect((h.area_m2_exact_spherical as number) / 1e6).toBeLessThanOrEqual(CRACK_MAX_KM2);
    for (const [cid, id] of [
      ['tr52-old-chain-fid88', SJ7],
      ['tr52-old-chain-fid87', DJ7],
    ] as const) {
      const f = crackFeature(cid);
      expect(f.properties.claim).toBe(`${id}-pre-tr52`);
      expect(f.properties.locator).toBe(pre(id).properties.sources[0]!.locator);
      // 链顶点全部取自对应 -pre-tr52 claim 的环
      const v = vset(pre(id).geometry);
      for (const c of (f.geometry as { coordinates: Pos[] }).coordinates)
        expect(v.has(key(c)), key(c)).toBe(true);
    }
  });

  it('real data: the only union gain is the archived crack; no loss, no other piece overlaps it (all files, all years)', () => {
    expect(crackIssues(now87, now88, all)).toEqual([]);
    const oldU = J(pre(DJ7).geometry).union(J(pre(SJ7).geometry));
    const gain = J(now87).union(J(now88)).difference(oldU);
    expect(exJ(gain)).toBeGreaterThan(0.031);
  });

  it('real data: H meets the real Liao outer boundary only at the two archived zero-dimensional points; outer Hausdorff 0', () => {
    const h = crackFeature('tr52-crack-H').properties as Json & {
      year: number;
      fids: number[];
      outer_contact: { points: Pos[]; dimension: number };
      mouths: {
        north: { coords: Pos[]; width_m: number };
        south: { coords: Pos[]; width_m: number };
      };
    };
    // 例外只限本档案：1111、fid 87 / 88、0.0315 km²
    expect(h.year).toBe(1111);
    expect(h.fids).toEqual([87, 88]);
    expect(h.outer_contact.dimension).toBe(0);
    expect(h.outer_contact.points).toHaveLength(2);
    // 两端点 = 北口门两端 = 两条旧链的北端
    expect(h.outer_contact.points.map(key).sort()).toEqual(h.mouths.north.coords.map(key).sort());
    const ends = [crackFeature('tr52-old-chain-fid88'), crackFeature('tr52-old-chain-fid87')].map(
      (f) => {
        const c = (f.geometry as { coordinates: Pos[] }).coordinates;
        return [key(c[0]!), key(c[c.length - 1]!)];
      },
    );
    for (const p of h.outer_contact.points)
      expect(
        ends.some((e) => e.includes(key(p))),
        key(p),
      ).toBe(true);
    expect(h.mouths.north.width_m).toBeLessThan(0.1);
    expect(h.mouths.south.width_m).toBeLessThan(0.1);
    const issues = crackIssues(now87, now88, all);
    expect(issues).not.toContain('outer-contact-points');
    expect(issues).not.toContain('outer-contact-segment');
    expect(issues).not.toContain('outer-hausdorff');
    expect(issues).toEqual([]);
  });

  it('negative (outward at the mouth): a 3e-6° wedge past the north mouth breaks the outer boundary', () => {
    const [p, q] = (crackFeature('tr52-crack-H').properties as { outer_contact: { points: Pos[] } })
      .outer_contact.points as [Pos, Pos];
    const apex: Pos = [(p[0] + q[0]) / 2 - 3e-6, (p[1] + q[1]) / 2 + 3e-6];
    const wedge = J({ type: 'Polygon', coordinates: [[p, apex, q, p]] }).buffer(0);
    const issues = crackIssues(now87, geomOf(J(now88).union(wedge)), all);
    expect(issues).toContain('outer-hausdorff');
    expect(issues).toContain('not-archived-crack');
  });

  it('negative (wrong place): a 3 cm strip of the same order along the outer 上京道 edge is not the crack', () => {
    const outer = (now88 as { coordinates: Pos[][] }).coordinates[0]!;
    const strip = J(lineString(outer.slice(0, 40)).geometry).buffer(3e-7);
    const moved = geomOf(J(now88).union(strip));
    const issues = crackIssues(now87, moved, all);
    expect(issues).toContain('outside-crack');
    expect(issues).toContain('not-archived-crack');
    // 与真实外界有正长度接触段、外界 Hausdorff > 0
    expect(issues).toContain('outer-contact-segment');
    expect(issues).toContain('outer-hausdorff');
  });

  it('negative (out of bounds): a small bump past the Liao outer boundary is rejected', () => {
    const c = (now88 as { coordinates: Pos[][] }).coordinates[0]![500]!;
    const bump = J(point(c).geometry).buffer(2e-4);
    const issues = crackIssues(now87, geomOf(J(now88).union(bump)), all);
    expect(issues).toContain('outside-crack');
    expect(issues).toContain('too-wide');
    expect(issues).toContain('outer-hausdorff');
  });

  it('negative (excess): growing 87 by 1e-6° everywhere exceeds the 0.0315 km² cap', () => {
    const grown = geomOf(J(now87).buffer(1e-6));
    const issues = crackIssues(grown, now88, all);
    expect(issues).toContain('excess');
    expect(issues).toContain('outside-crack');
  });

  it('negative (loss): shrinking 88 by 1e-6° gives up union area', () => {
    const issues = crackIssues(now87, geomOf(J(now88).buffer(-1e-6)), all);
    expect(issues).toContain('loss');
  });

  it('negative (overlap): a foreign piece covering part of the crack is reported, not double-counted', () => {
    const gain = J(now87)
      .union(J(now88))
      .difference(J(pre(DJ7).geometry).union(J(pre(SJ7).geometry)));
    const fake = {
      id: 'piece:fake-over-crack',
      regimeId: 'regime:fake',
      vf: 1111,
      vt: 1111,
      located: { value: { geometry: geomOf(gain.buffer(1e-7)), props: {} } },
    } as unknown as ValidPiece;
    expect(crackIssues(now87, now88, [...all, fake])).toEqual(['overlap:piece:fake-over-crack']);
  });

  it('negative (fold): a boundary through the segment ends and midpoint that folds away in between does not cover it', () => {
    const seg = J({
      type: 'LineString',
      coordinates: [
        [0, 0],
        [1, 0],
      ],
    });
    const fold = J({
      type: 'LineString',
      coordinates: [
        [0, 0],
        [0.25, 1e-7],
        [0.5, 0],
        [0.75, 1e-7],
        [1, 0],
      ],
    });
    // 顶点 + 中点采样会误判为共边（三个探点距离都为 0）
    for (const q of [
      [0, 0],
      [0.5, 0],
      [1, 0],
    ] as Pos[])
      expect(jx(J({ type: 'Point', coordinates: q })).distance(fold)).toBe(0);
    expect(uncoveredLength(seg, fold)).toBeCloseTo(1, 12);
  });

  it('negative (near): a boundary 1e-10° off and parallel is near but not coincident', () => {
    const seg = J({
      type: 'LineString',
      coordinates: [
        [0, 0],
        [1, 0],
      ],
    });
    const near = J({
      type: 'LineString',
      coordinates: [
        [0, 1e-10],
        [1, 1e-10],
      ],
    });
    expect(jx(J({ type: 'Point', coordinates: [0.5, 0] })).distance(near)).toBeLessThanOrEqual(
      1e-9,
    );
    expect(uncoveredLength(seg, near)).toBeCloseTo(1, 12);
    // 对照：真正共线共边（端点不必是对方顶点）残段为 0
    const same = J({
      type: 'LineString',
      coordinates: [
        [-1, 0],
        [0.3, 0],
        [2, 0],
      ],
    });
    expect(uncoveredLength(seg, same)).toBe(0);
  });

  it('real data: the south-mouth segment is exactly covered by other Liao boundaries; only the 2 archived points remain', () => {
    const others = all.filter((p) => isLiao1111(p) && p.id !== SJ7 && p.id !== DJ7);
    const otherU = others.map((p) => J(p.located.value.geometry)).reduce((u, g) => u.union(g));
    const oldU = J(pre(DJ7).geometry).union(J(pre(SJ7).geometry));
    const gain = J(now87).union(J(now88)).difference(oldU);
    const chains = J(crackFeature('tr52-old-chain-fid88').geometry).union(
      J(crackFeature('tr52-old-chain-fid87').geometry),
    );
    const contact = gain.intersection(jx(oldU.union(otherU)).getBoundary().difference(chains));
    const lines = parts(contact).filter((c) => jx(c).getDimension() === 1);
    const points = parts(contact).filter((c) => jx(c).getDimension() === 0);
    expect(lines.length).toBeGreaterThan(0);
    for (const l of lines) expect(uncoveredLength(l, jx(otherU).getBoundary())).toBe(0);
    // 精确扣除其他辽 piece 边界后，剩下的只有存档两点
    const ob = jx(otherU).getBoundary();
    // GeometryCollection 不能直接做叠置：逐分量精确差集
    const rest = parts(contact)
      .map((c) => c.difference(ob))
      .filter((c) => !c.isEmpty());
    expect(rest.flatMap(parts).every((c) => jx(c).getDimension() === 0)).toBe(true);
    expect(
      rest
        .flatMap(parts)
        .map((c) => key([jx(c).getCoordinate().x, jx(c).getCoordinate().y]))
        .sort(),
    ).toEqual(
      (
        crackFeature('tr52-crack-H').properties as { outer_contact: { points: Pos[] } }
      ).outer_contact.points
        .map(key)
        .sort(),
    );
    expect(points).toHaveLength(2);
  });
});
