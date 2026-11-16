import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import jsts from 'jsts';
import type { JstsGeometry } from 'jsts';
import { area as turfArea } from '@turf/turf';
import type { MultiPolygon, Polygon } from 'geojson';
import { SCHOOL, type School } from '../../schema/school';
import { MVP_RANGE } from '../../src/config';
import { isMain } from '../lib/cli';
import { ROOT_DIR, isRecord, parseDataFileResult } from '../lib/io';
import { reportIssues, type Issue, type IssueLevel } from '../lib/issues';
import {
  ALLOWED_TRACED_FROM,
  CONFIDENCE_LEVELS,
  MISSING_FILE,
  aliveIn,
  displayEnd,
  loadCapitals,
  loadMissingMarks,
  loadPlaces,
  loadRegimes,
  loadTerritoryPieces,
  loadTribalAreas,
  type CapitalPoint,
  type Located,
  type MissingMark,
  type PieceRecord,
  type Place,
  type TribalRecord,
} from '../lib/regimes';
import {
  expectedClippedByTanYear,
  type PieceCollection,
  type TanYearMeta,
} from '../build/territory-clip-chgis-by-tan';
import { CROSS_REGIME_CLIPS, crossRegimeFileRels } from '../build/territory-clip-cross-regime';
import { checkCrossRegimeClipConsistency } from '../build/territory-reclip-chgis';
import {
  BORROW_ENTRY_YEARS_FILE,
  KEY_YEAR_BORROWS,
  allBorrowRules,
  borrowYearsByRegime,
  configuredBorrowYears,
  isBorrowablePiece,
  isBorrowableTanPiece,
  regimeLives,
  type BorrowEntryYear,
  type KeyYearBorrow,
} from '../lib/territory-borrow';

export interface TerritoryInput {
  regimes: Located<Record<string, unknown>>[];
  pieces: Located<PieceRecord>[];
  missing: Located<MissingMark>[];
  capitals?: Located<CapitalPoint>[];
  places?: Located<Place>[];
  tribal?: Located<TribalRecord>[];
}

interface RegimeLife {
  start: number;
  end: number;
  located: Located<Record<string, unknown>>;
}

export interface ValidPiece {
  id: string;
  regimeId: string;
  vf: number;
  vt: number;
  located: Located<PieceRecord>;
}

function isInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value);
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isAllowedTracedFrom(value: unknown): boolean {
  return typeof value === 'string' && (ALLOWED_TRACED_FROM as readonly string[]).includes(value);
}

function isConfidence(value: unknown): boolean {
  return typeof value === 'string' && (CONFIDENCE_LEVELS as readonly string[]).includes(value);
}

function hasDistinctReason(place: Place, otherId: string): boolean {
  return (place.distinctFrom ?? []).some(
    (entry) => entry.id === otherId && nonEmptyString(entry.reason),
  );
}

function sourcesHaveLocator(sources: Record<string, unknown>[]): boolean {
  if (sources.length === 0) return false;
  if (!sources.every((source) => nonEmptyString(source.id) && nonEmptyString(source.license))) {
    return false;
  }
  return sources.some((source) => nonEmptyString(source.locator));
}

export function yearRuns(years: number[]): [number, number][] {
  const runs: [number, number][] = [];
  let previous: number | undefined;
  for (const year of [...years].sort((a, b) => a - b)) {
    if (year === previous) continue;
    const last = runs.at(-1);
    if (last && year === last[1] + 1) last[1] = year;
    else runs.push([year, year]);
    previous = year;
  }
  return runs;
}

export function territoryStrictForBuild(env: NodeJS.ProcessEnv): boolean {
  return env.BUILD_KIND === 'release' || env.BUILD_KIND === 'preview';
}

export function territoryCoverageLevel(
  pieceCount: number,
  missingCount: number,
  strict = false,
): IssueLevel {
  if (strict) return 'error';
  return pieceCount === 0 && missingCount === 0 ? 'warn' : 'error';
}

function canonicalJson(value: unknown): string {
  if (value === null) return 'null';
  const kind = typeof value;
  if (kind === 'string' || kind === 'number' || kind === 'boolean') {
    return JSON.stringify(value) ?? 'null';
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(',')}]`;
  }
  if (isRecord(value)) {
    const entries = Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`);
    return `{${entries.join(',')}}`;
  }
  return 'null';
}

export function geometryKey(piece: PieceRecord): string | undefined {
  const geomRef = piece.props.geomRef;
  if (
    isRecord(geomRef) &&
    typeof geomRef.pkg === 'string' &&
    geomRef.pkg.length > 0 &&
    isInt(geomRef.fid)
  ) {
    return `geomRef:${geomRef.pkg}:${geomRef.fid}`;
  }
  if (isRecord(piece.geometry)) {
    const sha256 = createHash('sha256').update(canonicalJson(piece.geometry)).digest('hex');
    return `geometry:${sha256}`;
  }
  return undefined;
}

export function checkDuplicateGeomRefs(pieces: Located<PieceRecord>[]): Issue[] {
  const issues: Issue[] = [];
  const firstSeen = new Map<string, { id: string; file: string; pkg: string; fid: number }>();
  for (const located of pieces) {
    const geomRef = located.value.props.geomRef;
    if (
      isRecord(geomRef) &&
      typeof geomRef.pkg === 'string' &&
      geomRef.pkg.length > 0 &&
      isInt(geomRef.fid)
    ) {
      const key = `${geomRef.pkg}:${geomRef.fid}`;
      const existing = firstSeen.get(key);
      if (existing) {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `geomRef 重复：piece ${located.value.props.id}（${located.file}）与 piece ${existing.id}（${existing.file}）使用同一 ${geomRef.pkg} fid ${geomRef.fid}`,
        });
      } else {
        firstSeen.set(key, {
          id: located.value.props.id as string,
          file: located.file,
          pkg: geomRef.pkg,
          fid: geomRef.fid,
        });
      }
    }
  }
  return issues;
}

/** 谭图 piece 的 gcp sidecar 目录（相对仓库根）；locator 的 gcpFile 必须指向此目录。 */
export const TAN_ATLAS_SIDECAR_DIR = 'data-src/regimes/territory/upstream/tan-atlas/';
/**
 * 手描 piece `adminLevel` 与谭图 sidecar `admin_level` 的允许取值（与 schema/types.ts
 * TerritoryAdminLevel 同步）。两者均可省略；出现任一则须为本表取值且两边一致。
 */
export const TERRITORY_ADMIN_LEVELS = ['capital-direct-county'] as const;

function isTerritoryAdminLevel(value: unknown): boolean {
  return typeof value === 'string' && (TERRITORY_ADMIN_LEVELS as readonly string[]).includes(value);
}

/** sidecar rms_m 与 snapped 残差 RMS 的允许差（米）：rms_m 记到 0.1 m，舍入误差 ≤ 0.05 m。 */
const RMS_TOLERANCE_M = 0.05 + 1e-9;

/**
 * 解析谭图 locator：`<sourceId>:k=v;k=v;...`。首段冒号前是来源前缀，冒号后的
 * `k=v`（如 `ccts-wmts=ad1111`）与其余各段一样计入。
 */
function parseLocatorKeyValues(locator: string): Map<string, string> {
  const result = new Map<string, string>();
  const parts = locator.split(';');
  const colon = parts[0].indexOf(':');
  parts[0] = colon >= 0 ? parts[0].slice(colon + 1) : '';
  for (const part of parts) {
    const eq = part.indexOf('=');
    if (eq > 0) result.set(part.slice(0, eq), part.slice(eq + 1));
  }
  return result;
}

function validateReviewPath(
  reviewPath: string,
  rootDir: string,
  pieceId: string,
  confidence: string,
  issues: Issue[],
  file: string,
  path: string,
): void {
  const prefix = `谭图 piece ${pieceId} confidence=${confidence}`;
  if (!reviewPath || reviewPath.trim().length === 0) {
    issues.push({
      level: 'error',
      file,
      path,
      message: `${prefix} 须为 low；升级须在 confidenceReview 写明 docs/review/ 下的签核文件`,
    });
    return;
  }
  const stripped = reviewPath.split('#')[0];
  if (isAbsolute(stripped)) {
    issues.push({
      level: 'error',
      file,
      path,
      message: `${prefix} confidenceReview 须为相对路径`,
    });
    return;
  }
  if (stripped.split(/[\\/]/).includes('..')) {
    issues.push({
      level: 'error',
      file,
      path,
      message: `${prefix} confidenceReview 不得包含 .. 段`,
    });
    return;
  }
  if (!stripped.startsWith('docs/review/')) {
    issues.push({
      level: 'error',
      file,
      path,
      message: `${prefix} confidenceReview 须位于 docs/review/ 下`,
    });
    return;
  }
  const fullPath = resolve(rootDir, stripped);
  if (!existsSync(fullPath)) {
    issues.push({
      level: 'error',
      file,
      path,
      message: `${prefix} confidenceReview 指向的文件不存在：${stripped}`,
    });
    return;
  }
}

function validateGcpSidecar(
  gcpFile: string,
  locatorValues: Map<string, string>,
  rootDir: string,
  pieceId: string,
  adminLevel: unknown,
  issues: Issue[],
  file: string,
  path: string,
  basemap: TanBasemap = 'ccts-wmts',
): void {
  const prefix = `谭图 piece ${pieceId} 的 gcp sidecar ${gcpFile}`;
  if (!existsSync(join(rootDir, gcpFile))) {
    issues.push({ level: 'error', file, path, message: `${prefix} 不存在` });
    return;
  }
  let sidecar: unknown;
  try {
    const content = readFileSync(join(rootDir, gcpFile), 'utf8');
    sidecar = JSON.parse(content);
  } catch (error) {
    issues.push({
      level: 'error',
      file,
      path,
      message: `${prefix} JSON 解析失败：${error instanceof Error ? error.message : String(error)}`,
    });
    return;
  }
  if (!isRecord(sidecar)) {
    issues.push({ level: 'error', file, path, message: `${prefix} 顶层必须是对象` });
    return;
  }
  // 行政层级：piece.adminLevel 与 sidecar.admin_level 均可省略；出现则须为枚举值，且两边必须一致。
  if (sidecar.admin_level !== undefined && !isTerritoryAdminLevel(sidecar.admin_level)) {
    issues.push({
      level: 'error',
      file,
      path,
      message: `${prefix} admin_level (${JSON.stringify(sidecar.admin_level)}) 不在允许取值 ${TERRITORY_ADMIN_LEVELS.join('/')} 中`,
    });
  }
  if (adminLevel !== undefined && !isTerritoryAdminLevel(adminLevel)) {
    issues.push({
      level: 'error',
      file,
      path,
      message: `谭图 piece ${pieceId} adminLevel (${JSON.stringify(adminLevel)}) 不在允许取值 ${TERRITORY_ADMIN_LEVELS.join('/')} 中`,
    });
  }
  if (adminLevel !== sidecar.admin_level) {
    issues.push({
      level: 'error',
      file,
      path,
      message: `${prefix} admin_level (${JSON.stringify(sidecar.admin_level)}) 与 piece adminLevel (${JSON.stringify(adminLevel)}) 不一致`,
    });
  }
  if (typeof sidecar.layer !== 'string' || sidecar.layer.trim().length === 0) {
    issues.push({ level: 'error', file, path, message: `${prefix} layer 必须为非空字符串` });
  }
  if (typeof sidecar.atlas !== 'string' || sidecar.atlas.trim().length === 0) {
    issues.push({ level: 'error', file, path, message: `${prefix} atlas 必须为非空字符串` });
  }
  if (typeof sidecar.georef !== 'string' || sidecar.georef.trim().length === 0) {
    issues.push({ level: 'error', file, path, message: `${prefix} georef 必须为非空字符串` });
  }
  if (!isInt(sidecar.zoom)) {
    issues.push({ level: 'error', file, path, message: `${prefix} zoom 必须为整数` });
  }
  if (!isInt(sidecar.gcp_count) || sidecar.gcp_count < 1) {
    issues.push({ level: 'error', file, path, message: `${prefix} gcp_count 必须为 >=1 的整数` });
  }
  if (typeof sidecar.rms_m !== 'number' || !Number.isFinite(sidecar.rms_m) || sidecar.rms_m < 0) {
    issues.push({ level: 'error', file, path, message: `${prefix} rms_m 必须为 >=0 的有限数字` });
  }
  if (!Array.isArray(sidecar.residuals) || sidecar.residuals.length === 0) {
    issues.push({ level: 'error', file, path, message: `${prefix} residuals 必须为非空数组` });
    return;
  }
  let snappedCount = 0;
  let snapSumSq = 0;
  for (let i = 0; i < sidecar.residuals.length; i++) {
    const r = sidecar.residuals[i];
    if (!isRecord(r)) {
      issues.push({ level: 'error', file, path, message: `${prefix} residuals[${i}] 必须为对象` });
      continue;
    }
    if (
      !Array.isArray(r.from) ||
      r.from.length !== 2 ||
      typeof r.from[0] !== 'number' ||
      typeof r.from[1] !== 'number' ||
      !Number.isFinite(r.from[0]) ||
      !Number.isFinite(r.from[1])
    ) {
      issues.push({
        level: 'error',
        file,
        path,
        message: `${prefix} residuals[${i}].from 必须为 [有限lng, 有限lat]`,
      });
    }
    if (
      !Array.isArray(r.to) ||
      r.to.length !== 2 ||
      typeof r.to[0] !== 'number' ||
      typeof r.to[1] !== 'number' ||
      !Number.isFinite(r.to[0]) ||
      !Number.isFinite(r.to[1])
    ) {
      issues.push({
        level: 'error',
        file,
        path,
        message: `${prefix} residuals[${i}].to 必须为 [有限lng, 有限lat]`,
      });
    }
    const snapM = r.snap_m;
    const snapMValid = typeof snapM === 'number' && Number.isFinite(snapM) && snapM >= 0;
    if (!snapMValid) {
      issues.push({
        level: 'error',
        file,
        path,
        message: `${prefix} residuals[${i}].snap_m 必须为 >=0 的有限数字`,
      });
    }
    const snapped = r.snapped;
    const snappedValid = typeof snapped === 'boolean';
    if (!snappedValid) {
      issues.push({
        level: 'error',
        file,
        path,
        message: `${prefix} residuals[${i}].snapped 必须为布尔值`,
      });
    }
    if (snappedValid && snapped === true && snapMValid) {
      snappedCount++;
      snapSumSq += (snapM as number) * (snapM as number);
    }
  }
  if (isInt(sidecar.gcp_count) && sidecar.gcp_count !== snappedCount) {
    issues.push({
      level: 'error',
      file,
      path,
      message: `${prefix} gcp_count (${sidecar.gcp_count}) 与 snapped 残差数 (${snappedCount}) 不一致`,
    });
  }
  if (typeof sidecar.rms_m === 'number' && Number.isFinite(sidecar.rms_m) && snappedCount > 0) {
    const calcRms = Math.sqrt(snapSumSq / snappedCount);
    if (Math.abs(calcRms - sidecar.rms_m) > RMS_TOLERANCE_M) {
      issues.push({
        level: 'error',
        file,
        path,
        message: `${prefix} rms_m (${sidecar.rms_m}) 与 snapped 残差 RMS (${calcRms.toFixed(2)}) 相差超过 ${RMS_TOLERANCE_M} m`,
      });
    }
  }
  // locator 与 sidecar 必须逐项一致；locator 缺项或非数字同样是 ERROR（不放过）。
  const locatorInt = (key: string): number | undefined => {
    const raw = locatorValues.get(key);
    return raw !== undefined && /^\d+$/.test(raw) ? Number(raw) : undefined;
  };
  const locatorNumber = (key: string): number | undefined => {
    const raw = locatorValues.get(key);
    return raw !== undefined && /^\d+(?:\.\d+)?$/.test(raw) ? Number(raw) : undefined;
  };
  const mismatch = (message: string) =>
    issues.push({ level: 'error', file, path, message: `${prefix} ${message}` });
  const locatorZ = locatorInt('z');
  if (locatorZ === undefined) mismatch('对应的 locator 缺少整数 z');
  else if (isInt(sidecar.zoom) && locatorZ !== sidecar.zoom)
    mismatch(`zoom (${sidecar.zoom}) 与 locator z (${locatorZ}) 不一致`);
  const locatorGcp = locatorInt('gcp');
  if (locatorGcp === undefined) mismatch('对应的 locator 缺少整数 gcp');
  else if (isInt(sidecar.gcp_count) && locatorGcp !== sidecar.gcp_count)
    mismatch(`locator gcp (${locatorGcp}) 与 gcp_count (${sidecar.gcp_count}) 不一致`);
  const locatorRms = locatorNumber('rms_m');
  if (locatorRms === undefined) mismatch('对应的 locator 缺少数值 rms_m');
  else if (typeof sidecar.rms_m === 'number' && locatorRms !== sidecar.rms_m)
    mismatch(`locator rms_m (${locatorRms}) 与 rms_m (${sidecar.rms_m}) 不一致`);
  if (basemap === 'ikcest-tan-raster') {
    validateIkcestSidecarFields(sidecar, locatorValues.get(IKCEST_LOCATOR_KEY), gcpFile, mismatch);
    return;
  }
  const locatorLayer = locatorValues.get('ccts-wmts');
  if (locatorLayer === undefined || locatorLayer.length === 0)
    mismatch('对应的 locator 缺少 ccts-wmts');
  else if (typeof sidecar.layer === 'string' && locatorLayer !== sidecar.layer)
    mismatch(`locator ccts-wmts (${locatorLayer}) 与 layer (${sidecar.layer}) 不一致`);
}

