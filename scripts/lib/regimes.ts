import { existsSync } from 'node:fs';
import { basename, extname, join, sep } from 'node:path';
import {
  ROOT_DIR,
  displayPath,
  findContentEntities,
  isRecord,
  parseDataFileResult,
  walkFiles,
} from './io';
import type { Issue } from './issues';

export const REGIMES_DIR = 'data-src/regimes';
export const TERRITORY_DIR = 'data-src/regimes/territory';
export const EXCLUDED_FILE = 'data-src/regimes/excluded.yaml';
export const PENDING_FILE = 'data-src/regimes/pending.yaml';
export const DATA_TABLE_FILE = 'data-src/regimes/data-table.yaml';
export const MISSING_FILE = 'data-src/regimes/territory/missing.yaml';
export const CAPITALS_FILE = 'data-src/regimes/territory/capitals.yaml';
export const PLACES_FILE = 'data-src/regimes/territory/places.yaml';
export const TRIBAL_FILE = 'data-src/regimes/tribal-areas.geojson';

export const CONFIDENCE_LEVELS = ['high', 'medium', 'low'] as const;
export const ALLOWED_TRACED_FROM = [
  'naturalearth',
  'hydrosheds',
  'pd-historic-map',
  'dem-hillshade',
  'tan-atlas',
  'chgis',
  'cliopatria',
  'historical-basemaps',
] as const;

const REGIME_EXTENSIONS = new Set(['.yaml', '.yml', '.json']);
const TERRITORY_EXTENSIONS = new Set(['.geojson', '.json', '.yaml', '.yml']);
const EXCLUDED_KEYS = new Set(['ddbcDynastyId', 'regimeId', 'name', 'reason']);
const PENDING_KEYS = new Set(['ddbcDynastyId', 'regimeId', 'reason', 'plannedPr']);
const DATA_TABLE_KEYS = new Set(['regimeId', 'name', 'group', 'ddbcDynastyId']);
const MISSING_KEYS = new Set(['regimeId', 'from', 'to', 'note']);
const CAPITAL_KEYS = new Set([
  'id',
  'regimeId',
  'settlementId',
  'name',
  'from',
  'to',
  'lng',
  'lat',
  'confidence',
  'note',
  'modernName',
  'sources',
]);

export const PLACE_KEYS = new Set([
  'id',
  'lng',
  'lat',
  'confidence',
  'note',
  'names',
  'coordSources',
  'aliases',
  'distinctFrom',
]);

export function displayEnd(start: number, end: number): number {
  return end + 1;
}

export function aliveIn(start: number, end: number, year: number): boolean {
  return start <= year && year < displayEnd(start, end);
}

export interface Located<T> {
  value: T;
  file: string;
  path: string;
}

export interface LoadResult<T> {
  items: Located<T>[];
  issues: Issue[];
}

export interface PieceRecord {
  props: Record<string, unknown>;
  geometry?: unknown;
}

export interface ExcludedDynasty {
  ddbcDynastyId?: string;
  regimeId?: string;
  name: string;
  reason: string;
}

export interface PendingDynasty {
  ddbcDynastyId?: string;
  regimeId?: string;
  reason: string;
  plannedPr: string;
}

export interface DataTableEntry {
  regimeId: string;
  name: string;
  group: string;
  ddbcDynastyId?: string;
}

export interface MissingMark {
  regimeId: string;
  from: number;
  to: number;
  note?: string;
}

export interface CapitalPoint {
  id: string;
  regimeId: string;
  settlementId: string;
  name: string;
  from: number;
  to: number;
  lng: number;
  lat: number;
  confidence: string;
  note?: string;
  /** TR-96：今地名备注（如「今河南开封市」），地图悬停 / 点击都城点时与「今址近似」一并显示。 */
  modernName?: string;
  sources: Record<string, unknown>[];
}

export interface PlaceName {
  name: string;
  from: number;
  to: number;
  sources: Record<string, unknown>[];
}

