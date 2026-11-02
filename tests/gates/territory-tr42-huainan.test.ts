import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { area, bbox, booleanPointInPolygon, featureCollection, intersect } from '@turf/turf';
import { loadTerritoryPieces } from '../../scripts/lib/regimes';
import { checkCctsVertexProvenance, checkPieceClaims } from '../../scripts/validate/territory';

/**
 * TR-42：北宋 1111 淮南东路 + 淮南西路 CCTS ad1111 z12 谭图面（fid 231+）。
 * 州名据 CCTS 州域注记；光州 / 涟水军无 CHGIS 1111 治所，仅凭注记。
 * 面积为入库几何（turf 球面，容差 0.5%）。
 */
const repo = resolve(__dirname, '../..');
const DIR = 'data-src/regimes/territory';
const SONG_TAN = `${DIR}/pieces-tan-northern-song.geojson`;
const UP_TAN = `${DIR}/upstream/tan-atlas`;
const HN = /^piece:northern-song-tan-hn-[a-z-]+-1111$/;
const hnId = (slug: string) => `piece:northern-song-tan-hn-${slug}-1111`;

/** [fid, slug, 州名, 谭图注记, km², CHGIS seat | null] — AREAS_PLACEHOLDER */
export const HUAINAN: [number, string, string, string, number, [number, number] | null][] = [
  [231, 'yangzhou', '扬州', '揚州', 3977.0, [119.30320802853683, 32.554206233164415]],
  [232, 'bozhou-huainan', '亳州', '亳州', 8831.3, [116.20267646383556, 33.5936574506387]],
  [233, 'suzhou-huainan', '宿州', '宿州', 14408.5, [117.25149725216491, 33.48559676215461]],
  [234, 'chuzhou-chu', '楚州', '楚州', 9104.9, [119.45823764288335, 33.49513587596838]],
  [235, 'haizhou', '海州', '海州', 7311.9, [119.0480697312352, 34.43351537982549]],
  [236, 'taizhou-huainan', '泰州', '泰州', 9346.9, [120.3410741490801, 32.529692478570624]],
  [237, 'sizhou', '泗州', '泗州', 6668.8, [118.33312897250188, 33.055242745280665]],
  [238, 'chuzhou', '滁州', '滁州', 4912.2, [118.25375783606324, 32.29923407616214]],
  [239, 'zhenzhou', '真州', '真州', 2308.8, [118.85433767036527, 32.33415997733692]],
  [240, 'tongzhou-huainan', '通州', '通州', 3398.8, [121.22244304434416, 32.0089343638151]],
  [241, 'gaoyoujun', '高邮军', '高郵軍', 2659.9, [119.44348622067753, 32.84363892764531]],
  [242, 'lianshuijun', '涟水军', '漣水軍', 2181.7, null],
  [243, 'shouzhou', '寿州', '壽州', 21345.7, [116.44385224001009, 31.99786500634092]],
  [244, 'luzhou', '庐州', '廬州', 8243.9, [117.16086464942646, 31.710835541244094]],
  [245, 'qizhou-huainan', '蕲州', '蘄州', 7365.5, [115.58920448901824, 30.458458071445964]],
  [246, 'hezhou', '和州', '和州', 3934.1, [118.21843222655485, 31.683280585294376]],
  [247, 'shuzhou', '舒州', '舒州', 13013.8, [116.60741068413904, 30.59006584303532]],
  [248, 'haozhou', '濠州', '濠州', 6061.2, [117.59928837975454, 32.632409049371425]],
  [249, 'guangzhou-huainan', '光州', '光州', 11990.5, null],
  [250, 'huangzhou', '黄州', '黃州', 9643.3, [114.77719796741813, 31.06822845576069]],
  [251, 'wuweijun', '无为军', '無爲軍', 4787.2, [117.57599668234474, 31.352790890175427]],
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
  const root = mkdtempSync(join(tmpdir(), 'chm-tr42-hn-'));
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
const sidecarOf = (slug: string) => `${UP_TAN}/ad1111-hn-${slug}-gcp.json`;
const provenance = (root: string) =>
  errors(checkCctsVertexProvenance(loadTerritoryPieces(root).items, root)).join('\n');

describe('@m1 territory data: 北宋 1111 淮南东/西路 CCTS ad1111 z12 (TR-42)', () => {
  const song = read(repo, SONG_TAN);
  const hn = song.features.filter((f) => HN.test(f.properties.id));

  it('@m1 Huainan faces fid/names/areas/seats as traced', () => {
    expect(hn.length).toBeGreaterThanOrEqual(20);
    for (const [fid, slug, name, label, a, seat] of HUAINAN) {
      const f = byId(song, hnId(slug))!;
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

  it('@m1 光州 / 涟水军 named from 谭图 label only (no CHGIS 1111 seat)', () => {
    const guang = readJson(repo, sidecarOf('guangzhou-huainan'));
    expect(String(guang.trace_method)).toMatch(/仅凭谭图注记/);
    const lian = byId(song, hnId('lianshuijun'));
    if (lian) {
      const sc = readJson(repo, sidecarOf('lianshuijun'));
      expect(String(sc.trace_method)).toMatch(/涟水|漣水/);
    }
  });

  it('@m1 Huainan faces do not overlap each other or other 1111 Song tan faces', () => {
    const others = song.features.filter(
      (f) => !HN.test(f.properties.id) && f.properties.vf === 1111,
    );
    for (let i = 0; i < hn.length; i++) {
      const a = hn[i]!;
      for (const b of [...hn.slice(i + 1), ...others])
        expect(overlapKm2(a, b), `${a.properties.id} × ${b.properties.id}`).toBeLessThan(0.01);
    }
  });

  it('@m1 claims clean; provenance ok', () => {
    expect(checkPieceClaims(loadTerritoryPieces(repo).items, repo)).toEqual([]);
    expect(provenance(repo)).toBe('');
  });

  it('@m1 negative: sidecar missing spot_check / failed spot → ERROR', () => {
    const slug = HUAINAN[0]![1];
    withCopy(
      (root) => {
        const rel = sidecarOf(slug);
        const sc = readJson(root, rel);
        delete sc.spot_check;
        writeFileSync(join(root, rel), JSON.stringify(sc));
      },
      (root) => expect(provenance(root)).toMatch(/spot_check|vertex_method|抽查/),
    );
  });
});
