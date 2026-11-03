/**
 * CHGIS 北宋疆域 piece 以谭其骧图集（Tan atlas）墨线为准：同政权冲突时，
 * 从 CHGIS piece 中减去全部同政权且（[vf,vt] 相交，或 CHGIS 单年落入邻年列表）的
 * Tan piece 的并集；Tan 几何不改。邻年裁切是近似（用他年谭图墨线），见
 * docs/review/chgis-clip-neighbor-years.md / TR-28。
 *
 * - jsts 2.7.1 做并集 / 交集 / 差集；减去前先外扩 CLIP_EPS_DEG，避免舍入到
 *   7 位小数后出现与 Tan 的细缝重叠（残差须 ≤ scripts/validate/territory.ts 的
 *   PIECE_OVERLAP_TOLERANCE_DEG2）。外扩在 CHGIS 与 Tan 的共享边界留下约 1e-6°
 *   （约 0.1 m）的缝，7 位小数舍入位移（≤ 5e-8°）不足以穿过它。
 *   该 1e-6° 外扩与约 0.1 m 的缝已获牵头方批准（2026-10-25），见 docs/DATA.md §4
 *   「同政权同年重叠与 CHGIS 裁切」；不要为消缝而去掉外扩。
 * - 输出前坐标舍入到 7 位小数（高于 CHGIS piece 的 4 位、Tan piece 的 6 位），
 *   并按仓库 prettier 配置格式化；两遍运行字节一致（幂等）。
 *   scripts/build/territory-chgis-dissolve.ts 重新 dissolve 后也会调用本脚本。
 */

import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { area as turfArea } from '@turf/turf';
import { format, resolveConfig } from 'prettier';
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import jsts from 'jsts';
import type { JstsGeometry } from 'jsts';
import { isMain } from '../lib/cli';
import { ROOT_DIR, isRecord } from '../lib/io';

export const CHGIS_FILE = 'data-src/regimes/territory/pieces-chgis-northern-song.geojson';
export const TAN_FILE = 'data-src/regimes/territory/pieces-tan-northern-song.geojson';

/** 减 Tan 前的缓冲外扩，单位为经纬度度（EPSG:4326 平面）。与舍入 1e-7° 相比大 10 倍。 */
export const CLIP_EPS_DEG = 1e-6;
/** 输出坐标舍入因子（7 位小数）。 */
export const CLIP_ROUND_FACTOR = 10 ** 7;

/**
 * 邻年 CHGIS 单年片：即使与 Tan 的 [vf,vt] 不相交，也用同政权 Tan 并集裁切（近似）。
 * 默认覆盖仓库内全部非 1111 北宋 CHGIS 年；1111 仍走同年相交路径。
 * 传 `neighborChgisYears: []` 可关闭邻年裁切（仅严格年份相交）。
 */
export const CLIP_NEIGHBOR_CHGIS_YEARS: readonly number[] = [1000, 1040, 1080, 1100, 1126];

export interface ClipChgisByTanOptions {
  /** 覆盖默认 {@link CLIP_NEIGHBOR_CHGIS_YEARS}；`[]` = 严格同年/年段相交。 */
  neighborChgisYears?: readonly number[];
}

export type PieceGeometry = Polygon | MultiPolygon;
export type PieceFeature = Feature<PieceGeometry, Record<string, unknown>>;

export interface PieceCollection extends FeatureCollection<PieceGeometry, Record<string, unknown>> {
  name?: string;
}

export interface ClipReportEntry {
  id: string;
  fid: number | string;
  removedDeg2: number;
  removedKm2: number;
}

export interface ClipChgisByTanResult {
  collection: PieceCollection;
  report: ClipReportEntry[];
}

interface TanCandidate {
  jsts: JstsGeometry;
  vf: number;
  vt: number;
}

function reader(): { read(geometry: unknown, label: string): JstsGeometry } {
  const geoJsonReader = new jsts.io.GeoJSONReader();
  return {
    read(geometry: unknown, label: string): JstsGeometry {
      try {
        return geoJsonReader.read(geometry);
      } catch (error) {
        throw new Error(
          `${label}：无法读取为 JTS 几何：${error instanceof Error ? error.message : String(error)}`,
          error instanceof Error ? { cause: error } : undefined,
        );
      }
    },
  };
}

function isInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value);
}

function roundPosition(position: number[], factor: number = CLIP_ROUND_FACTOR): number[] {
  return position.map((value) => Math.round(value * factor) / factor);
}

