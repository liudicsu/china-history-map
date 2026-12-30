/**
 * M5 5.3 — Northern Song Bian River (汴河) caoyun flow-map model.
 *
 * Strict rules:
 * - Only Bian River (song-caoyun-bian), consuming existing econ-observations & unitconv-song.
 * - Flow band width ∝ sqrt(annual metric tons); legend shows both 石 and 公吨.
 * - Colored by transport mode (canal = #C08A2E 藤黄); schematic seat-to-seat line is dashed.
 * - Particle density ∝ volume; speed is a conservative fixed schematic speed labeled 「示意」
 *   because data-src/routes/speed-song.yaml has no verified Song 程限 (never invent or cite 唐六典).
 * - Missing-volume years render as a thin dashed line labeled with the data year.
 * - Clicking the line opens annual volume series + sourced along-line hubs/warehouses (never fabricated).
 */
import type { Observation, UnitConv } from '../../../schema/types';

export const CAOYUN_DATASET = 'song-caoyun-bian';
export const BIAN_HE_WORK_ID = 'work:bian-he';
export const BIAN_HE_OPEN_FROM = 907;
export const BIAN_HE_ABANDONED_YEAR = 1128;

/** DESIGN §13.1 transport mode colors. */
export const CAOYUN_TRANSPORT_COLORS = {
  canal: '#C08A2E',
  sea: '#1F4E79',
  abandoned: '#8A7B66',
} as const;

export const CAOYUN_THIN_DASHED_WIDTH_PX = 2;
export const CAOYUN_MAX_BAND_WIDTH_PX = 14;
export const CAOYUN_MAX_PARTICLES = 28;

/**
 * Conservative fixed schematic particle speed (fraction of route length per second).
 * Explicitly schematic — Song 程限 has no verified rules in data-src/routes/speed-song.yaml.
 */
export const CAOYUN_SCHEMATIC_SPEED_PER_SEC = 0.055;
export const CAOYUN_SPEED_BADGE = '示意';
export const CAOYUN_SPEED_NOTICE =
  '粒子速度为保守固定「示意」速度（宋代程限暂无可靠冻结史料，见 speed-song.yaml，严禁编造程限或挪用《唐六典》）。';

/**
 * DATA §9.5 rice bulk density range (kg/L) and default Song sheng volume (L)
 * fallback matching data-src/econ/unitconv-song.yaml (0.00067 m³ = 0.67 L; 1 石 = 100 升).
 */
export const SONG_DEFAULT_SHENG_LITERS = 0.67;
export const SONG_SHENG_PER_SHI = 100;
export const RICE_DENSITY_KG_PER_L_LO = 0.75;
export const RICE_DENSITY_KG_PER_L_HI = 0.85;

export type MetricTonsRange = {
  lo: number;
  hi: number;
  mid: number;
};

export type CaoyunObservationPoint = {
  year: number;
  range?: [number, number];
  yearLabel: string;
  shi: number;
  metricTons: MetricTonsRange;
  kind: string;
  coverage: string;
  sourceLocator: string;
  confidence: string;
};

export type CaoyunStatus = 'observed' | 'missing-volume' | 'abandoned' | 'inactive';

export type CaoyunYearResolution = {
  requestedYear: number;
  status: CaoyunStatus;
  activeObservation: CaoyunObservationPoint | null;
  nearestObservation: CaoyunObservationPoint | null;
  thinDashed: boolean;
  lineWidthPx: number;
  particleCount: number;
  transportMode: 'canal';
  color: string;
  dataYearLabel: string;
  statusNote: string;
  speedBadge: string;
  speedNotice: string;
};

export type CaoyunLegendStep = {
  shi: number;
  shiLabel: string;
  metricTons: MetricTonsRange;
  tonsLabel: string;
  widthPx: number;
};

export type CaoyunHubNode = {
  id: string;
  name: string;
  role: string;
  coordinates: [number, number];
  sourceLocator: string;
};

/**
 * Sourced Bian River hubs & transfer locks from data-src/works/bian-he.geojson and
 * data-src/works/zhen-yang-chu-si-locks.geojson (TGAZ seats).
 * No fabricated granary capacities or unverified site coordinates.
 */
