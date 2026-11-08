import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { area, bbox, booleanPointInPolygon, featureCollection, intersect } from '@turf/turf';
import { describe, expect, it } from 'vitest';
import { exactSphericalAreaKm2 } from '../../scripts/build/territory-clip-chgis-by-tan';
import { loadTerritoryPieces } from '../../scripts/lib/regimes';
import {
  checkCctsVertexProvenance,
  checkPieceClaims,
  checkPieceOverlaps,
  checkTanAtlasPieces,
  type ValidPiece,
} from '../../scripts/validate/territory';

/**
 * TR-53：北宋 1111 滑州（京西北路飞地）CCTS ad1111 z12 新面 fid 358。
 * 负责人 2026-11-09 裁定：限定此面——CCTS 无「滑州」州名注记、CHGIS v6 无滑州府州级点面，
 * 判名改用《宋史》卷85 滑州条（縣三：白馬 / 韋城 / 胙城）+ CCTS 县注记 + CHGIS v6 1111 三县点全在面内，
 * ikcest m051d（图题「北宋京畿」，年份注记不可读、未核实为 1111）z11「滑州」截图只作旁证；不推广到任意三县面。
 * 几何取 CCTS ad1111 z12 路界 / 河线墨（文献只判名与存续）。开封府 z11（fid 23）按 ADR 0007 第 7 条让出
 * 3.019 km²，CHGIS 北宋 1111（fid 19）经 reclip 让出飞地东部；宋辽外界不动，宋 union 只增内部空洞。
 */
const repo = resolve(__dirname, '../..');
const DIR = 'data-src/regimes/territory';
const SONG_TAN = `${DIR}/pieces-tan-northern-song.geojson`;
const UP = `${DIR}/upstream/tan-atlas`;
const CLAIMS = `${UP}/claims/pieces-tan-northern-song-claims.geojson`;
const CHGIS = `${DIR}/pieces-chgis-northern-song.geojson`;
const CHGIS_CLAIMS = `${DIR}/upstream/chgis-v6/claims/pieces-chgis-northern-song-claims.geojson`;
const SIDECAR = `${UP}/ad1111-jx-huazhou-gcp.json`;
const HZ = 'piece:northern-song-tan-jx-huazhou-1111';
const KAIFENG = 'piece:northern-song-tan-kaifeng-1111';
const CHGIS_1111 = 'piece:northern-song-chgis-1111';
/** z12 邻面（滑州面已对其外扩 1e-6° 作差）。 */
const Z12_NEIGHBOURS = [
  'piece:northern-song-tan-hb-weizhou-1111',
  'piece:northern-song-tan-hb-anlijun-1111',
  'piece:northern-song-tan-hb-damingfu-1111',
  'piece:northern-song-tan-jd-puzhou-jingdong-1111',
  'piece:northern-song-tan-jd-xingrenfu-1111',
  'piece:northern-song-tan-jd-kaifeng-dong-1111',
];
type Pos = [number, number];
/** 《宋史》卷85 滑州「縣三」对应 CHGIS v6 1111 县点 [名, sys_id, lon, lat]。 */
const MEMBER_COUNTIES: [string, number, number, number][] = [
  ['白马县', 82321, 114.54346, 35.56445],
  ['韦城县', 82345, 114.77003, 35.4184],
  ['胙城县', 82292, 114.22195, 35.31471],
];
/** 面外最近的他州 1111 县点（卫南 = 开德府，3.2 km）。 */
const NON_MEMBERS: [string, number, number][] = [
  ['卫南县', 114.83506, 35.55474],
  ['黎阳县', 114.54432, 35.66839],
  ['长垣县', 114.62229, 35.14716],
  ['封丘县', 114.40883, 35.03968],
  ['酸枣县', 114.09719, 35.16445],
  ['汲县', 114.068779, 35.416],
  ['卫县', 114.29176, 35.60871],
  ['临河县', 114.698755, 35.754856],
];
const SONGSHI_LOCATOR = 'https://zh.wikisource.org/w/index.php?title=宋史/卷085&oldid=2618630';
const M051D_LOCATOR =
  'https://ikcest-drr.data.ac.cn/map/m051d?fullscreen=1&zoom=10&lat=35.39&lon=114.58#10/35.3900/114.5800';

