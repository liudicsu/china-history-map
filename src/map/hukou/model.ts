/**
 * M5 5.3 — Northern Song hukou choropleth & proportional-circle model.
 *
 * Strict rules:
 * - Never interpolate between cross-sections (1080 元丰, 1102 崇宁).
 * - Keep 主户 (zhuhu), 客户 (kehu), 总户 (registered), and 口 (kou) strictly separate.
 * - Proportional circle area ∝ kou (radius ∝ sqrt(kou)); omit circle when kou is missing/<=0.
 * - Quality check mode flags 户均口数 < 2 with existing repo claims (崇宁男口说 / 漏报),
 *   without inventing correction factors or fabricating missing administrative units.
 */
import type { Observation } from '../../../schema/types';
import { simplifyChinese } from '@/lib/search/normalize';
import { unitActiveAt, type UnitIndex } from '../unit-index';

export const HUKOU_DATASETS = ['song-hukou-yuanfeng-1080', 'song-hukou-chongning-1102'] as const;

/** Latest year covered by Northern Song hukou cross-sections (北宋止于 1127). */
export const HUKOU_MAX_EFFECTIVE_YEAR = 1127;

/** DATA §9.3 data-quality threshold: 户均口数 < 2 hints at under-reporting / 男口说. */
export const KOU_PER_HU_WARNING_THRESHOLD = 2;

export const CHONGNING_KOU_QUALITY_CLAIM =
  '崇宁元年（1102）《宋史·地理志》所载口数相对户数偏低，部分路/府州户均不足 2 口（学界有「男口说」或漏报讨论；本库按既有口径如实收录，不发明校正系数，详见 DATA §9.3 与 OPEN_ISSUES）。';

export type HukouLayerMode = 'households' | 'kou-per-hu';

export type HukouSnapshotStatus = 'exact' | 'fallback' | 'no-data';

export type HukouSnapshotSelection = {
  requestedYear: number;
  snapshotYear: number | null;
  status: HukouSnapshotStatus;
  badgeText: string;
  reason: string;
  availableYears: number[];
};

export type HukouUnitRecord = {
  key: string;
  name: string;
  nameSimplified: string;
  level: 'r1' | 'r2';
  circuitName?: string;
  snapshotYear: number;
  dataset: string;
  /** 1080 元丰主户（绝不与 1102 总户混算） */
  zhuhu?: number;
  /** 1080 元丰客户（绝不与 1102 总户混算） */
  kehu?: number;
  /** 1102 崇宁登记总户，或 1080 卷001派生路级（主+客）合计 */
  totalHu?: number;
  /** 登记口数（仅 1102 有记录；1080 无口数） */
  kou?: number;
  /** 户均口数 = kou / totalHu，仅 totalHu > 0 且 kou > 0 时计算 */
  kouPerHu?: number;
  isDerivedCircuitSum: boolean;
  lowKouPerHuFlag: boolean;
  /** 分级设色用户数基准：1102 取总户，1080 府州取主户+客户之和（面板仍分列主户与客户） */
  choroplethHu: number | null;
  definitionLabel: string;
  coverage: string;
  sourceLocator: string;
  /** 匹配到 UnitIndex 的真实 unitId（可为空，绝不编造） */
  unitIds: string[];
  /** 匹配到 UnitIndex 的真实治所坐标（可为空，绝不编造） */
  seat: { lng: number; lat: number } | null;
};

export type HukouNationalSummary = {
  snapshotYear: number;
  totalHu?: number;
  kou?: number;
  kouPerHu?: number;
  coverage: string;
  sourceLocator: string;
};

export type HukouSnapshotData = {
  snapshotYear: number;
  dataset: string;
  datasetLabel: string;
  national: HukouNationalSummary | null;
  circuits: HukouUnitRecord[];
  prefectures: HukouUnitRecord[];
  hasKouData: boolean;
  maxKou: number;
  maxCircuitHu: number;
  maxPrefectureHu: number;
  lowKouPerHuRecords: HukouUnitRecord[];
};

/** 宣纸/墨赭 5 档户口分级色阶（由浅入深）。 */
export const HUKOU_HOUSEHOLD_RAMPS = [
  '#EFE3C8',
  '#E0C08B',
  '#CC9458',
  '#B06636',
  '#823A1E',
] as const;

/** 户均口数质检色阶：<2 警示朱赭，2–3 浅赭，3–4 青灰，>=4 深青。 */
export const HUKOU_KOU_PER_HU_COLORS = {
  lowAlert: '#B8432F',
  moderate: '#D49A5A',
  normal: '#6E9A8A',
  high: '#2D6E7E',
  noData: '#D9D2C5',
} as const;