export const BIAN_HE_SOURCED_HUBS: readonly CaoyunHubNode[] = [
  {
    id: 'hub:kaifeng',
    name: '开封（东京）',
    role: '汴河终点 / 京师受粮中枢',
    coordinates: [114.34333, 34.78548],
    sourceLocator: 'bian-he.geojson (TGAZ 开封县 hvd_44323)',
  },
  {
    id: 'hub:songcheng',
    name: '宋城（应天府）',
    role: '汴河沿线治所节点',
    coordinates: [115.64607, 34.44766],
    sourceLocator: 'bian-he.geojson (TGAZ 宋城县 hvd_82073)',
  },
  {
    id: 'hub:suzhou',
    name: '宿州',
    role: '汴河沿线治所节点',
    coordinates: [116.9714, 33.64237],
    sourceLocator: 'bian-he.geojson (TGAZ 宿州 hvd_33525)',
  },
  {
    id: 'hub:sizhou',
    name: '泗州',
    role: '汴河入淮口 / 真扬楚泗转运枢纽（转般仓系统见 DATA §9.2）',
    coordinates: [118.46812, 33.0234],
    sourceLocator: 'bian-he.geojson & zhen-yang-chu-si-locks.geojson (TGAZ 泗州 hvd_33335)',
  },
  {
    id: 'hub:chuzhou',
    name: '楚州',
    role: '真扬楚泗诸闸与江淮转运枢纽（南接淮南运河）',
    coordinates: [119.14111, 33.50279],
    sourceLocator: 'zhen-yang-chu-si-locks.geojson (TGAZ 楚州 hvd_33354)',
  },
  {
    id: 'hub:yangzhou',
    name: '扬州',
    role: '真扬楚泗诸闸与江淮转运枢纽',
    coordinates: [119.43719, 32.39127],
    sourceLocator: 'zhen-yang-chu-si-locks.geojson (TGAZ 扬州 hvd_33345)',
  },
  {
    id: 'hub:zhenzhou',
    name: '真州',
    role: '真扬楚泗诸闸与江淮转运枢纽',
    coordinates: [119.17763, 32.26754],
    sourceLocator: 'zhen-yang-chu-si-locks.geojson (TGAZ 真州 hvd_33369)',
  },
];

export const BIAN_HE_WAREHOUSE_CAVEAT =
  '沿线仓储以文献所见北宋「真、扬、楚、泗」江淮转运/转般枢纽与开封受粮中枢作节点标注（据 DATA §9.2 与 works 治所坐标）；单仓容量与精确仓址未冻结原始文献，不编造数值。';

/** Resolve Song 1 升 in liters from unitconv-song.json (m³ -> L), falling back to 0.67 L. */
export function songShengLitersFromUnitConv(unitConv: readonly UnitConv[] = []): number {
  const cap = unitConv.find((u) => u.quantity === 'capacity' && u.unit === '升');
  if (!cap) return SONG_DEFAULT_SHENG_LITERS;
  const midM3 = (cap.si.lo + cap.si.hi) / 2;
  if (!Number.isFinite(midM3) || midM3 <= 0) return SONG_DEFAULT_SHENG_LITERS;
  return cap.si.unit === 'm³' ? midM3 * 1000 : midM3;
}

/**
 * Convert Song grain volume in 石 to metric tons range using unitconv-song (1 石 = 100 升)
 * and DATA §9.5 rice bulk density (0.75–0.85 kg/L).
 */
export function shiToMetricTons(
  shi: number,
  shengLiters = SONG_DEFAULT_SHENG_LITERS,
): MetricTonsRange {
  if (!Number.isFinite(shi) || shi <= 0 || !Number.isFinite(shengLiters) || shengLiters <= 0) {
    return { lo: 0, hi: 0, mid: 0 };
  }
  const liters = shi * SONG_SHENG_PER_SHI * shengLiters;
  const lo = (liters * RICE_DENSITY_KG_PER_L_LO) / 1000;
  const hi = (liters * RICE_DENSITY_KG_PER_L_HI) / 1000;
  return { lo, hi, mid: (lo + hi) / 2 };
}

/**
 * Flow band width strictly proportional to sqrt(annual metric tons).
 * Returns 0 for non-positive or invalid values.
 */
export function caoyunFlowWidthPx(
  metricTonsMid: number,
  maxMetricTonsMid: number,
  maxWidthPx = CAOYUN_MAX_BAND_WIDTH_PX,
): number {
  if (
    !Number.isFinite(metricTonsMid) ||
    metricTonsMid <= 0 ||
    !Number.isFinite(maxMetricTonsMid) ||
    maxMetricTonsMid <= 0 ||
    !Number.isFinite(maxWidthPx) ||
    maxWidthPx <= 0
  ) {
    return 0;
  }
  return Math.sqrt(metricTonsMid / maxMetricTonsMid) * maxWidthPx;
}