function roundRing(ring: number[][], factor: number = CLIP_ROUND_FACTOR): number[][] {
  return ring.map((position) => roundPosition(position, factor));
}

/** jsts 多边形结果 → 展平后的多边形外壳坐标数组（每个元素 = Polygon 的 rings）。 */
function flatRingsOf(geometry: ReportPolygonGeometry): number[][][][] {
  if (geometry.type === 'Polygon') {
    return [geometry.coordinates as number[][][]];
  }
  if (geometry.type === 'MultiPolygon') {
    return geometry.coordinates as number[][][][];
  }
  throw new Error(`差集结果不是面（${String(geometry.type)}）`);
}

type ReportPolygonGeometry = { type: string; coordinates?: unknown };

export function normalizePolygonal(
  geometry: ReportPolygonGeometry,
  id: string,
  factor: number = CLIP_ROUND_FACTOR,
): PieceGeometry {
  let parts: number[][][][];
  try {
    parts = flatRingsOf(geometry);
  } catch (error) {
    throw new Error(`${id}: ${error instanceof Error ? error.message : String(error)}`, {
      cause: error,
    });
  }
  const rounded = parts
    .map((rings) => rings.map((ring) => roundRing(ring, factor)))
    .filter((rings) => rings.length > 0 && rings.every((ring) => ring.length >= 4));
  if (rounded.length === 0) {
    throw new Error(`${id}: 减去 Tan 后 CHGIS piece 为空，需要人工核对`);
  }
  return rounded.length === 1
    ? { type: 'Polygon', coordinates: rounded[0] as Polygon['coordinates'] }
    : { type: 'MultiPolygon', coordinates: rounded as MultiPolygon['coordinates'] };
}

/** 保护上限（TR-43）：裁切外扩 CLIP_EPS_DEG 后，减去面积比未外扩时多出的部分（km²）。 */
export const CLIP_BUFFER_GROWTH_MAX_KM2 = 5;
/** 保护上限（TR-43）：同一被裁 piece，写出用的舍入裁后面积与未舍入裁后面积之差的绝对值（km²）。 */
export const CLIP_ROUNDING_DRIFT_MAX_KM2 = 0.5;

/**
 * 精确球面积分所用球半径（m），与 turf.area 一致（@turf/helpers earthRadius = 6371008.8），
 * 便于两种口径直接比较。
 */
export const EXACT_AREA_EARTH_RADIUS_M = 6371008.8;

function exactRingM2(ring: readonly (readonly number[])[]): number {
  let sum = 0;
  for (let i = 0; i + 1 < ring.length; i++) {
    const l1 = (ring[i]![0]! * Math.PI) / 180;
    const l2 = (ring[i + 1]![0]! * Math.PI) / 180;
    const f1 = (ring[i]![1]! * Math.PI) / 180;
    const f2 = (ring[i + 1]![1]! * Math.PI) / 180;
    const dl = l2 - l1;
    const df = f2 - f1;
    // 沿经纬度直线段 λ(φ) 线性：∫ sinφ dλ = Δλ/Δφ · (cosφ1 − cosφ2)；Δφ→0 时取 sinφ1 · Δλ。
    sum += Math.abs(df) < 1e-15 ? dl * Math.sin(f1) : (dl / df) * (Math.cos(f1) - Math.cos(f2));
  }
  return Math.abs(sum) * EXACT_AREA_EARTH_RADIUS_M * EXACT_AREA_EARTH_RADIUS_M;
}

/**
 * TR-43：球面上「经纬度直线段」围成区域的解析面积（km²），按 ∮ sinφ dλ 的格林积分逐边求和。
 * 与 turf.area 不同，它对边的切分严格可加（在一条边中间插点不改变结果），因此
 * reclip 守恒门禁（裁前、裁后、应减、外扩增量、舍入漂移）一律用它。
 *
 * 口径分工：展示、已入库 claim note 里的「约 X km²」以及其它按面积断言的 gate 仍用 turf.area；
 * 只有「裁前 − 裁后 ≈ 应减」这类加减守恒比对用本函数。同半径下两者绝对值相差约 3e-7
 * 相对（北宋 1111 裁前面 turf 1 495 664.13、精确 1 495 664.6 km²），差异来自 turf 每边
 * 的 (sinφ1 + sinφ2) 梯形近似；该近似在裁切插入交点后不可加，正是旧门禁约 −0.2 km² 残差的来源。
 * 接受 Polygon / MultiPolygon / GeometryCollection（非面成员忽略）。
 */