const VARIANT_CHAR_MAP: Record<string, string> = {
  眞: '真',
  甯: '宁',
  戸: '户',
};

export function normalizeHukouPlaceName(raw: string): string {
  const cleaned = raw.replace(/[眞甯戸]/g, (ch) => VARIANT_CHAR_MAP[ch] ?? ch).trim();
  return simplifyChinese(cleaned);
}

/**
 * Extract sorted unique real cross-section years from hukou observations.
 * Never invents years that are not present in the observations.
 */
export function extractHukouSnapshotYears(observations: readonly Observation[]): number[] {
  const years = new Set<number>();
  for (const o of observations) {
    if (!o.dataset.includes('hukou')) continue;
    const y = o.time?.y;
    if (typeof y === 'number' && Number.isFinite(y)) {
      years.add(y);
    }
  }
  return [...years].sort((a, b) => a - b);
}

/**
 * Strict non-interpolating snapshot selector.
 * - Exact snapshot year -> status 'exact', badgeText '数据年份：<year>'
 * - Between snapshots or after latest up to maxEffectiveYear (e.g. t=1090 -> 1080, t=1111 -> 1102)
 *   -> status 'fallback', badgeText '数据年份：<snapshotYear>'
 * - Before earliest snapshot or after maxEffectiveYear -> status 'no-data', snapshotYear null.
 */
export function selectHukouSnapshot(
  year: number,
  availableYears: readonly number[],
  maxEffectiveYear = HUKOU_MAX_EFFECTIVE_YEAR,
): HukouSnapshotSelection {
  const sorted = [...new Set(availableYears.filter((y) => Number.isFinite(y)))].sort(
    (a, b) => a - b,
  );
  if (sorted.length === 0 || !Number.isFinite(year)) {
    return {
      requestedYear: year,
      snapshotYear: null,
      status: 'no-data',
      badgeText: '无户口断面',
      reason: '当前无可用户口断面数据，不插值、不编造。',
      availableYears: sorted,
    };
  }
  const earliest = sorted[0]!;
  if (year < earliest || year > maxEffectiveYear) {
    return {
      requestedYear: year,
      snapshotYear: null,
      status: 'no-data',
      badgeText: '无户口断面',
      reason: `当前年份（${year}）超出已有户口断面覆盖范围（${earliest}–${maxEffectiveYear}，断面：${sorted.join('、')}），不插值、不编造数据。`,
      availableYears: sorted,
    };
  }
  let chosen = earliest;
  for (const y of sorted) {
    if (y <= year) chosen = y;
    else break;
  }
  if (chosen === year) {
    return {
      requestedYear: year,
      snapshotYear: chosen,
      status: 'exact',
      badgeText: `数据年份：${chosen}`,
      reason: `真实户口断面年（${chosen}），严格不插值。`,
      availableYears: sorted,
    };
  }
  return {
    requestedYear: year,
    snapshotYear: chosen,
    status: 'fallback',
    badgeText: `数据年份：${chosen}`,
    reason: `非断面年（当前 ${year}），沿用最近已生效断面 ${chosen}（严格不插值）。`,
    availableYears: sorted,
  };
}

/**
 * Proportional circle radius strictly satisfying area ∝ kou (r ∝ sqrt(kou)).
 * Returns 0 when kou is missing, non-finite, or <= 0.
 */
export function proportionalCircleRadius(
  kou: number | null | undefined,
  maxKou: number,
  maxRadiusPx = 22,
): number {
  if (
    typeof kou !== 'number' ||
    !Number.isFinite(kou) ||
    kou <= 0 ||
    !Number.isFinite(maxKou) ||
    maxKou <= 0 ||
    !Number.isFinite(maxRadiusPx) ||
    maxRadiusPx <= 0
  ) {
    return 0;
  }
  return Math.sqrt(kou / maxKou) * maxRadiusPx;
}