export interface PlaceDistinctFrom {
  id: string;
  reason: string;
}

export interface Place {
  id: string;
  lng: number;
  lat: number;
  confidence: string;
  names: PlaceName[];
  coordSources: Record<string, unknown>[];
  note?: string;
  aliases?: string[];
  distinctFrom?: PlaceDistinctFrom[];
}

export interface TribalRecord {
  props: Record<string, unknown>;
  geometry?: unknown;
}

function isWithinDir(filePath: string, dir: string): boolean {
  return filePath === dir || filePath.startsWith(`${dir}${sep}`);
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function integer(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value);
}

function finiteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function fieldIssue(file: string, index: number, field: string, message: string): Issue {
  return {
    level: 'error',
    file,
    path: `$[${index}].${field}`,
    message,
  };
}

function elementIssue(file: string, index: number, message: string): Issue {
  return {
    level: 'error',
    file,
    path: `$[${index}]`,
    message,
  };
}

export function loadRegimes(rootDir: string = ROOT_DIR): LoadResult<Record<string, unknown>> {
  const items: Located<Record<string, unknown>>[] = [];
  const issues: Issue[] = [];
  const territoryDir = join(rootDir, TERRITORY_DIR);
  const excludedPath = join(rootDir, EXCLUDED_FILE);
  const pendingPath = join(rootDir, PENDING_FILE);
  const dataTablePath = join(rootDir, DATA_TABLE_FILE);
  const seen = new Set<string>();

  for (const filePath of walkFiles(join(rootDir, REGIMES_DIR))) {
    if (!REGIME_EXTENSIONS.has(extname(filePath).toLowerCase())) continue;
    if (
      isWithinDir(filePath, territoryDir) ||
      filePath === excludedPath ||
      filePath === pendingPath ||
      filePath === dataTablePath
    )
      continue;

    const result = parseDataFileResult(filePath, rootDir);
    if (result.issue) {
      issues.push(result.issue);
      continue;
    }

    const file = displayPath(filePath, rootDir);
    for (const found of findContentEntities(result.data, file)) {
      if (found.entity.type !== 'regime') continue;
      items.push({ value: found.entity, file: found.file, path: found.path });

      const id = found.entity.id;
      if (typeof id !== 'string') continue;
      if (seen.has(id)) {
        issues.push({
          level: 'error',
          file,
          path: found.path,
          message: `政权 id 重复：${id}`,
        });
      } else {
        seen.add(id);
      }
    }
  }

  return { items, issues };
}

export function loadTerritoryPieces(rootDir: string = ROOT_DIR): LoadResult<PieceRecord> {
  const items: Located<PieceRecord>[] = [];
  const issues: Issue[] = [];
  const missingPath = join(rootDir, MISSING_FILE);
  const capitalsName = basename(CAPITALS_FILE);
  const placesName = basename(PLACES_FILE);
  const seen = new Set<string>();

  for (const filePath of walkFiles(join(rootDir, TERRITORY_DIR))) {
    const extension = extname(filePath).toLowerCase();
    if (!TERRITORY_EXTENSIONS.has(extension)) continue;
    if (filePath === missingPath) continue;
    if (basename(filePath) === capitalsName) continue;
    // membership YAML and upstream ARCHIVE are dissolve inputs, not pieces
    if (filePath.includes(`${sep}membership${sep}`) || filePath.endsWith(`${sep}membership`))
      continue;
    if (filePath.includes(`${sep}upstream${sep}`) || filePath.endsWith(`${sep}upstream`)) continue;
    if (basename(filePath) === placesName) continue;

    const result = parseDataFileResult(filePath, rootDir);
    if (result.issue) {
      issues.push(result.issue);
      continue;
    }

    const file = displayPath(filePath, rootDir);
    const located: Located<PieceRecord>[] = [];

    const data = result.data;

    if (isRecord(data) && data.type === 'FeatureCollection' && Array.isArray(data.features)) {
      data.features.forEach((feature, index) => {
        if (!isRecord(feature) || !isRecord(feature.properties)) {
          issues.push({
            level: 'error',
            file,
            path: `$.features[${index}]`,
            message: 'feature 缺少 properties',
          });
          return;
        }
        const props = feature.properties;
        if (props.type !== 'territory-piece') {
          issues.push({
            level: 'error',
            file,
            path: `$.features[${index}].properties.type`,
            message: `feature 的 properties.type 必须是 territory-piece，实际为 ${String(props.type)}`,
          });
          return;
        }
        located.push({
          value: { props, geometry: feature.geometry },
          file,
          path: `$.features[${index}].properties`,
        });
      });
    } else if (extension === '.geojson') {
      issues.push({
        level: 'error',
        file,
        path: '$',
        message: `${file} 不是 GeoJSON FeatureCollection`,
      });
    } else {
      for (const found of findContentEntities(result.data, file)) {
        if (found.entity.type !== 'territory-piece') continue;
        located.push({ value: { props: found.entity }, file: found.file, path: found.path });
      }
    }

    for (const item of located) {
      items.push(item);
      const id = item.value.props.id;
      if (typeof id !== 'string') continue;
      if (seen.has(id)) {
        issues.push({
          level: 'error',
          file,
          path: item.path,
          message: `疆域 piece id 重复：${id}`,
        });
      } else {
        seen.add(id);
      }
    }
  }

  return { items, issues };
}