export function exactSphericalAreaKm2(geometry: { type: string; coordinates?: unknown }): number {
  if (geometry.type === 'Polygon') {
    const rings = geometry.coordinates as number[][][];
    if (rings.length === 0) return 0;
    let m2 = exactRingM2(rings[0]!);
    for (const hole of rings.slice(1)) m2 -= exactRingM2(hole);
    return m2 / 1e6;
  }
  if (geometry.type === 'MultiPolygon')
    return (geometry.coordinates as number[][][][]).reduce(
      (t, coordinates) => t + exactSphericalAreaKm2({ type: 'Polygon', coordinates }),
      0,
    );
  if (geometry.type === 'GeometryCollection')
    return ((geometry as { geometries?: { type: string }[] }).geometries ?? []).reduce(
      (t, g) => t + exactSphericalAreaKm2(g),
      0,
    );
  return 0;
}

function jstsExactKm2(geometry: JstsGeometry): number {
  if (geometry.isEmpty()) return 0;
  return exactSphericalAreaKm2(
    new jsts.io.GeoJSONWriter().write(geometry) as { type: string; coordinates?: unknown },
  );
}

function jstsTurfKm2(geometry: JstsGeometry): number {
  if (geometry.isEmpty()) return 0;
  return (
    turfArea({
      type: 'Feature',
      properties: null,
      geometry: new jsts.io.GeoJSONWriter().write(geometry),
    } as never) / 1e6
  );
}

export interface TanClipResult {
  /** 未舍入的裁后几何 source − buffer(union, eps)。 */
  clippedRaw: JstsGeometry;
  /** 写出用的裁后几何（clippedRaw 按 roundDigits 位舍入，默认 7 位）。 */
  clipped: PieceGeometry;
  /** 未舍入裁后面积（km²，精确球面积分）。 */
  clippedRawKm2: number;
  /** 舍入后裁后面积（km²，精确球面积分）。 */
  clippedRoundedKm2: number;
  /** 舍入漂移 = clippedRoundedKm2 − clippedRawKm2（km²）。 */
  roundingDriftKm2: number;
  /** 与裁切同口径的应减面积：未舍入 source ∩ buffer(union, eps)（km²，精确球面积分）。 */
  removedKm2: number;
  /** 未外扩口径的应减面积：未舍入 source ∩ union（km²，精确球面积分），仅供保护断言比对。 */
  removedRawKm2: number;
  /** 未外扩 source ∩ union 的 turf.area（km²）：与 TR-43 前同口径，仅供展示与 claim note「约 X km²」，已有数值不变。 */
  removedTurfKm2: number;
  /** 外扩带来的额外减去面积 = removedKm2 − removedRawKm2（km²）。 */
  bufferGrowthKm2: number;
}

/**
 * TR-43：裁切与门禁共用的 helper——谭图并集先外扩 eps 再减。所有校验面积都在舍入前的几何上
 * 计算；7 位舍入只用于写出文件（clipped），其漂移另行受 {@link CLIP_ROUNDING_DRIFT_MAX_KM2} 约束。
 */
export function clipSourceByTanUnion(
  source: JstsGeometry,
  union: JstsGeometry,
  id: string,
  opts: { epsDeg?: number; roundDigits?: number } = {},
): TanClipResult {
  const epsDeg = opts.epsDeg ?? CLIP_EPS_DEG;
  const factor = opts.roundDigits === undefined ? CLIP_ROUND_FACTOR : 10 ** opts.roundDigits;
  const buffered = union.buffer(epsDeg, 4);
  const clippedRaw = source.difference(buffered);
  const clipped = normalizePolygonal(
    new jsts.io.GeoJSONWriter().write(clippedRaw) as ReportPolygonGeometry,
    id,
    factor,
  );
  const clippedRawKm2 = jstsExactKm2(clippedRaw);
  const clippedRoundedKm2 = exactSphericalAreaKm2(clipped);
  const removed = source.intersection(buffered);
  const removedKm2 = jstsExactKm2(removed);
  const rawRemoved = source.intersection(union);
  const removedRawKm2 = jstsExactKm2(rawRemoved);
  const removedTurfKm2 = jstsTurfKm2(rawRemoved);
  return {
    clippedRaw,
    clipped,
    clippedRawKm2,
    clippedRoundedKm2,
    roundingDriftKm2: clippedRoundedKm2 - clippedRawKm2,
    removedKm2,
    removedRawKm2,
    removedTurfKm2,
    bufferGrowthKm2: removedKm2 - removedRawKm2,
  };
}