export function choroplethColorForRecord(
  record: HukouUnitRecord,
  mode: HukouLayerMode,
  maxHu: number,
): string {
  if (mode === 'kou-per-hu') {
    if (record.kouPerHu == null || !Number.isFinite(record.kouPerHu)) {
      return HUKOU_KOU_PER_HU_COLORS.noData;
    }
    if (record.kouPerHu < KOU_PER_HU_WARNING_THRESHOLD) {
      return HUKOU_KOU_PER_HU_COLORS.lowAlert;
    }
    if (record.kouPerHu < 3) return HUKOU_KOU_PER_HU_COLORS.moderate;
    if (record.kouPerHu < 4) return HUKOU_KOU_PER_HU_COLORS.normal;
    return HUKOU_KOU_PER_HU_COLORS.high;
  }

  const v = record.choroplethHu;
  if (v == null || !Number.isFinite(v) || v <= 0 || maxHu <= 0) {
    return HUKOU_KOU_PER_HU_COLORS.noData;
  }
  const ratio = Math.min(1, Math.max(0, v / maxHu));
  const idx = Math.min(
    HUKOU_HOUSEHOLD_RAMPS.length - 1,
    Math.floor(ratio * HUKOU_HOUSEHOLD_RAMPS.length),
  );
  return HUKOU_HOUSEHOLD_RAMPS[idx]!;
}

function matchUnitIndex(
  nameSimplified: string,
  level: 'r1' | 'r2',
  snapshotYear: number,
  unitIndex: UnitIndex | null,
): { unitIds: string[]; seat: { lng: number; lat: number } | null } {
  if (!unitIndex || !nameSimplified || nameSimplified === '未知' || nameSimplified === '未分路') {
    return { unitIds: [], seat: null };
  }
  const unitIds: string[] = [];
  let seat: { lng: number; lat: number } | null = null;
  for (const [id, entry] of Object.entries(unitIndex.units)) {
    if (entry.level !== level) continue;
    if (!unitActiveAt(entry, snapshotYear)) continue;
    const entryNorm = normalizeHukouPlaceName(entry.name);
    if (entryNorm === nameSimplified) {
      unitIds.push(id);
      if (
        !seat &&
        entry.seat &&
        Number.isFinite(entry.seat.lng) &&
        Number.isFinite(entry.seat.lat)
      ) {
        seat = { lng: entry.seat.lng, lat: entry.seat.lat };
      }
    }
  }
  return { unitIds, seat };
}

function parseCircuitFromCoverage(coverage: string): string | undefined {
  const m = coverage.match(/路=([^；]+)/);
  return m?.[1]?.trim();
}

function parsePrefFrom1080Coverage(coverage: string): string | undefined {
  const m = coverage.match(/府州=([^；]+)/);
  return m?.[1]?.trim();
}

function parsePrefFrom1102Locator(locator: string): string | undefined {
  const m = locator.match(/宋史\/卷\d+\s+([^\s]+)/);
  if (!m?.[1] || m[1].startsWith('崇甯')) return undefined;
  return m[1].trim();
}

/**
 * Build structured,口径-separated hukou cross-section data for a single snapshot year.
 * Only consumes observations matching that exact snapshotYear; never interpolates.
 */
