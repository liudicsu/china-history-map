import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { area, booleanPointInPolygon, buffer } from '@turf/turf';
import { describe, expect, it } from 'vitest';
import { loadTerritoryPieces } from '../../scripts/lib/regimes';
import {
  IKCEST_MIN_GCP,
  checkNorth1111SeamGaps,
  checkPieceClaims,
  checkPieceOverlaps,
  checkTanAssemblyPriority,
  checkTanAtlasPieces,
  loadSeamConcave,
  loadSeamLand,
  loadSeamTanSea,
  type ValidPiece,
} from '../../scripts/validate/territory';

/**
 * TR-50：辽 1111 上京道南部 / 东京道辽河一线由 ikcest m0518「临潢府附近」z9（图题年代注记
 * 「天庆元年（1111 年）」已读）重描：图廓内上京道 → fid 89、东京道 → fid 90；m0517 上京道 /
 * m0519 东京道 z7 面（fid 88 / 87）减去该图廓窗口，旧几何留 `-pre-tr50` claim。中京道 fid 84
 * （m0516 z9，RMS 1971.9 m < 本幅）其余边界不动；负责人裁定统一 TR-34 道界色带中线，m0518 中京 |
 * 东京色带西半幅 4 片（59.149 km²）并入 fid 84、与 fid 90 共用一弧，fid 84 旧几何也留 `-pre-tr50` claim。
 * 辽 1111 外缘不变（仅窗口内旧 z7 面之间 0.029 km² 细缝补上）。
 */