interface ListFile {
  file: string;
  items?: unknown[];
  issues: Issue[];
}

function loadListFile(rootDir: string, relativePath: string): ListFile {
  const filePath = join(rootDir, relativePath);
  const file = displayPath(filePath, rootDir);
  if (!existsSync(filePath)) return { file, issues: [] };

  const result = parseDataFileResult(filePath, rootDir);
  if (result.issue) return { file, issues: [result.issue] };
  if (result.data === null || result.data === undefined) return { file, items: [], issues: [] };
  if (!Array.isArray(result.data)) {
    return {
      file,
      issues: [{ level: 'error', file, path: '$', message: `${file} 顶层必须是列表` }],
    };
  }
  return { file, items: result.data, issues: [] };
}

export function loadExcluded(rootDir: string = ROOT_DIR): LoadResult<ExcludedDynasty> {
  const { file, items, issues } = loadListFile(rootDir, EXCLUDED_FILE);
  const located: Located<ExcludedDynasty>[] = [];
  const seenDdbc = new Set<string>();
  const seenRegime = new Set<string>();

  (items ?? []).forEach((raw, index) => {
    if (!isRecord(raw)) {
      issues.push(elementIssue(file, index, '条目必须是对象'));
      return;
    }

    let ok = true;
    let ddbcDynastyId: string | undefined;
    let regimeId: string | undefined;
    const hasDdbc = raw.ddbcDynastyId !== undefined && raw.ddbcDynastyId !== null;
    const hasRegime = raw.regimeId !== undefined && raw.regimeId !== null;

    if (hasDdbc === hasRegime) {
      issues.push(
        elementIssue(
          file,
          index,
          hasDdbc
            ? '条目不能同时包含 ddbcDynastyId 与 regimeId'
            : '条目必须包含 ddbcDynastyId 或 regimeId 之一',
        ),
      );
      ok = false;
    }

    if (hasDdbc) {
      const rawId = raw.ddbcDynastyId;
      if (typeof rawId === 'number' && Number.isFinite(rawId)) {
        ddbcDynastyId = String(rawId);
      } else if (nonEmptyString(rawId)) {
        ddbcDynastyId = rawId;
      } else {
        issues.push(
          fieldIssue(file, index, 'ddbcDynastyId', 'ddbcDynastyId 必须是非空字符串或数字'),
        );
        ok = false;
      }
    }

    if (hasRegime) {
      if (nonEmptyString(raw.regimeId)) {
        regimeId = raw.regimeId;
      } else {
        issues.push(fieldIssue(file, index, 'regimeId', 'regimeId 必须是非空字符串'));
        ok = false;
      }
    }

    if (!nonEmptyString(raw.name)) {
      issues.push(fieldIssue(file, index, 'name', 'name 必须是非空字符串'));
      ok = false;
    }
    if (!nonEmptyString(raw.reason)) {
      issues.push(fieldIssue(file, index, 'reason', 'reason 必须是非空字符串'));
      ok = false;
    }

    for (const key of Object.keys(raw)) {
      if (EXCLUDED_KEYS.has(key)) continue;
      issues.push(fieldIssue(file, index, key, `未知字段：${key}`));
      ok = false;
    }

    if (!ok) return;

    if (ddbcDynastyId !== undefined) {
      if (seenDdbc.has(ddbcDynastyId)) {
        issues.push(
          fieldIssue(file, index, 'ddbcDynastyId', `DDBC 政权 id 重复：${ddbcDynastyId}`),
        );
      } else {
        seenDdbc.add(ddbcDynastyId);
      }
    }

    if (regimeId !== undefined) {
      if (seenRegime.has(regimeId)) {
        issues.push(fieldIssue(file, index, 'regimeId', `regimeId 重复：${regimeId}`));
      } else {
        seenRegime.add(regimeId);
      }
    }

    const value: ExcludedDynasty = {
      name: raw.name as string,
      reason: raw.reason as string,
    };
    if (ddbcDynastyId !== undefined) value.ddbcDynastyId = ddbcDynastyId;
    if (regimeId !== undefined) value.regimeId = regimeId;

    located.push({ value, file, path: `$[${index}]` });
  });

  return { items: located, issues };
}