/** 谭图底图来源：CCTS WMTS（ad1111 等）或 ikcest-drr 配准栅格（TR-31/TR-32）。 */
type TanBasemap = 'ccts-wmts' | 'ikcest-tan-raster';

/** ikcest 谭图栅格 locator 键（值为图号，如 m050a）。 */
export const IKCEST_LOCATOR_KEY = 'ikcest-tan-raster';
/** 谭图 sidecar 目录（locator gcpFile 均指向此处）。 */
export const TAN_SIDECAR_DIR = 'data-src/regimes/territory/upstream/tan-atlas';
/** ikcest 底图约 3 km 绝对偏差，须以 ≥ 4 个已知治所做局部校正（牵头方 2026-10-26）。 */
export const IKCEST_MIN_GCP = 4;
const IKCEST_MAP_ID = /^m[0-9a-z]{4}$/;
const IKCEST_GCP_FILE =
  /^data-src\/regimes\/territory\/upstream\/tan-atlas\/ikcest-(m[0-9a-z]{4})-[a-z0-9-]+-gcp\.json$/;
const IKCEST_CORRECTIONS = ['none', 'translation', 'similarity', 'affine'] as const;

function finiteNonNegative(value: unknown): boolean {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

/**
 * ikcest 谭图栅格 sidecar 的额外字段（TR-32）：basemap / map_id / layer / service /
 * page_url / retrieved / license / offset_km / correction / sheet_year，且 gcp_count ≥ 4、
 * map_id 与 locator 及文件名一致、layer = `mp` + 图号后 4 位。
 */
function validateIkcestSidecarFields(
  sidecar: Record<string, unknown>,
  locatorMapId: string | undefined,
  gcpFile: string,
  mismatch: (message: string) => void,
): void {
  if (sidecar.basemap !== IKCEST_LOCATOR_KEY)
    mismatch(`basemap (${JSON.stringify(sidecar.basemap)}) 须为 ${IKCEST_LOCATOR_KEY}`);
  const mapId = sidecar.map_id;
  if (typeof mapId !== 'string' || !IKCEST_MAP_ID.test(mapId)) {
    mismatch(`map_id (${JSON.stringify(mapId)}) 须为 m + 4 位图号`);
  } else {
    if (locatorMapId !== mapId)
      mismatch(
        `locator ${IKCEST_LOCATOR_KEY} (${String(locatorMapId)}) 与 map_id (${mapId}) 不一致`,
      );
    const fileMapId = IKCEST_GCP_FILE.exec(gcpFile)?.[1];
    if (fileMapId !== mapId)
      mismatch(`文件名图号 (${String(fileMapId)}) 与 map_id (${mapId}) 不一致`);
    if (sidecar.layer !== `mp${mapId.slice(1)}`)
      mismatch(`layer (${JSON.stringify(sidecar.layer)}) 须为 mp${mapId.slice(1)}`);
    if (sidecar.page_url !== `https://ikcest-drr.data.ac.cn/map/${mapId}`)
      mismatch(`page_url 须为 https://ikcest-drr.data.ac.cn/map/${mapId}`);
  }
  if (isInt(sidecar.gcp_count) && sidecar.gcp_count < IKCEST_MIN_GCP)
    mismatch(
      `gcp_count (${sidecar.gcp_count}) 少于 ${IKCEST_MIN_GCP}：ikcest 底图须以 ≥${IKCEST_MIN_GCP} 个已知治所做局部校正`,
    );
  for (const key of ['service', 'license'] as const) {
    if (!nonEmptyString(sidecar[key])) mismatch(`${key} 必须为非空字符串`);
  }
  if (typeof sidecar.retrieved !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(sidecar.retrieved))
    mismatch('retrieved 须为 YYYY-MM-DD');
  const offset = sidecar.offset_km;
  if (
    !isRecord(offset) ||
    !finiteNonNegative(offset.mean) ||
    !finiteNonNegative(offset.rms) ||
    !finiteNonNegative(offset.max)
  )
    mismatch('offset_km 须为对象，含 >=0 的 mean / rms / max（校正前偏差，km）');
  const correction = sidecar.correction;
  if (
    !isRecord(correction) ||
    !(IKCEST_CORRECTIONS as readonly unknown[]).includes(correction.method)
  )
    mismatch(`correction.method 须为 ${IKCEST_CORRECTIONS.join('/')} 之一`);
  const sheetYear = sidecar.sheet_year;
  if (
    !isRecord(sheetYear) ||
    !nonEmptyString(sheetYear.label) ||
    !isInt(sheetYear.year) ||
    typeof sheetYear.verified !== 'boolean'
  )
    mismatch('sheet_year 须为 { label 非空串, year 整数, verified 布尔 }');
  // 图幅附图（如 m0538「兴庆府附近」）：用到须单独配准；未用须写 used:false（TR-35）
  if ('inset' in sidecar) {
    const inset = sidecar.inset;
    if (!isRecord(inset) || !nonEmptyString(inset.name) || typeof inset.used !== 'boolean') {
      mismatch('inset 须为 { name 非空串, used 布尔 }；用到附图时须单独配准，未用则 used:false');
    } else if (inset.used === true) {
      mismatch(
        `inset 「${inset.name}」标记 used:true，但本门禁要求附图单独配准（另开 gcp sidecar）；当前未实现，请先 used:false 或提交附图配准`,
      );
    }
  }
}

/**
 * 凡按 `territory-clip-chgis-by-tan` 规则应被裁的 CHGIS piece，必须带
 * `clippedByTanYear` 且等于裁切所用谭图年（现为 1111）。缺或错 → ERROR。
 * 仅检查 sources[0].tracedFrom === 'chgis'；谭图 / 南唐 / wudai 等不受此字段约束。
 */
export function checkClippedByTanYear(pieces: Located<PieceRecord>[]): Issue[] {
  const issues: Issue[] = [];
  const tanMeta: TanYearMeta[] = [];
  for (const located of pieces) {
    const props = located.value.props;
    const sources = Array.isArray(props.sources) ? props.sources : [];
    const first = isRecord(sources[0]) ? sources[0] : undefined;
    if (first?.tracedFrom !== 'tan-atlas') continue;
    const { regimeId, vf, vt } = props;
    if (typeof regimeId === 'string' && isInt(vf) && isInt(vt)) {
      tanMeta.push({ regimeId, vf, vt });
    }
  }

  for (const located of pieces) {
    const props = located.value.props;
    const sources = Array.isArray(props.sources) ? props.sources : [];
    const first = isRecord(sources[0]) ? sources[0] : undefined;
    if (first?.tracedFrom !== 'chgis') continue;
    const { id, regimeId, vf, vt } = props;
    if (!(typeof id === 'string' && typeof regimeId === 'string' && isInt(vf) && isInt(vt))) {
      continue;
    }
    let expected: number | null;
    try {
      expected = expectedClippedByTanYear(regimeId, vf, vt, tanMeta);
    } catch (error) {
      issues.push({
        level: 'error',
        file: located.file,
        path: located.path,
        message: `CHGIS piece ${id} 无法确定 clippedByTanYear：${
          error instanceof Error ? error.message : String(error)
        }`,
      });
      continue;
    }
    if (expected === null) continue;
    const actual = props.clippedByTanYear;
    if (actual !== expected) {
      issues.push({
        level: 'error',
        file: located.file,
        path: located.path,
        message:
          actual === undefined
            ? `CHGIS piece ${id} 已被谭图年 ${expected} 裁切，须有 clippedByTanYear: ${expected}`
            : `CHGIS piece ${id} 的 clippedByTanYear=${String(actual)} 与裁切所用谭图年 ${expected} 不符`,
      });
    }
  }
  return issues;
}

export function checkTanAtlasPieces(pieces: Located<PieceRecord>[], rootDir: string): Issue[] {
  const issues: Issue[] = [];
  for (const located of pieces) {
    const props = located.value.props;
    const sources = Array.isArray(props.sources) ? props.sources : [];
    const first = isRecord(sources[0]) ? sources[0] : undefined;
    if (first?.tracedFrom !== 'tan-atlas') continue;
    const id = props.id as string;
    const confidence = props.confidence as string;
    const file = located.file;
    const path = located.path;
    if (confidence !== 'low') {
      const confidenceReview = props.confidenceReview;
      if (typeof confidenceReview !== 'string') {
        issues.push({
          level: 'error',
          file,
          path,
          message: `谭图 piece ${id} confidence=${confidence} 须为 low；升级须在 confidenceReview 写明 docs/review/ 下的签核文件`,
        });
      } else {
        validateReviewPath(confidenceReview, rootDir, id, confidence, issues, file, path);
      }
    } else if (typeof props.confidenceReview === 'string') {
      validateReviewPath(props.confidenceReview, rootDir, id, confidence, issues, file, path);
    }
    const locator = first?.locator;
    if (!nonEmptyString(locator)) {
      issues.push({
        level: 'error',
        file,
        path,
        message: `谭图 piece ${id} 缺少 sources[0].locator，无法定位 gcp sidecar`,
      });
      continue;
    }
    const locatorValues = parseLocatorKeyValues(locator);
    const gcpFile = locatorValues.get('gcpFile');
    if (!gcpFile) {
      issues.push({
        level: 'error',
        file,
        path,
        message: `谭图 piece ${id} 的 locator 缺少 gcpFile`,
      });
      continue;
    }
    if (isAbsolute(gcpFile)) {
      issues.push({
        level: 'error',
        file,
        path,
        message: `谭图 piece ${id} 的 gcpFile 须为相对路径`,
      });
      continue;
    }
    if (gcpFile.split(/[\\/]/).includes('..')) {
      issues.push({
        level: 'error',
        file,
        path,
        message: `谭图 piece ${id} 的 gcpFile 不得包含 .. 段`,
      });
      continue;
    }
    const hasIkcest = locatorValues.has(IKCEST_LOCATOR_KEY);
    if (hasIkcest && locatorValues.has('ccts-wmts')) {
      issues.push({
        level: 'error',
        file,
        path,
        message: `谭图 piece ${id} 的 locator 不得同时含 ccts-wmts 与 ${IKCEST_LOCATOR_KEY}`,
      });
      continue;
    }
    const expectedPattern = hasIkcest
      ? IKCEST_GCP_FILE
      : /^data-src\/regimes\/territory\/upstream\/tan-atlas\/ad\d+-[a-z0-9-]+-gcp\.json$/;
    if (!expectedPattern.test(gcpFile)) {
      issues.push({
        level: 'error',
        file,
        path,
        message: `谭图 piece ${id} 的 gcpFile 路径不符合预期格式：${gcpFile}`,
      });
      continue;
    }
    validateGcpSidecar(
      gcpFile,
      locatorValues,
      rootDir,
      id,
      props.adminLevel,
      issues,
      file,
      path,
      hasIkcest ? 'ikcest-tan-raster' : 'ccts-wmts',
    );
  }
  return issues;
}

/** ADR 0007 第 7 条（TR-40）：谭图底图层级。数值越小越优先：CCTS（ccts-wmts）高于 ikcest 配准栅格；同类按 zoom 高者优先。 */
export function tanSourceTier(
  locator: string,
): { kind: 'ccts' | 'ikcest'; zoom: number; rank: number } | undefined {
  const kv = parseLocatorKeyValues(locator);
  const kind = kv.has('ccts-wmts') ? 'ccts' : kv.has(IKCEST_LOCATOR_KEY) ? 'ikcest' : undefined;
  if (!kind) return undefined;
  const raw = kv.get('z');
  const zoom = raw === undefined || raw === '' ? NaN : Number(raw);
  if (!Number.isInteger(zoom)) return undefined;
  return { kind, zoom, rank: (kind === 'ccts' ? 0 : 100) + (30 - zoom) };
}

/**
 * TR-38 / TR-40 门禁：谭图组装优先级必须服从 ADR 0007 第 7 条「先比底图层级、同层级才比 RMS」。
 *
 * 层级（{@link tanSourceTier}）：CCTS ad1111 z12 州界 > CCTS z11 > ikcest z9 > ikcest z7。CCTS
 * `rms_m` 是顶点→墨线贴合残差，ikcest `rms_m` 是治所 LOO 配准误差，量纲不同，只能在同层级内比较
 * （TR-40）。背景：#58 组装北宋 1111 第一批时「既有面优先」，入库几何两两不重叠，几何门禁看不到
 * 「谁让给谁」，故在 sidecar 的组装记录上补一道门：
 *
 * - 带 `trace.per_piece_km2` 的 ikcest sidecar：每块引用该 sidecar 的 piece（按 locator
 *   `region=`）都须有一条记录，记录不得指向不存在的 piece；
 * - `subtracted_km2`（本面让出）的每个键（`fidN` 或 `mXXXX:名`）须解析到现存谭图 piece，
 *   且对方层级更高，或同层级且 RMS ≤ 本面 RMS；
 * - `clips_km2`（本面在库里裁对方）的每个键须解析到现存谭图 piece，且本面层级更高，或同层级且
 *   RMS 更低；
 * - `boundary_ruled_km2`（本面按同幅 CCTS 明确州界让出，不受 RMS 约束，ADR 0007 第 7 条）的每个键
 *   须解析到现存谭图 piece，且记录须带指向 CCTS 州界（含 `ccts-wmts=`）的 `boundary_ruled_by`；
 * - `supersedes_retired_km2` 的 `fidN` 须已退役（库里不得再有该 fid）；取代者升底图后原 sidecar 不再被主
 *   locator 引用时，按其 school:source 几何 claim 的旧 locator（gcpFile + region）继续核（TR-49）；
 * - 带 `trace.assembly` 却没有 `per_piece_km2` 的 sidecar，`subtracted_*_km2` 只能全为 0
 *   （有减却不记让给谁，无法核对优先级）。
 */
export function checkTanAssemblyPriority(pieces: Located<PieceRecord>[], rootDir: string): Issue[] {
  const issues: Issue[] = [];
  interface TanPiece {
    id: string;
    rms: number;
    tier: number;
    tierLabel: string;
    located: Located<PieceRecord>;
  }
  const byFid = new Map<number, TanPiece>();
  const byRegion = new Map<string, TanPiece>();
  const bySidecar = new Map<string, TanPiece[]>();
  for (const located of pieces) {
    const props = located.value.props;
    const sources = Array.isArray(props.sources) ? props.sources : [];
    const first = isRecord(sources[0]) ? sources[0] : undefined;
    if (first?.tracedFrom !== 'tan-atlas' || !nonEmptyString(first.locator)) continue;
    const kv = parseLocatorKeyValues(first.locator);
    const rms = Number(kv.get('rms_m'));
    const tier = tanSourceTier(first.locator);
    if (typeof props.id !== 'string' || !Number.isFinite(rms) || !tier) continue;
    const entry: TanPiece = {
      id: props.id,
      rms,
      tier: tier.rank,
      tierLabel: `${tier.kind === 'ccts' ? 'CCTS' : 'ikcest'} z${tier.zoom}`,
      located,
    };
    const geomRef = props.geomRef;
    if (isRecord(geomRef) && isInt(geomRef.fid)) byFid.set(geomRef.fid, entry);
    const mapId = kv.get(IKCEST_LOCATOR_KEY);
    const region = kv.get('region');
    const gcpFile = kv.get('gcpFile');
    if (mapId && region) byRegion.set(`${mapId}:${region}`, entry);
    if (mapId && region && gcpFile) {
      const list = bySidecar.get(gcpFile) ?? [];
      list.push(entry);
      bySidecar.set(gcpFile, list);
    }
  }
  const resolve = (key: string): TanPiece | undefined => {
    const fid = /^fid(\d+)$/.exec(key);
    return fid ? byFid.get(Number(fid[1])) : byRegion.get(key);
  };
  const fmt = (p: TanPiece) => `${p.id}（${p.tierLabel}，RMS ${p.rms} m）`;
  /** a 严格优先于 b：层级更高，或同层级 RMS 更低。 */
  const outranks = (a: TanPiece, b: TanPiece) =>
    a.tier < b.tier || (a.tier === b.tier && a.rms < b.rms);
  /** a 不低于 b：层级更高，或同层级 RMS 不高于 b。 */
  const sameOrHigher = (a: TanPiece, b: TanPiece) =>
    a.tier < b.tier || (a.tier === b.tier && a.rms <= b.rms);
  for (const [gcpFile, members] of bySidecar) {
    const path = join(rootDir, gcpFile);
    if (!existsSync(path)) continue; // 缺 sidecar 由 checkTanAtlasPieces 报
    let sidecar: unknown;
    try {
      sidecar = JSON.parse(readFileSync(path, 'utf8'));
    } catch {
      continue;
    }
    const trace = isRecord(sidecar) && isRecord(sidecar.trace) ? sidecar.trace : undefined;
    if (!trace || trace.assembly === undefined) continue;
    const at = members[0]!.located;
    const err = (message: string, located: Located<PieceRecord> = at) =>
      issues.push({ level: 'error', file: located.file, path: located.path, message });
    const perPiece = trace.per_piece_km2;
    if (!isRecord(perPiece)) {
      for (const [key, value] of Object.entries(trace)) {
        if (!/^subtracted_.*km2$/.test(key) || !isRecord(value)) continue;
        for (const [name, km2] of Object.entries(value))
          if (typeof km2 !== 'number' || km2 > 0)
            err(
              `${gcpFile} trace.${key}.${name} = ${JSON.stringify(km2)}：组装时减去了别的面却没有 per_piece_km2 记录让给谁，无法按 ADR 0007 核对 RMS 优先级（TR-38）`,
            );
      }
      continue;
    }
    const mapId = isRecord(sidecar) && typeof sidecar.map_id === 'string' ? sidecar.map_id : '';
    const memberIds = new Set<string>();
    for (const m of members) {
      const region = parseLocatorKeyValues(
        String((m.located.value.props.sources as Record<string, unknown>[])[0]!.locator),
      ).get('region')!;
      memberIds.add(region);
      if (!isRecord(perPiece[region]))
        err(
          `${gcpFile} trace.per_piece_km2 缺 ${region}（${m.id}）的组装记录：组装 sidecar 须逐块记下让出 / 裁去的面积（TR-38）`,
          m.located,
        );
    }
    for (const [name, record] of Object.entries(perPiece)) {
      const self = byRegion.get(`${mapId}:${name}`);
      if (!self || !memberIds.has(name)) {
        err(`${gcpFile} trace.per_piece_km2.${name} 找不到对应的谭图 piece（region=${name}）`);
        continue;
      }
      if (!isRecord(record)) continue;
      const subtracted = record.subtracted_km2;
      if (!isRecord(subtracted)) {
        err(
          `${gcpFile} trace.per_piece_km2.${name} 缺 subtracted_km2（无让出时写 {}）`,
          self.located,
        );
        continue;
      }
      for (const [key, km2] of Object.entries(subtracted)) {
        if (typeof km2 !== 'number' || km2 <= 0) continue;
        const winner = resolve(key);
        if (!winner)
          err(
            `${fmt(self)} 记录让给 ${key} ${km2} km²，但库里没有该谭图 piece（TR-38）`,
            self.located,
          );
        else if (!sameOrHigher(winner, self))
          err(
            `${fmt(self)} 让给 ${fmt(winner)} ${km2} km²：违反 ADR 0007 组装优先级（先比底图层级 CCTS z12 > ikcest z9 > z7，同层级才比 RMS；TR-40）`,
            self.located,
          );
      }
      const clips = record.clips_km2;
      if (isRecord(clips)) {
        for (const [key, km2] of Object.entries(clips)) {
          if (typeof km2 !== 'number' || km2 <= 0) continue;
          const loser = resolve(key);
          if (!loser)
            err(
              `${fmt(self)} 记录裁去 ${key} ${km2} km²，但库里没有该谭图 piece（TR-38）`,
              self.located,
            );
          else if (!outranks(self, loser))
            err(
              `${fmt(self)} 记录裁去 ${fmt(loser)} ${km2} km²：对方层级 / RMS 不低于本面，按 ADR 0007 不应由本面优先（TR-40）`,
              self.located,
            );
        }
      }
      const ruled = record.boundary_ruled_km2;
      if (ruled !== undefined) {
        const by = record.boundary_ruled_by;
        const entries = isRecord(ruled) ? Object.entries(ruled) : [];
        if (!isRecord(ruled))
          err(`${gcpFile} trace.per_piece_km2.${name}.boundary_ruled_km2 须为对象`, self.located);
        else if (
          entries.some(([, v]) => typeof v === 'number' && v > 0) &&
          !(nonEmptyString(by) && by.includes('ccts-wmts='))
        )
          err(
            `${fmt(self)} 记有 boundary_ruled_km2 却缺指向 CCTS 州界（ccts-wmts=）的 boundary_ruled_by：同幅州界优先于 RMS 须写明依据（ADR 0007 第 7 条，TR-40）`,
            self.located,
          );
        for (const [key, km2] of entries) {
          if (typeof km2 !== 'number' || km2 <= 0) continue;
          if (!resolve(key))
            err(
              `${fmt(self)} 记录按州界让给 ${key} ${km2} km²，但库里没有该谭图 piece（TR-40）`,
              self.located,
            );
        }
      }
      const retired = record.supersedes_retired_km2;
      if (isRecord(retired)) {
        for (const key of Object.keys(retired)) {
          const back = resolve(key);
          if (back)
            err(
              `${back.id}（${key}）已由 ${self.id} 取代退役（TR-38），不得恢复：裁前几何只能留作 school:source claim`,
              back.located,
            );
        }
      }
    }
  }
  // TR-49：取代者升底图（如 ikcest z9 → CCTS z12）后，原组装 sidecar 不再被任何 piece 的主 locator 引用，
  // 但退役记录仍有效。证据链：扫 TAN_SIDECAR_DIR 下全部 ikcest-*-gcp.json 的 supersedes_retired_km2；
  // 无主 locator 成员时，取代者须是**恰好一块** piece，其 school:source 几何 claim 的旧 locator 同时吻合
  // 该 sidecar 的 gcpFile、map_id（ikcest-tan-raster=）与 region。追溯不到 / 多块冒认 / map_id 不符均 ERROR；
  // 被退役的 fid 回库无论能否追溯都 ERROR。
  const claimed = new Map<string, Set<string>>();
  for (const located of pieces) {
    const props = located.value.props;
    if (typeof props.id !== 'string' || !Array.isArray(props.claims)) continue;
    for (const claim of props.claims) {
      if (!isRecord(claim) || claim.field !== 'geometry' || claim.school !== 'source') continue;
      const src =
        Array.isArray(claim.sources) && isRecord(claim.sources[0]) ? claim.sources[0] : undefined;
      if (!src || !nonEmptyString(src.locator)) continue;
      const kv = parseLocatorKeyValues(src.locator);
      const gcpFile = kv.get('gcpFile');
      const region = kv.get('region');
      const mapId = kv.get(IKCEST_LOCATOR_KEY);
      if (!mapId || !gcpFile || !region) continue;
      const k = `${gcpFile}|${mapId}|${region}`;
      const set = claimed.get(k) ?? new Set<string>();
      set.add(props.id);
      claimed.set(k, set);
    }
  }
  const dir = join(rootDir, TAN_SIDECAR_DIR);
  const files = existsSync(dir)
    ? readdirSync(dir).filter((f) => /^ikcest-.+-gcp\.json$/.test(f))
    : [];
  for (const file of files.sort()) {
    const gcpFile = `${TAN_SIDECAR_DIR}/${file}`;
    let sidecar: unknown;
    try {
      sidecar = JSON.parse(readFileSync(join(dir, file), 'utf8'));
    } catch {
      continue;
    }
    const perPiece =
      isRecord(sidecar) && isRecord(sidecar.trace) ? sidecar.trace.per_piece_km2 : undefined;
    if (!isRecord(perPiece)) continue;
    const mapId = isRecord(sidecar) && typeof sidecar.map_id === 'string' ? sidecar.map_id : '';
    const members = bySidecar.get(gcpFile);
    for (const [name, record] of Object.entries(perPiece)) {
      if (!isRecord(record) || !isRecord(record.supersedes_retired_km2)) continue;
      const keys = Object.keys(record.supersedes_retired_km2);
      if (keys.length === 0) continue;
      if (members) continue; // 有主 locator 成员：上面的逐 sidecar 循环已核
      const at: Issue = {
        level: 'error',
        file: gcpFile,
        path: `$.trace.per_piece_km2.${name}`,
        message: '',
      };
      const owners = [...(claimed.get(`${gcpFile}|${mapId}|${name}`) ?? [])];
      let selfId: string | undefined;
      if (owners.length === 1) selfId = owners[0];
      else
        issues.push({
          ...at,
          message:
            owners.length === 0
              ? `${gcpFile} trace.per_piece_km2.${name} 记有退役 ${keys.join(' / ')}，但没有 piece 的 school:source 几何 claim 以吻合的旧 locator（${IKCEST_LOCATOR_KEY}=${mapId};gcpFile;region=${name}）指回它：取代者无法追溯（TR-38 / TR-49）`
              : `${gcpFile} trace.per_piece_km2.${name} 的取代者不唯一：${owners.join('、')} 都以旧 locator 指回 region=${name}（TR-38 / TR-49）`,
        });
      for (const key of keys) {
        const back = resolve(key);
        if (back)
          issues.push({
            level: 'error',
            file: back.located.file,
            path: back.located.path,
            message: `${back.id}（${key}）已由 ${selfId ?? `${gcpFile} 的 ${name}`} 取代退役（TR-38），不得恢复：裁前几何只能留作 school:source claim`,
          });
      }
    }
  }
  return issues;
}

export const CCTS_VERTEX_METHODS = ['hand-placed', 'program-generated'] as const;

/** ADR 0007 第 7 条（TR-40）：CCTS sidecar 须记顶点生成方法；程序生成后贴墨的须记抽查结果。 */
export function checkCctsVertexProvenance(
  pieces: Located<PieceRecord>[],
  rootDir: string,
): Issue[] {
  const issues: Issue[] = [];
  const seen = new Set<string>();
  for (const located of pieces) {
    const sources = Array.isArray(located.value.props.sources) ? located.value.props.sources : [];
    const first = isRecord(sources[0]) ? sources[0] : undefined;
    if (first?.tracedFrom !== 'tan-atlas' || !nonEmptyString(first.locator)) continue;
    const kv = parseLocatorKeyValues(first.locator);
    const gcpFile = kv.get('gcpFile');
    if (!kv.has('ccts-wmts') || !gcpFile || seen.has(gcpFile)) continue;
    seen.add(gcpFile);
    const path = join(rootDir, gcpFile);
    if (!existsSync(path)) continue; // 缺 sidecar 由 checkTanAtlasPieces 报
    let sidecar: unknown;
    try {
      sidecar = JSON.parse(readFileSync(path, 'utf8'));
    } catch {
      continue;
    }
    if (!isRecord(sidecar)) continue;
    const err = (message: string) =>
      issues.push({ level: 'error', file: located.file, path: located.path, message });
    const method = sidecar.vertex_method;
    if (!(CCTS_VERTEX_METHODS as readonly unknown[]).includes(method)) {
      err(
        `${gcpFile} 缺 vertex_method（hand-placed | program-generated）：ADR 0007 第 7 条要求 CCTS sidecar 记录顶点生成方法（TR-40）`,
      );
      continue;
    }
    if (method !== 'program-generated') continue;
    const s = sidecar.spot_check;
    const valid =
      isRecord(s) &&
      nonEmptyString(s.method) &&
      typeof s.date === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(s.date) &&
      isInt(s.sampled) &&
      s.sampled >= 1 &&
      isInt(s.passed) &&
      s.passed >= 0 &&
      s.passed <= s.sampled &&
      typeof s.max_px === 'number' &&
      s.max_px >= 0 &&
      (s.result === 'pass' || s.result === 'fail');
    if (!valid) {
      err(
        `${gcpFile} vertex_method=program-generated 但缺合法 spot_check（method/date/sampled/passed/max_px/result）：程序生成后贴墨的顶点须记录抽查结果（ADR 0007 第 7 条，TR-40）`,
      );
      continue;
    }
    const passed = s.passed as number;
    const sampled = s.sampled as number;
    if (s.result === 'fail' || passed < sampled)
      err(
        `${gcpFile} spot_check 未通过（${passed}/${sampled}）：程序生成顶点抽查不合格不得入库（TR-40）`,
      );
  }
  return issues;
}

/** 疆域 piece 几何 claim 文件须位于加载器跳过的 upstream/ 下（否则会被当作 piece 重复加载）。 */
export const PIECE_CLAIM_DIR = 'data-src/regimes/territory/upstream/';

/**
 * 疆域 piece 的 `claims[]`（TR-32）：`field` 目前只允许 `geometry`；`value` 为
 * `{ file, pieceId }`，file 为 upstream/ 下的相对路径、存在且是 FeatureCollection，
 * 其中 `properties.id === pieceId` 的面存在、为 Polygon/MultiPolygon、`claimOf`
 * 回指本 piece，且不带 geomRef；claim `id` 在本 piece 内唯一、`sources` 非空；`school` 须为
 * SCHOOL 之一，`school: 'source'`（谭图优先裁切/降级前的原始来源值，TR-34）须带非空 `note`。
 * 反向：同一 claim 文件里每个带 `claimOf` 的面都必须被所指 piece 引用。
 */
export function checkPieceClaims(pieces: Located<PieceRecord>[], rootDir: string): Issue[] {
  const issues: Issue[] = [];
  const files = new Map<string, Map<string, Record<string, unknown>> | null>();
  const referenced = new Map<string, Set<string>>();
  const pieceIds = new Set(
    pieces.map((p) => p.value.props.id).filter((id): id is string => typeof id === 'string'),
  );
  const loadClaimFile = (rel: string): Map<string, Record<string, unknown>> | null => {
    if (files.has(rel)) return files.get(rel) ?? null;
    let byId: Map<string, Record<string, unknown>> | null = null;
    try {
      const data: unknown = JSON.parse(readFileSync(join(rootDir, rel), 'utf8'));
      if (isRecord(data) && data.type === 'FeatureCollection' && Array.isArray(data.features)) {
        byId = new Map();
        for (const feature of data.features) {
          if (isRecord(feature) && isRecord(feature.properties)) {
            const fid = feature.properties.id;
            if (typeof fid === 'string') byId.set(fid, feature);
          }
        }
      }
    } catch {
      byId = null;
    }
    files.set(rel, byId);
    return byId;
  };
  for (const located of pieces) {
    const props = located.value.props;
    if (props.claims === undefined) continue;
    const id = String(props.id);
    const err = (message: string) =>
      issues.push({
        level: 'error',
        file: located.file,
        path: located.path,
        message: `piece ${id} ${message}`,
      });
    if (!Array.isArray(props.claims)) {
      err('claims 必须为数组');
      continue;
    }
    const seen = new Set<string>();
    props.claims.forEach((claim, index) => {
      const at = `claims[${index}]`;
      if (!isRecord(claim)) return err(`${at} 必须为对象`);
      if (!nonEmptyString(claim.id)) err(`${at}.id 必须为非空字符串`);
      else if (seen.has(claim.id)) err(`${at}.id 重复：${claim.id}`);
      else seen.add(claim.id);
      if (!Array.isArray(claim.sources) || claim.sources.length === 0)
        err(`${at}.sources 必须为非空数组`);
      if (!SCHOOL.includes(claim.school as School))
        err(`${at}.school 非法：${JSON.stringify(claim.school)}（取值 ${SCHOOL.join(' | ')}）`);
      else if (claim.school === 'source' && !nonEmptyString(claim.note))
        err(`${at}.school=source（原始来源值）须写 note 说明被哪一来源替换/裁切`);
      if (claim.field !== 'geometry') return err(`${at}.field 只允许 geometry`);
      const value = claim.value;
      if (!isRecord(value) || !nonEmptyString(value.file) || !nonEmptyString(value.pieceId))
        return err(`${at}.value 须为 { file, pieceId }`);
      const rel = value.file;
      if (isAbsolute(rel) || rel.split(/[\\/]/).includes('..'))
        return err(`${at}.value.file 须为不含 .. 的相对路径：${rel}`);
      if (!rel.startsWith(PIECE_CLAIM_DIR) || !rel.endsWith('.geojson'))
        return err(`${at}.value.file 须为 ${PIECE_CLAIM_DIR} 下的 .geojson：${rel}`);
      if (!existsSync(join(rootDir, rel))) return err(`${at}.value.file 不存在：${rel}`);
      const byId = loadClaimFile(rel);
      if (!byId) return err(`${at}.value.file 不是可解析的 FeatureCollection：${rel}`);
      const feature = byId.get(value.pieceId);
      if (!feature) return err(`${at} 指向的 claim 面 ${value.pieceId} 不在 ${rel}`);
      const fprops = feature.properties as Record<string, unknown>;
      const geometry = feature.geometry;
      if (!isRecord(geometry) || (geometry.type !== 'Polygon' && geometry.type !== 'MultiPolygon'))
        err(`${at} 指向的 claim 面 ${value.pieceId} 缺少 Polygon/MultiPolygon 几何`);
      if (fprops.claimOf !== id)
        err(
          `${at} 指向的 claim 面 ${value.pieceId} 的 claimOf (${JSON.stringify(fprops.claimOf)}) 未回指本 piece`,
        );
      if (fprops.geomRef !== undefined)
        err(`${at} 指向的 claim 面 ${value.pieceId} 不得带 geomRef（claim 不占 fid）`);
      if (pieceIds.has(value.pieceId)) err(`${at} 指向的 ${value.pieceId} 仍是加载中的主值 piece`);
      const set = referenced.get(rel) ?? new Set<string>();
      set.add(value.pieceId);
      referenced.set(rel, set);
    });
  }
  for (const [rel, byId] of files) {
    if (!byId) continue;
    for (const [fid, feature] of byId) {
      const fprops = feature.properties as Record<string, unknown>;
      if (typeof fprops.claimOf !== 'string') continue;
      if (!referenced.get(rel)?.has(fid))
        issues.push({
          level: 'error',
          file: rel,
          path: '$',
          message: `claim 面 ${fid} 的 claimOf=${fprops.claimOf}，但该 piece 的 claims[] 未引用它`,
        });
    }
  }
  return issues;
}

/**
 * 同政权、[vf,vt] 相交的两块 piece 允许的最大相交面积。
 * 单位：平方度（经纬度坐标 EPSG:4326 下的平面面积，deg²），不是 km²。
 * 1e-9 deg² 在 30°N 约合 1e-5 km²（约 10 m²），与描图时 1e-6° 的裁切 eps、
 * 7 位小数坐标舍入同一量级；超过即视为真实重叠。
 */
export const PIECE_OVERLAP_TOLERANCE_DEG2 = 1e-9;

/**
 * 川峡 1111 框内、同政权同年谭图 piece 并集（外扩 PIECE_GAP_BUFFER_DEG）后的
 * 单块缝隙面积上限（km²）。超过即 ERROR。仅覆盖框内；不扩全国。
 * 0.05 km² ≈ 边长约 220 m 的方缝，高于描图 1e-6° 裁切噪声、低于 TR 所记可见细缝。
 */
export const PIECE_GAP_TOLERANCE_KM2 = 0.05;

/** 求缝时对每块 piece 外扩的度数（与既有 TR 细缝统计 1e-5° 一致）。 */
export const PIECE_GAP_BUFFER_DEG = 1e-5;

/**
 * 川峡 1111 拓扑清理范围（TR-25）：[minLon, minLat, maxLon, maxLat]。
 * 仅对此框内的缝隙做门禁；框外不查。
 */
export const CHUANXIA_1111_BBOX = [101.5, 26.5, 111.0, 34.5] as const;

type Bbox = [number, number, number, number];

function polygonalBbox(geometry: unknown): Bbox | undefined {
  if (!isRecord(geometry)) return undefined;
  if (geometry.type !== 'Polygon' && geometry.type !== 'MultiPolygon') return undefined;
  const bbox: Bbox = [Infinity, Infinity, -Infinity, -Infinity];
  const visit = (value: unknown): void => {
    if (!Array.isArray(value)) return;
    if (value.length >= 2 && typeof value[0] === 'number' && typeof value[1] === 'number') {
      bbox[0] = Math.min(bbox[0], value[0]);
      bbox[1] = Math.min(bbox[1], value[1]);
      bbox[2] = Math.max(bbox[2], value[0]);
      bbox[3] = Math.max(bbox[3], value[1]);
      return;
    }
    for (const item of value) visit(item);
  };
  visit(geometry.coordinates);
  return Number.isFinite(bbox[0]) ? bbox : undefined;
}

function fidLabel(piece: ValidPiece): string {
  const geomRef = piece.located.value.props.geomRef;
  return isRecord(geomRef) && isInt(geomRef.fid) ? `fid ${geomRef.fid}` : 'fid 无';
}

/** 同政权同年 piece 两两不重叠（相交面积 > PIECE_OVERLAP_TOLERANCE_DEG2 即报错）。 */
export function checkPieceOverlaps(pieces: ValidPiece[]): Issue[] {
  const issues: Issue[] = [];
  const reader = new jsts.io.GeoJSONReader();
  const candidates: { piece: ValidPiece; bbox: Bbox; geometry: unknown; jsts?: JstsGeometry }[] =
    [];
  for (const piece of pieces) {
    if (piece.vf > piece.vt) continue;
    const geometry = piece.located.value.geometry;
    const bbox = polygonalBbox(geometry);
    if (bbox) candidates.push({ piece, bbox, geometry });
  }
  const read = (entry: (typeof candidates)[number]): JstsGeometry => {
    entry.jsts ??= reader.read(entry.geometry);
    return entry.jsts;
  };
  for (let i = 0; i < candidates.length; i++) {
    const a = candidates[i]!;
    for (let j = i + 1; j < candidates.length; j++) {
      const b = candidates[j]!;
      if (a.piece.regimeId !== b.piece.regimeId) continue;
      const from = Math.max(a.piece.vf, b.piece.vf);
      const to = Math.min(a.piece.vt, b.piece.vt);
      if (from > to) continue;
      if (
        a.bbox[0] > b.bbox[2] ||
        b.bbox[0] > a.bbox[2] ||
        a.bbox[1] > b.bbox[3] ||
        b.bbox[1] > a.bbox[3]
      ) {
        continue;
      }
      let area: number;
      try {
        area = read(a).intersection(read(b)).getArea();
      } catch (error) {
        issues.push({
          level: 'error',
          file: b.piece.located.file,
          path: b.piece.located.path,
          message: `piece ${a.piece.id} 与 ${b.piece.id} 无法求交（几何无效？）：${error instanceof Error ? error.message : String(error)}`,
        });
        continue;
      }
      if (area <= PIECE_OVERLAP_TOLERANCE_DEG2) continue;
      const lat =
        ((Math.max(a.bbox[1], b.bbox[1]) + Math.min(a.bbox[3], b.bbox[3])) / 2) * (Math.PI / 180);
      const km2 = area * 111.32 * 111.32 * Math.cos(lat);
      const years = from === to ? `${from}` : `${from}–${to}`;
      issues.push({
        level: 'error',
        file: b.piece.located.file,
        path: b.piece.located.path,
        message: `同政权同年 piece 重叠：${a.piece.id}（${fidLabel(a.piece)}）与 ${b.piece.id}（${fidLabel(b.piece)}）在 ${years} 年相交 ${area.toExponential(3)} deg²（约 ${km2.toFixed(3)} km²），容差 ${PIECE_OVERLAP_TOLERANCE_DEG2} deg²`,
      });
    }
  }
  return issues;
}

/**
 * 跨政权重叠门禁（TR-33，牵头方 2026-10-26 ④）：不同政权、年段相交的两块 piece
 * 相交面积（turf 球面面积）> 此值即 ERROR。单位 km²。
 */
export const CROSS_REGIME_OVERLAP_TOLERANCE_KM2 = 1;

/** 「五代南方」范围：至少一块 piece 属于这些政权、且两块年段相交于 907–979。 */
export const WUDAI_SOUTH_REGIMES: readonly string[] = [
  'regime:wu-yang',
  'regime:southern-tang',
  'regime:wuyue',
  'regime:min',
  'regime:yin-min',
  'regime:qingyuan',
  'regime:chu-ma',
  'regime:southern-han',
  'regime:former-shu',
  'regime:later-shu',
  'regime:jingnan',
];
export const WUDAI_SOUTH_YEARS = [907, 979] as const;

/**
 * 「五代北方」（TR-36）：共同年份落在 907–979、且不属「五代南方」的其余任意两政权
 * （成德 / 义武 / 北汉 / 中原五代 / 契丹等），不限地域。
 */
export const WUDAI_NORTH_YEARS = WUDAI_SOUTH_YEARS;

/**
 * 「辽宋夏金」（TR-36）：至少一块 piece 属辽 / 西夏 / 北宋 / 金，且年段相交即查，不限年份与地域
 * （现有数据：北宋 CHGIS 1000/1040/1080/1100/1111/1126、北宋谭图 1111、辽五道 1111、西夏 1111）。
 */
export const LIAO_SONG_XIA_JIN_REGIMES: readonly string[] = [
  'regime:khitan-liao',
  'regime:western-xia',
  'regime:northern-song',
  'regime:jin',
];

export interface KnownCrossRegimeOverlap {
  a: string;
  b: string;
  /** 允许的上限（km²）；超过仍 ERROR（棘轮，只许变小）。 */
  maxKm2: number;
  note: string;
}

/**
 * 门禁上线时已存在、本 PR 不处理的跨政权重叠（棘轮清单）。只能删或调小，不得新增放宽。
 * TR-36 裁定：> 10 km² 的逐个裁掉；1–10 km² 的才可进本表，maxKm2 取当时实测值向上取整。
 * 北方扩范围时实测：成德/义武 920 85.2 km²、北宋 CHGIS 1111 × 辽 9019 km²（谭图辽面恢复后）
 * 均已裁掉，北方无 1–10 km² 的对，故本表仍只有 907 吴/吴越 一条。
 */
export const KNOWN_CROSS_REGIME_OVERLAPS: readonly KnownCrossRegimeOverlap[] = [
  {
    a: 'piece:chgis-wu-yang-907',
    b: 'piece:chgis-wuyue-907',
    maxKm2: 34,
    note: 'TR-33 遗留：CHGIS 907 吴（杨）与吴越互叠约 33.8 km²，待第五册谭图重描 907 时消解',
  },
];

function inCrossRegimeScope(a: ValidPiece, b: ValidPiece, aBbox: Bbox, bBbox: Bbox): string | null {
  const from = Math.max(a.vf, b.vf);
  const to = Math.min(a.vt, b.vt);
  if (from > to) return null;
  if (
    (WUDAI_SOUTH_REGIMES.includes(a.regimeId) || WUDAI_SOUTH_REGIMES.includes(b.regimeId)) &&
    from <= WUDAI_SOUTH_YEARS[1] &&
    to >= WUDAI_SOUTH_YEARS[0]
  ) {
    return '五代南方';
  }
  const [minLon, minLat, maxLon, maxLat] = CHUANXIA_1111_BBOX;
  const inBox = (bbox: Bbox) =>
    !(bbox[0] > maxLon || bbox[2] < minLon || bbox[1] > maxLat || bbox[3] < minLat);
  if (from <= 1111 && to >= 1111 && inBox(aBbox) && inBox(bBbox)) return '川峡 1111';
  if (from <= WUDAI_NORTH_YEARS[1] && to >= WUDAI_NORTH_YEARS[0]) return '五代北方';
  if (
    LIAO_SONG_XIA_JIN_REGIMES.includes(a.regimeId) ||
    LIAO_SONG_XIA_JIN_REGIMES.includes(b.regimeId)
  ) {
    return '辽宋夏金';
  }
  return null;
}

/**
 * 跨政权重叠（TR-33；TR-36 扩到「五代北方」「辽宋夏金」）：只查这四个范围；相交面积 >
 * CROSS_REGIME_OVERLAP_TOLERANCE_KM2 即 ERROR，{@link KNOWN_CROSS_REGIME_OVERLAPS}
 * 内的对按其 maxKm2 放行。
 */
export function checkCrossRegimeOverlaps(
  pieces: ValidPiece[],
  known: readonly KnownCrossRegimeOverlap[] = KNOWN_CROSS_REGIME_OVERLAPS,
): Issue[] {
  const issues: Issue[] = [];
  const reader = new jsts.io.GeoJSONReader();
  const writer = new jsts.io.GeoJSONWriter();
  const candidates: { piece: ValidPiece; bbox: Bbox; geometry: unknown; jsts?: JstsGeometry }[] =
    [];
  for (const piece of pieces) {
    if (piece.vf > piece.vt) continue;
    const bbox = polygonalBbox(piece.located.value.geometry);
    if (bbox) candidates.push({ piece, bbox, geometry: piece.located.value.geometry });
  }
  const read = (entry: (typeof candidates)[number]): JstsGeometry => {
    entry.jsts ??= reader.read(entry.geometry);
    return entry.jsts;
  };
  const knownLimit = (x: string, y: string): number | undefined =>
    known.find((k) => (k.a === x && k.b === y) || (k.a === y && k.b === x))?.maxKm2;
  for (let i = 0; i < candidates.length; i++) {
    const a = candidates[i]!;
    for (let j = i + 1; j < candidates.length; j++) {
      const b = candidates[j]!;
      if (a.piece.regimeId === b.piece.regimeId) continue;
      if (
        a.bbox[0] > b.bbox[2] ||
        b.bbox[0] > a.bbox[2] ||
        a.bbox[1] > b.bbox[3] ||
        b.bbox[1] > a.bbox[3]
      ) {
        continue;
      }
      const scope = inCrossRegimeScope(a.piece, b.piece, a.bbox, b.bbox);
      if (!scope) continue;
      let km2: number;
      try {
        const inter = read(a).intersection(read(b));
        if (inter.isEmpty()) continue;
        km2 =
          turfArea({
            type: 'Feature',
            properties: null,
            geometry: writer.write(inter) as Polygon | MultiPolygon,
          }) / 1e6;
      } catch (error) {
        issues.push({
          level: 'error',
          file: b.piece.located.file,
          path: b.piece.located.path,
          message: `piece ${a.piece.id} 与 ${b.piece.id} 无法求交（几何无效？）：${error instanceof Error ? error.message : String(error)}`,
        });
        continue;
      }
      const limit = knownLimit(a.piece.id, b.piece.id) ?? CROSS_REGIME_OVERLAP_TOLERANCE_KM2;
      if (km2 <= limit) continue;
      const from = Math.max(a.piece.vf, b.piece.vf);
      const to = Math.min(a.piece.vt, b.piece.vt);
      const years = from === to ? `${from}` : `${from}–${to}`;
      issues.push({
        level: 'error',
        file: b.piece.located.file,
        path: b.piece.located.path,
        message: `跨政权 piece 重叠（${scope}）：${a.piece.id}（${a.piece.regimeId}）与 ${b.piece.id}（${b.piece.regimeId}）在 ${years} 年相交约 ${km2.toFixed(3)} km²，上限 ${limit} km²`,
      });
    }
  }
  return issues;
}

/**
 * 川峡 1111 框内：同政权、覆盖 1111 年、tracedFrom=tan-atlas 的 piece
 * 外扩 PIECE_GAP_BUFFER_DEG 后求并集，框内单块内环面积 > PIECE_GAP_TOLERANCE_KM2 即报错。
 */
function checkPieceGaps(pieces: ValidPiece[]): Issue[] {
  const issues: Issue[] = [];
  const year = 1111;
  const [minLon, minLat, maxLon, maxLat] = CHUANXIA_1111_BBOX;
  const reader = new jsts.io.GeoJSONReader();
  const byRegime = new Map<string, ValidPiece[]>();
  for (const piece of pieces) {
    if (piece.vf > year || piece.vt < year) continue;
    const props = piece.located.value.props;
    const sources = Array.isArray(props.sources) ? props.sources : [];
    const first = sources[0];
    const tracedFrom =
      isRecord(first) && typeof first.tracedFrom === 'string' ? first.tracedFrom : undefined;
    if (tracedFrom !== 'tan-atlas') continue;
    const geometry = piece.located.value.geometry;
    const bbox = polygonalBbox(geometry);
    if (!bbox) continue;
    if (bbox[0] > maxLon || bbox[2] < minLon || bbox[1] > maxLat || bbox[3] < minLat) continue;
    const list = byRegime.get(piece.regimeId) ?? [];
    list.push(piece);
    byRegime.set(piece.regimeId, list);
  }
  for (const [regimeId, group] of byRegime) {
    if (group.length < 2) continue;
    let unionGeom: JstsGeometry | undefined;
    try {
      for (const piece of group) {
        const g = reader.read(piece.located.value.geometry).buffer(PIECE_GAP_BUFFER_DEG);
        unionGeom = unionGeom ? unionGeom.union(g) : g;
      }
    } catch (error) {
      issues.push({
        level: 'error',
        file: group[0]!.located.file,
        path: group[0]!.located.path,
        message: `川峡 1111 缝隙门禁：政权 ${regimeId} 无法求并集：${error instanceof Error ? error.message : String(error)}`,
      });
      continue;
    }
    if (!unionGeom) continue;
    // jsts 类型定义未覆盖 Polygon 内环 API，运行时存在这些方法。
    type PolyLike = JstsGeometry & {
      getNumGeometries?: () => number;
      getGeometryN?: (i: number) => PolyLike;
      getNumInteriorRing?: () => number;
      getInteriorRingN?: (i: number) => JstsGeometry;
      getFactory?: () => { createPolygon: (ring: JstsGeometry) => PolyLike };
      getCentroid: () => { getX: () => number; getY: () => number };
    };
    const polygons: PolyLike[] = [];
    const visit = (g: PolyLike): void => {
      const t = g.getGeometryType();
      if (t === 'Polygon') polygons.push(g);
      else if (typeof g.getNumGeometries === 'function' && typeof g.getGeometryN === 'function') {
        const n = g.getNumGeometries();
        for (let i = 0; i < n; i++) visit(g.getGeometryN(i));
      }
    };
    visit(unionGeom as PolyLike);
    for (const poly of polygons) {
      const nHoles = poly.getNumInteriorRing?.() ?? 0;
      for (let i = 0; i < nHoles; i++) {
        const hole = poly.getInteriorRingN?.(i);
        const holePoly = hole ? poly.getFactory?.().createPolygon(hole) : undefined;
        if (!holePoly) continue;
        const cx = holePoly.getCentroid().getX();
        const cy = holePoly.getCentroid().getY();
        if (cx < minLon || cx > maxLon || cy < minLat || cy > maxLat) continue;
        const areaDeg2 = holePoly.getArea();
        const km2 = areaDeg2 * 111.32 * 111.32 * Math.cos(cy * (Math.PI / 180));
        if (km2 <= PIECE_GAP_TOLERANCE_KM2) continue;
        issues.push({
          level: 'error',
          file: group[0]!.located.file,
          path: group[0]!.located.path,
          message: `川峡 1111 缝隙过大：政权 ${regimeId} 在 ${cx.toFixed(3)}°E, ${cy.toFixed(3)}°N 有内环约 ${km2.toFixed(3)} km²（容差 ${PIECE_GAP_TOLERANCE_KM2} km²）`,
        });
      }
    }
  }
  return issues;
}

/**
 * 北方 1111 谭图接缝（TR-39）：川峡框以北、辽宋夏交界一带，北宋 / 辽 / 西夏 1111 谭图面
 * （tracedFrom = tan-atlas）并集做 2 km 闭运算（圆角，正弦等积投影 km 平面），闭运算多出的每块缝：
 * 面积 > {@link NORTH_1111_SEAM_GAP_TOLERANCE_KM2}、平均宽（2A/L）≥ {@link NORTH_1111_SEAM_HAIRLINE_M}
 * 且贴着 ≥ 2 块谭图面即 ERROR。平均宽 < 200 m 的整条接缝发丝缝不计（同 TR-38 拼装规则）。
 * 阈值与跨政权重叠上限 1 km² 一致；只许收紧。
 *
 * TR-41（裁定 TR-40 待裁 (c)）：窗口东扩到海岸（123°E）。{@link NORTH_1111_SEAM_LAND_ONLY_FROM_LON}
 * 以东的 1° 块只计**陆地**上的缝：闭运算缝先与底图陆地层（`data-build/basemap/land.geojson`，
 * `npm run data:build` 生成）求交，海面部分不计（谭图海湾与海岸之间的闭运算"缝"是海）。陆地层缺失时
 * 整块缝照计（更严，不放宽）。116°E 以西各块与 TR-39 完全相同，不裁海。
 */
export const NORTH_1111_SEAM_BBOX = [100.0, 34.5, 123.0, 42.5] as const;
export const NORTH_1111_SEAM_LAND_ONLY_FROM_LON = 116.0;
export const NORTH_1111_SEAM_LAND_FILE = 'data-build/basemap/land.geojson';
/** 陆地层几何（GeoJSON Polygon / MultiPolygon，经纬度）。 */
export interface SeamLand {
  type: string;
  coordinates: unknown;
}
export const NORTH_1111_SEAM_GAP_TOLERANCE_KM2 = 1;
export const NORTH_1111_SEAM_HAIRLINE_M = 200;
export const NORTH_1111_SEAM_CLOSING_KM = 2;
const NORTH_1111_SEAM_REGIMES = [
  'regime:northern-song',
  'regime:khitan-liao',
  'regime:western-xia',
];
const SINU_LON0 = 108;
const KM_PER_DEG = 111.32;

function projectSinusoidalKm(coordinates: unknown): unknown {
  if (!Array.isArray(coordinates)) return coordinates;
  if (
    coordinates.length >= 2 &&
    typeof coordinates[0] === 'number' &&
    typeof coordinates[1] === 'number'
  ) {
    const [lon, lat] = coordinates as [number, number];
    return [(lon - SINU_LON0) * KM_PER_DEG * Math.cos((lat * Math.PI) / 180), lat * KM_PER_DEG];
  }
  return coordinates.map(projectSinusoidalKm);
}

export interface North1111SeamGap {
  km2: number;
  widthM: number;
  lon: number;
  lat: number;
  pieceIds: string[];
  /** 该缝所在块是否已按陆地层裁去海面（TR-41）；false 表示整块缝照计。 */
  landOnly: boolean;
  /** 缝多边形（经纬度，正弦投影反算；TR-49 凹角记录按它比对）。 */
  geometry: Polygon;
}

function unprojectSinusoidalKm(coordinates: unknown): unknown {
  if (!Array.isArray(coordinates)) return coordinates;
  if (
    coordinates.length >= 2 &&
    typeof coordinates[0] === 'number' &&
    typeof coordinates[1] === 'number'
  ) {
    const [x, y] = coordinates as [number, number];
    const lat = y / KM_PER_DEG;
    return [SINU_LON0 + x / (KM_PER_DEG * Math.cos((lat * Math.PI) / 180)), lat];
  }
  return coordinates.map(unprojectSinusoidalKm);
}

/** 读陆地层（TR-41）；文件缺失或格式不对返回 null（缝照整块计，更严）。 */
export function loadSeamLand(rootDir: string): SeamLand | null {
  const path = join(rootDir, NORTH_1111_SEAM_LAND_FILE);
  if (!existsSync(path)) return null;
  try {
    const fc = JSON.parse(readFileSync(path, 'utf8')) as unknown;
    if (!isRecord(fc) || !Array.isArray(fc.features)) return null;
    const polys: unknown[] = [];
    for (const f of fc.features) {
      if (!isRecord(f) || !isRecord(f.geometry)) continue;
      const g = f.geometry;
      if (g.type === 'Polygon' && Array.isArray(g.coordinates)) polys.push(g.coordinates);
      else if (g.type === 'MultiPolygon' && Array.isArray(g.coordinates))
        polys.push(...(g.coordinates as unknown[]));
    }
    return polys.length > 0 ? { type: 'MultiPolygon', coordinates: polys } : null;
  } catch {
    return null;
  }
}

/**
 * TR-41 胶州湾裁定（option ①）：116°E 以东只计陆地时，海面 = 底图海岸线以外的海 ∪ 谭图 CCTS ad1111 z12 所示海面
 * （谭图优先，ADR 0007）。海面层 {@link NORTH_1111_SEAM_TAN_SEA_FILE} 由 `scripts/tools/ccts-sea-mask.py` 从已抓
 * z12 瓦片生成（透明像元 = 谭图白底 = 海；方法、瓦片清单记在文件 metadata）。约束：
 * 1. 谭图只能把底图陆地改成海：门禁只做「陆地 − 谭图海」，任何要素 kind ≠ 'sea'（用谭图造陆）即 ERROR、不生效；
 * 2. 只在 metadata.tiles 列出的已抓瓦片范围内生效：超出瓦片范围的部分裁掉，超出 > {@link TAN_SEA_MIN_BASEMAP_SEA_KM2} km² 即 ERROR；
 * 3. 每块谭图海面须与底图海相连：落在底图海（陆地层之外）的面积 < {@link TAN_SEA_MIN_BASEMAP_SEA_KM2} km² 即 ERROR、不生效
 *    （伪造的内陆白块不能当海）。无白名单。海面层缺失时只用底图海岸线（与裁定前相同）。
 */
export const NORTH_1111_SEAM_TAN_SEA_FILE =
  'data-src/regimes/territory/upstream/tan-atlas/ccts-ad1111-z12-sea.json';
export const TAN_SEA_ZOOM = 12;
export const TAN_SEA_MIN_BASEMAP_SEA_KM2 = 0.01;
export interface SeamTanSea {
  zoom: unknown;
  tiles: unknown;
  features: { kind: unknown; geometry: unknown }[];
}

/** 读谭图海面层（TR-41 胶州湾裁定）；文件缺失返回 null（只用底图海岸线）。格式错由 {@link applySeamTanSea} 报。 */
export function loadSeamTanSea(rootDir: string): SeamTanSea | null {
  const path = join(rootDir, NORTH_1111_SEAM_TAN_SEA_FILE);
  if (!existsSync(path)) return null;
  const fc = JSON.parse(readFileSync(path, 'utf8')) as unknown;
  if (!isRecord(fc)) return { zoom: undefined, tiles: undefined, features: [] };
  const meta = isRecord(fc.metadata) ? fc.metadata : {};
  const features = Array.isArray(fc.features) ? fc.features : [];
  return {
    zoom: meta.zoom,
    tiles: meta.tiles,
    features: features.map((f) => ({
      kind: isRecord(f) && isRecord(f.properties) ? f.properties.kind : undefined,
      geometry: isRecord(f) ? f.geometry : undefined,
    })),
  };
}

function tileBoxLonLat(x: number, y: number, z: number): [number, number, number, number] {
  const n = 2 ** z;
  const lat = (t: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * t) / n))) * 180) / Math.PI;
  return [(x / n) * 360 - 180, lat(y + 1), ((x + 1) / n) * 360 - 180, lat(y)];
}

