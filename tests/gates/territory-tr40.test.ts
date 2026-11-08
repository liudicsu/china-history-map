import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { area, booleanPointInPolygon, intersect, featureCollection } from '@turf/turf';
import { loadTerritoryPieces } from '../../scripts/lib/regimes';
import {
  checkCctsVertexProvenance,
  checkPieceClaims,
  checkTanAssemblyPriority,
  tanSourceTier,
} from '../../scripts/validate/territory';

/** TR-40：ADR 0007 第 7 条——谭图面组装先比底图层级、后比同层级 RMS；同幅州界优先；CCTS 顶点来源与抽查。 */
const repo = resolve(__dirname, '../..');
const DIR = 'data-src/regimes/territory';
const SONG_TAN = `${DIR}/pieces-tan-northern-song.geojson`;
const SONG_CHGIS = `${DIR}/pieces-chgis-northern-song.geojson`;
const UP_TAN = `${DIR}/upstream/tan-atlas`;
const SONG_TAN_CLAIMS = `${UP_TAN}/claims/pieces-tan-northern-song-claims.geojson`;
const SIDECAR_0525 = `${UP_TAN}/ikcest-m0525-song-yongxingjun-gcp.json`;
const SIDECAR_051B = `${UP_TAN}/ikcest-m051b-song-fuzhou-fengzhou-gcp.json`;
const SIDECAR_DAIZHOU = `${UP_TAN}/ad1111-daizhou-gcp.json`;
/** CCTS z11 手置面：原用河南府 fid 21，TR-41 京西北路 z12 面入库后 fid 21 退役，改用开封府 fid 23。 */
const SIDECAR_KAIFENG = `${UP_TAN}/ad1111-kaifeng-gcp.json`;
const LINZHOU = 'piece:northern-song-tan-m0525-linzhou-jinningjun-1111';
const FUFENG = 'piece:northern-song-tan-m051b-fuzhou-fengzhou-1111';
const KAIFENG = 'piece:northern-song-tan-kaifeng-1111';
const LINZHOU_SEAT: [number, number] = [110.482, 38.95];
const MOVED_KM2 = 34.89;

interface Feature {
  type?: string;
  properties: Record<string, unknown> & { id: string; claims?: Record<string, unknown>[] };
  geometry: unknown;
}
interface Fc {
  features: Feature[];
}
type Json = Record<string, unknown>;
type PerPiece = Record<string, Record<string, unknown>>;
const read = (root: string, rel: string) => JSON.parse(readFileSync(join(root, rel), 'utf8')) as Fc;
const readJson = (root: string, rel: string) =>
  JSON.parse(readFileSync(join(root, rel), 'utf8')) as Json;
const write = (root: string, rel: string, value: unknown) =>
  writeFileSync(join(root, rel), JSON.stringify(value));