export function loadPending(rootDir: string = ROOT_DIR): LoadResult<PendingDynasty> {
  const { file, items, issues } = loadListFile(rootDir, PENDING_FILE);
  const located: Located<PendingDynasty>[] = [];
  const seenDdbc = new Set<string>();
  const seenRegime = new Set<string>();

  (items ?? []).forEach((raw, index) => {
    if (!isRecord(raw)) {
      issues.push(elementIssue(file, index, '条目必须是对象'));
      return;
    }

    let ok = true;
    let ddbcDynastyId: string | undefined;
    let regimeId: string | undefined;
    const hasDdbc = raw.ddbcDynastyId !== undefined && raw.ddbcDynastyId !== null;
    const hasRegime = raw.regimeId !== undefined && raw.regimeId !== null;

    if (hasDdbc === hasRegime) {
      issues.push(
        elementIssue(
          file,
          index,
          hasDdbc
            ? '条目不能同时包含 ddbcDynastyId 与 regimeId'
            : '条目必须包含 ddbcDynastyId 或 regimeId 之一',
        ),
      );
      ok = false;
    }

    if (hasDdbc) {
      const rawId = raw.ddbcDynastyId;
      if (typeof rawId === 'number' && Number.isFinite(rawId)) {
        ddbcDynastyId = String(rawId);
      } else if (nonEmptyString(rawId)) {
        ddbcDynastyId = rawId;
      } else {
        issues.push(
          fieldIssue(file, index, 'ddbcDynastyId', 'ddbcDynastyId 必须是非空字符串或数字'),
        );
        ok = false;
      }
    }

    if (hasRegime) {
      if (nonEmptyString(raw.regimeId)) {
        regimeId = raw.regimeId;
      } else {
        issues.push(fieldIssue(file, index, 'regimeId', 'regimeId 必须是非空字符串'));
        ok = false;
      }
    }

    if (!nonEmptyString(raw.reason)) {
      issues.push(fieldIssue(file, index, 'reason', 'reason 必须是非空字符串'));
      ok = false;
    }
    if (!nonEmptyString(raw.plannedPr)) {
      issues.push(fieldIssue(file, index, 'plannedPr', 'plannedPr 必须是非空字符串'));
      ok = false;
    }

    for (const key of Object.keys(raw)) {
      if (PENDING_KEYS.has(key)) continue;
      issues.push(fieldIssue(file, index, key, `未知字段：${key}`));
      ok = false;
    }

    if (!ok) return;

    if (ddbcDynastyId !== undefined) {
      if (seenDdbc.has(ddbcDynastyId)) {
        issues.push(
          fieldIssue(file, index, 'ddbcDynastyId', `DDBC 政权 id 重复：${ddbcDynastyId}`),
        );
      } else {
        seenDdbc.add(ddbcDynastyId);
      }
    }

    if (regimeId !== undefined) {
      if (seenRegime.has(regimeId)) {
        issues.push(fieldIssue(file, index, 'regimeId', `regimeId 重复：${regimeId}`));
      } else {
        seenRegime.add(regimeId);
      }
    }

    const value: PendingDynasty = {
      reason: raw.reason as string,
      plannedPr: raw.plannedPr as string,
    };
    if (ddbcDynastyId !== undefined) value.ddbcDynastyId = ddbcDynastyId;
    if (regimeId !== undefined) value.regimeId = regimeId;

    located.push({ value, file, path: `$[${index}]` });
  });

  return { items: located, issues };
}

