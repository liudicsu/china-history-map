import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { area } from '@turf/turf';
import { loadTerritoryPieces } from '../../scripts/lib/regimes';
import {
  checkNorth1111SeamGaps,
  checkPieceClaims,
  loadSeamLand,
  loadSeamTanSea,
  loadSeamConcave,
  type ValidPiece,
} from '../../scripts/validate/territory';

/**
 * TR-41（裁定 TR-40 待裁 (c)）数据部分：接缝门禁东扩到海岸后，沧州并入無棣单元（重抓 CCTS z12
 * 海岸瓦片）、清州并入當城寨单元与国界以南窄带；改前几何留 -pre-tr41c claim。
 */
const repo = resolve(__dirname, '../..');
const DIR = 'data-src/regimes/territory';
const SONG_TAN = `${DIR}/pieces-tan-northern-song.geojson`;
const UP_TAN = `${DIR}/upstream/tan-atlas`;
const CLAIMS = `${UP_TAN}/claims/pieces-tan-northern-song-claims.geojson`;
const CANGZHOU = 'piece:northern-song-tan-hb-cangzhou-1111';
const QINGZHOU = 'piece:northern-song-tan-hb-qingzhou-hebei-1111';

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
const byId = (fc: Fc, id: string) => fc.features.find((f) => f.properties.id === id)!;
const km2 = (f: Feature) => area(f as never) / 1e6;
const errors = (issues: { level: string; message: string }[]) =>
  issues.filter((i) => i.level === 'error').map((i) => i.message);
const validPieces = (root: string): ValidPiece[] =>
  loadTerritoryPieces(root).items.map((located) => {
    const p = located.value.props as { id: string; regimeId: string; vf: number; vt: number };
    return { id: p.id, regimeId: p.regimeId, vf: p.vf, vt: p.vt, located } as ValidPiece;
  });

/** [piece id, sidecar slug, 改前 km², 改后 km²]（turf 球面面积，容差 0.5%）。 */
const MERGED: readonly [string, string, number, number][] = [
  [CANGZHOU, 'cangzhou', 12126.3, 13134.8],
  [QINGZHOU, 'qingzhou-hebei', 1751.7, 1905.1],
];

describe('@m1 territory data: 北宋 1111 河北东路沿海接缝（TR-41 (c)）', () => {
  it('@m1 沧州 / 清州 merged cells: pre-tr41c claims, sidecar tr41_merge, spot check', () => {
    const song = read(repo, SONG_TAN);
    const claims = read(repo, CLAIMS);
    for (const [id, slug, pre, post] of MERGED) {
      const f = byId(song, id);
      expect(Math.abs(km2(f) - post) / post, slug).toBeLessThan(0.005);
      const c = f.properties.claims!.find((x) => String(x.id).endsWith('-geometry-pre-tr41c'))!;
      expect([c.school, c.method, c.field], slug).toEqual(['source', 'derived', 'geometry']);
      expect(String(c.note), slug).toContain('TR-41');
      const pf = byId(claims, `${id}-pre-tr41c`);
      expect(pf.properties.claimOf).toBe(id);
      expect(Math.abs(km2(pf) - pre) / pre, slug).toBeLessThan(0.005);
      const sc = JSON.parse(
        readFileSync(join(repo, `${UP_TAN}/ad1111-hb-${slug}-gcp.json`), 'utf8'),
      ) as Json;
      const m = sc.tr41_merge as Json;
      expect(m.tier, slug).toBe('ccts-wmts=ad1111;z=12');
      expect(Math.abs((m.area_km2_post as number) - post), slug).toBeLessThan(0.05);
      expect((sc.clip as Json).area_km2_final, slug).toBe(post);
      expect(sc.spot_check, slug).toMatchObject({ sampled: 30, passed: 30, result: 'pass' });
    }
  });

  it('@m1 real data: seam gate (land-only east of 116°E, sea = basemap ∪ 谭图 z12 sea) and claims are clean', () => {
    const land = loadSeamLand(repo);
    expect(land, 'data-build/basemap/land.geojson（先运行 npm run data:build）').not.toBeNull();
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
    expect(checkPieceClaims(loadTerritoryPieces(repo).items, repo)).toEqual([]);
  });

  it('@m1 restoring the pre-tr41c 沧州 / 清州 geometry re-opens land seams > 1 km²', () => {
    const land = loadSeamLand(repo);
    const root = mkdtempSync(join(tmpdir(), 'chm-tr41c-'));
    try {
      cpSync(join(repo, DIR), join(root, DIR), { recursive: true });
      const song = read(root, SONG_TAN);
      const claims = read(root, CLAIMS);
      for (const [id] of MERGED) byId(song, id).geometry = byId(claims, `${id}-pre-tr41c`).geometry;
      writeFileSync(join(root, SONG_TAN), JSON.stringify(song));
      const msgs = errors(checkNorth1111SeamGaps(validPieces(root), land)).join('\n');
      expect(msgs).toContain(CANGZHOU);
      expect(msgs).toContain(QINGZHOU);
      expect(msgs).toContain('只计陆地');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
