import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { area, bbox, booleanPointInPolygon, featureCollection, intersect } from '@turf/turf';
import { loadTerritoryPieces } from '../../scripts/lib/regimes';
import { checkCctsVertexProvenance, checkPieceClaims } from '../../scripts/validate/territory';

/**
 * TR-48：北宋 1111 广南西路平州（fid 357）CCTS ad1111 z12 谭图面。
 * 牵头方拍板：按《宋史》卷 90「废允州，权留平州」描入。谭图无独立「平州」注记；
 * 以王口砦治所 + gn01f cell6 墨线圈定（原挂「融州」注记之北叶），与融州（fid 335）
 * 按墨线分割；羁縻不并入。融州裁前几何 -pre-tr48-pz。
 * 自检：spot_check 30/30；gridedge raw=0 off-ink=0。
 */
const repo = resolve(__dirname, '../..');
const DIR = 'data-src/regimes/territory';
const SONG_TAN = `${DIR}/pieces-tan-northern-song.geojson`;
const UP_TAN = `${DIR}/upstream/tan-atlas`;
const pingId = 'piece:northern-song-tan-gn-ping-1111';
const rongzId = 'piece:northern-song-tan-gn-rongz-1111';
const sidecarOf = (slug: string) => `${UP_TAN}/ad1111-gn-${slug}-gcp.json`;

/** [fid, slug, 州名, 谭图注记/region, km²（turf）, CHGIS 治所] */
const PING: [number, string, string, string, number, [number, number]] = [
  357,
  'ping',
  '平州',
  '平州',
  4518.6,
  [109.4719, 25.661],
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
  const root = mkdtempSync(join(tmpdir(), 'chm-tr48-pz-'));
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
const provenance = (root: string) =>
  errors(checkCctsVertexProvenance(loadTerritoryPieces(root).items, root)).join('\n');

describe('@m1 territory data: 北宋 1111 广南西路平州 CCTS ad1111 z12 (TR-48)', () => {
  const song = read(repo, SONG_TAN);
  const [fid, slug, name, label, a, seat] = PING;
  const ping = byId(song, pingId)!;
  const rongz = byId(song, rongzId)!;

  it('@m1 Pingzhou face fid/name/area/seat as traced', () => {
    expect(fidOf(ping)).toBe(fid);
    const loc = String((ping.properties.sources as Json[])[0]!.locator);
    expect(loc).toContain('ccts-wmts=ad1111;z=12;');
    expect(loc).toContain(`gcpFile=${sidecarOf(slug)};`);
    expect(loc).toContain(`region=${label}`);
    expect(Math.abs(km2(ping) - a) / a).toBeLessThan(0.005);
    expect(booleanPointInPolygon(seat, ping.geometry as never), `${name}治所`).toBe(true);
    const sc = readJson(repo, sidecarOf(slug));
    expect(sc.region).toBe(label);
    expect(sc.vertex_method).toBe('program-generated');
    expect(sc.spot_check).toMatchObject({ sampled: 30, passed: 30, result: 'pass' });
    expect(sc.grid_edge_check).toMatchObject({ result: 'pass', off_ink_km: 0 });
    expect((sc.grid_edge_check as Json).raw_km as number).toBeLessThan(1);
    expect(String(sc.note)).toMatch(/平州|宋史|王口/);
  });

  it('@m1 融州让出平州；裁前 claim -pre-tr48-pz；两面不叠', () => {
    expect(Math.abs(km2(rongz) - 11411.2) / 11411.2).toBeLessThan(0.005);
    const claims = (rongz.properties.claims ?? []) as { id?: string }[];
    expect(claims.some((c) => String(c.id).includes('pre-tr48-pz'))).toBe(true);
    expect(overlapKm2(ping, rongz)).toBeLessThan(0.01);
    // 融州治所仍在融州、不在平州
    expect(booleanPointInPolygon([109.2485, 25.0654], rongz.geometry as never)).toBe(true);
    expect(booleanPointInPolygon([109.2485, 25.0654], ping.geometry as never)).toBe(false);
  });

  it('@m1 Pingzhou does not overlap other 1111 Song tan faces', () => {
    const others = song.features.filter(
      (f) => f.properties.id !== pingId && f.properties.vf === 1111,
    );
    for (const b of others)
      expect(overlapKm2(ping, b), `${pingId} × ${b.properties.id}`).toBeLessThan(0.01);
  });

  it('@m1 claims clean; provenance ok', () => {
    expect(checkPieceClaims(loadTerritoryPieces(repo).items, repo)).toEqual([]);
    expect(provenance(repo)).toBe('');
  });

  it('@m1 negative: sidecar missing spot_check / failed spot → ERROR', () => {
    withCopy(
      (root) => {
        const rel = sidecarOf(slug);
        const sc = readJson(root, rel);
        delete sc.spot_check;
        writeFileSync(join(root, rel), JSON.stringify(sc));
      },
      (root) => expect(provenance(root)).toMatch(/spot_check/),
    );
    withCopy(
      (root) => {
        const rel = sidecarOf(slug);
        const sc = readJson(root, rel);
        sc.spot_check = { ...(sc.spot_check as object), passed: 29, result: 'fail' };
        writeFileSync(join(root, rel), JSON.stringify(sc));
      },
      (root) => expect(provenance(root)).toMatch(/spot/),
    );
  });
});
