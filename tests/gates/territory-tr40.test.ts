import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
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
const UP_TAN = `${DIR}/upstream/tan-atlas`;
const SIDECAR_0525 = `${UP_TAN}/ikcest-m0525-song-yongxingjun-gcp.json`;
const SIDECAR_0526 = `${UP_TAN}/ikcest-m0526-song-qinfeng-gcp.json`;
const SIDECAR_DAIZHOU = `${UP_TAN}/ad1111-daizhou-gcp.json`;
const SIDECAR_HENANFU = `${UP_TAN}/ad1111-henanfu-gcp.json`;
const FUFENG = 'piece:northern-song-tan-m051b-fuzhou-fengzhou-1111';
const HENANFU = 'piece:northern-song-tan-henanfu-1111';
const HUIZHOU_0526 = 'piece:northern-song-tan-m0526-huizhou-1111';

type Json = Record<string, unknown>;
type PerPiece = Record<string, Record<string, unknown>>;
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
const perPiece = (sc: Json) => (sc.trace as Json).per_piece_km2 as PerPiece;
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
      expect(s, rel).toMatchObject({ result: 'pass', date: '2026-10-27', max_px: 3 });
      expect(s.passed, rel).toBe(s.sampled);
      expect(s.sampled as number, rel).toBeGreaterThanOrEqual(30);
      expect(String(sc.gcp_kind), rel).toMatch(/^program-generated/);
    }
    expect(generated).toBeGreaterThanOrEqual(21);
  });

  it('@m1 negative: lower-RMS lower-tier (ikcest) piece recorded as clipping a CCTS piece → error', () => {
    withCopy(
      (root) => {
        const sc = readJson(root, SIDECAR_0526);
        const rec = perPiece(sc)['会州']!;
        rec.clips_km2 = { ...(rec.clips_km2 as Json), fid21: 5.5 };
        write(root, SIDECAR_0526, sc);
      },
      (root) => {
        const msgs = priority(root);
        expect(msgs).toContain(
          `${HUIZHOU_0526}（ikcest z9，RMS 1384.3 m） 记录裁去 ${HENANFU}（CCTS z11，RMS 3236.9 m） 5.5 km²`,
        );
      },
    );
  });

  it('@m1 positive: ikcest piece yielding to a higher-RMS CCTS piece is allowed (tier first)', () => {
    withCopy(
      (root) => {
        const sc = readJson(root, SIDECAR_0526);
        const rec = perPiece(sc)['会州']!;
        rec.subtracted_km2 = { ...(rec.subtracted_km2 as Json), fid21: 5.5 };
        write(root, SIDECAR_0526, sc);
      },
      (root) => expect(priority(root)).toBe(''),
    );
  });

  it('@m1 negative: same tier still decided by RMS (麟州·晋宁军 yielding to higher-RMS 府州·丰州) → error', () => {
    withCopy(
      (root) => {
        const sc = readJson(root, SIDECAR_0525);
        const rec = perPiece(sc)['麟州·晋宁军']!;
        rec.subtracted_km2 = { ...(rec.subtracted_km2 as Json), 'm051b:府州·丰州': 3.3 };
        write(root, SIDECAR_0525, sc);
      },
      (root) =>
        expect(priority(root)).toContain(
          `让给 ${FUFENG}（ikcest z9，RMS 2622.3 m） 3.3 km²：违反 ADR 0007 组装优先级`,
        ),
    );
  });

  it('@m1 negative: CCTS sidecar missing vertex_method / spot_check, or failed spot-check → error', () => {
    const cases: [string, (sc: Json) => void, RegExp][] = [
      [
        SIDECAR_HENANFU,
        (sc) => delete sc.vertex_method,
        /ad1111-henanfu-gcp\.json 缺 vertex_method/,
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
