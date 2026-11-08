import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  area,
  booleanPointInPolygon,
  difference,
  featureCollection,
  intersect,
  pointOnFeature,
} from '@turf/turf';
import { loadTerritoryPieces } from '../../scripts/lib/regimes';
import {
  type ValidPiece,
  checkCrossRegimeClipClaims,
  checkCrossRegimeOverlaps,
  checkNorth1111SeamGaps,
  loadSeamLand,
  loadSeamTanSea,
  loadSeamConcave,
  checkPieceClaims,
  checkPieceOverlaps,
  checkTanAssemblyPriority,
  checkTanAtlasPieces,
  north1111SeamGaps,
} from '../../scripts/validate/territory';
import {
  LIAO_XIJING_1111_ID,
  SONG_1111_HEDONG_CCTS_PATTERN,
} from '../../scripts/build/territory-clip-cross-regime';

/** TR-39：北宋 1111 河东路其余州军（CCTS ad1111 z12，fid 138–158）、辽西京道反裁、麟府北段复核、西宁缝、北方接缝门禁。 */
const repo = resolve(__dirname, '../..');
const DIR = 'data-src/regimes/territory';
const SONG_TAN = `${DIR}/pieces-tan-northern-song.geojson`;
const LIAO_TAN = `${DIR}/pieces-tan-liao.geojson`;
const XIA_TAN = `${DIR}/pieces-tan-western-xia.geojson`;
const SONG_CHGIS = `${DIR}/pieces-chgis-northern-song.geojson`;
const UP_TAN = `${DIR}/upstream/tan-atlas`;
const SONG_TAN_CLAIMS = `${UP_TAN}/claims/pieces-tan-northern-song-claims.geojson`;
const LIAO_CLAIMS = `${UP_TAN}/claims/pieces-tan-liao-claims.geojson`;
const CHGIS_CLAIMS = `${DIR}/upstream/chgis-v6/claims/pieces-chgis-northern-song-claims.geojson`;
const SIDECAR_0525 = `${UP_TAN}/ikcest-m0525-song-yongxingjun-gcp.json`;
const SIDECAR_051B = `${UP_TAN}/ikcest-m051b-song-fuzhou-fengzhou-gcp.json`;
const SIDECAR_DAIZHOU = `${UP_TAN}/ad1111-daizhou-gcp.json`;
const SIDECAR_JINNING = `${UP_TAN}/ad1111-jinningjun-dongan-gcp.json`;
const XIA = 'piece:western-xia-tan-m0538-1111';
const CHGIS_1111 = 'piece:northern-song-chgis-1111';
const LINZHOU = 'piece:northern-song-tan-m0525-linzhou-jinningjun-1111';
const FUFENG = 'piece:northern-song-tan-m051b-fuzhou-fengzhou-1111';
const XINING = 'piece:northern-song-tan-m0526-xiningzhou-1111';
const hd = (slug: string) => `piece:northern-song-tan-hd-${slug}-1111`;
const DAIZHOU = hd('daizhou');
const LANZHOU = hd('lanzhou-yifang');
const SHIZHOU = hd('shizhou-lishi');
const JINNING_E = hd('jinningjun-dongan');
/** 麟州治所（新秦）。 */
const LINZHOU_SEAT = [110.482, 38.95];
/** 岚州（fid 143）/ 石州（fid 147）共边中点附近（负向测试挖缝用）。 */
const LAN_SHI_EDGE = [111.527, 38.0484];

