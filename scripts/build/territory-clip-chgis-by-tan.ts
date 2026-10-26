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

function roundPosition(position: number[]): number[] {
  return position.map((value) => Math.round(value * CLIP_ROUND_FACTOR) / CLIP_ROUND_FACTOR);
}

function roundRing(ring: number[][]): number[][] {
  return ring.map(roundPosition);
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

export function normalizePolygonal(geometry: ReportPolygonGeometry, id: string): PieceGeometry {
  let parts: number[][][][];
  try {
    parts = flatRingsOf(geometry);
  } catch (error) {
    throw new Error(`${id}: ${error instanceof Error ? error.message : String(error)}`, {
      cause: error,
    });
  }
  const rounded = parts
    .map((rings) => rings.map(roundRing))
    .filter((rings) => rings.length > 0 && rings.every((ring) => ring.length >= 4));
  if (rounded.length === 0) {
    throw new Error(`${id}: 减去 Tan 后 CHGIS piece 为空，需要人工核对`);
  }
  return rounded.length === 1
    ? { type: 'Polygon', coordinates: rounded[0] as Polygon['coordinates'] }
    : { type: 'MultiPolygon', coordinates: rounded as MultiPolygon['coordinates'] };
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
    const clipped = source.difference(unionRaw.buffer(CLIP_EPS_DEG, 4));
    const outGeometry = normalizePolygonal(
      new jsts.io.GeoJSONWriter().write(clipped) as ReportPolygonGeometry,
      id,
    );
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