export function buildHukouSnapshotData(
  observations: readonly Observation[],
  snapshotYear: number,
  unitIndex: UnitIndex | null = null,
): HukouSnapshotData | null {
  const matching = observations.filter(
    (o) => o.dataset.includes('hukou') && o.time?.y === snapshotYear,
  );
  if (matching.length === 0) return null;

  const dataset = matching[0]!.dataset;
  const datasetLabel =
    dataset === 'song-hukou-yuanfeng-1080'
      ? '北宋元丰三年（1080）《元丰九域志》（仅卷001，主户/客户分列）'
      : dataset === 'song-hukou-chongning-1102'
        ? '北宋崇宁元年（1102）《宋史·地理志》（总户与口数分列）'
        : dataset;

  let national: HukouNationalSummary | null = null;
  const circuitsMap = new Map<string, HukouUnitRecord>();
  const prefecturesMap = new Map<string, HukouUnitRecord>();

  // Track 1102 circuit-level kou sums from parsed prefectures (never mixed with hu)
  const circuitKouFromPrefs = new Map<string, number>();

  for (const o of matching) {
    const val = o.value?.raw;
    if (typeof val !== 'number' || !Number.isFinite(val)) continue;
    const cov = o.coverage ?? '';
    const loc = o.source?.locator ?? o.source?.id ?? '';

    if (dataset === 'song-hukou-yuanfeng-1080') {
      const lu = parseCircuitFromCoverage(cov);
      const pref = parsePrefFrom1080Coverage(cov);
      if (cov.includes('路级合计') && lu) {
        const nameSimplified = normalizeHukouPlaceName(lu);
        const key = `r1:${nameSimplified}`;
        const matched = matchUnitIndex(nameSimplified, 'r1', snapshotYear, unitIndex);
        circuitsMap.set(key, {
          key,
          name: lu,
          nameSimplified,
          level: 'r1',
          circuitName: lu,
          snapshotYear,
          dataset,
          totalHu: val,
          isDerivedCircuitSum: true,
          lowKouPerHuFlag: false,
          choroplethHu: val,
          definitionLabel: '派生路级合计（主+客，仅卷001已解析府州）',
          coverage: cov,
          sourceLocator: loc,
          ...matched,
        });
      } else if (pref && (o.definition === 'zhuhu' || o.definition === 'kehu')) {
        const nameSimplified = normalizeHukouPlaceName(pref);
        // Same generic title (e.g. 大都督府) may appear twice in vol 001; distinguish by locator
        const key =
          nameSimplified === '大都督府' || nameSimplified === '同下州'
            ? `r2:${nameSimplified}:${loc}`
            : `r2:${nameSimplified}`;
        const existing = prefecturesMap.get(key);
        const matched =
          existing != null
            ? { unitIds: existing.unitIds, seat: existing.seat }
            : matchUnitIndex(nameSimplified, 'r2', snapshotYear, unitIndex);
        const rec: HukouUnitRecord = existing ?? {
          key,
          name: pref,
          nameSimplified,
          level: 'r2',
          circuitName: lu,
          snapshotYear,
          dataset,
          isDerivedCircuitSum: false,
          lowKouPerHuFlag: false,
          choroplethHu: null,
          definitionLabel: '主户 / 客户分列（元丰九域志）',
          coverage: cov,
          sourceLocator: loc,
          ...matched,
        };
        if (o.definition === 'zhuhu') rec.zhuhu = val;
        if (o.definition === 'kehu') rec.kehu = val;
        // For choropleth intensity only: sum zhuhu + kehu when present, while keeping zhuhu & kehu separate fields
        const sumForColor = (rec.zhuhu ?? 0) + (rec.kehu ?? 0);
        rec.choroplethHu = sumForColor > 0 ? sumForColor : null;
        prefecturesMap.set(key, rec);
      }
      continue;
    }

    // 1102 Chongning
    if (cov.includes('全国户') || cov.includes('全国口')) {
      national ??= {
        snapshotYear,
        coverage: cov,
        sourceLocator: loc,
      };
      if (o.value.unit === '户' && o.definition === 'registered') {
        national.totalHu = val;
        national.coverage = cov;
      } else if (o.value.unit === '口' && o.definition === 'kou') {
        national.kou = val;
      }
      if (national.totalHu && national.kou && national.totalHu > 0) {
        national.kouPerHu = national.kou / national.totalHu;
      }
      continue;
    }

    const lu = parseCircuitFromCoverage(cov);
    if (cov.includes('路级户') && lu) {
      const nameSimplified = normalizeHukouPlaceName(lu);
      const key = `r1:${nameSimplified}`;
      const matched = matchUnitIndex(nameSimplified, 'r1', snapshotYear, unitIndex);
      circuitsMap.set(key, {
        key,
        name: lu,
        nameSimplified,
        level: 'r1',
        circuitName: lu,
        snapshotYear,
        dataset,
        totalHu: val,
        isDerivedCircuitSum: true,
        lowKouPerHuFlag: false,
        choroplethHu: val,
        definitionLabel: '总户（派生路级合计，下属已解析府州之和）',
        coverage: cov,
        sourceLocator: loc,
        ...matched,
      });
      continue;
    }

    // Prefecture-level 1102 (府州户 / 府州口)
    if (cov.includes('府州')) {
      const pref = parsePrefFrom1102Locator(loc);
      if (lu && o.value.unit === '口' && o.definition === 'kou') {
        const luNorm = normalizeHukouPlaceName(lu);
        circuitKouFromPrefs.set(luNorm, (circuitKouFromPrefs.get(luNorm) ?? 0) + val);
      }
      if (!pref || pref === '未知') continue;
      const nameSimplified = normalizeHukouPlaceName(pref);
      const key = `r2:${lu ?? ''}|${nameSimplified}`;
      const existing = prefecturesMap.get(key);
      const matched =
        existing != null
          ? { unitIds: existing.unitIds, seat: existing.seat }
          : matchUnitIndex(nameSimplified, 'r2', snapshotYear, unitIndex);
      const rec: HukouUnitRecord = existing ?? {
        key,
        name: pref,
        nameSimplified,
        level: 'r2',
        circuitName: lu,
        snapshotYear,
        dataset,
        isDerivedCircuitSum: false,
        lowKouPerHuFlag: false,
        choroplethHu: null,
        definitionLabel: '总户与口数分列（宋史·地理志崇宁）',
        coverage: cov,
        sourceLocator: loc,
        ...matched,
      };
      if (o.value.unit === '户' && o.definition === 'registered') {
        rec.totalHu = val;
        rec.choroplethHu = val;
      } else if (o.value.unit === '口' && o.definition === 'kou') {
        rec.kou = val;
      }
      if (rec.totalHu && rec.totalHu > 0 && rec.kou && rec.kou > 0) {
        rec.kouPerHu = rec.kou / rec.totalHu;
        rec.lowKouPerHuFlag = rec.kouPerHu < KOU_PER_HU_WARNING_THRESHOLD;
      }
      prefecturesMap.set(key, rec);
    }
  }

  // Attach derived circuit kou sums (strictly from parsed prefectures in the same circuit)
  for (const rec of circuitsMap.values()) {
    const cKou = circuitKouFromPrefs.get(rec.nameSimplified);
    if (cKou && cKou > 0) {
      rec.kou = cKou;
      if (rec.totalHu && rec.totalHu > 0) {
        rec.kouPerHu = cKou / rec.totalHu;
        rec.lowKouPerHuFlag = rec.kouPerHu < KOU_PER_HU_WARNING_THRESHOLD;
      }
    }
  }

  const circuits = [...circuitsMap.values()].sort(
    (a, b) => (b.choroplethHu ?? 0) - (a.choroplethHu ?? 0),
  );
  const prefectures = [...prefecturesMap.values()].sort(
    (a, b) => (b.choroplethHu ?? 0) - (a.choroplethHu ?? 0),
  );

  const all = [...circuits, ...prefectures];
  const maxKou = all.reduce((m, r) => Math.max(m, r.kou ?? 0), 0);
  const maxCircuitHu = circuits.reduce((m, r) => Math.max(m, r.choroplethHu ?? 0), 0);
  const maxPrefectureHu = prefectures.reduce((m, r) => Math.max(m, r.choroplethHu ?? 0), 0);
  const lowKouPerHuRecords = all
    .filter((r) => r.lowKouPerHuFlag)
    .sort((a, b) => (a.kouPerHu ?? 99) - (b.kouPerHu ?? 99));

  return {
    snapshotYear,
    dataset,
    datasetLabel,
    national,
    circuits,
    prefectures,
    hasKouData: maxKou > 0,
    maxKou,
    maxCircuitHu,
    maxPrefectureHu,
    lowKouPerHuRecords,
  };
}