type Json = Record<string, unknown>;
interface Feature {
  type?: string;
  properties: Json & { id: string; claims?: Json[]; vf?: number; vt?: number };
  geometry: { type: string; coordinates: unknown };
}
interface Fc {
  features: Feature[];
}
const read = (root: string, rel: string) => JSON.parse(readFileSync(join(root, rel), 'utf8')) as Fc;
const readJson = (root: string, rel: string) =>
  JSON.parse(readFileSync(join(root, rel), 'utf8')) as Json;
const write = (root: string, rel: string, v: unknown) =>
  writeFileSync(join(root, rel), JSON.stringify(v));
const byId = (fc: Fc, id: string) => fc.features.find((f) => f.properties.id === id);
const km2 = (g: unknown) => area(g as never) / 1e6;
const overlapKm2 = (a: Feature, b: Feature) => {
  const [ax0, ay0, ax1, ay1] = bbox(a as never);
  const [bx0, by0, bx1, by1] = bbox(b as never);
  if (!(ax0 <= bx1 && bx0 <= ax1 && ay0 <= by1 && by0 <= ay1)) return 0;
  const g = intersect(featureCollection([a as never, b as never]));
  return g ? km2(g) : 0;
};
const errors = (xs: { level: string; message: string }[]) =>
  xs.filter((x) => x.level === 'error').map((x) => x.message);