export function loadDataTable(rootDir: string = ROOT_DIR): LoadResult<DataTableEntry> {
  const { file, items, issues } = loadListFile(rootDir, DATA_TABLE_FILE);
  const located: Located<DataTableEntry>[] = [];
  const seen = new Set<string>();

  (items ?? []).forEach((raw, index) => {
    if (!isRecord(raw)) {
      issues.push(elementIssue(file, index, '条目必须是对象'));
      return;
    }

    let ok = true;
    if (!nonEmptyString(raw.regimeId)) {
      issues.push(fieldIssue(file, index, 'regimeId', 'regimeId 必须是非空字符串'));
      ok = false;
    }
    if (!nonEmptyString(raw.name)) {
      issues.push(fieldIssue(file, index, 'name', 'name 必须是非空字符串'));
      ok = false;
    }
    if (!nonEmptyString(raw.group)) {
      issues.push(fieldIssue(file, index, 'group', 'group 必须是非空字符串'));
      ok = false;
    }

    let ddbcDynastyId: string | undefined;
    if (raw.ddbcDynastyId !== undefined && raw.ddbcDynastyId !== null) {
      const rawId = raw.ddbcDynastyId;
      if (typeof rawId === 'number' && Number.isFinite(rawId)) {
        ddbcDynastyId = String(rawId);
      } else if (nonEmptyString(rawId)) {
        ddbcDynastyId = rawId;
      } else {
        issues.push(
          fieldIssue(file, index, 'ddbcDynastyId', 'ddbcDynastyId 必须是非空字符串或数字'),
        );
        ok = false;
      }
    }

    for (const key of Object.keys(raw)) {
      if (DATA_TABLE_KEYS.has(key)) continue;
      issues.push(fieldIssue(file, index, key, `未知字段：${key}`));
      ok = false;
    }

    if (!ok) return;

    const regimeId = raw.regimeId as string;
    if (seen.has(regimeId)) {
      issues.push(fieldIssue(file, index, 'regimeId', `regimeId 重复：${regimeId}`));
    } else {
      seen.add(regimeId);
    }

    const value: DataTableEntry = {
      regimeId,
      name: raw.name as string,
      group: raw.group as string,
    };
    if (ddbcDynastyId !== undefined) value.ddbcDynastyId = ddbcDynastyId;

    located.push({ value, file, path: `$[${index}]` });
  });

  return { items: located, issues };
}

