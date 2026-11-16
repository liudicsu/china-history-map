import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { area, booleanPointInPolygon, featureCollection, intersect, union } from '@turf/turf';
import { describe, expect, it } from 'vitest';
import {
  loadCapitals,
  loadMissingMarks,
  loadPlaces,
  loadRegimes,
  loadTerritoryPieces,
  loadTribalAreas,
} from '../../scripts/lib/regimes';
import { allBorrowRules, isBorrowableTanPiece } from '../../scripts/lib/territory-borrow';
import {
  IKCEST_MIN_GCP,
  checkTanAtlasPieces,
  checkTerritory,
} from '../../scripts/validate/territory';

/**
 * TR-51：目标为金 1200（负责人 2026-11-08 裁定维持）。谭图第六册 m053f「中都路 河北东路 河北西路 大名府路」
 * 只有 1189 断面（编例：分幅图金八幅以大定二十九年建制为准），描出的中都路 14 面（大兴府 + 13 州）只作
 * **1189 源几何**存于 upstream（piece 加载器不读），sourceYear=1189、releaseLayer=false、无 fid；发布层仍无金面，
 * missing 为 1115–1234，TR-63 / TR-64 起只在金借图窗处拆分（TR-75 起 1142–1233 全为借图窗，只余 1115–1141、1234；TR-82 起 1116–1141 借 1111 辽面，只余 1115、1234；TR-83 起金借辽面窗另与 1142–1213 各窗重合），1200 由 TR-64 借 1111 北宋面显示、不再缺。1189→1200 依据与缺口（大兴府 1198 置盈州等）见 docs/review/tr51/year-1200-evidence.md。
 * 负例证明：把源面不经裁定直接塞进发布层（1189 或 1200）会被 release 门禁拦下（TR-64 起为「本政权 piece 与跨政权借图窗冲突」；
 * 仍缺的年份如 1115（TR-82 前为 1130 伪齐期，TR-82 起 1116–1141 为借图窗）为 T5）。
 */