function km2Of(g: JstsGeometry, writer: InstanceType<typeof jsts.io.GeoJSONWriter>): number {
  if (g.isEmpty()) return 0;
  return (
    turfArea({
      type: 'Feature',
      properties: null,
      geometry: writer.write(g) as Polygon | MultiPolygon,
    }) / 1e6
  );
}

/**
 * 校验谭图海面层并返回生效的海面（经纬度 MultiPolygon；无则 null）。只返回通过三条约束的部分。
 */
export function applySeamTanSea(
  land: SeamLand | null,
  tanSea: SeamTanSea | null,
): { sea: SeamLand | null; issues: Issue[] } {
  const issues: Issue[] = [];
  if (!tanSea) return { sea: null, issues };
  const err = (message: string) =>
    issues.push({
      level: 'error',
      file: NORTH_1111_SEAM_TAN_SEA_FILE,
      path: '$',
      message: `谭图海面层（TR-41 胶州湾裁定）：${message}`,
    });
  if (tanSea.zoom !== TAN_SEA_ZOOM) {
    err(
      `metadata.zoom 须为 ${TAN_SEA_ZOOM}（CCTS ad1111 z12），实为 ${String(tanSea.zoom)}；整层不生效`,
    );
    return { sea: null, issues };
  }
  const tiles = Array.isArray(tanSea.tiles)
    ? tanSea.tiles.filter(
        (t): t is [number, number] =>
          Array.isArray(t) && t.length === 2 && isInt(t[0]) && isInt(t[1]),
      )
    : [];
  if (tiles.length === 0 || !Array.isArray(tanSea.tiles) || tiles.length !== tanSea.tiles.length) {
    err('metadata.tiles 缺失或格式不对（须为 [x, y] 整数对清单，即实际抓到的瓦片）；整层不生效');
    return { sea: null, issues };
  }
  const reader = new jsts.io.GeoJSONReader();
  const writer = new jsts.io.GeoJSONWriter();
  const extent = reader
    .read({
      type: 'MultiPolygon',
      coordinates: tiles.map(([x, y]) => {
        const [a, b, c, d] = tileBoxLonLat(x, y, TAN_SEA_ZOOM);
        return [
          [
            [a, b],
            [c, b],
            [c, d],
            [a, d],
            [a, b],
          ],
        ];
      }),
    })
    .buffer(0);
  const landG: JstsGeometry | null = land ? reader.read(land).buffer(0) : null;
  const accepted: JstsGeometry[] = [];
  tanSea.features.forEach((f, i) => {
    if (f.kind !== 'sea') {
      err(
        `features[${i}].properties.kind = ${JSON.stringify(f.kind)}：谭图只能把底图陆地改成海，不得用谭图造陆或改其他图层；该要素不生效`,
      );
      return;
    }
    const geom = f.geometry;
    if (!isRecord(geom) || (geom.type !== 'Polygon' && geom.type !== 'MultiPolygon')) {
      err(`features[${i}] 几何须为 Polygon / MultiPolygon；该要素不生效`);
      return;
    }
    const g = reader.read(geom).buffer(0);
    const outside = km2Of(g.difference(extent), writer);
    if (outside > TAN_SEA_MIN_BASEMAP_SEA_KM2)
      err(
        `features[${i}] 有 ${outside.toFixed(3)} km² 在已抓瓦片（metadata.tiles）范围之外：缺瓦片处须保持底图海岸线；超出部分不生效`,
      );
    const inExtent = g.intersection(extent);
    if (inExtent.isEmpty()) return;
    if (landG) {
      const env = (inExtent as JstsGeometry & { getEnvelope: () => JstsGeometry }).getEnvelope();
      const seaPart = km2Of(inExtent.difference(landG.intersection(env)), writer);
      if (seaPart < TAN_SEA_MIN_BASEMAP_SEA_KM2) {
        err(
          `features[${i}] 与底图海不相连（落在底图海的面积 ${seaPart.toFixed(3)} km² < ${TAN_SEA_MIN_BASEMAP_SEA_KM2} km²）：内陆白块不能当海；该要素不生效`,
        );
        return;
      }
    }
    accepted.push(inExtent);
  });
  if (accepted.length === 0) return { sea: null, issues };
  let u = accepted[0]!;
  for (const g of accepted.slice(1)) u = u.union(g);
  return { sea: writer.write(u) as SeamLand, issues };
}