function fidOf(props: Record<string, unknown>): number | string {
  const geomRef = props.geomRef;
  if (!isRecord(geomRef) || !isInt(geomRef.fid)) return '无';
  return geomRef.fid;
}

function yearsOverlap(aVf: number, aVt: number, bVf: number, bVt: number): boolean {
  return aVf <= bVt && aVt >= bVf;
}

/** Tan 是否应用于该 CHGIS 年片：同年段相交，或 CHGIS 单年在邻年列表中。 */
export function tanAppliesToChgisYear(
  tanVf: number,
  tanVt: number,
  chgisVf: number,
  chgisVt: number,
  neighborChgisYears: readonly number[],
): boolean {
  if (yearsOverlap(tanVf, tanVt, chgisVf, chgisVt)) return true;
  return chgisVf === chgisVt && neighborChgisYears.includes(chgisVf);
}

export interface TanYearMeta {
  regimeId: string;
  vf: number;
  vt: number;
}

/**
 * 由匹配到的谭图年段推出 `clippedByTanYear`。当前仓库谭图均为单年 1111；
 * 若匹配到多个不同单年则抛错（需人工分年）。
 */
export function clippedByTanYearFromMatches(
  matches: readonly { vf: number; vt: number }[],
): number {
  if (matches.length === 0) {
    throw new Error('clippedByTanYearFromMatches: 无匹配谭图');
  }
  const years = new Set<number>();
  for (const match of matches) {
    if (match.vf !== match.vt) {
      throw new Error(
        `clippedByTanYearFromMatches: 谭图年段 ${match.vf}–${match.vt} 非单年，无法写入 clippedByTanYear`,
      );
    }
    years.add(match.vf);
  }
  if (years.size !== 1) {
    throw new Error(
      `clippedByTanYearFromMatches: 匹配到多个谭图年 ${[...years].sort((a, b) => a - b).join(',')}`,
    );
  }
  return [...years][0]!;
}

/** 若该 CHGIS 年片按脚本规则会被谭图裁切，返回所用谭图年；否则 null。 */
export function expectedClippedByTanYear(
  regimeId: string,
  chgisVf: number,
  chgisVt: number,
  tanMeta: readonly TanYearMeta[],
  neighborChgisYears: readonly number[] = CLIP_NEIGHBOR_CHGIS_YEARS,
): number | null {
  const matches = tanMeta.filter(
    (candidate) =>
      candidate.regimeId === regimeId &&
      tanAppliesToChgisYear(candidate.vf, candidate.vt, chgisVf, chgisVt, neighborChgisYears),
  );
  if (matches.length === 0) return null;
  return clippedByTanYearFromMatches(matches);
}

function withClippedByTanYear(
  feature: PieceFeature,
  props: Record<string, unknown>,
  tanYear: number,
): PieceFeature {
  if (props.clippedByTanYear === tanYear) return feature;
  return {
    type: 'Feature',
    properties: { ...props, clippedByTanYear: tanYear },
    geometry: feature.geometry,
  };
}