/**
 * Particle count proportional to annual grain volume (0 when missing or <= 0).
 */
export function caoyunParticleCount(
  metricTonsMid: number,
  maxMetricTonsMid: number,
  maxParticles = CAOYUN_MAX_PARTICLES,
): number {
  if (
    !Number.isFinite(metricTonsMid) ||
    metricTonsMid <= 0 ||
    !Number.isFinite(maxMetricTonsMid) ||
    maxMetricTonsMid <= 0 ||
    !Number.isFinite(maxParticles) ||
    maxParticles <= 0
  ) {
    return 0;
  }
  return Math.max(1, Math.round((metricTonsMid / maxMetricTonsMid) * maxParticles));
}

export function extractBianCaoyunSeries(
  observations: readonly Observation[],
  unitConv: readonly UnitConv[] = [],
): CaoyunObservationPoint[] {
  const shengLiters = songShengLitersFromUnitConv(unitConv);
  const out: CaoyunObservationPoint[] = [];
  for (const o of observations) {
    if (o.dataset !== CAOYUN_DATASET) continue;
    const y = o.time?.y;
    const shi = o.value?.raw;
    if (typeof y !== 'number' || !Number.isFinite(y)) continue;
    if (typeof shi !== 'number' || !Number.isFinite(shi) || shi <= 0) continue;
    const range =
      Array.isArray(o.time.range) && o.time.range.length === 2
        ? ([o.time.range[0], o.time.range[1]] as [number, number])
        : undefined;
    const yearLabel = range ? `${range[0]}–${range[1]}` : String(y);
    out.push({
      year: y,
      range,
      yearLabel,
      shi,
      metricTons: shiToMetricTons(shi, shengLiters),
      kind: String(o.value?.kind ?? ''),
      coverage: o.coverage ?? '',
      sourceLocator: o.source?.locator ?? o.source?.id ?? '',
      confidence: String(o.confidence ?? ''),
    });
  }
  out.sort((a, b) => a.year - b.year);
  return out;
}

export function buildCaoyunLegendSteps(
  series: readonly CaoyunObservationPoint[],
  unitConv: readonly UnitConv[] = [],
): CaoyunLegendStep[] {
  const shengLiters = songShengLitersFromUnitConv(unitConv);
  const maxTons = series.reduce((m, p) => Math.max(m, p.metricTons.mid), 0);
  const refShi = [3_000_000, 5_800_000, 7_000_000];
  const denomTons = maxTons > 0 ? maxTons : shiToMetricTons(7_000_000, shengLiters).mid;
  return refShi.map((shi) => {
    const mt = shiToMetricTons(shi, shengLiters);
    const wanShi = Math.round(shi / 10_000);
    const loWan = (mt.lo / 10_000).toFixed(1);
    const hiWan = (mt.hi / 10_000).toFixed(1);
    return {
      shi,
      shiLabel: `${wanShi} 万石`,
      metricTons: mt,
      tonsLabel: `约 ${loWan}–${hiWan} 万公吨`,
      widthPx: Number(caoyunFlowWidthPx(mt.mid, denomTons).toFixed(2)),
    };
  });
}

