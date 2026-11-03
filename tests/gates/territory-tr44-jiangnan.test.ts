import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { area, bbox, booleanPointInPolygon, featureCollection, intersect } from '@turf/turf';
import { loadTerritoryPieces } from '../../scripts/lib/regimes';
import { checkCctsVertexProvenance, checkPieceClaims } from '../../scripts/validate/territory';

/**
 * TR-44：北宋 1111 江南东路（fid 266–275）/ 江南西路（fid 276–285）CCTS ad1111 z12 谭图面。
 * 州名据 CCTS 州域注记；20 州军均有 CHGIS 1111 治所。路界据谭图路界墨：江州与洪州 / 兴国军之间为路界，
 * 江州归江南东路；兴国军归江南西路。池州与淮南舒州在长风沙洲处重叠约 178.9 km²，按已入库面优先让出。
 * 面积为入库几何（turf 球面，容差 0.5%）。
 */
const repo = resolve(__dirname, '../..');
const DIR = 'data-src/regimes/territory';
const SONG_TAN = `${DIR}/pieces-tan-northern-song.geojson`;
const UP_TAN = `${DIR}/upstream/tan-atlas`;
const JN = /^piece:northern-song-tan-jn-[a-z-]+-1111$/;
const jnId = (slug: string) => `piece:northern-song-tan-jn-${slug}-1111`;