export function north1111SeamGaps(
  pieces: ValidPiece[],
  land: SeamLand | null = null,
  tanSea: SeamLand | null = null,
): North1111SeamGap[] {
  const year = 1111;
  const [minLon, minLat, maxLon, maxLat] = NORTH_1111_SEAM_BBOX;
  const reader = new jsts.io.GeoJSONReader();
  const writer = new jsts.io.GeoJSONWriter();
  const rect = (a: number, b: number, c: number, d: number): JstsGeometry =>
    reader.read({
      type: 'Polygon',
      coordinates: [
        [
          [a, b],
          [c, b],
          [c, d],
          [a, d],
          [a, b],
        ],
      ],
    });
  const raw: { id: string; bbox: Bbox; g: JstsGeometry }[] = [];
  for (const piece of pieces) {
    if (piece.vf > year || piece.vt < year) continue;
    if (!NORTH_1111_SEAM_REGIMES.includes(piece.regimeId)) continue;
    const props = piece.located.value.props;
    const first = Array.isArray(props.sources) ? props.sources[0] : undefined;
    if (!isRecord(first) || first.tracedFrom !== 'tan-atlas') continue;
    const bbox = polygonalBbox(piece.located.value.geometry);
    if (!bbox || bbox[0] > maxLon || bbox[2] < minLon || bbox[1] > maxLat || bbox[3] < minLat)
      continue;
    raw.push({ id: piece.id, bbox, g: reader.read(piece.located.value.geometry) });
  }
  type PolyLike = JstsGeometry & {
    getNumGeometries: () => number;
    getGeometryN: (i: number) => PolyLike;
    getLength: () => number;
    getCentroid: () => { getX: () => number; getY: () => number };
    distance: (other: JstsGeometry) => number;
  };
  const out: North1111SeamGap[] = [];
  const r = NORTH_1111_SEAM_CLOSING_KM;
  const landG: JstsGeometry | null = land ? reader.read(land).buffer(0) : null;
  const seaG: JstsGeometry | null = land && tanSea ? reader.read(tanSea).buffer(0) : null;
  // 1°×1° 分块求闭运算（每块外扩 MARGIN°，远大于 2 km），缝按质心归属所在块，避免整幅大面求差过慢。
  const MARGIN = 0.15;
  for (let lon = minLon; lon < maxLon; lon += 1) {
    for (let lat = minLat; lat < maxLat; lat += 1) {
      const ex: Bbox = [lon - MARGIN, lat - MARGIN, lon + 1 + MARGIN, lat + 1 + MARGIN];
      const exGeom = rect(...ex);
      const local: { id: string; g: JstsGeometry }[] = [];
      for (const p of raw) {
        if (p.bbox[0] > ex[2] || p.bbox[2] < ex[0] || p.bbox[1] > ex[3] || p.bbox[3] < ex[1])
          continue;
        const clipped = p.g.intersection(exGeom);
        if (clipped.isEmpty()) continue;
        const gj = writer.write(clipped) as { type: string; coordinates: unknown };
        // 1e-5 km（1 cm）外扩规整，避免 jsts 拓扑异常；远小于缝隙阈值。
        const g = reader
          .read({ type: gj.type, coordinates: projectSinusoidalKm(gj.coordinates) })
          .buffer(1e-5);
        local.push({ id: p.id, g });
      }
      if (local.length < 2) continue;
      let union: JstsGeometry = local[0]!.g;
      for (const p of local.slice(1)) union = union.union(p.g);
      let closed = union.buffer(r).buffer(-r).difference(union) as PolyLike;
      const landOnly = landG !== null && lon >= NORTH_1111_SEAM_LAND_ONLY_FROM_LON;
      if (landOnly) {
        let landLocal = landG.intersection(exGeom);
        // TR-41 胶州湾裁定：谭图海面只从陆地里减（陆地 → 海），从不往陆地里加。
        if (seaG && !landLocal.isEmpty()) {
          const seaLocal = seaG.intersection(exGeom);
          if (!seaLocal.isEmpty()) landLocal = landLocal.difference(seaLocal);
        }
        if (landLocal.isEmpty()) continue;
        const gj = writer.write(landLocal) as { type: string; coordinates: unknown };
        const landKm = reader
          .read({ type: gj.type, coordinates: projectSinusoidalKm(gj.coordinates) })
          .buffer(0);
        closed = closed.intersection(landKm) as PolyLike;
      }
      const n = closed.getNumGeometries();
      for (let i = 0; i < n; i++) {
        const part = closed.getGeometryN(i);
        if (part.getGeometryType() !== 'Polygon') continue;
        const km2 = part.getArea();
        if (km2 < 0.05) continue;
        const c = part.getCentroid();
        const cLat = c.getY() / KM_PER_DEG;
        const cLon = SINU_LON0 + c.getX() / (KM_PER_DEG * Math.cos((cLat * Math.PI) / 180));
        if (cLon < lon || cLon >= lon + 1 || cLat < lat || cLat >= lat + 1) continue;
        const pieceIds = local.filter((p) => part.distance(p.g) < 0.01).map((p) => p.id);
        const pj = writer.write(part) as { coordinates: unknown };
        out.push({
          km2,
          widthM: ((2 * km2) / part.getLength()) * 1000,
          lon: cLon,
          lat: cLat,
          pieceIds,
          landOnly,
          geometry: {
            type: 'Polygon',
            coordinates: unprojectSinusoidalKm(pj.coordinates) as Polygon['coordinates'],
          },
        });
      }
    }
  }
  return out;
}