const repo = resolve(__dirname, '../..');
const DIR = 'data-src/regimes/territory';
const UP = `${DIR}/upstream/tan-atlas`;
const SOURCE = `${UP}/source/jin-m053f-zhongdu-1189.geojson`;
const SIDECAR = `${UP}/ikcest-m053f-jin-zhongdu-gcp.json`;
const MISSING = `${DIR}/missing.yaml`;
const EVIDENCE = 'docs/review/tr51/year-1200-evidence.md';
const UNITS = [
  ['daxing', '大兴府'],
  ['tongzhou', '通州'],
  ['shunzhou', '顺州'],
  ['jizhou', '蓟州'],
  ['pingzhou', '平州'],
  ['luanzhou', '滦州'],
  ['zhuozhou', '涿州'],
  ['yizhou', '易州'],
  ['xiongzhou', '雄州'],
  ['bazhou', '霸州'],
  ['baozhou', '保州'],
  ['anzhou', '安州'],
  ['suizhou', '遂州'],
  ['ansuzhou', '安肃州'],
] as const;
const sid = (k: string) => `source:jin-tan-m053f-${k}-1189`;
type Json = Record<string, unknown>;
interface Feature {
  type: 'Feature';
  properties: Json & { id: string; sources: Json[] };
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
const jinPieces = (root: string) =>
  loadTerritoryPieces(root).items.filter(
    (x) => (x.value.props as { regimeId: string }).regimeId === 'regime:jin',
  );
/** 金借图的捐面（1111 谭图北宋面）：TR-63 / TR-64 起金的覆盖要算借图年，故与金 piece 一并送检。 */
const songDonors = (root: string) =>
  loadTerritoryPieces(root).items.filter((x) =>
    isBorrowableTanPiece(x.value, 'regime:northern-song', 1111),
  );
/** TR-82 / TR-83：1111 谭图辽面。只送北宋捞面时，1116–1141 会被误报为缺覆盖。 */
const liaoDonors = (root: string) =>
  loadTerritoryPieces(root).items.filter((x) =>
    isBorrowableTanPiece(x.value, 'regime:khitan-liao', 1111),
  );
const jinTerritoryErrors = (root: string) =>
  errors(
    checkTerritory(
      {
        regimes: loadRegimes(root).items,
        pieces: [...jinPieces(root), ...songDonors(root), ...liaoDonors(root)],
        missing: loadMissingMarks(root).items,
        capitals: loadCapitals(root).items,
        places: loadPlaces(root).items,
        tribal: loadTribalAreas(root).items,
      },
      undefined,
      { buildKind: 'release', borrows: allBorrowRules(root).rules },
    ),
  ).filter((m) => m.includes('regime:jin') || m.includes('piece:jin-'));
const withCopy = (mutate: (root: string) => void, fn: (root: string) => void) => {
  const root = mkdtempSync(join(tmpdir(), 'chm-tr51-'));
  try {
    // 政权表在 data-src/regimes/*.yaml：整目录拷贝，missing / piece 校验才找得到 regime:jin
    cpSync(join(repo, 'data-src/regimes'), join(root, 'data-src/regimes'), { recursive: true });
    mutate(root);
    fn(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
};
/** 不经裁定把 1189 源面改写成发布层 piece（负例用）：年份 year，fid 从 900 起占位。 */
const promote = (root: string, year: number) => {
  const src = read(root, SOURCE);
  const features = src.features.map((f, i) => ({
    type: 'Feature',
    properties: {
      id: `piece:jin-tan-m053f-${String(f.properties.id).split('-')[3]}-${year}`,
      type: 'territory-piece',
      regimeId: 'regime:jin',
      vf: year,
      vt: year,
      subYear: true,
      confidence: 'low',
      method: 'hand-drawn',
      source: 'hand-drawn',
      aiGenerated: true,
      geomRef: { pkg: 'core', fid: 900 + i },
      sources: f.properties.sources,
    },
    geometry: f.geometry,
  }));
  writeFileSync(
    join(root, `${DIR}/pieces-tan-jin.geojson`),
    JSON.stringify({ type: 'FeatureCollection', features }),
  );
};
const src = read(repo, SOURCE);
const side = readJson(repo, SIDECAR);

describe('@m1 TR-51 金 1200：m053f 1189 源几何（不进发布层）', () => {
  it('release layer has no 金 piece in any year; missing covers 1115–1234 except exactly the 金 borrow windows (1142–1160, 1161–1164, 1165–1205, 1206–1208, 1209–1210, 1211–1233, TR-82 1116–1141, TR-85 1127–1141)', () => {
    expect(jinPieces(repo)).toEqual([]);
    const marks = loadMissingMarks(repo)
      .items.map((x) => x.value)
      .filter((m) => m.regimeId === 'regime:jin')
      .map((m) => [m.from, m.to]);
    // TR-63 / TR-64 / TR-65 / TR-72 / TR-75：金 1142–1233 各窗改为跨政权借图（不标 missing），只在借图窗处拆分。
    // TR-82：金 1116–1141 跨政权借 1111 谭图辽面（逐面入金），缺口缩为 1115。
    expect(marks).toEqual([
      [1115, 1115],
      [1234, 1234],
    ]);
    const jinWindows = allBorrowRules(repo)
      .rules.filter((r) => r.regimeIds.includes('regime:jin'))
      .flatMap((r) => r.windows ?? [])
      .map((w) => [w.from, w.to]);
    expect(jinWindows).toEqual([
      [1142, 1160],
      [1161, 1164],
      [1165, 1205],
      [1206, 1208],
      [1209, 1210],
      [1211, 1233],
      [1116, 1141],
      // TR-85：金借华北北宋面 1127–1141（与 TR-82 辽面窗重叠的年份，不改变缺口）。
      [1127, 1141],
      // TR-83：金借辽面接续窗，与上列金借北宋面各窗重合（止 1213），不改变缺口。
      [1142, 1160],
      [1161, 1164],
      [1165, 1205],
      [1206, 1208],
      [1209, 1210],
      [1211, 1213],
    ]);
    // 缺口恰好等于借图窗：1115–1234 每年要么 missing、要么在借图窗，二者不重不漏。
    for (let year = 1115; year <= 1234; year++) {
      const missing = marks.some(([from, to]) => from! <= year && year <= to!);
      const borrowed = jinWindows.some(([from, to]) => from! <= year && year <= to!);
      expect({ year, missing, borrowed }).toEqual({ year, missing: !borrowed, borrowed });
    }
    // 1200（TR-51 目标年）由借图覆盖，不再缺；1189 同。
    for (const year of [1189, 1200])
      expect(jinWindows.some(([from, to]) => from! <= year && year <= to!)).toBe(true);
    expect(jinTerritoryErrors(repo)).toEqual([]);
  });

  it('source file: 14 中都路 faces, sourceYear 1189, releaseLayer false, no fid, cite the m053f z9 sidecar', () => {
    expect(src.features.map((f) => f.properties.id)).toEqual(UNITS.map(([k]) => sid(k)));
    const rms = side.rms_m as number;
    for (const [k, zh] of UNITS) {
      const p = byId(src, sid(k)).properties;
      expect([p.sourceYear, p.releaseLayer, p.region, p.regimeId]).toEqual([
        1189,
        false,
        zh,
        'regime:jin',
      ]);
      expect(p.geomRef).toBeUndefined();
      expect(p.vf).toBeUndefined();
      expect(p.sources[0]!.locator).toBe(
        `tan-atlas-6:ikcest-tan-raster=m053f;z=9;gcpFile=${SIDECAR};gcp=17;rms_m=${rms};georef=epsg3857-tile-grid-translation-seats;region=${zh}`,
      );
    }
    expect(side.pieces).toEqual([]);
    expect((side.source_features as Json[]).map((x) => x.id)).toEqual(UNITS.map(([k]) => sid(k)));
    expect(side.source_file).toBe(SOURCE);
  });

  it('sheet year 1189 from the 编例 (unverified on the sheet); RMS recomputed; LOO kept apart from RMS', () => {
    expect(side.sheet_year).toMatchObject({ year: 1189, verified: false });
    expect(String((side.sheet_year as Json).label)).toContain('大定二十九年');
    const res = side.residuals as { snap_m: number; snapped: boolean; sys_id: number }[];
    expect(res.length).toBe(side.gcp_count);
    expect(res.length).toBeGreaterThanOrEqual(IKCEST_MIN_GCP);
    expect(res.every((r) => r.snapped && Number.isInteger(r.sys_id))).toBe(true);
    const calc = Math.sqrt(res.reduce((s, r) => s + r.snap_m ** 2, 0) / res.length);
    expect(Math.abs(calc - (side.rms_m as number))).toBeLessThanOrEqual(0.05);
    const corr = side.correction as { method: string; leave_one_out_rms_m: Record<string, number> };
    const loo = corr.leave_one_out_rms_m;
    expect(corr.method).toBe('translation');
    expect(loo.similarity!).toBeGreaterThanOrEqual(loo.translation! * 0.95);
    expect(loo.affine!).toBeGreaterThanOrEqual(loo.translation! * 0.95);
    expect(side.rms_m).not.toBe(loo.translation);
    const checks = side.gcp_source_checks as Json;
    expect(String(checks.site_identification)).toContain('CHGIS');
    expect(String(checks.coordinate_precision)).toContain('非遗址实测');
  });

  it('GCP seats in their own face; 8 control seats outside 中都路; 金中都 in 大兴府', () => {
    const at = (k: string, p: number[]) =>
      booleanPointInPolygon(p, byId(src, sid(k)).geometry as never);
    const res = side.residuals as { name: string; to: number[] }[];
    const to = (n: string) => res.find((r) => r.name === n)!.to;
    let own = 0;
    for (const [k, zh] of UNITS) {
      if (!res.some((r) => r.name === zh)) continue;
      expect(at(k, to(zh)), zh).toBe(true);
      own++;
    }
    expect(own).toBe(9);
    for (const n of ['河间府', '莫州', '清州', '定州', '祁州', '蠡州', '奉圣州', '宣德州'])
      expect(
        UNITS.some(([k]) => at(k, to(n))),
        n,
      ).toBe(false);
    expect(at('daxing', [116.33333, 39.86667])).toBe(true);
  });

  it('source faces tile without overlap; union is one hole-free polygon; area matches the sidecar', () => {
    for (let i = 0; i < src.features.length; i++)
      for (let j = i + 1; j < src.features.length; j++) {
        const x = intersect(featureCollection([src.features[i], src.features[j]] as never)) as {
          geometry: unknown;
        } | null;
        expect(x ? km2(x.geometry) : 0, `${i}/${j}`).toBeLessThan(0.01);
      }
    const u = union(featureCollection(src.features as never)) as {
      geometry: { type: string; coordinates: unknown[] };
    };
    expect(u.geometry.type).toBe('Polygon');
    expect(u.geometry.coordinates.length).toBe(1);
    const sum = src.features.reduce((s, f) => s + km2(f.geometry), 0);
    const rec = (side.trace as Json).area_total_km2 as number;
    expect(Math.abs(sum - rec) / rec).toBeLessThan(0.005);
  });

  it('1200 evidence file lists the checked sources and the gaps (盈州 1198, 北部七州, CHGIS 推定, 外缘)', () => {
    const t = readFileSync(join(repo, EVIDENCE), 'utf8');
    for (const s of ['承安三年', '盈州', 'G1', 'G2', 'G3', 'G4', 'CHGIS', '1208', '未见变更'])
      expect(t, s).toContain(s);
  });

  it('control: promoted fixtures are otherwise valid (load / sidecar / overlap clean), so negatives fail for the stated reason only', () => {
    for (const year of [1189, 1200]) {
      withCopy(
        (root) => promote(root, year),
        (root) => {
          const loaded = loadTerritoryPieces(root);
          expect(loaded.issues).toEqual([]);
          expect(jinPieces(root).length).toBe(14);
          expect(errors(checkTanAtlasPieces(loaded.items, root))).toEqual([]);
          // 1189 / 1200 同落在金借北宋面 TR-64 窗和金借辽面 TR-83 窗，两条都要报。
          expect(jinTerritoryErrors(root)).toEqual([
            `政权 regime:jin 在 ${year}–${year} 年有本政权 piece，与跨政权借图窗（TR-64）冲突`,
            `政权 regime:jin 在 ${year}–${year} 年有本政权 piece，与跨政权借图窗（TR-83）冲突`,
          ]);
        },
      );
    }
  });

  it('negative: promoting the 1189 source faces to 1200 pieces collides with the 金 borrow window in release', () => {
    withCopy(
      (root) => promote(root, 1200),
      (root) => {
        expect(jinTerritoryErrors(root).join('\n')).toContain(
          '政权 regime:jin 在 1200–1200 年有本政权 piece，与跨政权借图窗（TR-64）冲突',
        );
      },
    );
  });

  it('negative: promoting them as 1189 pieces without adjusting the borrow window also fails', () => {
    withCopy(
      (root) => promote(root, 1189),
      (root) => {
        expect(jinTerritoryErrors(root).join('\n')).toContain(
          '政权 regime:jin 在 1189–1189 年有本政权 piece，与跨政权借图窗（TR-64）冲突',
        );
      },
    );
  });

  // TR-82 起 1130 落在金借辽面窗（1116–1141）内，仍缺的年份只剩 1115、1234，改用 1115。
  it('negative: promoting them into a year 金 is still missing (1115) collides with missing in release (T5)', () => {
    withCopy(
      (root) => promote(root, 1115),
      (root) => {
        expect(jinTerritoryErrors(root)).toEqual([
          '政权 regime:jin 在 1115–1115 年既有 piece 或借图又标了 missing',
        ]);
      },
    );
  });

  it('negative: a promoted piece past the 金 end year (1235) is out of the regime life', () => {
    withCopy(
      (root) => promote(root, 1235),
      (root) => {
        expect(jinTerritoryErrors(root).join('\n')).toContain('的存续区间为 [1115, 1234]');
      },
    );
  });

  it('negative: once cited by a piece, a tampered sidecar (rms / GCP count / sheet_year) fails the gate', () => {
    const mutated = (edit: (s: Json) => void, needle: string) =>
      withCopy(
        (root) => {
          promote(root, 1189);
          const s = readJson(root, SIDECAR);
          edit(s);
          writeFileSync(join(root, SIDECAR), JSON.stringify(s));
        },
        (root) => {
          const msgs = errors(checkTanAtlasPieces(loadTerritoryPieces(root).items, root));
          expect(msgs.join('\n')).toContain(needle);
        },
      );
    mutated((s) => {
      s.rms_m = 900;
    }, 'rms_m (900)');
    mutated((s) => {
      s.residuals = (s.residuals as unknown[]).slice(0, 3);
      s.gcp_count = 3;
    }, `少于 ${IKCEST_MIN_GCP}`);
    mutated((s) => {
      delete (s.sheet_year as Json).verified;
    }, 'sheet_year 须为');
  });

  it('missing.yaml 蒙古/元 marks only 1206–1207; 1208 is the TR-92 measured face; 1209–1368 are the TR-92 same-regime borrow and the TR-86 / TR-87 / TR-88 / TR-89 / TR-90 / TR-91 windows and not missing (T5)', () => {
    const t = readFileSync(join(repo, MISSING), 'utf8');
    expect(t).toMatch(/- regimeId: regime:mongol-yuan\n {2}from: 1206\n {2}to: 1207\n/);
    expect(t).not.toMatch(/- regimeId: regime:mongol-yuan\n {2}from: 1280\n {2}to: 1368\n/);
    expect(t.match(/- regimeId: regime:mongol-yuan\n/g)).toHaveLength(1);
    const marks = loadMissingMarks(repo)
      .items.map((x) => x.value)
      .filter((m) => m.regimeId === 'regime:mongol-yuan')
      .map((m) => [m.from, m.to]);
    expect(marks).toEqual([[1206, 1207]]);
    const monWindows = allBorrowRules(repo)
      .rules.filter((r) => r.regimeIds.includes('regime:mongol-yuan'))
      .flatMap((r) => r.windows ?? [])
      .map((w) => [w.from, w.to]);
    expect(monWindows).toEqual([
      [1211, 1233],
      [1211, 1233],
      [1234, 1259],
      [1260, 1276],
      [1277, 1279],
      [1234, 1279],
      [1234, 1279],
      [1260, 1279],
      [1277, 1279],
      [1280, 1368],
      [1280, 1368],
      [1226, 1368],
      [1227, 1368],
      [1254, 1368],
      [1209, 1368],
    ]);
    expect(
      allBorrowRules(repo)
        .rules.filter((r) => r.tr === 'TR-86')
        .map((r) => r.donorRegimeId)
        .sort(),
    ).toEqual(['regime:khitan-liao', 'regime:northern-song']);
    expect(
      allBorrowRules(repo)
        .rules.filter((r) => r.tr === 'TR-87')
        .map((r) => r.donorRegimeId),
    ).toEqual(['regime:northern-song']);
    expect(
      allBorrowRules(repo)
        .rules.filter((r) => r.tr === 'TR-88')
        .map((r) => r.donorRegimeId),
    ).toEqual(['regime:northern-song']);
    expect(
      allBorrowRules(repo)
        .rules.filter((r) => r.tr === 'TR-89')
        .map((r) => r.donorRegimeId)
        .sort(),
    ).toEqual(
      [
        'regime:khitan-liao',
        'regime:northern-song',
        'regime:northern-song',
        'regime:northern-song',
        'regime:northern-song',
      ].sort(),
    );
    expect(
      allBorrowRules(repo)
        .rules.filter((r) => r.tr === 'TR-90')
        .map((r) => r.donorRegimeId)
        .sort(),
    ).toEqual(
      [
        'regime:khitan-liao',
        'regime:northern-song',
        'regime:northern-song',
        'regime:western-xia',
      ].sort(),
    );
    for (let year = 1206; year <= 1368; year++) {
      const missing = marks.some(([from, to]) => from! <= year && year <= to!);
      const borrowed = monWindows.some(([from, to]) => from! <= year && year <= to!);
      const native = year === 1208; // TR-92 m053e measured 漠北 face, not a borrow window
      expect({ year, missing, borrowed, native }).toEqual({
        year,
        missing: !borrowed && !native,
        borrowed,
        native,
      });
    }
  });

  it('missing.yaml 辽 marks only 907–910 and 1122–1125; TR-94 covers 911–1099 except the TR-56 key years, and later TR-57 / TR-58 / TR-74 windows stay off missing (T5)', () => {
    const t = readFileSync(join(repo, MISSING), 'utf8');
    expect(t).toMatch(/- regimeId: regime:khitan-liao\n {2}from: 907\n {2}to: 910\n/);
    expect(t).toMatch(/- regimeId: regime:khitan-liao\n {2}from: 1122\n {2}to: 1125\n/);
    expect(t).not.toMatch(/- regimeId: regime:khitan-liao\n {2}from: 907\n {2}to: 999\n/);
    expect(t).not.toMatch(/- regimeId: regime:khitan-liao\n {2}from: 1001\n {2}to: 1039\n/);
    expect(t).not.toMatch(/- regimeId: regime:khitan-liao\n {2}from: 1041\n {2}to: 1079\n/);
    expect(t).not.toMatch(/- regimeId: regime:khitan-liao\n {2}from: 1081\n {2}to: 1099\n/);
    expect(t.match(/- regimeId: regime:khitan-liao\n/g)).toHaveLength(2);
    const marks = loadMissingMarks(repo)
      .items.map((x) => x.value)
      .filter((m) => m.regimeId === 'regime:khitan-liao')
      .map((m) => [m.from, m.to]);
    expect(marks).toEqual([
      [907, 910],
      [1122, 1125],
    ]);
    const liaoWindows = allBorrowRules(repo)
      .rules.filter(
        (r) => r.regimeIds.includes('regime:khitan-liao') && r.donorRegimeId === undefined,
      )
      .flatMap((r) => (r.windows ?? []).map((w) => [r.tr, w.from, w.to] as const));
    expect(liaoWindows).toEqual([
      ['TR-57', 1101, 1110],
      ['TR-58', 1112, 1114],
      ['TR-94', 911, 999],
      ['TR-94', 1001, 1039],
      ['TR-94', 1041, 1079],
      ['TR-94', 1081, 1099],
      ['TR-74', 1115, 1121],
    ]);
    const keyYears = new Set([1000, 1040, 1080, 1100]);
    for (let year = 907; year <= 1125; year++) {
      const missing = marks.some(([from, to]) => from! <= year && year <= to!);
      const windowed =
        liaoWindows.some(([, from, to]) => from <= year && year <= to) || keyYears.has(year);
      // 907–910 不在 TR-94 任何窗内（无已入面），仍标缺；1111 为谭图实测年。
      const lateEmpty = year >= 907 && year <= 910;
      const native = year === 1111;
      expect({ year, missing, windowed, native }).toEqual({
        year,
        missing: lateEmpty || (year >= 1122 && year <= 1125),
        windowed,
        native,
      });
      expect(missing).toBe(!((windowed && !lateEmpty) || native));
    }
  });

  it('missing.yaml 南唐 marks only 937–952, 956–957, 961–975; TR-100 borrows 955 面 953–954 and 960 面 958–959 (T5)', () => {
    const t = readFileSync(join(repo, MISSING), 'utf8');
    expect(t).toMatch(/- regimeId: regime:southern-tang\n {2}from: 937\n {2}to: 952\n/);
    expect(t).toMatch(/- regimeId: regime:southern-tang\n {2}from: 956\n {2}to: 957\n/);
    expect(t).toMatch(/- regimeId: regime:southern-tang\n {2}from: 961\n {2}to: 975\n/);
    expect(t.match(/- regimeId: regime:southern-tang\n/g)).toHaveLength(3);
    const marks = loadMissingMarks(repo)
      .items.map((x) => x.value)
      .filter((m) => m.regimeId === 'regime:southern-tang')
      .map((m) => [m.from, m.to]);
    const windows = allBorrowRules(repo)
      .rules.filter((r) => r.regimeIds.includes('regime:southern-tang'))
      .flatMap((r) => (r.windows ?? []).map((w) => [r.tr, r.tanYear, w.from, w.to] as const));
    expect(windows).toEqual([
      ['TR-100', 955, 953, 954],
      ['TR-100', 960, 958, 959],
    ]);
    for (let year = 937; year <= 975; year++) {
      const missing = marks.some(([from, to]) => from! <= year && year <= to!);
      const windowed = windows.some(([, , from, to]) => from <= year && year <= to);
      const native = year === 955 || year === 960;
      expect({ year, missing }).toEqual({ year, missing: !windowed && !native });
    }
  });

  it('missing.yaml text keeps exactly the two 金 marks split at the TR-63 / TR-64 / TR-65 / TR-72 / TR-75 / TR-82 windows (no other silent split)', () => {
    const t = readFileSync(join(repo, MISSING), 'utf8');
    expect(t).toMatch(/- regimeId: regime:jin\n {2}from: 1115\n {2}to: 1115\n/);
    expect(t).toMatch(/- regimeId: regime:jin\n {2}from: 1234\n {2}to: 1234\n/);
    expect(t.match(/- regimeId: regime:jin\n/g)).toHaveLength(2);
  });
});