export function loadMissingMarks(rootDir: string = ROOT_DIR): LoadResult<MissingMark> {
  const { file, items, issues } = loadListFile(rootDir, MISSING_FILE);
  const located: Located<MissingMark>[] = [];

  (items ?? []).forEach((raw, index) => {
    if (!isRecord(raw)) {
      issues.push(elementIssue(file, index, '条目必须是对象'));
      return;
    }

    let ok = true;
    if (!nonEmptyString(raw.regimeId)) {
      issues.push(fieldIssue(file, index, 'regimeId', 'regimeId 必须是非空字符串'));
      ok = false;
    }
    if (!integer(raw.from)) {
      issues.push(fieldIssue(file, index, 'from', 'from 必须是整数'));
      ok = false;
    }
    if (!integer(raw.to)) {
      issues.push(fieldIssue(file, index, 'to', 'to 必须是整数'));
      ok = false;
    }
    if (integer(raw.from) && integer(raw.to) && raw.from > raw.to) {
      issues.push(fieldIssue(file, index, 'from', 'from 不能大于 to'));
      ok = false;
    }
    if (raw.note !== undefined && typeof raw.note !== 'string') {
      issues.push(fieldIssue(file, index, 'note', 'note 必须是字符串'));
      ok = false;
    }

    for (const key of Object.keys(raw)) {
      if (MISSING_KEYS.has(key)) continue;
      issues.push(fieldIssue(file, index, key, `未知字段：${key}`));
      ok = false;
    }

    if (!ok) return;

    const value: MissingMark = {
      regimeId: raw.regimeId as string,
      from: raw.from as number,
      to: raw.to as number,
    };
    if (typeof raw.note === 'string') value.note = raw.note;

    located.push({ value, file, path: `$[${index}]` });
  });

  return { items: located, issues };
}

export function loadCapitals(rootDir: string = ROOT_DIR): LoadResult<CapitalPoint> {
  const { file, items, issues } = loadListFile(rootDir, CAPITALS_FILE);
  const located: Located<CapitalPoint>[] = [];

  (items ?? []).forEach((raw, index) => {
    if (!isRecord(raw)) {
      issues.push(elementIssue(file, index, '条目必须是对象'));
      return;
    }

    let ok = true;
    if (!nonEmptyString(raw.id)) {
      issues.push(fieldIssue(file, index, 'id', 'id 必须是非空字符串'));
      ok = false;
    }
    if (!nonEmptyString(raw.regimeId)) {
      issues.push(fieldIssue(file, index, 'regimeId', 'regimeId 必须是非空字符串'));
      ok = false;
    }
    if (!nonEmptyString(raw.settlementId)) {
      issues.push(fieldIssue(file, index, 'settlementId', 'settlementId 必须是非空字符串'));
      ok = false;
    }
    if (!nonEmptyString(raw.name)) {
      issues.push(fieldIssue(file, index, 'name', 'name 必须是非空字符串'));
      ok = false;
    }
    if (!integer(raw.from)) {
      issues.push(fieldIssue(file, index, 'from', 'from 必须是整数'));
      ok = false;
    }
    if (!integer(raw.to)) {
      issues.push(fieldIssue(file, index, 'to', 'to 必须是整数'));
      ok = false;
    }
    if (!finiteNumber(raw.lng)) {
      issues.push(fieldIssue(file, index, 'lng', 'lng 必须是有限数字'));
      ok = false;
    }
    if (!finiteNumber(raw.lat)) {
      issues.push(fieldIssue(file, index, 'lat', 'lat 必须是有限数字'));
      ok = false;
    }
    if (typeof raw.confidence !== 'string') {
      issues.push(fieldIssue(file, index, 'confidence', 'confidence 必须是字符串'));
      ok = false;
    }
    if (raw.note !== undefined && typeof raw.note !== 'string') {
      issues.push(fieldIssue(file, index, 'note', 'note 必须是字符串'));
      ok = false;
    }
    if (raw.modernName !== undefined && !nonEmptyString(raw.modernName)) {
      issues.push(fieldIssue(file, index, 'modernName', 'modernName 必须是非空字符串'));
      ok = false;
    }
    if (!Array.isArray(raw.sources) || !raw.sources.every(isRecord)) {
      issues.push(fieldIssue(file, index, 'sources', 'sources 必须是对象数组'));
      ok = false;
    }

    for (const key of Object.keys(raw)) {
      if (CAPITAL_KEYS.has(key)) continue;
      issues.push(fieldIssue(file, index, key, `都城记录含未知字段 ${key}`));
      ok = false;
    }

    if (!ok) return;

    const value: CapitalPoint = {
      id: raw.id as string,
      regimeId: raw.regimeId as string,
      settlementId: raw.settlementId as string,
      name: raw.name as string,
      from: raw.from as number,
      to: raw.to as number,
      lng: raw.lng as number,
      lat: raw.lat as number,
      confidence: raw.confidence as string,
      sources: raw.sources as Record<string, unknown>[],
    };
    if (typeof raw.note === 'string') value.note = raw.note;
    if (typeof raw.modernName === 'string') value.modernName = raw.modernName;

    located.push({ value, file, path: `$[${index}]` });
  });

  return { items: located, issues };
}