/**
 * TR-49 宋界外凹角裁定（负责人 2026-11-07）：北宋外界（CCTS ad1111 z12 金色国界墨）的凹角被 2 km 闭运算
 * 桥接成"缝"、而缝内是图上宋界外区域时，可按逐条记录认定为闭运算误报。只证宋界外，不声称无政权归属。
 * 记录层 {@link NORTH_1111_SEAM_CONCAVE_FILE}，每条须：
 * 1. 稳定 id、kind = 'song-exterior-concave'、year = 1111、绑定 ≥ 2 块北宋谭图面（pieceIds 与 fids 逐一对应、
 *    piece 存在且 fid 吻合）、sources[0].locator 指向 CCTS ad1111 z12；
 * 2. geometry 为本轮实测的闭运算缝 Polygon 本身（bbox 只作索引），面积 ≤ maxKm2 ≤ {@link NORTH_1111_SEAM_CONCAVE_MAX_KM2}，
 *    且不压任何绑定面（≤ {@link NORTH_1111_SEAM_CONCAVE_MATCH_TOL_KM2} km²）；
 * 3. 只放行贴着**恰好**这些 piece、面积 ≤ maxKm2、落在记录多边形外 ≤ {@link NORTH_1111_SEAM_CONCAVE_MATCH_TOL_KM2} km²、
 *    且记录多边形落在该缝外 ≤ {@link NORTH_1111_SEAM_CONCAVE_SLACK_KM2} km²（双向绑定；maxKm2 不得比多边形宽出 1% 以上）
 *    的那一块缝；超出多边形 / 面积上限、他年 / 他 fid、缺来源即照常 ERROR；记录不合格不生效且报 ERROR；
 *    记录没有吻合的缝（失效匹配）也报 ERROR。全局阈值不变。
 */