/** fid 138–158：CCTS 单元判读的州名与面积（WGS84 椭球，km²；测试用 turf 球面面积，容差 0.5%）。 */
const HEDONG: readonly [number, string, number][] = [
  [138, 'daizhou', 9723.5],
  [139, 'xinzhou', 3027.9],
  [140, 'ninghuajun', 1724.7],
  [141, 'kelanjun', 1705.8],
  [142, 'xianzhou', 1463.8],
  [143, 'lanzhou-yifang', 5609.3], // TR-40 (a) 河线贴合后（原 5618.5）
  [144, 'huoshanjun', 852.9], // TR-40 (a)（原 846.6）
  [145, 'baodejun', 1096.8], // TR-40 (a)（原 1101.2）
  [146, 'taiyuanfu', 15549.6],
  [147, 'shizhou-lishi', 5341.1],
  [148, 'xizhou', 9340.7],
  [149, 'fenzhou', 4507.7],
  [150, 'jinzhou-linfen', 9396.8],
  [151, 'jiangzhou', 7292.0],
  [152, 'cizhou', 1991.4],
  [153, 'zezhou', 9812.7],
  [154, 'longdefu', 9752.0],
  [155, 'liaozhou', 6076.6],
  [156, 'weishengjun', 5661.0],
  [157, 'pingdingjun', 4623.5],
  [158, 'jinningjun-dongan', 3083.2],
];

interface Feature {
  type?: string;
  properties: Record<string, unknown> & { id: string; claims?: Record<string, unknown>[] };
  geometry: unknown;
}
interface Fc {
  type?: string;
  features: Feature[];
}
type Json = Record<string, unknown>;
const read = (root: string, rel: string) => JSON.parse(readFileSync(join(root, rel), 'utf8')) as Fc;
const readJson = (root: string, rel: string) =>
  JSON.parse(readFileSync(join(root, rel), 'utf8')) as Json;
const write = (root: string, rel: string, value: unknown) =>
  writeFileSync(join(root, rel), JSON.stringify(value));