/** [fid, slug, 州名, 谭图注记, km²（turf）, CHGIS v6 1111 治所] */
export const JIANGNAN: [number, string, string, string, number, [number, number] | null][] = [
  [266, 'jiangning', '江宁府', '江寧府', 6043.3, [119.06323159797269, 31.70453368569399]],
  [267, 'xuanzhou', '宣州', '宣州', 11521.2, [118.56409892133833, 30.63732449004655]],
  [268, 'shezhou', '歙州', '歙州', 11555.3, [118.060559703233, 29.728187709626404]],
  [269, 'chizhou', '池州', '池州', 9879.9, [117.43706783937195, 30.349814969065953]],
  [270, 'raozhou', '饶州', '饒州', 15364.0, [117.06675044147144, 29.050076690903452]],
  [271, 'xinzhou-jiangdong', '信州', '信州', 13624.3, [117.71008803118357, 28.357359386124866]],
  [272, 'taiping', '太平州', '太平州', 3280.3, [118.45743628117975, 31.36601358598331]],
  [273, 'guangde', '广德军', '廣德軍', 4165.0, [119.28785352013861, 30.961916479888927]],
  [274, 'nankang', '南康军', '南康軍', 2964.3, [115.96280201335942, 29.229704925263412]],
  [275, 'jiangzhou', '江州', '江州', 7153.5, [115.98775109802627, 29.662163777577316]],
  [276, 'hongzhou', '洪州', '洪州', 23532.3, [115.30468332007383, 28.77848228198345]],
  [277, 'qianzhou', '虔州', '虔州', 32078.0, [115.45952218368141, 25.68964423930352]],
  [278, 'jizhou-jiangxi', '吉州', '吉州', 24163.0, [114.78837781345946, 26.91231000332885]],
  [279, 'yuanzhou', '袁州', '袁州', 8756.2, [114.22138823597336, 27.84458737702412]],
  [280, 'fuzhou-jiangxi', '抚州', '撫州', 10483.1, [116.28215002838843, 27.76329554941341]],
  [281, 'yunzhou', '筠州', '筠州', 5768.4, [115.00721328327981, 28.35535560479333]],
  [282, 'nanan', '南安军', '南安軍', 7083.2, [114.40172798422006, 25.730870885924904]],
  [283, 'linjiang', '临江军', '臨江軍', 5411.8, [115.24511825800101, 27.798988305977524]],
  [284, 'jianchang', '建昌军', '建昌軍', 8674.6, [116.65459277009394, 27.23577068225826]],
  [285, 'xingguo', '兴国军', '興國軍', 6797.5, [114.89436266644762, 29.800355091344684]],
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
  const root = mkdtempSync(join(tmpdir(), 'chm-tr44-jn-'));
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
const sidecarOf = (slug: string) => `${UP_TAN}/ad1111-jn-${slug}-gcp.json`;
const provenance = (root: string) =>
  errors(checkCctsVertexProvenance(loadTerritoryPieces(root).items, root)).join('\n');

describe('@m1 territory data: 北宋 1111 江南东 / 西路 CCTS ad1111 z12 (TR-44)', () => {
  const song = read(repo, SONG_TAN);
  const jn = song.features.filter((f) => JN.test(f.properties.id));

  it('@m1 Jiangnan faces fid/names/areas/seats as traced', () => {
    expect(jn.length).toBe(JIANGNAN.length);
    for (const [fid, slug, name, label, a, seat] of JIANGNAN) {
      const f = byId(song, jnId(slug))!;
      expect(fidOf(f), slug).toBe(fid);
      const loc = String((f.properties.sources as Json[])[0]!.locator);
      expect(loc, slug).toContain('ccts-wmts=ad1111;z=12;');
      expect(loc, slug).toContain(`gcpFile=${sidecarOf(slug)};`);
      expect(loc, slug).toContain(`region=${label}`);
      expect(Math.abs(km2(f) - a) / a, slug).toBeLessThan(0.005);
      if (seat) expect(booleanPointInPolygon(seat, f.geometry as never), `${name}治所`).toBe(true);
      const sc = readJson(repo, sidecarOf(slug));
      expect(sc.region, slug).toBe(label);
      expect((sc.validation as Json).expected_checks_ok, slug).toBe(true);
      expect(sc.vertex_method, slug).toBe('program-generated');
      expect(sc.spot_check, slug).toMatchObject({ sampled: 30, passed: 30, result: 'pass' });
    }
  });

  it('@m1 江州归江南东路、兴国军归江南西路（谭图路界墨）；池州让出长风沙洲记入 sidecar', () => {
    const route = (slug: string) =>
      String((readJson(repo, sidecarOf(slug)).note as string).match(/（(江南[东西]路)）/)?.[1]);
    expect(route('jiangzhou')).toBe('江南东路');
    expect(route('xingguo')).toBe('江南西路');
    const clip = readJson(repo, sidecarOf('chizhou')).clip as Json;
    const ceded = clip.ceded_to_existing_km2 as Record<string, number>;
    expect(ceded['piece:northern-song-tan-hn-shuzhou-1111']).toBeGreaterThan(170);
  });

  it('@m1 Jiangnan faces do not overlap each other or other 1111 Song tan faces', () => {
    const others = song.features.filter(
      (f) => !JN.test(f.properties.id) && f.properties.vf === 1111,
    );
    for (let i = 0; i < jn.length; i++) {
      const a = jn[i]!;
      for (const b of [...jn.slice(i + 1), ...others])
        expect(overlapKm2(a, b), `${a.properties.id} × ${b.properties.id}`).toBeLessThan(0.01);
    }
  });

  it('@m1 claims clean; provenance ok', () => {
    expect(checkPieceClaims(loadTerritoryPieces(repo).items, repo)).toEqual([]);
    expect(provenance(repo)).toBe('');
  });

  it('@m1 negative: sidecar missing spot_check / failed spot → ERROR', () => {
    const slug = JIANGNAN[0]![1];
    withCopy(
      (root) => {
        const rel = sidecarOf(slug);
        const sc = readJson(root, rel);
        delete sc.spot_check;
        writeFileSync(join(root, rel), JSON.stringify(sc));
      },
      (root) => expect(provenance(root)).toMatch(/spot_check|vertex_method|抽查/),
    );
    withCopy(
      (root) => {
        const rel = sidecarOf(JIANGNAN[1]![1]);
        const sc = readJson(root, rel);
        sc.spot_check = { ...(sc.spot_check as Json), passed: 29 };
        writeFileSync(join(root, rel), JSON.stringify(sc));
      },
      (root) => expect(provenance(root)).not.toBe(''),
    );
  });
});