export const NORTH_1111_SEAM_CONCAVE_FILE =
  'data-src/regimes/territory/upstream/tan-atlas/north-1111-seam-exterior-concave.json';
export const NORTH_1111_SEAM_CONCAVE_MAX_KM2 = 10;
export const NORTH_1111_SEAM_CONCAVE_MATCH_TOL_KM2 = 0.01;
/** 记录 polygon 须就是实测缝：polygon 落在吻合缝外的面积上限（双向绑定，防「放大 polygon 盖住邻缝」）。 */
export const NORTH_1111_SEAM_CONCAVE_SLACK_KM2 = 0.05;
export interface SeamConcaveRecord {
  properties: Record<string, unknown>;
  geometry: unknown;
}

/** 读宋界外凹角记录层（TR-49）；文件缺失返回 null。格式错由 {@link checkNorth1111SeamGaps} 报。 */
export function loadSeamConcave(rootDir: string): SeamConcaveRecord[] | null {
  const path = join(rootDir, NORTH_1111_SEAM_CONCAVE_FILE);
  if (!existsSync(path)) return null;
  const fc = JSON.parse(readFileSync(path, 'utf8')) as unknown;
  const features = isRecord(fc) && Array.isArray(fc.features) ? fc.features : [];
  return features.map((f) => ({
    properties: isRecord(f) && isRecord(f.properties) ? f.properties : {},
    geometry: isRecord(f) ? f.geometry : undefined,
  }));
}

function validSeamConcave(
  pieces: ValidPiece[],
  concave: SeamConcaveRecord[] | null,
): {
  valid: { id: string; pieceIds: string[]; maxKm2: number; g: JstsGeometry }[];
  issues: Issue[];
} {
  const issues: Issue[] = [];
  const valid: { id: string; pieceIds: string[]; maxKm2: number; g: JstsGeometry }[] = [];
  if (!concave) return { valid, issues };
  const reader = new jsts.io.GeoJSONReader();
  const writer = new jsts.io.GeoJSONWriter();
  const seen = new Set<string>();
  concave.forEach((rec, i) => {
    const p = rec.properties;
    const label = typeof p.id === 'string' ? p.id : `features[${i}]`;
    const bad = (why: string) =>
      issues.push({
        level: 'error',
        file: NORTH_1111_SEAM_CONCAVE_FILE,
        path: `$.features[${i}]`,
        message: `宋界外凹角记录（TR-49）${label}：${why}；该记录不生效`,
      });
    if (typeof p.id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.id))
      return bad('id 须为稳定的小写 kebab-case 字符串');
    if (seen.has(p.id)) return bad('id 重复');
    seen.add(p.id);
    if (p.kind !== 'song-exterior-concave')
      return bad(`kind = ${JSON.stringify(p.kind)}，须为 'song-exterior-concave'`);
    if (p.year !== 1111) return bad(`year = ${JSON.stringify(p.year)}，本门禁只认已核的 1111`);
    const ids = Array.isArray(p.pieceIds) ? p.pieceIds : [];
    const fids = Array.isArray(p.fids) ? p.fids : [];
    if (ids.length < 2 || ids.length !== fids.length || ids.some((x) => typeof x !== 'string'))
      return bad('pieceIds 须为 ≥ 2 个 piece id，且与 fids 逐一对应');
    for (let k = 0; k < ids.length; k++) {
      const piece = pieces.find((q) => q.id === ids[k]);
      if (!piece || piece.vf > 1111 || piece.vt < 1111 || piece.regimeId !== 'regime:northern-song')
        return bad(`${String(ids[k])} 不是 1111 年北宋面`);
      const geomRef = piece.located.value.props.geomRef;
      const fid = isRecord(geomRef) ? geomRef.fid : undefined;
      if (fid !== fids[k])
        return bad(`${String(ids[k])} 的 fid 为 ${String(fid)}，记录写 ${String(fids[k])}`);
    }
    const src = Array.isArray(p.sources) && isRecord(p.sources[0]) ? p.sources[0] : undefined;
    if (!src || typeof src.locator !== 'string' || !src.locator.includes('ccts-wmts=ad1111;z=12;'))
      return bad('缺 sources[0].locator（须指向 CCTS ad1111 z12 原图证据）');
    const maxKm2 = p.maxKm2;
    if (
      typeof maxKm2 !== 'number' ||
      !(maxKm2 > NORTH_1111_SEAM_GAP_TOLERANCE_KM2) ||
      maxKm2 > NORTH_1111_SEAM_CONCAVE_MAX_KM2
    )
      return bad(
        `maxKm2 须为 (${NORTH_1111_SEAM_GAP_TOLERANCE_KM2}, ${NORTH_1111_SEAM_CONCAVE_MAX_KM2}] 内的数`,
      );
    const geom = rec.geometry;
    if (!isRecord(geom) || geom.type !== 'Polygon')
      return bad('geometry 须为闭运算缝 Polygon 本身');
    const g = reader.read(geom).buffer(0);
    const a = km2Of(g, writer);
    if (a > maxKm2) return bad(`多边形 ${a.toFixed(3)} km² 超过 maxKm2 ${maxKm2}`);
    if (maxKm2 > a * 1.01 + NORTH_1111_SEAM_CONCAVE_MATCH_TOL_KM2)
      return bad(`maxKm2 ${maxKm2} 比多边形 ${a.toFixed(3)} km² 宽出 > 1%：上限须按本轮实测缝取`);
    for (const id of ids as string[]) {
      const piece = pieces.find((q) => q.id === id)!;
      const ov = km2Of(g.intersection(reader.read(piece.located.value.geometry).buffer(0)), writer);
      if (ov > NORTH_1111_SEAM_CONCAVE_MATCH_TOL_KM2)
        return bad(`多边形压在 ${id} 上 ${ov.toFixed(3)} km²：凹角缝须在面外`);
    }
    valid.push({ id: p.id, pieceIds: [...(ids as string[])].sort(), maxKm2, g });
  });
  return { valid, issues };
}

export function checkNorth1111SeamGaps(
  pieces: ValidPiece[],
  land: SeamLand | null = null,
  tanSea: SeamTanSea | null = null,
  concave: SeamConcaveRecord[] | null = null,
): Issue[] {
  const applied = applySeamTanSea(land, tanSea);
  const records = validSeamConcave(pieces, concave);
  const issues: Issue[] = [...applied.issues, ...records.issues];
  const used = new Set<string>();
  const reader = new jsts.io.GeoJSONReader();
  const writer = new jsts.io.GeoJSONWriter();
  for (const gap of north1111SeamGaps(pieces, land, applied.sea)) {
    if (gap.km2 <= NORTH_1111_SEAM_GAP_TOLERANCE_KM2) continue;
    if (gap.widthM < NORTH_1111_SEAM_HAIRLINE_M) continue;
    if (gap.pieceIds.length < 2) continue;
    const ids = [...gap.pieceIds].sort().join('|');
    const rec = records.valid.find((r) => {
      if (r.pieceIds.join('|') !== ids || gap.km2 > r.maxKm2) return false;
      const gg = reader.read(gap.geometry).buffer(0);
      const out = km2Of(gg.difference(r.g), writer);
      const slack = km2Of(r.g.difference(gg), writer);
      return (
        out <= NORTH_1111_SEAM_CONCAVE_MATCH_TOL_KM2 && slack <= NORTH_1111_SEAM_CONCAVE_SLACK_KM2
      );
    });
    if (rec) {
      used.add(rec.id);
      continue;
    }
    const at = pieces.find((p) => p.id === gap.pieceIds[0])!;
    issues.push({
      level: 'error',
      file: at.located.file,
      path: at.located.path,
      message: `北方 1111 谭图接缝过大（TR-39）：${gap.lon.toFixed(3)}°E, ${gap.lat.toFixed(3)}°N 有 ${NORTH_1111_SEAM_CLOSING_KM} km 闭运算缝约 ${gap.km2.toFixed(2)} km²（平均宽 ${Math.round(gap.widthM)} m），贴着 ${gap.pieceIds.join('、')}；上限 ${NORTH_1111_SEAM_GAP_TOLERANCE_KM2} km²${gap.landOnly ? (applied.sea ? '（只计陆地，海面 = 底图海 ∪ 谭图 z12 海，TR-41）' : '（只计陆地，TR-41）') : gap.lon >= NORTH_1111_SEAM_LAND_ONLY_FROM_LON ? `（缺陆地层 ${NORTH_1111_SEAM_LAND_FILE}，海面未裁去，先运行 npm run data:build）` : ''}`,
    });
  }
  for (const r of records.valid)
    if (!used.has(r.id))
      issues.push({
        level: 'error',
        file: NORTH_1111_SEAM_CONCAVE_FILE,
        path: '$',
        message: `宋界外凹角记录（TR-49）${r.id} 失效：没有贴着恰好 ${r.pieceIds.join('、')}、面积 ≤ ${r.maxKm2} km² 且落在记录多边形内的闭运算缝（缝已变 / 已消失 / 超出多边形）；须按原图重核后更新或删除`,
      });
  return issues;
}