const withCopy = (mutate: (root: string) => void, fn: (root: string) => void) => {
  const root = mkdtempSync(join(tmpdir(), 'chm-tr53-'));
  try {
    cpSync(join(repo, DIR), join(root, DIR), { recursive: true });
    cpSync(join(repo, 'docs/review/tr53'), join(root, 'docs/review/tr53'), { recursive: true });
    mutate(root);
    fn(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
};
const validSong = (root: string): ValidPiece[] =>
  loadTerritoryPieces(root)
    .items.map((located) => {
      const p = located.value.props as { id: string; regimeId: string; vf: number; vt: number };
      return { id: p.id, regimeId: p.regimeId, vf: p.vf, vt: p.vt, located } as ValidPiece;
    })
    .filter((p) => p.regimeId === 'regime:northern-song' && p.vf <= 1111 && p.vt >= 1111);

/**
 * 滑州面判名 / 存续 / 年份语义的限定检查（负责人裁定只适用于本面）：
 * 三县点全在面内、他州近邻县点全在面外；sidecar naming 带《宋史》原文与 locator、CCTS 无州名注记的披露、
 * m051d 截图 locator 与「年份未核实」；piece 年份 1111 与 ad1111 图层一致。
 */
function huazhouIssues(root: string): string[] {
  const out: string[] = [];
  const f = byId(read(root, SONG_TAN), HZ);
  if (!f) return [`缺 ${HZ}`];
  const g = f.geometry as never;
  for (const [name, , x, y] of MEMBER_COUNTIES)
    if (!booleanPointInPolygon([x, y], g)) out.push(`${name}（滑州属县）不在面内`);
  for (const [name, x, y] of NON_MEMBERS)
    if (booleanPointInPolygon([x, y], g)) out.push(`${name}（他州县）落在滑州面内`);
  if (f.properties.vf !== 1111 || f.properties.vt !== 1111) out.push('滑州面年份须为 1111');
  const loc = String(((f.properties.sources as Json[])[0] ?? {}).locator);
  if (!loc.includes('ccts-wmts=ad1111;z=12;')) out.push('locator 须为 ccts-wmts=ad1111;z=12');
  const sc = existsSync(join(root, SIDECAR)) ? readJson(root, SIDECAR) : {};
  if (sc.layer !== 'ad1111') out.push('sidecar layer 须为 ad1111');
  const n = (sc.naming ?? {}) as Json;
  const lit = (n.literature ?? {}) as Json;
  const quote = String(lit.quote ?? '');
  if (lit.locator !== SONGSHI_LOCATOR) out.push('缺《宋史》卷85 locator（oldid 2618630）');
  if (
    !/^滑州，輔/.test(quote) ||
    !/縣三：白馬.*韋城.*胙城/.test(quote) ||
    !quote.includes('元豐四年，復舊')
  )
    out.push('《宋史》滑州条原文缺「縣三：白馬 / 韋城 / 胙城」或元丰四年复州');
  if (((n.ccts_labels ?? {}) as Json).zhou_label !== 'none') out.push('须披露 CCTS 无滑州州名注记');
  if (!String(n.rule ?? '').includes('不推广')) out.push('naming.rule 须写明限定此面、不推广');
  const ch = (n.chgis_county_points_1111 ?? []) as Json[];
  const ids = ch.map((c) => c.sys_id).sort();
  if (JSON.stringify(ids) !== JSON.stringify(MEMBER_COUNTIES.map((c) => c[1]).sort()))
    out.push('CHGIS 1111 县点须为白马 / 韦城 / 胙城三点');
  for (const c of ch)
    if (!(Number(c.beg) <= 1111 && 1111 <= Number(c.end)))
      out.push(`${String(c.name)} 1111 不在年限内`);
  const shot = (n.supporting_screenshot ?? {}) as Json;
  if (shot.locator !== M051D_LOCATOR) out.push('缺 m051d 截图 locator');
  if (shot.title !== '北宋京畿' || !String(shot.year_note).includes('未核实'))
    out.push('m051d 须记图题「北宋京畿」且年份注记未核实');
  for (const rel of (shot.review_files ?? []) as string[])
    if (!existsSync(join(root, rel))) out.push(`缺截图 ${rel}`);
  return out;
}

describe('@m1 territory data: 北宋 1111 滑州 CCTS ad1111 z12 (TR-53)', () => {
  const song = read(repo, SONG_TAN);
  const hz = byId(song, HZ)!;

  it('@m1 fid 358 / locator / area; naming, seats and year semantics hold', () => {
    expect((hz.properties.geomRef as Json).fid).toBe(358);
    expect(song.features.filter((f) => (f.properties.geomRef as Json).fid === 358)).toHaveLength(1);
    const loc = String((hz.properties.sources as Json[])[0]!.locator);
    expect(loc).toBe(
      `tan-atlas-6:ccts-wmts=ad1111;z=12;gcpFile=${SIDECAR};gcp=2940;rms_m=2.7;georef=wmts-tile-schema-epsg4326;region=滑州`,
    );
    expect(exactSphericalAreaKm2(hz.geometry)).toBeCloseTo(2310.82, 1);
    expect(hz.geometry.type).toBe('Polygon');
    expect((hz.geometry.coordinates as Pos[][]).length).toBe(1);
    expect(huazhouIssues(repo)).toEqual([]);
    const sc = readJson(repo, SIDECAR);
    expect(sc.vertex_method).toBe('program-generated');
    expect(sc.spot_check).toMatchObject({ sampled: 30, passed: 30, result: 'pass', max_px: 3 });
    expect(sc.boundary_classes_km).toMatchObject({ prefecture_boundary_gray_only: 0 });
    // 2940 是描图顶点，不是独立 GCP；rms_m 是顶点→墨线描图几何误差，不是地理配准精度
    expect(String(sc.gcp_kind)).toContain('非独立地面控制点');
    expect(String(sc.gcp_kind)).toContain('不是地理配准精度');
    expect(String(sc.georef_accuracy)).toContain('未评估');
    expect(String((sc.naming as Json).year_semantics)).toContain('推定');
    for (const s of sc.seat_checks as Json[]) {
      expect(booleanPointInPolygon(s.chgis as Pos, hz.geometry as never), String(s.name)).toBe(
        s.expected_inside,
      );
      expect(s.inside).toBe(s.expected_inside);
    }
  });

  it('@m1 real data: no overlap with 1111 Song faces, claims / provenance / locator clean', () => {
    const others = [
      ...song.features.filter((f) => f.properties.id !== HZ && f.properties.vf === 1111),
      ...read(repo, CHGIS).features.filter((f) => f.properties.id === CHGIS_1111),
    ];
    for (const b of others)
      expect(overlapKm2(hz, b), `${HZ} × ${b.properties.id}`).toBeLessThan(1e-4);
    const mine = validSong(repo).filter(
      (p) =>
        p.id === HZ ||
        p.id === KAIFENG ||
        p.id === CHGIS_1111 ||
        (Z12_NEIGHBOURS as string[]).includes(p.id),
    );
    expect(mine).toHaveLength(9);
    expect(errors(checkPieceOverlaps(mine))).toEqual([]);
    const items = loadTerritoryPieces(repo).items;
    expect(errors(checkCctsVertexProvenance(items, repo))).toEqual([]);
    expect(errors(checkTanAtlasPieces(items, repo))).toEqual([]);
    expect(checkPieceClaims(items, repo)).toEqual([]);
  });

  it('@m1 开封府 z11 (fid 23) cedes 3.019 km² to 滑州; pre-tr53 claim keeps the old geometry', () => {
    const kf = byId(song, KAIFENG)!;
    const c = kf.properties.claims!.find((x) => String(x.id).endsWith('-geometry-pre-tr53'))!;
    expect([c.school, c.method, c.field]).toEqual(['source', 'derived', 'geometry']);
    expect(String(c.note)).toContain('CCTS z12 > CCTS z11');
    expect(String(c.note)).toContain('金色路界 / 大河墨线');
    const pre = byId(read(repo, CLAIMS), `${KAIFENG}-pre-tr53`)!;
    expect(pre.properties.claimOf).toBe(KAIFENG);
    expect(pre.properties.clippedBy).toEqual([HZ]);
    const ceded = exactSphericalAreaKm2(pre.geometry) - exactSphericalAreaKm2(kf.geometry);
    expect(ceded).toBeCloseTo(3.019, 2);
    expect(overlapKm2(pre, hz)).toBeCloseTo(3.019, 1);
    const sc = readJson(repo, `${UP}/ad1111-kaifeng-gcp.json`);
    expect(((sc.tr53 as Json).huazhou as Json).ceded_km2).toEqual({ fid358: 3.019 });
  });

  it('@m1 CHGIS 北宋 1111 cedes the enclave east part via reclip; pre-clip claim lists 滑州', () => {
    const pre = byId(read(repo, CHGIS_CLAIMS), `${CHGIS_1111}-preclip`)!;
    expect(pre.properties.clippedBy as string[]).toContain(HZ);
    expect(overlapKm2(pre, hz)).toBeGreaterThan(330);
    expect(overlapKm2(pre, hz)).toBeLessThan(345);
    const now = byId(read(repo, CHGIS), CHGIS_1111)!;
    expect(overlapKm2(now, hz)).toBeLessThan(1e-4);
    // 邻年近似（TR-28 CLIP_NEIGHBOR_CHGIS_YEARS）：1000 / 1126 裁前面含同一楔形而被同裁；1040 / 1080 / 1100 裁前面不相交、不记滑州
    const chc = read(repo, CHGIS_CLAIMS);
    const chn = read(repo, CHGIS);
    for (const y of [1000, 1126]) {
      const id = `piece:northern-song-chgis-${y}`;
      const p = byId(chc, `${id}-preclip`)!;
      expect(p.properties.clippedBy as string[], id).toContain(HZ);
      expect(overlapKm2(p, hz), id).toBeGreaterThan(330);
      expect(overlapKm2(byId(chn, id)!, hz), id).toBeLessThan(1e-4);
    }
    for (const y of [1040, 1080, 1100]) {
      const id = `piece:northern-song-chgis-${y}`;
      const p = byId(chc, `${id}-preclip`)!;
      expect(p.properties.clippedBy as string[], id).not.toContain(HZ);
      expect(overlapKm2(p, hz), id).toBeLessThan(1e-4);
    }
    expect(
      String(((readJson(repo, SIDECAR).clip as Json).chgis_neighbor_years_ceded_km2 as Json).note),
    ).toContain('不表示 1000/1126 年滑州有任何改变');
  });

  it('@m1 accounting: Song union gain reported separately from fid 23 / CHGIS transfers', () => {
    const acc = (readJson(repo, SIDECAR).clip as Json).area_accounting as Json;
    const fn = exactSphericalAreaKm2(hz.geometry);
    expect(Number(acc.fid358)).toBeCloseTo(fn, 2);
    // 增益（内部空洞）不等于 0，也不并入移交量；三者相加回到滑州面积
    expect(Number(acc.song_1111_union_gain)).toBeGreaterThan(1960);
    expect(Number(acc.song_1111_union_gain)).toBeLessThan(1975);
    expect(Number(acc.from_fid23)).toBeCloseTo(3.019, 3);
    expect(Number(acc.from_chgis_1111)).toBeCloseTo(338.697, 3);
    expect(
      Math.abs(
        Number(acc.song_1111_union_gain) +
          Number(acc.from_fid23) +
          Number(acc.from_chgis_1111) -
          fn,
      ),
    ).toBeLessThan(0.01);
    expect(String(acc.gain_is_internal)).toContain('外环外 0 km²');
  });

  it('@m1 hole closed: enclave interior sample points are covered by 滑州 only', () => {
    const pts: Pos[] = [
      [114.4, 35.4],
      [114.6, 35.45],
      [114.3, 35.3],
      [114.85, 35.45], // CHGIS 19 让出部
    ];
    const all = [
      ...song.features.filter((f) => f.properties.vf === 1111),
      ...read(repo, CHGIS).features.filter((f) => f.properties.id === CHGIS_1111),
    ];
    for (const p of pts) {
      const hits = all.filter((f) => booleanPointInPolygon(p, f.geometry as never));
      expect(
        hits.map((f) => f.properties.id),
        String(p),
      ).toEqual([HZ]);
    }
  });

  it('@m1 negative: county points / naming evidence / year semantics', () => {
    const mutateFace = (fn: (f: Feature) => void) => (root: string) => {
      const fc = read(root, SONG_TAN);
      fn(byId(fc, HZ)!);
      write(root, SONG_TAN, fc);
    };
    const shift = (dx: number, dy: number) =>
      mutateFace((f) => {
        f.geometry.coordinates = (f.geometry.coordinates as Pos[][]).map((r) =>
          r.map(([x, y]) => [x + dx, y + dy]),
        );
      });
    // 面整体东移 0.3°：胙城出面、卫南入面
    withCopy(shift(0.3, 0), (root) => {
      const xs = huazhouIssues(root);
      expect(xs).toContain('胙城县（滑州属县）不在面内');
      expect(xs).toContain('卫南县（他州县）落在滑州面内');
    });
    withCopy(shift(0, 0.15), (root) =>
      expect(huazhouIssues(root)).toContain('黎阳县（他州县）落在滑州面内'),
    );
    withCopy(
      mutateFace((f) => {
        f.properties.vf = 1110;
      }),
      (root) => expect(huazhouIssues(root)).toContain('滑州面年份须为 1111'),
    );
    const mutateNaming = (fn: (n: Json) => void) => (root: string) => {
      const sc = readJson(root, SIDECAR);
      fn(sc.naming as Json);
      write(root, SIDECAR, sc);
    };
    const cases: [(n: Json) => void, RegExp][] = [
      [(n) => delete n.literature, /《宋史》卷85 locator/],
      [(n) => ((n.literature as Json).quote = '滑州，輔，靈河郡。縣二：白馬，韋城。'), /縣三/],
      [(n) => ((n.ccts_labels as Json).zhou_label = '滑州'), /无滑州州名注记/],
      [(n) => (n.rule = '三县点在面内即可判州名'), /不推广/],
      [
        (n) =>
          ((n.chgis_county_points_1111 as Json[])[2] = {
            name: '卫南县',
            sys_id: 82344,
            beg: 596,
            end: 1126,
          }),
        /白马 \/ 韦城 \/ 胙城三点/,
      ],
      [(n) => (((n.chgis_county_points_1111 as Json[])[0] as Json).end = 1100), /1111 不在年限内/],
      [(n) => ((n.supporting_screenshot as Json).year_note = '1111'), /年份注记未核实/],
      [(n) => delete (n.supporting_screenshot as Json).locator, /m051d 截图 locator/],
    ];
    for (const [fn, re] of cases)
      withCopy(mutateNaming(fn), (root) => expect(huazhouIssues(root).join('\n')).toMatch(re));
    withCopy(
      (root) => rmSync(join(root, 'docs/review/tr53/tr53-ikcest-m051d-z11-huazhou.png')),
      (root) => expect(huazhouIssues(root).join('\n')).toMatch(/缺截图/),
    );
    withCopy(
      (root) => {
        const sc = readJson(root, SIDECAR);
        sc.layer = 'ad1189';
        write(root, SIDECAR, sc);
      },
      (root) => expect(huazhouIssues(root)).toContain('sidecar layer 须为 ad1111'),
    );
  });

  it('@m1 negative: spot_check / vertex_method / gcp evidence removed or failing is an error', () => {
    const prov = (root: string) =>
      errors(checkCctsVertexProvenance(loadTerritoryPieces(root).items, root)).join('\n');
    const mutate = (fn: (sc: Json) => void) => (root: string) => {
      const sc = readJson(root, SIDECAR);
      fn(sc);
      write(root, SIDECAR, sc);
    };
    withCopy(
      mutate((sc) => delete sc.spot_check),
      (root) => expect(prov(root)).toContain('ad1111-jx-huazhou-gcp.json'),
    );
    withCopy(
      mutate((sc) => (sc.spot_check = { ...(sc.spot_check as Json), passed: 29, result: 'fail' })),
      (root) =>
        expect(prov(root)).toMatch(/ad1111-jx-huazhou-gcp\.json spot_check 未通过（29\/30）/),
    );
    withCopy(
      mutate((sc) => delete sc.vertex_method),
      (root) => expect(prov(root)).toMatch(/ad1111-jx-huazhou-gcp\.json 缺 vertex_method/),
    );
    withCopy(
      mutate((sc) => (sc.residuals = (sc.residuals as Json[]).slice(1))),
      (root) =>
        expect(
          errors(checkTanAtlasPieces(loadTerritoryPieces(root).items, root)).join('\n'),
        ).toMatch(/gcp_count \(2940\) 与 snapped 残差数 \(2939\) 不一致/),
    );
  });

  it('@m1 negative: 滑州 overlapping 濮州 / 安利军 or 开封府 z11 not ceding is an overlap error', () => {
    const overlapErrs = (root: string) =>
      errors(
        checkPieceOverlaps(
          validSong(root).filter(
            (p) =>
              p.id === HZ ||
              p.id === KAIFENG ||
              p.id === 'piece:northern-song-tan-jd-puzhou-jingdong-1111' ||
              p.id === 'piece:northern-song-tan-hb-anlijun-1111',
          ),
        ),
      ).join('\n');
    // 滑州面并上一块伸入濮州 / 安利军的方块（各约 1 km²）
    for (const [nb, sq] of [
      ['piece:northern-song-tan-jd-puzhou-jingdong-1111', [114.9, 35.52]],
      ['piece:northern-song-tan-hb-anlijun-1111', [114.6, 35.62]],
    ] as [string, Pos][]) {
      withCopy(
        (root) => {
          const fc = read(root, SONG_TAN);
          const nbF = byId(fc, nb)!;
          const [x, y] = sq;
          const d = 0.005;
          const box: Pos[] = [
            [x - d, y - d],
            [x + d, y - d],
            [x + d, y + d],
            [x - d, y + d],
            [x - d, y - d],
          ];
          // 方块须落在邻面内且在滑州面外，否则用例无意义
          expect(booleanPointInPolygon([x, y], nbF.geometry as never), nb).toBe(true);
          const h = byId(fc, HZ)!;
          expect(booleanPointInPolygon([x, y], h.geometry as never)).toBe(false);
          h.geometry = {
            type: 'MultiPolygon',
            coordinates: [h.geometry.coordinates as Pos[][], [box]],
          };
          write(root, SONG_TAN, fc);
        },
        (root) => expect(overlapErrs(root)).toMatch(new RegExp(nb.replace(/[-]/g, '\\-'))),
      );
    }
    withCopy(
      (root) => {
        const fc = read(root, SONG_TAN);
        byId(fc, KAIFENG)!.geometry = byId(read(root, CLAIMS), `${KAIFENG}-pre-tr53`)!.geometry;
        write(root, SONG_TAN, fc);
      },
      (root) => expect(overlapErrs(root)).toMatch(/kaifeng-1111/),
    );
  });
});