const repo = resolve(__dirname, '../..');
const DIR = 'data-src/regimes/territory';
const LIAO = `${DIR}/pieces-tan-liao.geojson`;
const UP = `${DIR}/upstream/tan-atlas`;
const CLAIMS = `${UP}/claims/pieces-tan-liao-claims.geojson`;
const SIDECAR = `${UP}/ikcest-m0518-liao-linhuang-gcp.json`;
const SJ = 'piece:khitan-liao-tan-m0518-shangjing-1111';
const DJ = 'piece:khitan-liao-tan-m0518-dongjing-1111';
const SJ7 = 'piece:khitan-liao-tan-m0517-shangjing-1111';
const DJ7 = 'piece:khitan-liao-tan-m0519-dongjing-1111';
const ZJ = 'piece:khitan-liao-tan-m0516-zhongjing-1111';
type Json = Record<string, unknown>;
interface Feature {
  type: 'Feature';
  properties: {
    id: string;
    geomRef?: { fid: number };
    claimOf?: string;
    claims?: Json[];
    sources: Json[];
  };
  geometry: unknown;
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
const validPieces = (root: string): ValidPiece[] =>
  loadTerritoryPieces(root).items.map((located) => {
    const p = located.value.props as { id: string; regimeId: string; vf: number; vt: number };
    return { id: p.id, regimeId: p.regimeId, vf: p.vf, vt: p.vt, located } as ValidPiece;
  });
const liaoValid = (root: string) =>
  validPieces(root).filter((p) => p.regimeId === 'regime:khitan-liao');
const withCopy = (mutate: (root: string) => void, fn: (root: string) => void) => {
  const root = mkdtempSync(join(tmpdir(), 'chm-tr50-'));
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
const side = readJson(repo, SIDECAR);

describe('@m1 TR-50 辽 1111 m0518 临潢府附近 z9', () => {
  it('fids 89 / 90 cite the m0518 z9 sidecar; RMS ≤ 5 km recomputed from residuals; sheet year read', () => {
    const rms = side.rms_m as number;
    const res = side.residuals as { snap_m: number; snapped: boolean }[];
    expect(res.length).toBe(side.gcp_count);
    expect(res.length).toBeGreaterThanOrEqual(IKCEST_MIN_GCP);
    expect(res.every((r) => r.snapped)).toBe(true);
    const calc = Math.sqrt(res.reduce((s, r) => s + r.snap_m ** 2, 0) / res.length);
    expect(Math.abs(calc - rms)).toBeLessThanOrEqual(0.05);
    expect(rms).toBeLessThanOrEqual(5000);
    expect(side.sheet_year).toMatchObject({ year: 1111, verified: true });
    expect(String((side.sheet_year as Json).label)).toContain('天庆元年');
    const corr = side.correction as { method: string; leave_one_out_rms_m: Record<string, number> };
    const loo = corr.leave_one_out_rms_m;
    expect(corr.method).toBe('translation');
    expect(loo.translation).toBeLessThanOrEqual(Math.min(loo.similarity!, loo.affine!) / 0.95);
    for (const [id, fid, region] of [
      [SJ, 89, '上京道'],
      [DJ, 90, '东京道'],
    ] as const) {
      const f = byId(liao, id);
      expect(f.properties.geomRef?.fid).toBe(fid);
      expect(f.properties.sources[0]!.locator).toBe(
        `tan-atlas-6:ikcest-tan-raster=m0518;z=9;gcpFile=${SIDECAR};gcp=${res.length};rms_m=${rms};georef=epsg3857-tile-grid-translation-seats;region=${region}`,
      );
    }
    expect(errors(checkTanAtlasPieces(loadTerritoryPieces(repo).items, repo))).toEqual([]);
    expect(errors(checkTanAssemblyPriority(loadTerritoryPieces(repo).items, repo))).toEqual([]);
  });

  it('GCP seats fall on the drawn side: 临潢府 / 祖州 / 怀州 in 89, 懿州 / 信州 in 90', () => {
    const at = (id: string, p: number[]) =>
      booleanPointInPolygon(p, byId(liao, id).geometry as never);
    const res = side.residuals as { name: string; to: number[] }[];
    const to = (n: string) => res.find((r) => r.name === n)!.to;
    for (const n of ['上京临潢府', '祖州', '怀州']) expect(at(SJ, to(n)), n).toBe(true);
    for (const n of ['懿州', '信州']) expect(at(DJ, to(n)), n).toBe(true);
    expect(at(ZJ, to('武安州')), '武安州 stays in 中京道').toBe(true);
  });

  it('fid 84 / 87 / 88 keep -pre-tr50 claims; the Liao footprint is conserved (Δ ≤ 0.05 km²)', () => {
    const pre: Record<string, number> = {};
    for (const id of [ZJ, SJ7, DJ7]) {
      const f = byId(liao, id);
      const c = f.properties.claims!.find((x) => String(x.id).endsWith('-geometry-pre-tr50'))!;
      expect([c.school, c.method, c.field]).toEqual(['source', 'derived', 'geometry']);
      expect(String(c.note)).toContain('TR-50');
      const pf = byId(claims, `${id}-pre-tr50`);
      expect(pf.properties.claimOf).toBe(id);
      pre[id] = km2(pf.geometry);
    }
    // TR-52 起 fid 87 / 88 的共弧已改（另有 -pre-tr52 claim = 本批 TR-50 产出）；本用例只核 TR-50 自身，
    // 87 / 88 取 TR-50 产出几何（历史快照，本用例 0.05 km² 容差不变）。TR-52 不用此容差：当前 vs -pre-tr52
    // 只许闭合存档的内部裂缝 H，精确球面积上限 0.0315 km² 且限位置 / 宽度 / 外界（见 territory-tr52.test.ts）；
    // 不是把 TR-50 + TR-52 的累计增量放进同一阈值
    const tr50Out = (id: string) =>
      claims.features.find((x) => x.properties.id === `${id}-pre-tr52`)?.geometry ??
      byId(liao, id).geometry;
    expect(km2(tr50Out(SJ7))).toBeLessThan(pre[SJ7]!);
    expect(km2(tr50Out(DJ7))).toBeLessThan(pre[DJ7]!);
    // 中京道只多出色带西半幅 59.149 km²（WGS84 椭球记录；turf 球面差 ≤ 0.5%）
    const gained = km2(byId(liao, ZJ).geometry) - pre[ZJ]!;
    expect(
      Math.abs(gained - ((side.trace as Json).zhongjing_side_to_fid84_km2 as number)) / 59.149,
    ).toBeLessThan(0.005);
    const now = [ZJ, SJ7, DJ7, SJ, DJ].reduce((s, id) => s + km2(tr50Out(id)), 0);
    const before = pre[ZJ]! + pre[SJ7]! + pre[DJ7]!;
    expect(Math.abs(now - before)).toBeLessThanOrEqual(0.05);
    expect(errors(checkPieceClaims(loadTerritoryPieces(repo).items, repo))).toEqual([]);
  });

  it('ribbon-centreline ruling: the four 中京-side slivers are in fid 84, not fid 90', () => {
    // 各片内点（WGS84），见 docs/review/tr50/tr50-zhongjing-side-remnants.png
    for (const p of [
      [121.5908853, 41.9259211],
      [121.6227775, 41.9880823],
      [121.679392, 41.9962865],
      [121.7497119, 42.1349],
    ]) {
      expect(booleanPointInPolygon(p, byId(liao, ZJ).geometry as never), String(p)).toBe(true);
      expect(booleanPointInPolygon(p, byId(liao, DJ).geometry as never), String(p)).toBe(false);
    }
  });

  it('per-piece assembly record sums to the face area (WGS84 ellipsoid vs turf sphere ≤ 0.5%)', () => {
    const per = (side.trace as Json).per_piece_km2 as Record<string, Json>;
    const sum = (o: unknown) =>
      Object.values(o as Record<string, number>).reduce((s, v) => s + v, 0);
    const fill = (side.trace as Json).slit_filled_km2 as number;
    for (const [region, id] of [
      ['上京道', SJ],
      ['东京道', DJ],
    ] as const) {
      const a = km2(byId(liao, id).geometry);
      expect(Math.abs(sum(per[region]!.clips_km2) + fill - a) / a, region).toBeLessThan(0.005);
      expect(Object.keys(per[region]!.subtracted_km2 as Json)).toEqual(['fid84']);
    }
    expect((per['东京道']!.clips_km2 as Json).fid88 ?? 0).toBe(0);
  });

  it('real data: Liao pieces do not overlap; seam gate (land / sea / concave) is clean', () => {
    expect(errors(checkPieceOverlaps(liaoValid(repo)))).toEqual([]);
    const land = loadSeamLand(repo);
    expect(land, 'data-build/basemap/land.geojson').not.toBeNull();
    expect(
      errors(
        checkNorth1111SeamGaps(
          validPieces(repo),
          land,
          loadSeamTanSea(repo),
          loadSeamConcave(repo),
        ),
      ),
    ).toEqual([]);
  });

  it('negative: m0518 z9 recording a clip of fid 84 (same tier, lower RMS) is an ADR 0007 error', () => {
    withCopy(
      (root) => {
        const s = readJson(root, SIDECAR);
        const per = (s.trace as Json).per_piece_km2 as Record<string, Json>;
        (per['上京道']!.clips_km2 as Json).fid84 = 10;
        writeFileSync(join(root, SIDECAR), JSON.stringify(s));
      },
      (root) => {
        const msgs = errors(checkTanAssemblyPriority(loadTerritoryPieces(root).items, root));
        expect(msgs.join('\n')).toContain(`记录裁去 ${ZJ}`);
      },
    );
  });

  it('negative: yielding to a z7 face (fid 88) is an ADR 0007 tier error', () => {
    withCopy(
      (root) => {
        const s = readJson(root, SIDECAR);
        const per = (s.trace as Json).per_piece_km2 as Record<string, Json>;
        (per['东京道']!.subtracted_km2 as Json).fid88 = 5;
        writeFileSync(join(root, SIDECAR), JSON.stringify(s));
      },
      (root) => {
        const msgs = errors(checkTanAssemblyPriority(loadTerritoryPieces(root).items, root));
        expect(msgs.join('\n')).toContain(`让给 ${SJ7}`);
        expect(msgs.join('\n')).toContain('违反 ADR 0007 组装优先级');
      },
    );
  });

  it('negative: tampered rms_m or < 4 GCP in the m0518 sidecar fails the ikcest sidecar gate', () => {
    withCopy(
      (root) => {
        const s = readJson(root, SIDECAR);
        s.rms_m = 4000;
        writeFileSync(join(root, SIDECAR), JSON.stringify(s));
      },
      (root) => {
        const msgs = errors(checkTanAtlasPieces(loadTerritoryPieces(root).items, root)).join('\n');
        expect(msgs).toContain('rms_m (4000)');
      },
    );
    withCopy(
      (root) => {
        const s = readJson(root, SIDECAR);
        s.residuals = (s.residuals as unknown[]).slice(0, 3);
        s.gcp_count = 3;
        writeFileSync(join(root, SIDECAR), JSON.stringify(s));
      },
      (root) => {
        const msgs = errors(checkTanAtlasPieces(loadTerritoryPieces(root).items, root)).join('\n');
        expect(msgs).toContain(`少于 ${IKCEST_MIN_GCP}`);
      },
    );
  });

  it('negative: restoring the pre-tr50 上京道 z7 geometry overlaps fid 89', () => {
    withCopy(
      (root) => {
        const fc = read(root, LIAO);
        byId(fc, SJ7).geometry = byId(read(root, CLAIMS), `${SJ7}-pre-tr50`).geometry;
        writeFileSync(join(root, LIAO), JSON.stringify(fc));
      },
      (root) => {
        const msgs = errors(checkPieceOverlaps(liaoValid(root))).join('\n');
        expect(msgs).toContain(SJ7);
        expect(msgs).toContain(SJ);
      },
    );
  });

  it('negative: restoring the pre-tr50 fid 84 leaves the 59.149 km² ribbon strip as a Liao seam gap', () => {
    withCopy(
      (root) => {
        const fc = read(root, LIAO);
        byId(fc, ZJ).geometry = byId(read(root, CLAIMS), `${ZJ}-pre-tr50`).geometry;
        writeFileSync(join(root, LIAO), JSON.stringify(fc));
      },
      (root) => {
        const msgs = errors(checkNorth1111SeamGaps(liaoValid(root))).join('\n');
        expect(msgs).toContain('北方 1111 谭图接缝过大');
      },
    );
  });

  it('negative: pulling fid 90 back 1 km from its borders opens Liao seams > 1 km²', () => {
    withCopy(
      (root) => {
        const fc = read(root, LIAO);
        const f = byId(fc, DJ);
        f.geometry = (buffer(f as never, -1, { units: 'kilometers' }) as { geometry: unknown })
          .geometry as Feature['geometry'];
        writeFileSync(join(root, LIAO), JSON.stringify(fc));
      },
      (root) => {
        const msgs = errors(checkNorth1111SeamGaps(liaoValid(root))).join('\n');
        expect(msgs).toContain(DJ);
        expect(msgs).toContain('北方 1111 谭图接缝过大');
      },
    );
  });
});