export function checkTerritory(
  input: TerritoryInput,
  range: readonly [number, number] = MVP_RANGE,
  options: {
    strictCoverage?: boolean;
    requireNonEmptyLayer?: boolean;
    strictCapitals?: boolean;
    buildKind?: string;
    /** 接缝门禁 116°E 以东只计陆地用的陆地层（TR-41）；缺省整块缝照计。 */
    land?: SeamLand | null;
    /** 谭图 CCTS z12 海面层（TR-41 胶州湾裁定）；缺省只用底图海岸线。 */
    tanSea?: SeamTanSea | null;
    /** 宋界外凹角记录层（TR-49）；缺省无记录（凹角缝照常 ERROR）。 */
    seamConcave?: SeamConcaveRecord[] | null;
    /** TR-56 / TR-57：借图年份视作已覆盖（piece 或借图或 missing）。 */
    borrows?: readonly KeyYearBorrow[];
  } = {},
): Issue[] {
  const [lo, hi] = range;
  const span = Math.max(hi - lo, 0);
  const issues: Issue[] = [];

  const regimeIds = new Set<string>();
  const regimeLocated = new Map<string, Located<Record<string, unknown>>>();
  const lives = new Map<string, RegimeLife>();
  for (const located of input.regimes) {
    const { id, start, end } = located.value;
    if (typeof id !== 'string') continue;
    regimeIds.add(id);
    if (!regimeLocated.has(id)) regimeLocated.set(id, located);
    if (!lives.has(id) && isInt(start) && isInt(end)) {
      lives.set(id, { start, end, located });
    }
  }

  const shown = new Map<string, Uint8Array>();
  const validPieces: ValidPiece[] = [];

  for (const located of input.pieces) {
    const props = located.value.props;
    const { id, regimeId, vf, vt } = props;

    if (
      typeof id === 'string' &&
      (props.source === 'hand-drawn' || props.method === 'hand-drawn')
    ) {
      const sources = Array.isArray(props.sources) ? props.sources : [];
      const first = isRecord(sources[0]) ? sources[0] : undefined;
      const tracedFrom = first?.tracedFrom;
      if (!isAllowedTracedFrom(tracedFrom) || !nonEmptyString(first?.locator)) {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `手绘 piece ${id} 缺少允许的 tracedFrom 或出处 locator`,
        });
      }
      if (tracedFrom === 'pd-historic-map' && props.confidence !== 'low') {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `手绘 piece ${id} 使用 pd-historic-map 时 confidence 必须为 low`,
        });
      }
    }

    if (!(typeof id === 'string' && typeof regimeId === 'string' && isInt(vf) && isInt(vt))) {
      issues.push({
        level: 'error',
        file: located.file,
        path: located.path,
        message: '疆域 piece 字段不完整：需要 id/regimeId/vf/vt',
      });
      continue;
    }
    const geomRef = props.geomRef;
    const hasGeomRef =
      isRecord(geomRef) &&
      typeof geomRef.pkg === 'string' &&
      geomRef.pkg.length > 0 &&
      isInt(geomRef.fid);
    const geometry = located.value.geometry;
    if (!hasGeomRef && (!isRecord(geometry) || typeof geometry.type !== 'string')) {
      issues.push({
        level: 'error',
        file: located.file,
        path: located.path,
        message: `piece ${id}：缺少几何（geometry 为空）；暂无几何请改用 territory/missing.yaml`,
      });
      continue;
    }
    const piece: ValidPiece = { id, regimeId, vf, vt, located };
    validPieces.push(piece);
    if (vf > vt) {
      issues.push({
        level: 'error',
        file: located.file,
        path: located.path,
        message: `piece ${id}：vf 不能大于 vt`,
      });
      continue;
    }
    if (!regimeIds.has(regimeId)) {
      issues.push({
        level: 'error',
        file: located.file,
        path: located.path,
        message: `piece ${id} 指向不存在的政权 ${regimeId}`,
      });
      continue;
    }
    const life = lives.get(regimeId);
    if (!life) continue;

    const shownFrom = Math.max(vf, lo);
    const shownTo = Math.min(displayEnd(vf, vt), hi);
    if (shownFrom < shownTo) {
      let flags = shown.get(regimeId);
      if (!flags) {
        flags = new Uint8Array(span);
        shown.set(regimeId, flags);
      }
      const invalid: number[] = [];
      for (let year = shownFrom; year < shownTo; year++) {
        flags[year - lo] = 1;
        if (!aliveIn(life.start, life.end, year)) invalid.push(year);
      }
      for (const [y1, y2] of yearRuns(invalid)) {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `piece ${id} 在 ${y1}–${y2} 年显示，但政权 ${regimeId} 的存续区间为 [${life.start}, ${life.end}]`,
        });
      }
    }
  }

  // TR-57：借图年与 piece 一样算已覆盖；release 下不得与 missing 双标。
  if (options.borrows && options.borrows.length > 0) {
    // TR-64：跨政权借图窗内，被借政权不得另有本政权 piece（否则该年借图整年让出或与 piece 叠画）；
    // release 为 ERROR，其余 WARN（同 T5）。须先改借图窗或入境年表再放 piece。
    for (const borrow of options.borrows) {
      if (borrow.donorRegimeId === undefined) continue;
      for (const regimeId of borrow.regimeIds) {
        const own = shown.get(regimeId);
        const life = lives.get(regimeId);
        if (!own || !life) continue;
        const clash: number[] = [];
        for (const window of borrow.windows ?? []) {
          const from = Math.max(window.from, life.start, lo);
          const to = Math.min(window.to, life.end, hi - 1);
          for (let year = from; year <= to; year++) if (own[year - lo]) clash.push(year);
        }
        for (const [y1, y2] of yearRuns([...new Set(clash)].sort((x, y) => x - y))) {
          issues.push({
            level: options.buildKind === 'release' ? 'error' : 'warn',
            file: life.located.file,
            path: life.located.path,
            message: `政权 ${regimeId} 在 ${y1}–${y2} 年有本政权 piece，与跨政权借图窗（${borrow.tr}）冲突`,
          });
        }
      }
    }
    const livesForBorrow = regimeLives(input.regimes.map((located) => located.value));
    const pieceRecords = input.pieces.map((located) => located.value);
    for (const borrow of options.borrows) {
      for (const [regimeId, years] of borrowYearsByRegime(
        borrow,
        pieceRecords,
        livesForBorrow,
        range,
      )) {
        let flags = shown.get(regimeId);
        if (!flags) {
          flags = new Uint8Array(span);
          shown.set(regimeId, flags);
        }
        for (const year of years) {
          if (year >= lo && year < hi) flags[year - lo] = 1;
        }
      }
    }
  }

  const marked = new Map<string, Uint8Array>();
  for (const located of input.missing) {
    const { regimeId, from, to } = located.value;
    if (!regimeIds.has(regimeId)) {
      issues.push({
        level: 'error',
        file: located.file,
        path: located.path,
        message: `missing 标记指向不存在的政权 ${regimeId}`,
      });
      continue;
    }
    const life = lives.get(regimeId);
    if (!life) continue;

    const coverFrom = Math.max(from, lo);
    const coverTo = Math.min(displayEnd(from, to), hi);
    if (coverFrom < coverTo) {
      let flags = marked.get(regimeId);
      if (!flags) {
        flags = new Uint8Array(span);
        marked.set(regimeId, flags);
      }
      const outside: number[] = [];
      for (let year = coverFrom; year < coverTo; year++) {
        flags[year - lo] = 1;
        if (!aliveIn(life.start, life.end, year)) outside.push(year);
      }
      for (const [y1, y2] of yearRuns(outside)) {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `missing 标记 ${regimeId} ${y1}–${y2} 超出政权存续区间`,
        });
      }
    }
  }

  if (input.places && input.places.length > 0) {
    const placeIds = new Set<string>();
    for (const located of input.places) {
      placeIds.add(located.value.id);
      for (const alias of located.value.aliases ?? []) placeIds.add(alias);
    }

    if (input.capitals) {
      for (const located of input.capitals) {
        const { id, settlementId } = located.value;
        if (placeIds.has(settlementId)) continue;
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `都城 ${id} 的 settlementId ${settlementId} 未在 places.yaml 登记`,
        });
      }
    }

    for (let left = 0; left < input.places.length; left += 1) {
      const a = input.places[left];
      if (!a) continue;
      for (let right = left + 1; right < input.places.length; right += 1) {
        const b = input.places[right];
        if (!b) continue;
        const distance = Math.hypot(a.value.lng - b.value.lng, a.value.lat - b.value.lat);
        const sameName = a.value.names.some((leftName) =>
          b.value.names.some((rightName) => leftName.name === rightName.name),
        );
        if (!(distance < 0.01 || sameName)) continue;
        if (hasDistinctReason(a.value, b.value.id) || hasDistinctReason(b.value, a.value.id)) {
          continue;
        }
        const reasons: string[] = [];
        if (distance < 0.01) reasons.push('坐标距离过近');
        if (sameName) reasons.push('名称相同');
        issues.push({
          level: 'error',
          file: b.file,
          path: b.path,
          message: `地点 ${b.value.id} 与 ${a.value.id} ${reasons.join('、')}，需在 distinctFrom 说明差异`,
        });
      }
    }
  }

  if (input.capitals) {
    const capitalIds = new Set<string>();

    for (const located of input.capitals) {
      const capital = located.value;
      const { id, regimeId, settlementId, from, to, lng, lat } = capital;

      if (!/^capital:[a-z0-9-]+$/.test(id)) {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `都城 id 不符合格式：${id}`,
        });
      } else if (capitalIds.has(id)) {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `都城 id 重复：${id}`,
        });
      } else {
        capitalIds.add(id);
      }

      if (!/^settlement:[a-z0-9-]+$/.test(settlementId)) {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `都城 ${id} 的 settlementId 不符合格式：${settlementId}`,
        });
      }

      const knownRegime = regimeIds.has(regimeId);
      if (!knownRegime) {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `都城 ${id} 指向不存在的政权 ${regimeId}`,
        });
      }

      if (knownRegime) {
        const life = lives.get(regimeId);
        if (from > to) {
          issues.push({
            level: 'error',
            file: located.file,
            path: located.path,
            message: `都城 ${id} 的 from 不能大于 to`,
          });
        } else if (life) {
          const capitalEnd = displayEnd(from, to);
          const lifeEnd = displayEnd(life.start, life.end);
          if (from < life.start || capitalEnd > lifeEnd) {
            issues.push({
              level: 'error',
              file: located.file,
              path: located.path,
              message: `都城 ${id} 的 from–to 超出政权 ${regimeId} 存续区间`,
            });
          }
        }

        const regime = regimeLocated.get(regimeId)?.value;
        const regimeCapitals = Array.isArray(regime?.capitals) ? regime.capitals : [];
        const recorded = regimeCapitals.some(
          (entry) =>
            isRecord(entry) &&
            entry.settlementId === settlementId &&
            entry.from === from &&
            entry.to === to,
        );
        if (!recorded) {
          issues.push({
            level: 'error',
            file: located.file,
            path: located.path,
            message: `都城 ${id} 未登记在政权 ${regimeId}.capitals`,
          });
        }
      }

      if (!(lng >= -180 && lng <= 180) || !(lat >= -90 && lat <= 90)) {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `都城 ${id} 的经纬度超出范围`,
        });
      }

      if (!isConfidence(capital.confidence)) {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `都城 ${id} 的 confidence 无效：${capital.confidence}`,
        });
      }
      if (!sourcesHaveLocator(capital.sources)) {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `都城 ${id} 缺少可核对出处（sources 需含 locator）`,
        });
      }
    }

    for (const located of input.regimes) {
      const regime = located.value;
      if (typeof regime.id !== 'string') continue;
      if (!Array.isArray(regime.capitals)) continue;
      for (const entry of regime.capitals) {
        if (!isRecord(entry)) continue;
        const matched = input.capitals.some((record) => {
          const capital = record.value;
          return (
            capital.regimeId === regime.id &&
            capital.settlementId === entry.settlementId &&
            capital.from === entry.from &&
            capital.to === entry.to
          );
        });
        if (matched) continue;
        issues.push({
          level: options.strictCapitals ? 'error' : 'warn',
          file: located.file,
          path: located.path,
          message: `政权 ${regime.id}.capitals 中 ${String(entry.settlementId)}（${String(entry.from)}–${String(entry.to)}）无坐标记录（capitals.yaml）——暂不出都城点`,
        });
      }
    }
  }

  if (input.tribal) {
    const tribalIds = new Set<string>();
    const TRIBAL_KEYS = new Set(['id', 'name', 'from', 'to', 'confidence', 'note', 'sources']);

    for (const located of input.tribal) {
      const props = located.value.props;
      const id = props.id;
      const name = props.name;
      const from = props.from;
      const to = props.to;
      const sources = Array.isArray(props.sources) ? props.sources : undefined;

      if (typeof id !== 'string' || !/^tribal:[a-z0-9-]+$/.test(id)) {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `部族地区 id 不符合格式：${String(id)}`,
        });
      } else if (tribalIds.has(id)) {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `部族地区 id 重复：${id}`,
        });
      } else {
        tribalIds.add(id);
      }

      if (!nonEmptyString(name)) {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `部族地区 ${String(id)} 缺少 name`,
        });
      }

      if (!isInt(from) || !isInt(to) || from > to) {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `部族地区 ${String(id)} 的 from/to 必须是整数且 from <= to`,
        });
      }

      if (!isConfidence(props.confidence)) {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `部族地区 ${String(id)} 的 confidence 无效：${String(props.confidence)}`,
        });
      }

      const first = Array.isArray(sources) && isRecord(sources[0]) ? sources[0] : undefined;
      if (
        !Array.isArray(sources) ||
        sources.length === 0 ||
        !isAllowedTracedFrom(first?.tracedFrom) ||
        !nonEmptyString(first?.locator)
      ) {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `部族地区 ${String(id)} 缺少允许的 tracedFrom 或 sources[0].locator`,
        });
      }

      const geometry = located.value.geometry;
      if (
        !isRecord(geometry) ||
        (geometry.type !== 'Polygon' && geometry.type !== 'MultiPolygon')
      ) {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `部族地区 ${String(id)} 缺少有效几何（Polygon/MultiPolygon）`,
        });
      }

      for (const key of Object.keys(props)) {
        if (TRIBAL_KEYS.has(key)) continue;
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `部族地区记录含未知字段 ${key}`,
        });
      }
    }
  }

  const strict = options.strictCoverage === true;
  const requireNonEmptyLayer = options.requireNonEmptyLayer ?? strict;
  const level = territoryCoverageLevel(input.pieces.length, input.missing.length, strict);
  let uncoveredRegimes = 0;
  for (const [id, life] of lives) {
    const aliveFrom = Math.max(life.start, lo);
    const aliveTo = Math.min(displayEnd(life.start, life.end), hi);
    if (aliveFrom >= aliveTo) continue;
    const shownFlags = shown.get(id);
    const markedFlags = marked.get(id);
    const uncovered: number[] = [];
    for (let year = aliveFrom; year < aliveTo; year++) {
      const index = year - lo;
      if (!shownFlags?.[index] && !markedFlags?.[index]) uncovered.push(year);
    }
    if (uncovered.length === 0) continue;
    uncoveredRegimes += 1;
    for (const [y1, y2] of yearRuns(uncovered)) {
      issues.push({
        level,
        file: life.located.file,
        path: life.located.path,
        message: `政权 ${id} 在 ${y1}–${y2} 年存续，但既没有疆域 piece 或借图，也没有在 territory/missing.yaml 标 missing`,
      });
    }
  }
  if (requireNonEmptyLayer && input.pieces.length === 0 && input.missing.length === 0) {
    // release/preview 构建在政权表非空时必须阻断空疆域层；政权表为空时仍可构建。
    const message = options.buildKind
      ? `BUILD_KIND=${options.buildKind} 构建要求疆域层非空：已有 ${input.regimes.length} 个政权，但没有任何疆域 piece 或 missing 标记（907–1368 覆盖检查在 release/preview 构建中为 ERROR）`
      : '疆域层为空：验收要求至少有 1 个疆域 piece 或 missing 标记，且 907–1368 覆盖检查以 ERROR 模式通过';
    issues.push({
      level: 'error',
      file: MISSING_FILE,
      path: '$',
      message,
    });
  }
  if (level === 'warn' && uncoveredRegimes > 0) {
    issues.push({
      level: 'warn',
      file: MISSING_FILE,
      path: '$',
      message: `疆域层为空（没有 piece，也没有 missing 标记）：${uncoveredRegimes} 个政权的存续年份暂无疆域记录（PR10 起为 ERROR）`,
    });
  }

  for (const [id, life] of lives) {
    const shownFlags = shown.get(id);
    const markedFlags = marked.get(id);
    if (!shownFlags || !markedFlags) continue;
    const both: number[] = [];
    for (let index = 0; index < span; index++) {
      if (shownFlags[index] && markedFlags[index]) both.push(lo + index);
    }
    for (const [y1, y2] of yearRuns(both)) {
      issues.push({
        // release 构建下 piece 与 missing 同年为 ERROR，preview/dev 仍 WARN（牵头方 2026-10-25）。
        level: options.buildKind === 'release' ? 'error' : 'warn',
        file: life.located.file,
        path: life.located.path,
        message: `政权 ${id} 在 ${y1}–${y2} 年既有 piece 或借图又标了 missing`,
      });
    }
  }

  const byKey = new Map<string, ValidPiece[]>();
  for (const piece of validPieces) {
    const key = geometryKey(piece.located.value);
    if (key === undefined) continue;
    const group = byKey.get(key);
    if (group) group.push(piece);
    else byKey.set(key, [piece]);
  }
  for (const group of byKey.values()) {
    const exemplars = new Map<string, ValidPiece>();
    for (const piece of group) {
      for (const first of exemplars.values()) {
        if (first.regimeId === piece.regimeId) continue;
        issues.push({
          level: 'error',
          file: piece.located.file,
          path: piece.located.path,
          message: `piece ${first.id}（政权 ${first.regimeId}）与 piece ${piece.id}（政权 ${piece.regimeId}）共用同一几何（借用其他政权的面）`,
        });
      }
      if (!exemplars.has(piece.regimeId)) exemplars.set(piece.regimeId, piece);
    }
  }

  issues.push(...checkDuplicateGeomRefs(input.pieces));

  issues.push(...checkPieceOverlaps(validPieces));
  issues.push(...checkPieceGaps(validPieces));
  issues.push(
    ...checkNorth1111SeamGaps(
      validPieces,
      options.land ?? null,
      options.tanSea ?? null,
      options.seamConcave ?? null,
    ),
  );
  issues.push(...checkCrossRegimeOverlaps(validPieces));

  return issues;
}

/**
 * TR-37（d）门禁：CHGIS 裁前 claim 必须与当前谭图面一致（见 territory-reclip-chgis）。
 * 仓库里缺被裁文件时（测试夹具）跳过。
 */
export function checkCrossRegimeClipClaims(rootDir: string): Issue[] {
  const { rels, claimsRels } = crossRegimeFileRels(CROSS_REGIME_CLIPS);
  const files = new Map<string, PieceCollection>();
  for (const rel of rels) {
    const path = join(rootDir, rel);
    if (!existsSync(path)) {
      if (claimsRels.has(rel)) continue;
      return [];
    }
    files.set(rel, JSON.parse(readFileSync(path, 'utf8')) as PieceCollection);
  }
  const file = CROSS_REGIME_CLIPS[0]?.targetFile ?? '';
  return checkCrossRegimeClipConsistency(files).map((message) => ({
    level: 'error' as const,
    file,
    path: '',
    message,
  }));
}

/** TR-37：北宋 CHGIS 1126 被裁去的易州 / 蔚州 / 应州一带（1125 年底已入金）不得由辽 piece 覆盖。 */
export const SONG_1126_CLIPPED_ID = 'piece:northern-song-chgis-1126';
/** 辽 piece 与该区相交超过此值（km²）即 ERROR。 */
export const SONG_1126_NOT_LIAO_MAX_KM2 = 1;

/**
 * TR-37（b）门禁：1126 年易蔚应一带「留空，待金 1200 补，不画成辽」。被裁区 = 北宋 CHGIS 1126
 * 裁前面（claims 文件）− 当前面；任何 1126 年有效的 regime:khitan-liao piece 与之相交
 * > {@link SONG_1126_NOT_LIAO_MAX_KM2} km² 即报错。找不到 1126 面或其裁前 claim（测试夹具）时跳过。
 */
export function checkSong1126NotLiao(pieces: Located<PieceRecord>[], rootDir: string): Issue[] {
  const target = pieces.find((p) => p.value.props.id === SONG_1126_CLIPPED_ID);
  if (!target) return [];
  const claims = Array.isArray(target.value.props.claims) ? target.value.props.claims : [];
  const claim = claims.find(
    (c): c is Record<string, unknown> =>
      isRecord(c) && c.field === 'geometry' && c.school === 'source',
  );
  const value = claim && isRecord(claim.value) ? claim.value : undefined;
  if (!value || typeof value.file !== 'string' || typeof value.pieceId !== 'string') return [];
  const path = join(rootDir, value.file);
  if (!existsSync(path)) return [];
  const fc = JSON.parse(readFileSync(path, 'utf8')) as {
    features?: { properties?: Record<string, unknown>; geometry?: unknown }[];
  };
  const pre = fc.features?.find((f) => f.properties?.id === value.pieceId)?.geometry;
  if (!pre) return [];
  const reader = new jsts.io.GeoJSONReader();
  const writer = new jsts.io.GeoJSONWriter();
  const clipped = reader.read(pre).difference(reader.read(target.value.geometry));
  if (clipped.isEmpty()) return [];
  const issues: Issue[] = [];
  for (const located of pieces) {
    const props = located.value.props;
    if (props.regimeId !== 'regime:khitan-liao' || !located.value.geometry) continue;
    if (!isInt(props.vf) || !isInt(props.vt) || props.vf > 1126 || props.vt < 1126) continue;
    const inter = clipped.intersection(reader.read(located.value.geometry));
    if (inter.isEmpty()) continue;
    const km2 =
      turfArea({ type: 'Feature', properties: null, geometry: writer.write(inter) as never }) / 1e6;
    if (km2 > SONG_1126_NOT_LIAO_MAX_KM2)
      issues.push({
        level: 'error',
        file: located.file,
        path: located.path,
        message: `辽 piece ${String(props.id)} 在 1126 年覆盖北宋 CHGIS 1126 被裁去的易州 / 蔚州 / 应州一带约 ${km2.toFixed(1)} km²：该地 1125 年底已入金，留空待金 1200 补，不得画成辽（TR-37）`,
      });
  }
  return issues;
}