/**
 * Build GeoJSON points for proportional circles (area ∝ kou).
 * Prefers prefecture seats (r2) when available, falling back to circuit seats (r1)
 * only if no r2 seats exist for that circuit. Emits zero features when kou is absent.
 */
export function buildKouCircleGeoJson(
  snapshot: HukouSnapshotData | null,
  maxRadiusPx = 22,
): GeoJSON.FeatureCollection<GeoJSON.Point> {
  if (!snapshot || !snapshot.hasKouData || snapshot.maxKou <= 0) {
    return { type: 'FeatureCollection', features: [] };
  }
  const records = snapshot.prefectures.some((p) => p.kou && p.kou > 0 && p.seat)
    ? snapshot.prefectures
    : snapshot.circuits;
  const maxKou = records.reduce((m, r) => Math.max(m, r.kou ?? 0), 0);
  if (maxKou <= 0) return { type: 'FeatureCollection', features: [] };

  const features: GeoJSON.Feature<GeoJSON.Point>[] = [];
  for (const r of records) {
    if (!r.kou || r.kou <= 0 || !r.seat) continue;
    const radius = proportionalCircleRadius(r.kou, maxKou, maxRadiusPx);
    if (radius <= 0) continue;
    features.push({
      type: 'Feature',
      properties: {
        key: r.key,
        name: r.nameSimplified,
        circuit: r.circuitName ?? '',
        kou: r.kou,
        totalHu: r.totalHu ?? null,
        kouPerHu: r.kouPerHu != null ? Number(r.kouPerHu.toFixed(2)) : null,
        lowKouPerHuFlag: r.lowKouPerHuFlag,
        radius: Number(radius.toFixed(2)),
        snapshotYear: r.snapshotYear,
      },
      geometry: {
        type: 'Point',
        coordinates: [r.seat.lng, r.seat.lat],
      },
    });
  }
  return { type: 'FeatureCollection', features };
}