export function loadPlaces(rootDir: string = ROOT_DIR): LoadResult<Place> {
  const { file, items, issues } = loadListFile(rootDir, PLACES_FILE);
  const located: Located<Place>[] = [];

  (items ?? []).forEach((raw, index) => {
    if (!isRecord(raw)) {
      issues.push(elementIssue(file, index, '条目必须是对象'));
      return;
    }

    let ok = true;
    if (!nonEmptyString(raw.id)) {
      issues.push(fieldIssue(file, index, 'id', 'id 必须是非空字符串'));
      ok = false;
    } else if (!/^settlement:[a-z0-9-]+$/.test(raw.id)) {
      issues.push(fieldIssue(file, index, 'id', `地点 id 不符合格式：${raw.id}`));
      ok = false;
    }
    if (!finiteNumber(raw.lng)) {
      issues.push(fieldIssue(file, index, 'lng', 'lng 必须是有限数字'));
      ok = false;
    }
    if (!finiteNumber(raw.lat)) {
      issues.push(fieldIssue(file, index, 'lat', 'lat 必须是有限数字'));
      ok = false;
    }
    if (!nonEmptyString(raw.confidence)) {
      issues.push(fieldIssue(file, index, 'confidence', 'confidence 必须是非空字符串'));
      ok = false;
    }
    if (raw.note !== undefined && typeof raw.note !== 'string') {
      issues.push(fieldIssue(file, index, 'note', 'note 必须是字符串'));
      ok = false;
    }
    if (!Array.isArray(raw.coordSources) || !raw.coordSources.every(isRecord)) {
      issues.push(fieldIssue(file, index, 'coordSources', 'coordSources 必须是对象数组'));
      ok = false;
    }
    if (!Array.isArray(raw.names) || raw.names.length === 0) {
      issues.push(fieldIssue(file, index, 'names', 'names 必须是非空对象数组'));
      ok = false;
    } else {
      raw.names.forEach((entry, nameIndex) => {
        if (!isRecord(entry)) {
          issues.push(fieldIssue(file, index, `names[${nameIndex}]`, '名称条目必须是对象'));
          ok = false;
          return;
        }
        if (!nonEmptyString(entry.name)) {
          issues.push(fieldIssue(file, index, `names[${nameIndex}].name`, 'name 必须是非空字符串'));
          ok = false;
        }
        if (!integer(entry.from)) {
          issues.push(fieldIssue(file, index, `names[${nameIndex}].from`, 'from 必须是整数'));
          ok = false;
        }
        if (!integer(entry.to)) {
          issues.push(fieldIssue(file, index, `names[${nameIndex}].to`, 'to 必须是整数'));
          ok = false;
        }
        if (integer(entry.from) && integer(entry.to) && entry.from > entry.to) {
          issues.push(fieldIssue(file, index, `names[${nameIndex}].from`, 'from 不能大于 to'));
          ok = false;
        }
        if (!Array.isArray(entry.sources) || !entry.sources.every(isRecord)) {
          issues.push(
            fieldIssue(file, index, `names[${nameIndex}].sources`, 'sources 必须是对象数组'),
          );
          ok = false;
        }
        for (const key of Object.keys(entry)) {
          if (key === 'name' || key === 'from' || key === 'to' || key === 'sources') continue;
          issues.push(
            fieldIssue(file, index, `names[${nameIndex}].${key}`, `名称记录含未知字段 ${key}`),
          );
          ok = false;
        }
      });
    }
    if (raw.aliases !== undefined) {
      if (!Array.isArray(raw.aliases) || !raw.aliases.every(nonEmptyString)) {
        issues.push(fieldIssue(file, index, 'aliases', 'aliases 必须是非空字符串数组'));
        ok = false;
      }
    }
    if (raw.distinctFrom !== undefined) {
      if (!Array.isArray(raw.distinctFrom) || !raw.distinctFrom.every(isRecord)) {
        issues.push(fieldIssue(file, index, 'distinctFrom', 'distinctFrom 必须是对象数组'));
        ok = false;
      } else {
        raw.distinctFrom.forEach((entry, distinctIndex) => {
          if (!nonEmptyString(entry.id)) {
            issues.push(
              fieldIssue(file, index, `distinctFrom[${distinctIndex}].id`, 'id 必须是非空字符串'),
            );
            ok = false;
          }
          if (!nonEmptyString(entry.reason)) {
            issues.push(
              fieldIssue(
                file,
                index,
                `distinctFrom[${distinctIndex}].reason`,
                'reason 必须是非空字符串',
              ),
            );
            ok = false;
          }
          for (const key of Object.keys(entry)) {
            if (key === 'id' || key === 'reason') continue;
            issues.push(
              fieldIssue(
                file,
                index,
                `distinctFrom[${distinctIndex}].${key}`,
                `distinctFrom 记录含未知字段 ${key}`,
              ),
            );
            ok = false;
          }
        });
      }
    }

    for (const key of Object.keys(raw)) {
      if (PLACE_KEYS.has(key)) continue;
      issues.push(fieldIssue(file, index, key, `地点记录含未知字段 ${key}`));
      ok = false;
    }

    if (!ok) return;

    const value: Place = {
      id: raw.id as string,
      lng: raw.lng as number,
      lat: raw.lat as number,
      confidence: raw.confidence as string,
      names: raw.names as PlaceName[],
      coordSources: raw.coordSources as Record<string, unknown>[],
    };
    if (typeof raw.note === 'string') value.note = raw.note;
    if (Array.isArray(raw.aliases)) value.aliases = raw.aliases as string[];
    if (Array.isArray(raw.distinctFrom))
      value.distinctFrom = raw.distinctFrom as PlaceDistinctFrom[];

    located.push({ value, file, path: `$[${index}]` });
  });

  return { items: located, issues };
}