export function clipChgisByTan(
  chgis: PieceCollection,
  tan: PieceCollection,
  options: ClipChgisByTanOptions = {},
): ClipChgisByTanResult {
  const neighborChgisYears = options.neighborChgisYears ?? CLIP_NEIGHBOR_CHGIS_YEARS;
  if (chgis.type !== 'FeatureCollection' || !Array.isArray(chgis.features)) {
    throw new Error('CHGIS 输入不是 FeatureCollection');
  }
  if (tan.type !== 'FeatureCollection' || !Array.isArray(tan.features)) {
    throw new Error('Tan 输入不是 FeatureCollection');
  }

  const { read } = reader();
  const tanCandidates = new Map<string, TanCandidate[]>();
  for (let index = 0; index < tan.features.length; index++) {
    const feature = tan.features[index] as PieceFeature;
    const props = !isRecord(feature?.properties) ? {} : feature.properties;
    if (
      typeof props.id !== 'string' ||
      typeof props.regimeId !== 'string' ||
      !isInt(props.vf) ||
      !isInt(props.vt)
    ) {
      throw new Error(`Tan feature #${index} 缺少 id/regimeId/vf/vt`);
    }
    const geometry = feature.geometry;
    if (!geometry) continue; // 无墨线的 Tan piece 不参与相减
    if (geometry.type !== 'Polygon' && geometry.type !== 'MultiPolygon') {
      throw new Error(`Tan piece ${props.id} 几何不是 Polygon/MultiPolygon`);
    }
    const candidates = tanCandidates.get(props.regimeId) ?? [];
    candidates.push({ jsts: read(geometry, `Tan piece ${props.id}`), vf: props.vf, vt: props.vt });
    tanCandidates.set(props.regimeId, candidates);
  }

  const features: PieceFeature[] = [];
  const report: ClipReportEntry[] = [];

  for (let index = 0; index < chgis.features.length; index++) {
    const feature = chgis.features[index] as PieceFeature;
    const props = !isRecord(feature?.properties) ? {} : feature.properties;
    if (
      typeof props.id !== 'string' ||
      typeof props.regimeId !== 'string' ||
      !isInt(props.vf) ||
      !isInt(props.vt)
    ) {
      throw new Error(`CHGIS feature #${index} 缺少 id/regimeId/vf/vt`);
    }
    const id = props.id;
    const geometry = feature.geometry;
    if (!geometry || (geometry.type !== 'Polygon' && geometry.type !== 'MultiPolygon')) {
      throw new Error(`CHGIS piece ${id} 缺少 Polygon/MultiPolygon geometry，无法减 Tan`);
    }

    const { vf, vt } = props;
    const matches = (tanCandidates.get(props.regimeId) ?? []).filter((candidate) =>
      tanAppliesToChgisYear(candidate.vf, candidate.vt, vf, vt, neighborChgisYears),
    );
    if (matches.length === 0) {
      features.push(feature);
      continue;
    }
    const tanYear = clippedByTanYearFromMatches(matches);
    const source = read(geometry, `CHGIS piece ${id}`);
    let unionRaw = matches[0]!.jsts;
    for (const candidate of matches.slice(1)) {
      unionRaw = unionRaw.union(candidate.jsts);
    }

    const removed = source.intersection(unionRaw);
    if (removed.isEmpty() || removed.getArea() <= 0) {
      // 已无重叠：不改几何，仍确保 properties 带裁切标记（幂等补字段）。
      features.push(withClippedByTanYear(feature, props, tanYear));
      continue;
    }
    const removedDeg2 = removed.getArea();
    const removedKm2 =
      turfArea({
        type: 'Feature',
        properties: null,
        geometry: new jsts.io.GeoJSONWriter().write(removed) as PieceGeometry,
      }) / 1e6;

    // 外扩后再减：在 7 位舍入的抖动下仍保证与 Tan 零重叠（Tan win，且幂等）。
    const outGeometry = clipSourceByTanUnion(source, unionRaw, id).clipped;
    features.push({
      type: 'Feature',
      properties: { ...props, clippedByTanYear: tanYear },
      geometry: outGeometry,
    });
    report.push({ id, fid: fidOf(props), removedDeg2, removedKm2 });
  }

  return {
    collection: {
      type: 'FeatureCollection',
      ...(typeof chgis.name === 'string' ? { name: chgis.name } : {}),
      features,
    },
    report,
  };
}

export async function runTerritoryClipChgisByTan(rootDir: string = ROOT_DIR): Promise<void> {
  const chgisPath = join(rootDir, CHGIS_FILE);
  const tanPath = join(rootDir, TAN_FILE);
  const chgis = JSON.parse(await readFile(chgisPath, 'utf8')) as PieceCollection;
  const tan = JSON.parse(await readFile(tanPath, 'utf8')) as PieceCollection;
  const { collection, report } = clipChgisByTan(chgis, tan);
  // data-src 下的 geojson 受 prettier --check 管辖：按仓库配置格式化，重跑字节一致。
  const prettierConfig = (await resolveConfig(chgisPath)) ?? {};
  const text = await format(JSON.stringify(collection), {
    ...prettierConfig,
    filepath: chgisPath,
    parser: 'json',
  });
  await writeFile(chgisPath, text, 'utf8');
  for (const entry of report) {
    console.log(
      `clip ${entry.id}（fid ${entry.fid}）：减去 Tan ${entry.removedDeg2.toFixed(6)} deg² ≈ ${entry.removedKm2.toFixed(2)} km²`,
    );
  }
  if (report.length === 0) console.log('no CHGIS piece needed clipping (already Tan-ink)');
  console.log(`wrote ${CHGIS_FILE} (${collection.features.length} pieces)`);
}

if (isMain(import.meta.url)) {
  runTerritoryClipChgisByTan().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