export function resolveCaoyunAtYear(
  series: readonly CaoyunObservationPoint[],
  year: number,
): CaoyunYearResolution {
  const maxTons = series.reduce((m, p) => Math.max(m, p.metricTons.mid), 0);
  const base = {
    requestedYear: year,
    transportMode: 'canal' as const,
    speedBadge: CAOYUN_SPEED_BADGE,
    speedNotice: CAOYUN_SPEED_NOTICE,
  };

  if (!Number.isFinite(year) || year < BIAN_HE_OPEN_FROM) {
    return {
      ...base,
      status: 'inactive',
      activeObservation: null,
      nearestObservation: series[0] ?? null,
      thinDashed: true,
      lineWidthPx: CAOYUN_THIN_DASHED_WIDTH_PX,
      particleCount: 0,
      color: CAOYUN_TRANSPORT_COLORS.abandoned,
      dataYearLabel: `早于汴河运道时段（${BIAN_HE_OPEN_FROM}–${BIAN_HE_ABANDONED_YEAR - 1}）`,
      statusNote: '当前年份早于本图层汴河时段，不显示运量流带。',
    };
  }

  if (year >= BIAN_HE_ABANDONED_YEAR) {
    const last = series.length > 0 ? series[series.length - 1]! : null;
    return {
      ...base,
      status: 'abandoned',
      activeObservation: null,
      nearestObservation: last,
      thinDashed: true,
      lineWidthPx: CAOYUN_THIN_DASHED_WIDTH_PX,
      particleCount: 0,
      color: CAOYUN_TRANSPORT_COLORS.abandoned,
      dataYearLabel: '1128 后汴河淤废断航',
      statusNote: '1128 年后汴河断航淤废（bian-he.geojson），仅以细虚线示意故道，无漕运流。',
    };
  }

  // Exact year match takes precedence over reign range match.
  const exact = series.find((p) => p.year === year && !p.range);
  const inRange =
    exact ??
    series.find(
      (p) => p.year === year || (p.range != null && p.range[0] <= year && year <= p.range[1]),
    );

  if (inRange) {
    return {
      ...base,
      status: 'observed',
      activeObservation: inRange,
      nearestObservation: inRange,
      thinDashed: false,
      lineWidthPx: Number(caoyunFlowWidthPx(inRange.metricTons.mid, maxTons).toFixed(2)),
      particleCount: caoyunParticleCount(inRange.metricTons.mid, maxTons),
      color: CAOYUN_TRANSPORT_COLORS.canal,
      dataYearLabel: `数据年份：${inRange.yearLabel}`,
      statusNote: `汴河运河漕运（宽度 ∝ √公吨，虚线表示治所折线示意）。`,
    };
  }

  // Missing-volume year within open window [907, 1128): thin dashed line + nearest data year label.
  let nearest: CaoyunObservationPoint | null = null;
  for (const p of series) {
    if (p.year <= year) nearest = p;
    else break;
  }
  if (!nearest && series.length > 0) nearest = series[0]!;

  return {
    ...base,
    status: 'missing-volume',
    activeObservation: null,
    nearestObservation: nearest,
    thinDashed: true,
    lineWidthPx: CAOYUN_THIN_DASHED_WIDTH_PX,
    particleCount: 0,
    color: CAOYUN_TRANSPORT_COLORS.canal,
    dataYearLabel: nearest ? `数据年份：${nearest.yearLabel}（当年缺量）` : '当年缺量',
    statusNote: nearest
      ? `${year} 年无汴河岁漕记录，仅绘细虚线；最近有量数据年份为 ${nearest.yearLabel}（${Math.round(nearest.shi / 10_000)} 万石）。`
      : `${year} 年无汴河岁漕记录，仅绘细虚线。`,
  };
}

/**
 * Sample a point at normalized progress t in [0, 1] along a polyline.
 * Used to position schematic particles along reversed Bian River coordinates (泗州 -> 开封).
 */
export function sampleLineAtProgress(
  coords: readonly [number, number][],
  progress: number,
): [number, number] | null {
  if (coords.length === 0) return null;
  if (coords.length === 1) return coords[0]!;
  const p = ((progress % 1) + 1) % 1;
  const segLengths: number[] = [];
  let total = 0;
  for (let i = 1; i < coords.length; i++) {
    const dx = coords[i]![0] - coords[i - 1]![0];
    const dy = coords[i]![1] - coords[i - 1]![1];
    const len = Math.hypot(dx, dy);
    segLengths.push(len);
    total += len;
  }
  if (total <= 0) return coords[0]!;
  let dist = p * total;
  for (let i = 0; i < segLengths.length; i++) {
    const seg = segLengths[i]!;
    if (dist <= seg || i === segLengths.length - 1) {
      const frac = seg > 0 ? Math.min(1, Math.max(0, dist / seg)) : 0;
      const a = coords[i]!;
      const b = coords[i + 1]!;
      return [a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac];
    }
    dist -= seg;
  }
  return coords[coords.length - 1]!;
}

export function buildParticleFeatures(
  flowCoords: readonly [number, number][],
  particleCount: number,
  phase: number,
): GeoJSON.FeatureCollection<GeoJSON.Point> {
  if (particleCount <= 0 || flowCoords.length < 2) {
    return { type: 'FeatureCollection', features: [] };
  }
  const features: GeoJSON.Feature<GeoJSON.Point>[] = [];
  for (let i = 0; i < particleCount; i++) {
    const progress = (i / particleCount + phase) % 1;
    const pt = sampleLineAtProgress(flowCoords, progress);
    if (!pt) continue;
    features.push({
      type: 'Feature',
      properties: { index: i },
      geometry: { type: 'Point', coordinates: pt },
    });
  }
  return { type: 'FeatureCollection', features };
}