const withCopy = (mutate: (root: string) => void, fn: (root: string) => void) => {
  const root = mkdtempSync(join(tmpdir(), 'chm-tr40-'));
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
const byId = (fc: Fc, id: string) => fc.features.find((f) => f.properties.id === id)!;
const km2 = (g: unknown) => area(g as never) / 1e6;
const perPiece = (sc: Json) => (sc.trace as Json).per_piece_km2 as PerPiece;
/** TR-49：仍有 ikcest 组装记录的只剩府州·丰州（RMS 2622.3 m）；层级优先的攻击需要一块 RMS 低于
 * CCTS z11 开封府（2600.8 m）的 ikcest 面，故在副本里把 fid 137 locator 的 rms_m 设为原 m0526 秦凤路
 * 的 1384.3 m（门禁只读 locator 的 rms_m 与层级）。 */
const lowRmsFufeng = (root: string) => {
  const fc = readJson(root, SONG_TAN) as { features: { properties: Json }[] };
  const f = fc.features.find((x) => x.properties.id === FUFENG)!;
  const src = (f.properties.sources as Json[])[0]!;
  src.locator = String(src.locator).replace(/rms_m=[\d.]+/, 'rms_m=1384.3');
  write(root, SONG_TAN, fc);
};
const priority = (root: string) =>
  errors(checkTanAssemblyPriority(loadTerritoryPieces(root).items, root)).join('\n');
const provenance = (root: string) =>
  errors(checkCctsVertexProvenance(loadTerritoryPieces(root).items, root)).join('\n');
const cctsSidecars = () =>
  readdirSync(join(repo, UP_TAN))
    .filter((f) => /^ad\d+-.*-gcp\.json$/.test(f))
    .map((f) => `${UP_TAN}/${f}`);

describe('@m1 territory data: ADR 0007 第 7 条 谭图组装层级优先 (TR-40)', () => {
  it('@m1 tanSourceTier: CCTS z12 > CCTS z11 > ikcest z9 > ikcest z7; unknown locator → undefined', () => {
    const r = (loc: string) => tanSourceTier(loc)?.rank;
    const c12 = r('tan-atlas-6:ccts-wmts=ad1111;z=12;rms_m=21');
    const c11 = r('tan-atlas-6:ccts-wmts=ad1111;z=11;rms_m=3236.9');
    const i9 = r('tan-atlas-6:ikcest-tan-raster=m0526;z=9;rms_m=1384.3');
    const i7 = r('tan-atlas-6:ikcest-tan-raster=m0517;z=7;rms_m=15875.9');
    expect(c12! < c11! && c11! < i9! && i9! < i7!).toBe(true);
    expect(tanSourceTier('tan-atlas-6:ccts-wmts=ad1111;rms_m=21')).toBeUndefined();
    expect(tanSourceTier('chgis-v6:foo=bar;z=12')).toBeUndefined();
  });

  it('@m1 repo is clean under the tier-first priority and vertex-provenance gates', () => {
    const pieces = loadTerritoryPieces(repo).items;
    expect(errors(checkTanAssemblyPriority(pieces, repo))).toEqual([]);
    expect(errors(checkCctsVertexProvenance(pieces, repo))).toEqual([]);
    expect(errors(checkPieceClaims(pieces, repo))).toEqual([]);
  });

  it('@m1 every CCTS sidecar records vertex_method; program-generated ones carry a passing spot_check', () => {
    const files = cctsSidecars();
    expect(files.length).toBeGreaterThanOrEqual(84);
    let generated = 0;
    for (const rel of files) {
      const sc = readJson(repo, rel);
      expect(['hand-placed', 'program-generated'], rel).toContain(sc.vertex_method);
      if (sc.vertex_method !== 'program-generated') continue;
      generated += 1;
      const s = sc.spot_check as Json;
      expect(s, rel).toMatchObject({ result: 'pass', max_px: 3 });
      const date = String(s.date);
      expect(date, rel).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10), rel).toBe(date);
      expect(
        // 「今天」取最东时区（UTC+14），免得 CST 凌晨写的日期在 UTC CI 上误判为未来
        date <= new Date(Date.now() + 14 * 3600_000).toISOString().slice(0, 10),
        `${rel} spot_check.date ${date} 晚于今天`,
      ).toBe(true);
      expect(s.passed, rel).toBe(s.sampled);
      expect(s.sampled as number, rel).toBeGreaterThanOrEqual(30);
      expect(String(sc.gcp_kind), rel).toMatch(/^program-generated/);
    }
    expect(generated).toBeGreaterThanOrEqual(21);
  });

  it('@m1 麟府北段 34.89 km² CCTS-府州 area moved fid 92 → fid 137 (同幅州界优先), pre-change geometry kept as claims', () => {
    const song = read(repo, SONG_TAN);
    const claims = read(repo, SONG_TAN_CLAIMS);
    const lz = byId(song, LINZHOU);
    const ff = byId(song, FUFENG);
    expect(booleanPointInPolygon(LINZHOU_SEAT, lz.geometry as never)).toBe(true);
    expect(booleanPointInPolygon(LINZHOU_SEAT, ff.geometry as never)).toBe(false);
    for (const [f, sign] of [
      [lz, -1],
      [ff, 1],
    ] as const) {
      const pre = byId(claims, `${f.properties.id}-pre-tr40`);
      expect(pre.properties.claimOf).toBe(f.properties.id);
      // 府州·丰州之后又让给河北真定府约 2.4 km²（TR-40 ⑤，-pre-tr40-hb），量移交时取河北裁切前几何
      // 两面之后又因岚州 / 火山军 / 保德军州界改贴河线（TR-40 (a)，-pre-tr40a）各有数 km² 进出，量移交时取其前几何
      const after =
        f === ff ? byId(claims, `${FUFENG}-pre-tr40-hb`) : byId(claims, `${LINZHOU}-pre-tr40a`);
      const delta = km2(after) - km2(pre);
      expect(Math.abs(delta - sign * MOVED_KM2)).toBeLessThan(0.5);
      const c = f.properties.claims!.find((x) => String(x.id).endsWith('-geometry-pre-tr40'))!;
      expect(c.school).toBe('source');
      expect(String(c.note)).toContain(`${MOVED_KM2} km²`);
      expect(String(c.note)).toContain('同幅明确州界优先于 RMS / 估分');
    }
    // 移过去的那一块在 TR-40 前属 fid 92、现属 fid 137
    const pre92 = byId(claims, `${LINZHOU}-pre-tr40`);
    // TR-49：fid 137 又并入 92|137 接缝洞（HEAD 属 fid 92），移交量在 TR-49 前的 137（-pre-tr49，即 TR-40/41 后几何）上量；
    // 并核现 137 仍完整含这块移交区（TR-40 裁定不被推翻）
    const ffTr40 = claims.features.find((x) => x.properties.id === `${FUFENG}-pre-tr49`) ?? ff;
    const moved = intersect(featureCollection([pre92 as never, ffTr40 as never]))!;
    expect(Math.abs(km2(moved) - MOVED_KM2)).toBeLessThan(0.5);
    const kept = intersect(featureCollection([moved as never, ff as never]));
    expect(km2(moved) - (kept ? km2(kept) : 0)).toBeLessThan(0.01);
    const rec92 = perPiece(readJson(repo, SIDECAR_0525))['麟州·晋宁军']!;
    expect(rec92.boundary_ruled_km2).toEqual({ 'm051b:府州·丰州': MOVED_KM2 });
    expect(String(rec92.boundary_ruled_by)).toContain('ccts-wmts=ad1111;z=12');
    for (const rel of [SIDECAR_0525, SIDECAR_051B]) {
      const t = readJson(repo, rel).trace as Json;
      expect(String((t.linzhou_north as Json).method)).toContain('已按 CCTS ad1111 州界复核');
      expect((t.tr40 as Json).linzhou_north).toEqual({
        moved_92_to_137_km2: MOVED_KM2,
        withheld_in92_km2: 0,
      });
    }
    const preclip = ff.properties.claims!.find((x) => String(x.id).endsWith('-geometry-preclip'))!;
    expect(String(preclip.note)).toContain('已按 CCTS ad1111 州界复核');
    expect(String(preclip.note)).not.toContain('待裁');
  });

  it('@m1 CHGIS 北宋 pre-clip notes name the CCTS 河东 clip (TR-39 pieces)', () => {
    const fc = read(repo, SONG_CHGIS);
    const notes = fc.features.flatMap((f) =>
      (f.properties.claims ?? [])
        .filter((c) => String(c.id).endsWith('-geometry-preclip'))
        .map((c) => String(c.note)),
    );
    expect(notes).toHaveLength(6);
    for (const n of notes) expect(n).toContain('CCTS ad1111 z12 河东 21 块');
    // 河北路面（fid 159 起）的文案与 clippedBy 见 territory-tr40-hebei.test.ts
  });

  it('@m1 negative: lower-RMS lower-tier (ikcest) piece recorded as clipping a CCTS piece → error', () => {
    withCopy(
      (root) => {
        lowRmsFufeng(root);
        const sc = readJson(root, SIDECAR_051B);
        const rec = perPiece(sc)['府州·丰州']!;
        rec.clips_km2 = { ...(rec.clips_km2 as Json), fid23: 5.5 };
        write(root, SIDECAR_051B, sc);
      },
      (root) => {
        const msgs = priority(root);
        expect(msgs).toContain(
          `${FUFENG}（ikcest z9，RMS 1384.3 m） 记录裁去 ${KAIFENG}（CCTS z11，RMS 2600.8 m） 5.5 km²`,
        );
      },
    );
  });

  it('@m1 positive: ikcest piece yielding to a higher-RMS CCTS piece is allowed (tier first)', () => {
    withCopy(
      (root) => {
        lowRmsFufeng(root);
        const sc = readJson(root, SIDECAR_051B);
        const rec = perPiece(sc)['府州·丰州']!;
        // 仅保留对 CCTS z11 开封(fid23) 的让出：本片 RMS 被压到 1384.3，同层级对西京的原记录会另行违规
        rec.subtracted_km2 = { fid23: 5.5 };
        write(root, SIDECAR_051B, sc);
      },
      (root) => expect(priority(root)).toBe(''),
    );
  });

  it('@m1 negative: same tier still decided by RMS (府州·丰州 yielding to higher-RMS 西夏) → error', () => {
    withCopy(
      (root) => {
        const sc = readJson(root, SIDECAR_051B);
        const rec = perPiece(sc)['府州·丰州']!;
        rec.subtracted_km2 = { ...(rec.subtracted_km2 as Json), fid91: 3.3 };
        write(root, SIDECAR_051B, sc);
      },
      (root) =>
        expect(priority(root)).toContain(
          `${FUFENG}（ikcest z9，RMS 2622.3 m） 让给 piece:western-xia-tan-m0538-1111（ikcest z9，RMS 4395.1 m） 3.3 km²：违反 ADR 0007 组装优先级`,
        ),
    );
  });

  it('@m1 negative: boundary_ruled_km2 without a CCTS boundary_ruled_by → error', () => {
    for (const by of [undefined, 'ikcest-tan-raster=m051b 治所估分']) {
      withCopy(
        (root) => {
          // TR-49：麟州·晋宁军已无 ikcest 组装记录；在府州·丰州记一条无 CCTS 依据的州界改划
          const sc = readJson(root, SIDECAR_051B);
          const rec = perPiece(sc)['府州·丰州']!;
          rec.boundary_ruled_km2 = { fid92: 1.5 };
          if (by === undefined) delete rec.boundary_ruled_by;
          else rec.boundary_ruled_by = by;
          write(root, SIDECAR_051B, sc);
        },
        (root) => expect(priority(root)).toMatch(/boundary_ruled_km2.*boundary_ruled_by/),
      );
    }
  });

  it('@m1 negative: CCTS sidecar missing vertex_method / spot_check, or failed spot-check → error', () => {
    const cases: [string, (sc: Json) => void, RegExp][] = [
      [
        SIDECAR_KAIFENG,
        (sc) => delete sc.vertex_method,
        /ad1111-kaifeng-gcp\.json 缺 vertex_method/,
      ],
      [
        SIDECAR_DAIZHOU,
        (sc) => delete sc.vertex_method,
        /ad1111-daizhou-gcp\.json 缺 vertex_method/,
      ],
      [
        SIDECAR_DAIZHOU,
        (sc) => delete sc.spot_check,
        /ad1111-daizhou-gcp\.json vertex_method=program-generated 但缺合法 spot_check/,
      ],
      [
        SIDECAR_DAIZHOU,
        (sc) => delete (sc.spot_check as Json).date,
        /vertex_method=program-generated 但缺合法 spot_check/,
      ],
      [
        SIDECAR_DAIZHOU,
        (sc) => ((sc.spot_check as Json).result = 'fail'),
        /ad1111-daizhou-gcp\.json spot_check 未通过/,
      ],
      [
        SIDECAR_DAIZHOU,
        (sc) => ((sc.spot_check as Json).passed = 27),
        /ad1111-daizhou-gcp\.json spot_check 未通过（27\/30）/,
      ],
    ];
    for (const [rel, mutate, re] of cases) {
      withCopy(
        (root) => {
          const sc = readJson(root, rel);
          mutate(sc);
          write(root, rel, sc);
        },
        (root) => expect(provenance(root)).toMatch(re),
      );
    }
  });
});