const KEY_YEAR_BORROW_FILE = 'scripts/lib/territory-borrow.ts';

/**
 * TR-56 / TR-57 门禁：借图配置自洽——政权存在、离散年与年段均为不含 tanYear 的不重复整数、
 * 闭区间、互不重叠、label 非空；政权在 tanYear 存续时必须有可借谭图面。
 */
/** 未列白名单视为整规则覆盖，与任何同年同捐面规则都算重叠；两边都列了且无交集则不算。 */
function borrowWhitelistsOverlap(
  a: readonly string[] | undefined,
  b: readonly string[] | undefined,
): boolean {
  if (!a || !b || a.length === 0 || b.length === 0) return true;
  const other = new Set(b);
  return a.some((id) => other.has(id));
}

export function checkKeyYearBorrows(
  regimes: Located<Record<string, unknown>>[],
  pieces: Located<PieceRecord>[],
  borrows: readonly KeyYearBorrow[] = KEY_YEAR_BORROWS,
): Issue[] {
  const issues: Issue[] = [];
  const pushAt = (file: string, message: string) =>
    issues.push({
      level: 'error',
      file,
      path: file === KEY_YEAR_BORROW_FILE ? 'KEY_YEAR_BORROWS' : '$',
      message,
    });
  const lives = new Map<string, { start: number; end: number }>();
  for (const { value } of regimes) {
    if (typeof value.id === 'string' && isInt(value.start) && isInt(value.end))
      lives.set(value.id, { start: value.start, end: value.end });
  }

  const seenByKey = new Map<
    string,
    { kind: string; label: string; pieceSets: (readonly string[] | undefined)[] }
  >();
  for (const borrow of borrows) {
    const file = borrow.sourceFile ?? KEY_YEAR_BORROW_FILE;
    const push = (message: string) => pushAt(file, message);
    if (!isInt(borrow.tanYear)) push(`借图 tanYear 须为整数，实为 ${String(borrow.tanYear)}`);

    const seenYears = new Set<number>();
    for (const year of borrow.years ?? []) {
      if (!isInt(year)) push(`借图年须为整数，实为 ${String(year)}`);
      else if (year === borrow.tanYear) push(`借图年不得含被借年 ${year}`);
      else if (seenYears.has(year)) push(`借图年 ${year} 重复`);
      seenYears.add(year);
    }

    const windows = [...(borrow.windows ?? [])];
    windows.sort((a, b) => a.from - b.from || a.to - b.to);
    const covered = new Map<number, string>();
    for (const year of seenYears) {
      if (isInt(year)) covered.set(year, `借图年 ${year}`);
    }
    let prev: { from: number; to: number } | undefined;
    for (const window of windows) {
      const label = `${window.from}–${window.to}`;
      if (!isInt(window.from) || !isInt(window.to)) {
        push(`借图年段须为整数闭区间，实为 ${label}`);
        continue;
      }
      if (window.from > window.to) {
        push(`借图年段为空（from ${window.from} > to ${window.to}）`);
        continue;
      }
      if (window.from <= borrow.tanYear && borrow.tanYear <= window.to)
        push(`借图年段 ${label} 不得含被借年 ${borrow.tanYear}`);
      if (prev && window.from <= prev.to) push(`借图年段 ${label} 与 ${prev.from}–${prev.to} 重叠`);
      prev = window;
      for (let year = window.from; year <= window.to; year++) {
        const existing = covered.get(year);
        if (existing) push(`${existing} 与年段 ${label} 重叠`);
        else covered.set(year, `借图年段 ${label}`);
      }
    }

    if ((borrow.label ?? '').trim().length === 0) push('借图须有标注 label（邻年近似说明）');
    // TR-101：借 CHGIS 面只许同政权整面借，不许跨政权或白名单子集。
    if (borrow.source === 'chgis') {
      if (borrow.donorRegimeId !== undefined)
        push('借 CHGIS 面的规则只许同政权借，不得设 donorRegimeId');
      if (borrow.pieceIds !== undefined) push('借 CHGIS 面的同政权规则不得列 pieceIds');
    }

    // 跨规则：同一被借年 + 政权 + 捐面政权不得把同一日历年登记两次。
    // TR-83：同一政权同年可分别借两个捐面政权的面（金 1142 起既借北宋面也借辽面），
    // 两者白名单（pieceIds / 入境年表）不相交，故键里带上捐面政权。
    // TR-89：同一捐面政权的两条规则若都列了 pieceIds 且互不相交，日历年可以重叠
    // （已入面续窗与后窗新面并列）。任一方未列白名单，或白名单相交，仍报重叠。
    if (isInt(borrow.tanYear)) {
      for (const regimeId of borrow.regimeIds) {
        const donorRegime = borrow.donorRegimeId ?? regimeId;
        for (const year of covered.keys()) {
          const key = `${borrow.tanYear}|${borrow.source ?? 'tan'}|${regimeId}|${donorRegime}|${year}`;
          const earlier = seenByKey.get(key);
          const label = covered.get(year) ?? `借图年 ${year}`;
          if (earlier) {
            const conflict = earlier.pieceSets.some((prevIds) =>
              borrowWhitelistsOverlap(prevIds, borrow.pieceIds),
            );
            if (conflict) push(`${label} 与已有 ${earlier.kind} 重叠（${regimeId}）`);
            else earlier.pieceSets.push(borrow.pieceIds);
          } else seenByKey.set(key, { kind: label, label, pieceSets: [borrow.pieceIds] });
        }
      }
    }

    // 政权表里一个借图政权都没有（测试夹具 / 其他时段数据）：配置不适用，跳过政权检查。
    if (!borrow.regimeIds.some((regimeId) => lives.has(regimeId))) continue;
    // TR-61 跨政权借图：捐面政权须在被借年存续、有可借谭图面；显示政权须在表中且不是捐面政权；
    // 白名单（入境年表）为空即整条规则借不到任何面，视为配置错误。
    if (borrow.donorRegimeId !== undefined) {
      const donorRegime = borrow.donorRegimeId;
      const donorLife = lives.get(donorRegime);
      if (!donorLife) push(`借图捐面政权 ${donorRegime} 不在政权表中`);
      else if (!aliveIn(donorLife.start, donorLife.end, borrow.tanYear))
        push(`借图捐面政权 ${donorRegime} 在被借年 ${borrow.tanYear} 不存续`);
      else if (
        !pieces.some(({ value }) => isBorrowableTanPiece(value, donorRegime, borrow.tanYear))
      )
        push(
          `借图捐面政权 ${donorRegime} 没有 vf = vt = ${borrow.tanYear} 且 tracedFrom = tan-atlas 的谭图面可借`,
        );
      for (const regimeId of borrow.regimeIds) {
        if (!lives.has(regimeId)) push(`借图政权 ${regimeId} 不在政权表中`);
        if (regimeId === donorRegime)
          push(`借图政权 ${regimeId} 与捐面政权相同，不应设 donorRegimeId`);
      }
      if (Object.keys(borrow.entryYears ?? {}).length === 0)
        push(
          `跨政权借图（${borrow.regimeIds.join(', ')} 借 ${donorRegime}）须在 borrow-entry-years.yaml 逐面登记，现无登记面`,
        );
      continue;
    }
    for (const regimeId of borrow.regimeIds) {
      const life = lives.get(regimeId);
      if (!life) {
        push(`借图政权 ${regimeId} 不在政权表中`);
        continue;
      }
      if (!aliveIn(life.start, life.end, borrow.tanYear)) {
        push(`借图政权 ${regimeId} 在被借年 ${borrow.tanYear} 不存续`);
        continue;
      }
      if (
        !pieces.some(({ value }) =>
          isBorrowablePiece(value, regimeId, borrow.tanYear, borrow.source),
        )
      )
        push(
          borrow.source === 'chgis'
            ? `借图政权 ${regimeId} 没有 vf = vt = ${borrow.tanYear} 且 tracedFrom = chgis 的 CHGIS 面可借`
            : `借图政权 ${regimeId} 没有 vf = vt = ${borrow.tanYear} 且 tracedFrom = tan-atlas 的谭图面可借`,
        );
    }
  }
  return issues;
}

/** 维基文库已冻结页（wikisource-books.yaml 里带 revid + sha256 的页面）：`书名\u0000页名` → revid。 */
export function loadFrozenWikisourcePages(rootDir: string = ROOT_DIR): Map<string, number> {
  const frozen = new Map<string, number>();
  const filePath = join(rootDir, 'data-src/wikisource-books.yaml');
  if (!existsSync(filePath)) return frozen;
  const result = parseDataFileResult(filePath, rootDir);
  if (result.issue || !Array.isArray(result.data)) return frozen;
  for (const book of result.data) {
    if (!isRecord(book) || typeof book.title !== 'string' || !Array.isArray(book.pages)) continue;
    for (const page of book.pages) {
      if (!isRecord(page) || typeof page.name !== 'string') continue;
      if (typeof page.revid !== 'number' || typeof page.sha256 !== 'string') continue;
      frozen.set(`${book.title}\u0000${page.name}`, page.revid);
    }
  }
  return frozen;
}

/**
 * TR-59：入宋年表每行的 pieceId 须是本 tanYear 某条借图规则该政权可借的谭图面（防拼错后静默整面借出），
 * 同一面不得重复；from 不得晚于 tanYear（否则永不借）；依据须钩到已冻结（revid + sha256）的维基文库页。
 * TR-61：跨政权规则（`donorRegimeId`）的行，pieceId 须是捐面政权的可借谭图面；同一（政权, 面）不得重复；
 * from 不得晚于该政权借图规则登记的最后一年（否则永不借）。
 * TR-62B：可选出年 `to`（半开 [from, to)）须晚于 from，须另带已冻结的 `toCite`（无 to 不得有 toCite）；
 * 同政权规则 to 须晚于谭图年（谭图年该面本属该政权），跨政权规则 to 须晚于该政权借图登记的第一年（否则永不借）。
 */
export function checkBorrowEntryYears(
  pieces: Located<PieceRecord>[],
  borrows: readonly KeyYearBorrow[],
  entries: readonly BorrowEntryYear[],
  frozen: ReadonlyMap<string, number>,
): Issue[] {
  const issues: Issue[] = [];
  const seen = new Set<string>();
  for (const entry of entries) {
    const push = (message: string) =>
      issues.push({ level: 'error', file: BORROW_ENTRY_YEARS_FILE, path: entry.path, message });
    const key = `${entry.tanYear}|${entry.regimeId}|${entry.pieceId}`;
    if (seen.has(key)) push(`入宋年表 ${entry.pieceId} 重复（${entry.tr}）`);
    seen.add(key);
    const rules = borrows.filter(
      (borrow) => borrow.tanYear === entry.tanYear && borrow.regimeIds.includes(entry.regimeId),
    );
    // TR-82：同一政权可有多个捐面政权（金借北宋面与辽面），只看捐面政权确实拥有该面的规则；
    // 一条都没有时报错，其余检查仍按该政权全部规则（与 TR-82 前相同）。
    const owning = rules.filter((borrow) =>
      pieces.some(
        ({ value }) =>
          value.props.id === entry.pieceId &&
          isBorrowableTanPiece(value, borrow.donorRegimeId ?? entry.regimeId, entry.tanYear),
      ),
    );
    const scoped = owning.length > 0 ? owning : rules;
    const crossRules = scoped.filter((borrow) => borrow.donorRegimeId !== undefined);
    const donor = owning.length > 0;
    if (rules.length === 0 || !donor)
      push(
        `入宋年表 ${entry.pieceId} 不是 ${entry.regimeId} 借图规则可借的 ${entry.tanYear} 谭图面（${entry.tr}）`,
      );
    if (crossRules.length === 0) {
      if (entry.from > entry.tanYear)
        push(
          `入宋年表 ${entry.pieceId} 的 from ${entry.from} 晚于谭图年 ${entry.tanYear}（${entry.tr}）`,
        );
    } else {
      const last = Math.max(...crossRules.flatMap((borrow) => configuredBorrowYears(borrow)));
      if (!(entry.from <= last))
        push(
          `入境年表 ${entry.regimeId} ${entry.pieceId} 的 from ${entry.from} 晚于该政权借图登记的最后一年 ${last}，永不借（${entry.tr}）`,
        );
    }
    const revid = frozen.get(`${entry.cite.book}\u0000${entry.cite.page}`);
    if (revid !== entry.cite.revid)
      push(
        `入宋年表 ${entry.pieceId} 的依据 ${entry.cite.book}/${entry.cite.page}@${entry.cite.revid} 未在 wikisource-books.yaml 冻结（${entry.tr}）`,
      );
    // TR-62B 出年：半开 [from, to)。
    if (entry.to === undefined) {
      if (entry.toCite !== undefined)
        push(`入宋年表 ${entry.pieceId} 有 toCite 但未设 to（${entry.tr}）`);
      continue;
    }
    const to = entry.to;
    if (!(to > entry.from))
      push(
        `入宋年表 ${entry.pieceId} 的 to ${to} 须晚于 from ${entry.from}（半开 [from, to) 为空）（${entry.tr}）`,
      );
    if (crossRules.length === 0) {
      if (!(to > entry.tanYear))
        push(
          `入宋年表 ${entry.pieceId} 的 to ${to} 不晚于谭图年 ${entry.tanYear}，与谭图年该面属 ${entry.regimeId} 矛盾（${entry.tr}）`,
        );
    } else {
      const first = Math.min(...crossRules.flatMap((borrow) => configuredBorrowYears(borrow)));
      if (!(to > first))
        push(
          `入境年表 ${entry.regimeId} ${entry.pieceId} 的 to ${to} 不晚于该政权借图登记的第一年 ${first}，永不借（${entry.tr}）`,
        );
    }
    if (entry.toCite === undefined) {
      push(`入宋年表 ${entry.pieceId} 设了 to ${to} 但缺出年依据 toCite（${entry.tr}）`);
    } else {
      const toRevid = frozen.get(`${entry.toCite.book}\u0000${entry.toCite.page}`);
      if (toRevid !== entry.toCite.revid)
        push(
          `入宋年表 ${entry.pieceId} 的出年依据 ${entry.toCite.book}/${entry.toCite.page}@${entry.toCite.revid} 未在 wikisource-books.yaml 冻结（${entry.tr}）`,
        );
    }
  }
  return issues;
}

export function validateTerritory(
  rootDir: string = ROOT_DIR,
  options: { strictCoverage?: boolean; env?: NodeJS.ProcessEnv } = {},
): Issue[] {
  const buildStrict = options.env ? territoryStrictForBuild(options.env) : false;
  const regimes = loadRegimes(rootDir);
  const pieces = loadTerritoryPieces(rootDir);
  const missing = loadMissingMarks(rootDir);
  const capitals = loadCapitals(rootDir);
  const places = loadPlaces(rootDir);
  const tribal = loadTribalAreas(rootDir);
  const loadedWindows = allBorrowRules(rootDir);
  const borrowRules = loadedWindows.rules;
  const territoryIssues = checkTerritory(
    {
      regimes: regimes.items,
      pieces: pieces.items,
      missing: missing.items,
      capitals: capitals.items,
      places: places.items,
      tribal: tribal.items,
    },
    undefined,
    {
      strictCoverage: options.strictCoverage === true || buildStrict,
      requireNonEmptyLayer:
        options.strictCoverage === true || (buildStrict && regimes.items.length > 0),
      strictCapitals: buildStrict,
      buildKind: buildStrict && options.env ? options.env.BUILD_KIND : undefined,
      land: loadSeamLand(rootDir),
      tanSea: loadSeamTanSea(rootDir),
      seamConcave: loadSeamConcave(rootDir),
      borrows: borrowRules,
    },
  );
  const tanIssues = checkTanAtlasPieces(pieces.items, rootDir);
  const clippedByTanYearIssues = checkClippedByTanYear(pieces.items);
  const claimIssues = checkPieceClaims(pieces.items, rootDir);
  const reclipIssues = checkCrossRegimeClipClaims(rootDir);
  const assemblyIssues = checkTanAssemblyPriority(pieces.items, rootDir);
  const vertexProvenanceIssues = checkCctsVertexProvenance(pieces.items, rootDir);
  const song1126Issues = checkSong1126NotLiao(pieces.items, rootDir);
  const borrowIssues = [
    ...checkKeyYearBorrows(regimes.items, pieces.items, borrowRules),
    ...checkBorrowEntryYears(
      pieces.items,
      borrowRules,
      loadedWindows.entries,
      loadFrozenWikisourcePages(rootDir),
    ),
  ];
  return [
    ...regimes.issues,
    ...pieces.issues,
    ...missing.issues,
    ...capitals.issues,
    ...places.issues,
    ...tribal.issues,
    ...territoryIssues,
    ...tanIssues,
    ...clippedByTanYearIssues,
    ...claimIssues,
    ...reclipIssues,
    ...assemblyIssues,
    ...vertexProvenanceIssues,
    ...song1126Issues,
    ...loadedWindows.issues,
    ...borrowIssues,
  ];
}

export function main(): void {
  reportIssues('territory', validateTerritory(ROOT_DIR, { env: process.env }));
}

if (isMain(import.meta.url)) main();