const withCopy = (mutate: (root: string) => void, fn: (root: string) => void) => {
  const root = mkdtempSync(join(tmpdir(), 'chm-tr39-'));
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
const validPieces = (root: string): ValidPiece[] =>
  loadTerritoryPieces(root).items.map((located) => {
    const p = located.value.props as { id: string; regimeId: string; vf: number; vt: number };
    return { id: p.id, regimeId: p.regimeId, vf: p.vf, vt: p.vt, located } as ValidPiece;
  });
const fidOf = (f: Feature) => (f.properties.geomRef as { fid: number } | undefined)?.fid;
const km2 = (f: Feature) => area(f as never) / 1e6;
const byId = (fc: Fc, id: string) => fc.features.find((f) => f.properties.id === id)!;
const claimById = (f: Feature, re: RegExp) => {
  const i = f.properties.claims!.findIndex((c) => re.test(String(c.id)));
  return { i, c: f.properties.claims![i]! };
};
/** 一个以 [lng, lat] 为中心、边长 d 度的方块。 */
const square = (c: number[], d: number) => ({
  type: 'Polygon',
  coordinates: [
    [
      [c[0]! - d / 2, c[1]! - d / 2],
      [c[0]! + d / 2, c[1]! - d / 2],
      [c[0]! + d / 2, c[1]! + d / 2],
      [c[0]! - d / 2, c[1]! + d / 2],
      [c[0]! - d / 2, c[1]! - d / 2],
    ],
  ],
});

describe('@m1 territory data: 北宋 1111 河东路 CCTS ad1111 z12 (TR-39)', () => {
  const song = read(repo, SONG_TAN);
  const hedong = song.features.filter((f) => SONG_1111_HEDONG_CCTS_PATTERN.test(f.properties.id));

  it('@m1 21 州军面 fid 138–158, tan-atlas low, ccts-wmts=ad1111 z12 sidecar, areas locked', () => {
    expect(hedong).toHaveLength(HEDONG.length);
    for (const [fid, slug, expectKm2] of HEDONG) {
      const f = byId(song, hd(slug));
      expect(fidOf(f), slug).toBe(fid);
      const p = f.properties as unknown as Json & { sources: { locator: string }[] };
      expect([p.regimeId, p.vf, p.vt, p.confidence]).toEqual([
        'regime:northern-song',
        1111,
        1111,
        'low',
      ]);
      const loc = p.sources[0]!.locator;
      expect(loc).toContain('ccts-wmts=ad1111;z=12;');
      expect(loc).toContain(`gcpFile=${UP_TAN}/ad1111-${slug}-gcp.json;`);
      // turf 球面面积与 WGS84 椭球面积约差 0.1%
      expect(Math.abs(km2(f) / expectKm2 - 1)).toBeLessThan(0.005);
      const sc = readJson(repo, `${UP_TAN}/ad1111-${slug}-gcp.json`) as Json & {
        seat_checks: { name: string; expected_inside: boolean; inside: boolean }[];
        validation: { discrepancies: unknown[] };
      };
      expect([sc.layer, sc.zoom]).toEqual(['ad1111', 12]);
      expect(sc.rms_m as number).toBeLessThanOrEqual(50);
      expect(sc.seat_checks.some((c) => c.expected_inside)).toBe(true);
      for (const c of sc.seat_checks) expect(c.inside, `${slug} ${c.name}`).toBe(c.expected_inside);
      expect(sc.validation.discrepancies).toEqual([]);
    }
  });

  it('@m1 晋宁军（河东岸）fid 158: 临泉县治 inside, 晋宁军治所（黄河西岸）not inside', () => {
    const sc = readJson(repo, SIDECAR_JINNING) as Json & {
      seat_checks: { name: string; chgis: number[]; inside: boolean }[];
    };
    const f = byId(song, JINNING_E);
    for (const c of sc.seat_checks)
      expect(booleanPointInPolygon(c.chgis as [number, number], f.geometry as never), c.name).toBe(
        c.inside,
      );
    expect(sc.seat_checks.find((c) => c.name.startsWith('临泉县治'))!.inside).toBe(true);
    expect(sc.seat_checks.find((c) => c.name === '晋宁军治所')!.inside).toBe(false);
  });

  it('@m1 辽 西京道 fid 86 clipped by the CCTS 河东 faces (ADR 0007), pre-clip claim kept', () => {
    const liao = byId(read(repo, LIAO_TAN), LIAO_XIJING_1111_ID);
    expect(fidOf(liao)).toBe(86);
    const { c } = claimById(liao, /-geometry-preclip$/);
    expect([c.field, c.school, c.method]).toEqual(['geometry', 'source', 'derived']);
    expect(String(c.note)).toContain('ADR 0007');
    expect(String(c.note)).toContain('RMS 2199.1 m');
    // TR-40 起河北面（fid 159 起）也参与反裁 86，tr 标为「TR-39 / TR-40」，总减去量见 territory-tr40-hebei
    expect(String(c.note)).toMatch(/约 \d+\.\d km²（TR-39 \/ TR-40）$/);
    const pre = byId(read(repo, LIAO_CLAIMS), `${LIAO_XIJING_1111_ID}-preclip`);
    expect(pre.properties.claimOf).toBe(LIAO_XIJING_1111_ID);
    const by = pre.properties.clippedBy as string[];
    const byHedong = by.filter((id) => SONG_1111_HEDONG_CCTS_PATTERN.test(id));
    expect(byHedong).toHaveLength(21);
    // 河东 21 块从裁前面里拿走的仍是 TR-39 的约 673 km²（河东面互不重叠，逐块求交相加）
    const fromHedong = song.features
      .filter((f) => byHedong.includes(f.properties.id))
      .reduce((s, f) => {
        const g = intersect(featureCollection([pre as never, f as never]));
        return s + (g ? km2(g as never) : 0);
      }, 0);
    expect(fromHedong).toBeGreaterThan(670);
    expect(fromHedong).toBeLessThan(676);
  });

  it('@m1 CHGIS 北宋 pre-clip faces list all 21 CCTS 河东 faces in clippedBy', () => {
    for (const f of read(repo, CHGIS_CLAIMS).features) {
      const by = f.properties.clippedBy as string[];
      expect(
        by.filter((id) => SONG_1111_HEDONG_CCTS_PATTERN.test(id)),
        f.properties.id,
      ).toHaveLength(21);
    }
    const chgis = byId(read(repo, SONG_CHGIS), CHGIS_1111);
    expect(chgis.properties.claims!.map((c) => c.school)).toContain('source');
  });

  it('@m1 麟府北段按 CCTS 州界复核: +127.42 km² to fid 92, 34.89 km² withheld (ADR 0007), 麟州治所 in 92', () => {
    const lz = byId(song, LINZHOU);
    const ff = byId(song, FUFENG);
    expect([fidOf(lz), fidOf(ff)]).toEqual([92, 137]);
    expect(booleanPointInPolygon(LINZHOU_SEAT as [number, number], lz.geometry as never)).toBe(
      true,
    );
    expect(booleanPointInPolygon(LINZHOU_SEAT as [number, number], ff.geometry as never)).toBe(
      false,
    );
    for (const rel of [SIDECAR_0525, SIDECAR_051B]) {
      const tr39 = (readJson(repo, rel).trace as Json).tr39 as Json;
      expect(tr39.linzhou_north).toMatchObject({
        case: 'ccts',
        to92_km2: 127.42,
        to137_km2: 0,
        withheld_in92_km2: 34.89,
      });
    }
    for (const f of [lz, ff]) {
      const { c } = claimById(f, /-geometry-pre-tr39$/);
      expect(c.school).toBe('source');
      expect(String(c.note)).toContain('127.42 km²');
      expect(String(c.note)).toContain('34.89 km²');
    }
    const claims = read(repo, SONG_TAN_CLAIMS);
    expect(byId(claims, `${LINZHOU}-pre-tr39`).properties.claimOf).toBe(LINZHOU);
    expect(byId(claims, `${FUFENG}-pre-tr39`).properties.claimOf).toBe(FUFENG);
  });

  it('@m1 西宁缝 merged into fid 114 at TR-39 (RMS 1384.3 < 西夏 4395.1), pre-fill claim kept; TR-49 CCTS 114 leaves it outside, not to 西夏', () => {
    const xn = byId(song, XINING);
    expect(fidOf(xn)).toBe(114);
    const { c } = claimById(xn, /-geometry-pre-tr39$/);
    expect(String(c.note)).toContain('1.413 km²');
    expect(String(c.note)).toContain('ADR 0007');
    const claims = read(repo, SONG_TAN_CLAIMS);
    const pre = byId(claims, `${XINING}-pre-tr39`);
    // TR-49：fid 114 已升 CCTS z12，TR-39 补缝后的几何冻结在 -pre-tr49 claim，补缝量在其上量
    const atTr39 = byId(claims, `${XINING}-pre-tr49`);
    expect(km2(atTr39) - km2(pre)).toBeGreaterThan(1.3);
    expect(km2(atTr39) - km2(pre)).toBeLessThan(1.5);
    // CCTS 西宁州界在该缝内侧约 4 km（缝已在宋界外、不再是宋夏接缝）：缝条不得落入西夏（西夏须有明确墨线才归属），
    // 也不回到现几何
    const strip = difference(featureCollection([atTr39 as never, pre as never]));
    expect(strip).not.toBeNull();
    const toXia = intersect(
      featureCollection([strip as never, byId(read(repo, XIA_TAN), XIA) as never]),
    );
    expect(toXia ? km2(toXia as never) : 0).toBeLessThan(0.01);
    const back = intersect(featureCollection([strip as never, xn as never]));
    expect(back ? km2(back as never) : 0).toBeLessThan(0.01);
  });

  it('@m1 real data: north 1111 seam gate clean; no 岚 / 石 neck gap > 1 km²', () => {
    const pieces = validPieces(repo);
    // 与 data:validate 同口径：116°E 以东只计陆地，海面 = 底图海 ∪ 谭图 z12 海（TR-41 胶州湾裁定）；宋界外凹角按 TR-49 逐条记录
    expect(
      errors(
        checkNorth1111SeamGaps(
          pieces,
          loadSeamLand(repo),
          loadSeamTanSea(repo),
          loadSeamConcave(repo),
        ),
      ),
    ).toEqual([]);
    const lanShi = north1111SeamGaps(pieces).filter(
      (g) => g.pieceIds.includes(LANZHOU) || g.pieceIds.includes(SHIZHOU),
    );
    for (const g of lanShi) expect(g.km2).toBeLessThan(1);
  });

  it('@m1 real data: assembly priority, claims, reclip, tan and overlap gates are clean', () => {
    const pieces = loadTerritoryPieces(repo).items;
    expect(checkTanAtlasPieces(pieces, repo)).toEqual([]);
    expect(checkTanAssemblyPriority(pieces, repo)).toEqual([]);
    expect(checkPieceClaims(pieces, repo)).toEqual([]);
    expect(checkCrossRegimeClipClaims(repo)).toEqual([]);
    expect(errors(checkPieceOverlaps(validPieces(repo)))).toEqual([]);
    expect(errors(checkCrossRegimeOverlaps(validPieces(repo)))).toEqual([]);
  });
});

describe('@m1 territory gate: TR-39 negatives on copied real data', () => {
  it('@m1 negative: CCTS 河东 sidecar tampered (rms_m / gcp_count) → tan gate error', () => {
    withCopy(
      (root) => {
        const a = readJson(root, SIDECAR_DAIZHOU);
        a.rms_m = 999;
        write(root, SIDECAR_DAIZHOU, a);
        const b = readJson(root, SIDECAR_JINNING);
        b.gcp_count = 7;
        write(root, SIDECAR_JINNING, b);
      },
      (root) => {
        const msgs = errors(checkTanAtlasPieces(loadTerritoryPieces(root).items, root)).join('\n');
        expect(msgs).toMatch(/ad1111-daizhou-gcp\.json.*rms_m \(999\) 与 snapped 残差 RMS/);
        expect(msgs).toMatch(/locator rms_m \(21\) 与 rms_m \(999\) 不一致/);
        expect(msgs).toMatch(
          /ad1111-jinningjun-dongan-gcp\.json.*gcp_count \(7\) 与 snapped 残差数/,
        );
      },
    );
  });

  for (const [label, rel, otherId, slug] of [
    ['辽 西京道', LIAO_TAN, LIAO_XIJING_1111_ID, 'daizhou'],
    ['西夏', XIA_TAN, XIA, 'jinningjun-dongan'],
  ] as const) {
    it(`@m1 negative: a CCTS 河东 piece overlapping ${label} by > 1 km² → cross-regime overlap error`, () => {
      const songId = hd(slug);
      withCopy(
        (root) => {
          const other = byId(read(root, rel), otherId);
          const at = pointOnFeature(other as never).geometry.coordinates;
          const fc = read(root, SONG_TAN);
          // ~0.05° 方块（约 25 km²）放进对方面内
          byId(fc, songId).geometry = square(at, 0.05);
          write(root, SONG_TAN, fc);
        },
        (root) => {
          const msgs = errors(checkCrossRegimeOverlaps(validPieces(root)));
          expect(msgs.some((m) => m.includes(songId) && m.includes(otherId))).toBe(true);
        },
      );
    });
  }

  for (const [label, rel, id, re] of [
    ['辽 fid 86 TR-39 pre-clip', LIAO_TAN, LIAO_XIJING_1111_ID, /-geometry-preclip$/],
    ['麟州·晋宁军 fid 92 pre-TR-39', SONG_TAN, LINZHOU, /-geometry-pre-tr39$/],
    ['西宁州 fid 114 pre-fill', SONG_TAN, XINING, /-geometry-pre-tr39$/],
  ] as const) {
    it(`@m1 negative: note removed from the ${label} claim → claims gate error`, () => {
      let idx = -1;
      withCopy(
        (root) => {
          const fc = read(root, rel);
          const { i, c } = claimById(byId(fc, id), re);
          idx = i;
          delete c.note;
          write(root, rel, fc);
        },
        (root) => {
          const msgs = errors(checkPieceClaims(loadTerritoryPieces(root).items, root)).join('\n');
          expect(msgs).toContain(`${id} claims[${idx}].school=source（原始来源值）须写 note`);
        },
      );
    });
  }

  it('@m1 negative: CHGIS 北宋 1111 pre-clip face restored → reclip gate + same-regime overlap with 河东 faces', () => {
    withCopy(
      (root) => {
        const pre = byId(read(root, CHGIS_CLAIMS), `${CHGIS_1111}-preclip`);
        const fc = read(root, SONG_CHGIS);
        byId(fc, CHGIS_1111).geometry = pre.geometry;
        write(root, SONG_CHGIS, fc);
      },
      (root) => {
        const reclip = errors(checkCrossRegimeClipClaims(root)).join('\n');
        expect(reclip).toMatch(
          new RegExp(
            `${CHGIS_1111}: 当前面积 \\d+\\.\\d km² 与按当前谭图面重裁的 \\d+\\.\\d km² 不符`,
          ),
        );
        const overlap = errors(checkPieceOverlaps(validPieces(root)));
        expect(overlap.some((m) => m.includes(CHGIS_1111) && m.includes(DAIZHOU))).toBe(true);
      },
    );
  });

  it('@m1 negative: 西宁缝 restored (fid 114 back to pre-fill geometry) → north seam gate error', () => {
    withCopy(
      (root) => {
        const pre = byId(read(root, SONG_TAN_CLAIMS), `${XINING}-pre-tr39`);
        const fc = read(root, SONG_TAN);
        byId(fc, XINING).geometry = pre.geometry;
        write(root, SONG_TAN, fc);
      },
      (root) => {
        const msgs = errors(checkNorth1111SeamGaps(validPieces(root)));
        expect(msgs.some((m) => m.includes(XINING) && m.includes(XIA))).toBe(true);
        expect(msgs.join('\n')).toMatch(
          /北方 1111 谭图接缝过大（TR-39）：102\.0\d\d°E, 37\.0\d\d°N/,
        );
      },
    );
  });

  it('@m1 negative: > 1 km² gap carved on the 岚州 / 石州 edge → north seam gate error', () => {
    withCopy(
      (root) => {
        const fc = read(root, SONG_TAN);
        const hole = { type: 'Feature', properties: {}, geometry: square(LAN_SHI_EDGE, 0.02) };
        for (const id of [LANZHOU, SHIZHOU]) {
          const f = byId(fc, id);
          const cut = difference(featureCollection([f as never, hole as never]))!;
          f.geometry = cut.geometry;
        }
        write(root, SONG_TAN, fc);
      },
      (root) => {
        const msgs = errors(checkNorth1111SeamGaps(validPieces(root)));
        const hit = msgs.filter((m) => m.includes(LANZHOU) && m.includes(SHIZHOU));
        expect(hit).toHaveLength(1);
        expect(hit[0]).toMatch(/111\.5\d\d°E, 38\.0\d\d°N 有 2 km 闭运算缝约 [34]\.\d\d km²/);
      },
    );
  });

  it('@m1 negative: 府州·丰州 recorded as yielding to higher-RMS faces → assembly priority error', () => {
    // TR-49：麟州·晋宁军 fid 92 已升 CCTS z12（无 ikcest 组装记录）；同一攻击改在仍为 ikcest 的
    // 府州·丰州（RMS 2622.3 m）上做：记让给同层级更高 RMS 的西夏（fid91）与辽上京道（区域键）。
    withCopy(
      (root) => {
        const sc = readJson(root, SIDECAR_051B) as {
          trace: { per_piece_km2: Record<string, { subtracted_km2: Record<string, number> }> };
        };
        const rec = sc.trace.per_piece_km2['府州·丰州']!;
        rec.subtracted_km2 = { ...rec.subtracted_km2, 'm0517:上京道': 34.89, fid91: 5.5 };
        write(root, SIDECAR_051B, sc);
      },
      (root) => {
        const msgs = errors(checkTanAssemblyPriority(loadTerritoryPieces(root).items, root)).join(
          '\n',
        );
        expect(msgs).toContain(
          `让给 piece:khitan-liao-tan-m0517-shangjing-1111（ikcest z7，RMS 15875.9 m） 34.89 km²：违反 ADR 0007`,
        );
        expect(msgs).toContain(
          `让给 piece:western-xia-tan-m0538-1111（ikcest z9，RMS 4395.1 m） 5.5 km²：违反 ADR 0007`,
        );
        // 让给更低 RMS 的辽西京道（fid86 819.8，原有记录）不报
        expect(msgs).not.toContain(`让给 ${LIAO_XIJING_1111_ID}`);
      },
    );
  });
});