export function loadTribalAreas(rootDir: string = ROOT_DIR): LoadResult<TribalRecord> {
  const items: Located<TribalRecord>[] = [];
  const issues: Issue[] = [];
  const filePath = join(rootDir, TRIBAL_FILE);
  if (!existsSync(filePath)) return { items, issues };

  const result = parseDataFileResult(filePath, rootDir);
  if (result.issue) return { items, issues: [result.issue] };

  const file = displayPath(filePath, rootDir);
  const data = result.data;
  if (!isRecord(data) || data.type !== 'FeatureCollection' || !Array.isArray(data.features)) {
    issues.push({
      level: 'error',
      file,
      path: '$',
      message: `${file} 不是 GeoJSON FeatureCollection`,
    });
    return { items, issues };
  }

  data.features.forEach((feature, index) => {
    if (!isRecord(feature) || feature.type !== 'Feature') {
      issues.push({
        level: 'error',
        file,
        path: `$.features[${index}]`,
        message: 'feature 必须是 type: Feature',
      });
      return;
    }
    if (!isRecord(feature.properties)) {
      issues.push({
        level: 'error',
        file,
        path: `$.features[${index}]`,
        message: 'feature 缺少 properties',
      });
      return;
    }
    items.push({
      value: { props: feature.properties, geometry: feature.geometry },
      file,
      path: `$.features[${index}]`,
    });
  });

  return { items, issues };
}
