/**
 * Island representative-point sources and standard names (DATA §1.3). The
 * authority gate cross-checks islands.yaml against the announcements, baseline
 * declarations and archived snapshots registered here.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { booleanPointInPolygon, distance, pointToPolygonDistance } from '@turf/turf';
import type { Feature, MultiPolygon, Polygon } from 'geojson';
import type { BaselinesFile } from './baselines';
import {
  ISLANDS_FILE,
  SCS_ARCHIPELAGOS,
  islandRing,
  type Dash9Feature,
  type IslandEntry,
  type ScsArchipelago,
} from './basemap';
import { ROOT_DIR, isRecord, parseDataFileResult } from './io';
import type { Issue } from './issues';

export const ISLAND_SOURCES_FILE = join('data-src', 'basemap', 'island-sources.yaml');

export const ISLAND_SOURCE_HOSTS = [
  'www.gov.cn',
  'www.mfa.gov.cn',
  'www.fmprc.gov.cn',
  'www.mnr.gov.cn',
  'www.mca.gov.cn',
] as const;

export const STANDARD_MAP_HOSTS = ['bzdt.ch.mnr.gov.cn'] as const;

/** 外国/外国拼写岛名（大小写不敏感子串），不得出现在中国标准地名或代表点来源中。 */
export const FOREIGN_ISLAND_NAMES = [
  '尖阁',
  '尖閣',
  'senkaku',
  '魚釣',
  '鱼钓岛',
  'uotsuri',
  '久场岛',
  '久場島',
  'kuba',
  '大正岛',
  '大正島',
  'taisho',
  'diaoyutai',
  '釣魚台',
  '钓鱼台',
  'scarborough',
  '斯卡伯勒',
  'panatag',
  'masinloc',
  'paracel',
  'spratly',
  'pratas',
  'hoàng sa',
  'hoang sa',
  'trường sa',
  'truong sa',
  'kalayaan',
  'macclesfield',
  'james shoal',
  'woody island',
  'itu aba',
] as const;

export interface RequiredIsland {
  id: string;
  name: string;
  pointName?: string;
  needsPoint: boolean;
  archipelago?: ScsArchipelago;
  /** 代表点须为该标准地图读数来源（pointKind: standard-map）。 */
  standardMapSource?: string;
}

export const REQUIRED_ISLANDS: readonly RequiredIsland[] = [
  { id: 'diaoyu-dao', name: '钓鱼岛及其附属岛屿', pointName: '钓鱼岛', needsPoint: true },
  { id: 'huangwei-yu', name: '黄尾屿', pointName: '黄尾屿', needsPoint: true },
  { id: 'chiwei-yu', name: '赤尾屿', pointName: '赤尾屿', needsPoint: true },
  {
    id: 'huangyan-dao',
    name: '黄岩岛',
    pointName: '黄岩岛',
    needsPoint: true,
    archipelago: '中沙群岛',
  },
  { id: 'xisha-qundao', name: '西沙群岛', needsPoint: true, archipelago: '西沙群岛' },
  { id: 'dongsha-qundao', name: '东沙群岛', needsPoint: true, archipelago: '东沙群岛' },
  { id: 'nansha-qundao', name: '南沙群岛', needsPoint: true, archipelago: '南沙群岛' },
  {
    id: 'yongxing-dao',
    name: '永兴岛',
    pointName: '永兴岛',
    needsPoint: true,
    archipelago: '西沙群岛',
    standardMapSource: 'bzdt-gs2023-2767-scs-inset',
  },
  {
    id: 'zengmu-ansha',
    name: '曾母暗沙',
    pointName: '曾母暗沙',
    needsPoint: true,
    archipelago: '南沙群岛',
    standardMapSource: 'bzdt-gs2023-2767-scs-inset',
  },
  {
    id: 'taiwan-dao',
    name: '台湾岛',
    pointName: '台湾岛',
    needsPoint: true,
    standardMapSource: 'bzdt-gs2023-2767-taiwan',
  },
  {
    id: 'penghu-liedao',
    name: '澎湖列岛',
    pointName: '澎湖列岛',
    needsPoint: true,
    standardMapSource: 'bzdt-gs2023-2767-taiwan',
  },
];

/**
 * 代表点省级归属锁定（TR-18 ③）：逐点按标准地图实际注记的归属锁定，
 * 代表点须落在 data-build/basemap/province.geojson 中该 code 的面内。
 * 标准地图未注记金门、马祖，不设代表点（见 island-sources.yaml bzdt-gs2023-2767-taiwan）。
 */
export const ISLAND_PROVINCE_LOCKS: Readonly<Record<string, string>> = {
  'taiwan-dao': 'CN-TW',
  'penghu-liedao': 'CN-TW',
};

/** 标准地图读数与 GS(2020)4628号 交叉读数的最大允许距离（km）。 */
export const STANDARD_MAP_CROSSCHECK_MAX_KM = 5;

/** 公告逐行转录锁定：条数与转录行快照（按 yaml 中顺序）。 */
export const ANNOUNCEMENT_LOCKS: Readonly<Record<string, { count: number; rowsSha256: string }>> = {
  'mnr-mca-2020-scs-names': {
    count: 25,
    rowsSha256: '271f09d6648e471f856d928c7ae7bae81b77a293067fed8202f22ffd71af8a68',
  },
};

/** 南海断续线展示环的 dash 段顺序。 */
export const SCS_DASH_ORDER = [1, 2, 4, 6, 7, 9, 8, 5, 3] as const;
export const SCS_MAINLAND_SEQ_FROM = 40;
export const SCS_MAINLAND_SEQ_TO = 23;
export const ISLAND_COORD_TOLERANCE_DEG = 1e-6;
export const BASELINE_RING_TOLERANCE_KM = 0.05;
export const HOMONYM_DISTANCE_KM = 50;

export const BASELINE_GROUP_ARCHIPELAGO: Readonly<Record<string, ScsArchipelago>> = {
  'prc-1996-baselines/xisha': '西沙群岛',
  'prc-2024-huangyan-baselines/huangyan': '中沙群岛',
};

export interface IslandSourceTable {
  url: string;
  sha256: string;
  snapshot: string;
}

export interface IslandSourceCrossCheck {
  url: string;
  sha256: string;
  method?: string;
  result?: string;
}

export interface IslandAnnouncementPoint {
  seq: number;
  name: string;
  latDM: string;
  lonDM: string;
  lat: number;
  lon: number;
  archipelago: ScsArchipelago;
}

export interface IslandBaselinesSource {
  id: string;
  kind: 'baselines';
  dataset: string;
  title: string;
  locator: string;
}

export interface IslandAnnouncementSource {
  id: string;
  kind: 'announcement';
  title: string;
  issuer: string;
  date: string;
  url: string;
  retrieved: string;
  sha256: string;
  snapshot: string;
  table?: IslandSourceTable;
  crossCheck?: IslandSourceCrossCheck;
  license: string;
  licenseNote: string;
  method: string;
  count: number;
  points: IslandAnnouncementPoint[];
}

export interface IslandNamesSource {
  id: string;
  kind: 'names';
  title: string;
  date: string;
  url: string;
  retrieved: string;
  sha256: string;
  text: string;
  textSha256: string;
  license: string;
  licenseNote: string;
  method: string;
}

export interface IslandStandardMapReadout {
  name: string;
  lon: number;
  lat: number;
  crossCheck?: [number, number];
}

export interface IslandStandardMapSource {
  id: string;
  kind: 'standard-map';
  title: string;
  dataset: string;
  url: string;
  sha256: string;
  review: string;
  crossCheckReview?: string;
  method: string;
  readouts: IslandStandardMapReadout[];
}

export type IslandSource =
  IslandBaselinesSource | IslandAnnouncementSource | IslandNamesSource | IslandStandardMapSource;

export interface StandardName {
  name: string;
  source: string;
  locator: string;
}

export interface IslandSourcesFile {
  sources: IslandSource[];
  standardNames: StandardName[];
}

function sourcesError(path: string, message: string): Error {
  return new Error(`${ISLAND_SOURCES_FILE}: ${path} ${message}`);
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function stringField(raw: Record<string, unknown>, key: string, path: string): string {
  const value = raw[key];
  if (!nonEmptyString(value)) throw sourcesError(`${path}.${key}`, '须为非空字符串');
  return value;
}

function optionalStringField(
  raw: Record<string, unknown>,
  key: string,
  path: string,
): string | undefined {
  if (!Object.prototype.hasOwnProperty.call(raw, key)) return undefined;
  const value = raw[key];
  if (!nonEmptyString(value)) throw sourcesError(`${path}.${key}`, '须为非空字符串');
  return value;
}

function dateField(raw: Record<string, unknown>, key: string, path: string): string {
  if (!Object.prototype.hasOwnProperty.call(raw, key)) {
    throw sourcesError(`${path}.${key}`, '缺少日期');
  }
  const value = raw[key];
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) throw sourcesError(`${path}.${key}`, '日期无效');
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === 'string' && value.length > 0) return value;
  throw sourcesError(`${path}.${key}`, '须为日期字符串');
}

function numberField(raw: Record<string, unknown>, key: string, path: string): number {
  const value = raw[key];
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw sourcesError(`${path}.${key}`, '须为有限数值');
  }
  return value;
}

function lonLatField(raw: Record<string, unknown>, key: string, path: string): [number, number] {
  const value = raw[key];
  if (
    !Array.isArray(value) ||
    value.length !== 2 ||
    !value.every((item) => typeof item === 'number' && Number.isFinite(item))
  ) {
    throw sourcesError(`${path}.${key}`, '须为有限 [lon, lat] 坐标');
  }
  return [value[0] as number, value[1] as number];
}

function parseTable(raw: unknown, path: string): IslandSourceTable | undefined {
  if (raw === undefined) return undefined;
  if (!isRecord(raw)) throw sourcesError(path, '必须是对象');
  return {
    url: stringField(raw, 'url', path),
    sha256: stringField(raw, 'sha256', path),
    snapshot: stringField(raw, 'snapshot', path),
  };
}

function parseCrossCheck(raw: unknown, path: string): IslandSourceCrossCheck | undefined {
  if (raw === undefined) return undefined;
  if (!isRecord(raw)) throw sourcesError(path, '必须是对象');
  const result: IslandSourceCrossCheck = {
    url: stringField(raw, 'url', path),
    sha256: stringField(raw, 'sha256', path),
  };
  const method = optionalStringField(raw, 'method', path);
  if (method !== undefined) result.method = method;
  const checkResult = optionalStringField(raw, 'result', path);
  if (checkResult !== undefined) result.result = checkResult;
  return result;
}

function parseAnnouncementSource(
  raw: Record<string, unknown>,
  path: string,
): IslandAnnouncementSource {
  const pointsRaw = raw.points;
  if (!Array.isArray(pointsRaw)) throw sourcesError(`${path}.points`, '必须为数组');
  const points = pointsRaw.map((point, index) => {
    const at = `${path}.points[${index}]`;
    if (!isRecord(point)) throw sourcesError(at, '必须是对象');
    const seq = point.seq;
    if (typeof seq !== 'number' || !Number.isInteger(seq) || seq < 1) {
      throw sourcesError(`${at}.seq`, '须为正整数');
    }
    return {
      seq,
      name: stringField(point, 'name', at),
      latDM: stringField(point, 'latDM', at),
      lonDM: stringField(point, 'lonDM', at),
      lat: numberField(point, 'lat', at),
      lon: numberField(point, 'lon', at),
      archipelago: stringField(point, 'archipelago', at) as ScsArchipelago,
    };
  });
  const source: IslandAnnouncementSource = {
    id: stringField(raw, 'id', path),
    kind: 'announcement',
    title: stringField(raw, 'title', path),
    issuer: stringField(raw, 'issuer', path),
    date: dateField(raw, 'date', path),
    url: stringField(raw, 'url', path),
    retrieved: dateField(raw, 'retrieved', path),
    sha256: stringField(raw, 'sha256', path),
    snapshot: stringField(raw, 'snapshot', path),
    license: stringField(raw, 'license', path),
    licenseNote: stringField(raw, 'licenseNote', path),
    method: stringField(raw, 'method', path),
    count: numberField(raw, 'count', path),
    points,
  };
  const table = parseTable(raw.table, `${path}.table`);
  if (table) source.table = table;
  const crossCheck = parseCrossCheck(raw.crossCheck, `${path}.crossCheck`);
  if (crossCheck) source.crossCheck = crossCheck;
  return source;
}

function parseNamesSource(raw: Record<string, unknown>, path: string): IslandNamesSource {
  return {
    id: stringField(raw, 'id', path),
    kind: 'names',
    title: stringField(raw, 'title', path),
    date: dateField(raw, 'date', path),
    url: stringField(raw, 'url', path),
    retrieved: dateField(raw, 'retrieved', path),
    sha256: stringField(raw, 'sha256', path),
    text: stringField(raw, 'text', path),
    textSha256: stringField(raw, 'textSha256', path),
    license: stringField(raw, 'license', path),
    licenseNote: stringField(raw, 'licenseNote', path),
    method: stringField(raw, 'method', path),
  };
}

function parseStandardMapSource(
  raw: Record<string, unknown>,
  path: string,
): IslandStandardMapSource {
  const readoutsRaw = raw.readouts;
  if (!Array.isArray(readoutsRaw)) throw sourcesError(`${path}.readouts`, '必须为数组');
  const readouts = readoutsRaw.map((readout, index) => {
    const at = `${path}.readouts[${index}]`;
    if (!isRecord(readout)) throw sourcesError(at, '必须是对象');
    const entry: IslandStandardMapReadout = {
      name: stringField(readout, 'name', at),
      lon: numberField(readout, 'lon', at),
      lat: numberField(readout, 'lat', at),
    };
    if (Object.prototype.hasOwnProperty.call(readout, 'crossCheck')) {
      entry.crossCheck = lonLatField(readout, 'crossCheck', at);
    }
    return entry;
  });
  const source: IslandStandardMapSource = {
    id: stringField(raw, 'id', path),
    kind: 'standard-map',
    title: stringField(raw, 'title', path),
    dataset: stringField(raw, 'dataset', path),
    url: stringField(raw, 'url', path),
    sha256: stringField(raw, 'sha256', path),
    review: stringField(raw, 'review', path),
    method: stringField(raw, 'method', path),
    readouts,
  };
  const crossCheckReview = optionalStringField(raw, 'crossCheckReview', path);
  if (crossCheckReview !== undefined) source.crossCheckReview = crossCheckReview;
  return source;
}

/** Parse and structurally validate island-sources.yaml; throws with the file name first. */
export function loadIslandSources(root: string = ROOT_DIR): IslandSourcesFile {
  const result = parseDataFileResult(join(root, ISLAND_SOURCES_FILE), root);
  if (result.issue) throw new Error(`${ISLAND_SOURCES_FILE}: ${result.issue.message}`);
  const data = result.data;
  if (!isRecord(data) || !Array.isArray(data.sources) || !Array.isArray(data.standardNames)) {
    throw sourcesError('$', '顶层必须是 { sources: [...], standardNames: [...] }');
  }

  const sources: IslandSource[] = data.sources.map((raw, index): IslandSource => {
    const path = `sources[${index}]`;
    if (!isRecord(raw)) throw sourcesError(path, '必须是对象');
    const kind = raw.kind;
    if (kind === 'baselines') {
      throw sourcesError(
        `${path}.kind`,
        'baselines 须放在顶层 baselineDeclarations，不得放进 sources',
      );
    }
    if (kind === 'announcement') return parseAnnouncementSource(raw, path);
    if (kind === 'names') return parseNamesSource(raw, path);
    if (kind === 'standard-map') {
      throw sourcesError(`${path}.kind`, 'standard-map 读数须放在顶层 standardMapReadouts');
    }
    throw sourcesError(`${path}.kind`, '必须是 baselines/announcement/names 之一');
  });
  // 领海基线声明与标准地图读数一样只引用 datasets.json 的中央登记（许可在那里），
  // 不进 sources[]（sources[] 条目须自带 license，见 scripts/validate/licenses.ts）。
  const rawBaselines = data.baselineDeclarations;
  if (!Array.isArray(rawBaselines) || rawBaselines.length === 0) {
    throw sourcesError('baselineDeclarations', '须存在且为非空数组');
  }
  for (const [index, raw] of rawBaselines.entries()) {
    const path = `baselineDeclarations[${index}]`;
    if (!isRecord(raw)) throw sourcesError(path, '必须是对象');
    if (raw.kind !== 'baselines') {
      throw sourcesError(`${path}.kind`, '须为 baselines（dataset 须为 prc-baselines）');
    }
    if (raw.dataset !== 'prc-baselines') {
      throw sourcesError(`${path}.dataset`, '须为 prc-baselines');
    }
    sources.push({
      id: stringField(raw, 'id', path),
      kind: 'baselines',
      dataset: stringField(raw, 'dataset', path),
      title: stringField(raw, 'title', path),
      locator: stringField(raw, 'locator', path),
    });
  }

  // 标准地图读数与 dash9/dash10 一样只引用 datasets.json 的中央登记（许可在那里），
  // 不进 sources[]（sources[] 条目须自带 license，见 scripts/validate/licenses.ts）。
  const rawReadouts = data.standardMapReadouts;
  if (!Array.isArray(rawReadouts) || rawReadouts.length === 0) {
    throw sourcesError('standardMapReadouts', '须存在且为非空数组');
  }
  for (const [index, raw] of rawReadouts.entries()) {
    const path = `standardMapReadouts[${index}]`;
    if (!isRecord(raw)) throw sourcesError(path, '必须是对象');
    if (raw.kind !== 'standard-map') throw sourcesError(`${path}.kind`, '必须是 standard-map');
    sources.push(parseStandardMapSource(raw, path));
  }

  const standardNames = data.standardNames.map((raw, index) => {
    const path = `standardNames[${index}]`;
    if (!isRecord(raw)) throw sourcesError(path, '必须是对象');
    return {
      name: stringField(raw, 'name', path),
      source: stringField(raw, 'source', path),
      locator: stringField(raw, 'locator', path),
    };
  });

  return { sources, standardNames };
}

const HEX64 = /^[0-9a-f]{64}$/;
const YMD = /^\d{4}-\d{2}-\d{2}$/;
const WIKI_HOST = /wikipedia|wikidata|wikisource|wikimedia/i;
const DM = /^(北纬|东经)(\d+)°(\d+(?:\.\d+)?)′$/;

function baseName(name: string): string {
  return name
    .replace(/（\d+）$/, '')
    .replace(/\d+$/, '')
    .trim();
}

function dmToDegrees(text: string, axis: '北纬' | '东经'): number | undefined {
  const match = DM.exec(text);
  if (!match || match[1] !== axis) return undefined;
  const degrees = Number(match[2]);
  const minutes = Number(match[3]);
  if (!Number.isFinite(degrees) || !Number.isFinite(minutes) || minutes >= 60) return undefined;
  return degrees + minutes / 60;
}

function containsForeignName(value: string): boolean {
  const lower = value.toLowerCase();
  return FOREIGN_ISLAND_NAMES.some((name) => lower.includes(name.toLowerCase()));
}

function sameCoord(
  a: [number, number],
  b: [number, number],
  tolerance = ISLAND_COORD_TOLERANCE_DEG,
) {
  return Math.abs(a[0] - b[0]) <= tolerance && Math.abs(a[1] - b[1]) <= tolerance;
}

function isUrl(value: string): URL | undefined {
  try {
    return new URL(value);
  } catch {
    return undefined;
  }
}

function checkUrl(
  file: string,
  path: string,
  value: string,
  hosts: readonly string[],
  report: (file: string, path: string, message: string) => void,
): void {
  const parsed = isUrl(value);
  if (parsed && WIKI_HOST.test(parsed.hostname)) {
    report(file, path, '不得以维基类网站为来源');
    return;
  }
  if (!parsed || parsed.protocol !== 'https:' || !hosts.includes(parsed.hostname)) {
    report(file, path, '来源 url 须为国家机关官网 https 链接');
  }
}

function announcementPoint(
  source: IslandAnnouncementSource,
  seq: number | undefined,
): IslandAnnouncementPoint | undefined {
  if (seq === undefined) return undefined;
  return source.points.find((point) => point.seq === seq);
}

/** Combined authority/source gate (pure). Every issue is an error. */
export function checkIslandAuthority(input: {
  islands: IslandEntry[];
  baselines: BaselinesFile;
  sources: IslandSourcesFile;
  dash9: Dash9Feature[];
  country: Feature<Polygon | MultiPolygon>[];
}): Issue[] {
  const issues: Issue[] = [];
  const err = (file: string, path: string, message: string) => {
    issues.push({ level: 'error', file, path, message });
  };
  const sourceFile = ISLAND_SOURCES_FILE;
  const islandFile = ISLANDS_FILE;
  const checkArchipelago = (entry: IslandEntry, expected: ScsArchipelago | undefined) => {
    const at = `$.islands:${entry.id}`;
    if (expected === undefined) {
      if (entry.archipelago !== undefined) err(islandFile, at, '群岛归属与公告不符');
    } else if (entry.archipelago !== expected) {
      err(islandFile, at, '群岛归属与公告不符');
    }
  };
  const { islands, baselines, sources, dash9, country } = input;
  const sourcesById = new Map<string, IslandSource>();
  const baselinesById = new Map(baselines.declarations.map((item) => [item.id, item]));

  const seenSourceIds = new Set<string>();
  for (const source of sources.sources) {
    const at = `$.sources:${source.id}`;
    if (seenSourceIds.has(source.id)) err(sourceFile, at, '来源 id 重复');
    seenSourceIds.add(source.id);
    sourcesById.set(source.id, source);

    if (source.kind === 'baselines') {
      if (!baselinesById.has(source.id)) err(sourceFile, at, '基线声明未登记');
      continue;
    }

    if (source.kind === 'announcement' || source.kind === 'names') {
      checkUrl(sourceFile, `${at}.url`, source.url, ISLAND_SOURCE_HOSTS, err);
      if (source.kind === 'announcement') {
        if (source.table) {
          checkUrl(sourceFile, `${at}.table.url`, source.table.url, ISLAND_SOURCE_HOSTS, err);
          if (!HEX64.test(source.table.sha256))
            err(sourceFile, `${at}.table.sha256`, 'sha256 格式错误');
        }
        if (source.crossCheck) {
          checkUrl(
            sourceFile,
            `${at}.crossCheck.url`,
            source.crossCheck.url,
            ISLAND_SOURCE_HOSTS,
            err,
          );
          if (!HEX64.test(source.crossCheck.sha256)) {
            err(sourceFile, `${at}.crossCheck.sha256`, 'sha256 格式错误');
          }
        }
      } else if (!HEX64.test(source.textSha256)) {
        err(sourceFile, `${at}.textSha256`, 'sha256 格式错误');
      }
      if (!HEX64.test(source.sha256)) err(sourceFile, `${at}.sha256`, 'sha256 格式错误');
      if (source.license !== 'PD' || source.licenseNote.length === 0) {
        err(sourceFile, at, '许可须为 PD 并写明依据');
      }
      if (!YMD.test(source.retrieved)) err(sourceFile, `${at}.retrieved`, 'retrieved 格式错误');
    }

    if (source.kind === 'announcement') {
      if (source.points.length !== source.count) {
        err(sourceFile, at, `条目数与公告不符：${source.points.length} ≠ ${source.count}`);
      }
      const lock = ANNOUNCEMENT_LOCKS[source.id];
      if (!lock) {
        err(sourceFile, at, '公告未锁定');
      } else {
        if (source.count !== lock.count || source.points.length !== lock.count) {
          err(sourceFile, at, '条目数与公告不符');
        }
        if (announcementRowsSha256(source.points) !== lock.rowsSha256) {
          err(sourceFile, at, '公告转录与锁定值不符');
        }
      }
      const seqs = source.points.map((point) => point.seq).sort((a, b) => a - b);
      if (seqs.some((seq, index) => seq !== index + 1)) {
        err(sourceFile, at, '序号不连续');
      }
      const names = new Set<string>();
      for (const point of source.points) {
        const path = `${at}.points:${point.seq}`;
        if (names.has(point.name)) err(sourceFile, path, '名称重复');
        names.add(point.name);
        const lat = dmToDegrees(point.latDM, '北纬');
        const lon = dmToDegrees(point.lonDM, '东经');
        if (lat === undefined) err(sourceFile, `${path}.latDM`, `度分格式错误：${point.latDM}`);
        if (lon === undefined) err(sourceFile, `${path}.lonDM`, `度分格式错误：${point.lonDM}`);
        if (lat !== undefined && Math.abs(lat - point.lat) > ISLAND_COORD_TOLERANCE_DEG) {
          err(sourceFile, `${path}.lat`, `度分换算不符：应为 ${lat.toFixed(6)}`);
        }
        if (lon !== undefined && Math.abs(lon - point.lon) > ISLAND_COORD_TOLERANCE_DEG) {
          err(sourceFile, `${path}.lon`, `度分换算不符：应为 ${lon.toFixed(6)}`);
        }
        if (!(SCS_ARCHIPELAGOS as readonly string[]).includes(point.archipelago)) {
          err(sourceFile, `${path}.archipelago`, 'archipelago 须为南海四群岛之一');
        }
      }
      continue;
    }

    if (source.kind === 'standard-map') {
      const parsed = isUrl(source.url);
      if (parsed && WIKI_HOST.test(parsed.hostname)) {
        err(sourceFile, `${at}.url`, '不得以维基类网站为来源');
      }
      const complete =
        parsed !== undefined &&
        (STANDARD_MAP_HOSTS as readonly string[]).includes(parsed.hostname) &&
        source.dataset === 'bzdt-gs2023-2767' &&
        HEX64.test(source.sha256) &&
        source.review.length > 0 &&
        source.readouts.length > 0 &&
        source.readouts.every(
          (readout) =>
            readout.name.length > 0 && Number.isFinite(readout.lon) && Number.isFinite(readout.lat),
        );
      if (!complete) err(sourceFile, at, '标准地图来源登记不完整');
      if (source.crossCheckReview === undefined) {
        err(sourceFile, `${at}.crossCheckReview`, '标准地图读数须有 GS(2020)4628号 交叉复核记录');
      }
      for (const readout of source.readouts) {
        const path = `${at}.readouts:${readout.name}`;
        if (!readout.crossCheck) {
          err(sourceFile, path, '标准地图读数须有交叉读数');
          continue;
        }
        const km = distance([readout.lon, readout.lat], readout.crossCheck, {
          units: 'kilometers',
        });
        if (!(km <= STANDARD_MAP_CROSSCHECK_MAX_KM)) {
          err(
            sourceFile,
            path,
            `交叉读数相距 ${km.toFixed(2)} km，超过 ${STANDARD_MAP_CROSSCHECK_MAX_KM} km`,
          );
        }
      }
    }
  }

  const standardNameSet = new Set(sources.standardNames.map((entry) => entry.name));
  const seenNames = new Set<string>();
  for (const entry of sources.standardNames) {
    const at = `$.standardNames:${entry.name}`;
    if (seenNames.has(entry.name)) err(sourceFile, at, '标准地名重复');
    seenNames.add(entry.name);
    const source = sourcesById.get(entry.source);
    if (!source) {
      err(sourceFile, at, '标准地名来源未登记');
      continue;
    }
    if (containsForeignName(entry.name)) err(sourceFile, at, '非中国标准地名');
    if (source.kind === 'baselines') {
      const declaration = baselinesById.get(source.id);
      const found =
        declaration !== undefined &&
        (declaration.title.includes(entry.name) ||
          declaration.groups.some((group) =>
            group.points.some((point) => baseName(point.name) === entry.name),
          ));
      if (!found) err(sourceFile, at, '标准地名在来源中找不到');
    } else if (source.kind === 'announcement') {
      if (!source.points.some((point) => point.name === entry.name)) {
        err(sourceFile, at, '标准地名在来源中找不到');
      }
    } else if (source.kind === 'standard-map') {
      if (!source.readouts.some((readout) => readout.name === entry.name)) {
        err(sourceFile, at, '标准地名在来源中找不到');
      }
    }
  }

  for (const required of REQUIRED_ISLANDS) {
    const at = `$.islands:${required.id}`;
    const entry = islands.find((item) => item.id === required.id);
    if (!entry) {
      err(islandFile, at, `必备岛屿缺失：${required.name}（${required.id}）`);
      continue;
    }
    if (entry.name !== required.name) {
      err(islandFile, at, `必备岛屿名称须为 ${required.name}`);
    }
    if (required.archipelago !== undefined) {
      if (entry.archipelago !== required.archipelago) {
        err(islandFile, at, `必备岛屿群岛归属须为 ${required.archipelago}`);
      }
    } else if (entry.archipelago !== undefined) {
      err(islandFile, at, '必备岛屿不得标南海群岛归属');
    }
    if (required.needsPoint && !entry.point) {
      err(islandFile, at, '必备岛屿缺少代表点');
    }
    if (required.pointName !== undefined && entry.pointName !== required.pointName) {
      err(islandFile, at, `代表点须为 ${required.pointName}`);
    }
    if (
      required.standardMapSource !== undefined &&
      entry.point !== undefined &&
      (entry.pointKind !== 'standard-map' ||
        entry.pointRef?.source !== required.standardMapSource ||
        entry.pointRef?.name !== required.pointName)
    ) {
      err(islandFile, at, `代表点须为 ${required.standardMapSource} 的“${required.pointName}”读数`);
    }
  }

  for (const archipelago of SCS_ARCHIPELAGOS) {
    if (!islands.some((entry) => entry.point && entry.archipelago === archipelago)) {
      err(islandFile, `$.islands:${archipelago}`, `南海四群岛缺少代表点：${archipelago}`);
    }
  }

  for (const entry of islands) {
    const at = `$.islands:${entry.id}`;
    for (const value of [entry.name, entry.pointName, entry.pointRef?.name]) {
      if (value !== undefined && containsForeignName(value)) {
        err(islandFile, at, '非中国标准地名');
      }
    }
    if (!standardNameSet.has(entry.name)) {
      err(islandFile, at, '不是登记的中国标准地名');
    }
    if (entry.pointName !== undefined && !standardNameSet.has(entry.pointName)) {
      err(islandFile, at, '不是登记的中国标准地名');
    }
    const appliedArchipelago = new Set<ScsArchipelago | undefined>();
    const applyArchipelago = (expected: ScsArchipelago | undefined) => {
      if (appliedArchipelago.has(expected)) return;
      appliedArchipelago.add(expected);
      checkArchipelago(entry, expected);
    };
    if (entry.geometry === 'baseline-polygon' && entry.baselines) {
      applyArchipelago(
        BASELINE_GROUP_ARCHIPELAGO[`${entry.baselines.declaration}/${entry.baselines.group}`],
      );
    }
    if (!entry.point) continue;
    if (entry.pointKind !== 'announcement' && entry.pointKind !== 'standard-map') {
      err(islandFile, at, '代表点须来自国家公告坐标或标准地图读数');
      continue;
    }
    const pointRef = entry.pointRef;
    if (!pointRef) {
      err(islandFile, at, '代表点来源未登记');
      continue;
    }
    if (/wiki/i.test(pointRef.source)) {
      err(islandFile, at, '不得以维基类网站为来源');
      continue;
    }
    const source = sourcesById.get(pointRef.source);
    if (!source) {
      err(islandFile, at, '代表点来源未登记');
      continue;
    }

    if (entry.pointKind === 'announcement') {
      if (source.kind === 'baselines') {
        applyArchipelago(BASELINE_GROUP_ARCHIPELAGO[`${source.id}/${pointRef.group ?? ''}`]);
      } else if (source.kind === 'announcement') {
        const point = announcementPoint(source, pointRef.seq);
        if (point) applyArchipelago(point.archipelago);
      }
    }

    if (entry.pointKind === 'announcement') {
      if (source.kind !== 'baselines' && source.kind !== 'announcement') {
        err(islandFile, at, '代表点来源不是坐标公告');
        continue;
      }
      let refName: string | undefined;
      let dmLat: string | undefined;
      let dmLon: string | undefined;
      let refLat: number | undefined;
      let refLon: number | undefined;
      if (source.kind === 'baselines') {
        const declaration = baselinesById.get(source.id);
        const group = declaration?.groups.find((item) => item.id === pointRef.group);
        const point = group?.points.find((item) => item.seq === pointRef.seq);
        if (!point) {
          err(islandFile, at, '公告中找不到该点');
          continue;
        }
        refName = point.name;
        dmLat = point.latDM;
        dmLon = point.lonDM;
        refLat = point.lat;
        refLon = point.lon;
      } else {
        const point = announcementPoint(source, pointRef.seq);
        if (!point) {
          err(islandFile, at, '公告中找不到该点');
          continue;
        }
        refName = point.name;
        dmLat = point.latDM;
        dmLon = point.lonDM;
        refLat = point.lat;
        refLon = point.lon;
      }
      if (refName !== pointRef.name) {
        err(islandFile, at, '代表点名称与公告不符');
      }
      const lat = dmLat === undefined ? undefined : dmToDegrees(dmLat, '北纬');
      const lon = dmLon === undefined ? undefined : dmToDegrees(dmLon, '东经');
      if (
        lat === undefined ||
        lon === undefined ||
        !sameCoord(entry.point, [lon, lat]) ||
        refLat === undefined ||
        refLon === undefined ||
        !sameCoord(entry.point, [refLon, refLat])
      ) {
        err(islandFile, at, '与公告坐标不符');
      }
      if (entry.pointName === undefined || baseName(pointRef.name) !== entry.pointName) {
        err(islandFile, at, '代表点名称与公告不符');
      }
    } else {
      if (source.kind !== 'standard-map') {
        err(islandFile, at, '代表点来源不是标准地图读数');
        continue;
      }
      const readout = source.readouts.find((item) => item.name === pointRef.name);
      if (!readout || !sameCoord(entry.point, [readout.lon, readout.lat])) {
        err(islandFile, at, '与标准地图读数不符');
      }
      if (entry.verified !== false) {
        err(islandFile, at, '标准地图读数须标 verified: false 待核');
      }
      if (entry.pointName !== undefined) {
        const announcedPoints: { name: string; coordinates: [number, number] }[] = [
          ...sources.sources.flatMap((item) =>
            item.kind === 'announcement'
              ? item.points.map((point) => ({
                  name: point.name,
                  coordinates: [point.lon, point.lat] as [number, number],
                }))
              : [],
          ),
          ...baselines.declarations.flatMap((declaration) =>
            declaration.groups.flatMap((group) =>
              group.points.map((point) => ({
                name: baseName(point.name),
                coordinates: [point.lon, point.lat] as [number, number],
              })),
            ),
          ),
        ];
        const homonym = announcedPoints.some(
          (point) =>
            point.name === entry.pointName &&
            distance(entry.point!, point.coordinates, { units: 'kilometers' }) <=
              HOMONYM_DISTANCE_KM,
        );
        if (homonym) err(islandFile, at, '已有公告坐标，不得用标准地图读数');
      }
    }
  }

  const displayRing = scsDisplayRing(dash9, baselines);
  const displayPolygon: Feature<Polygon> = {
    type: 'Feature',
    properties: {},
    geometry: { type: 'Polygon', coordinates: [displayRing] },
  };
  const baselineRings: Feature<Polygon>[] = [];
  for (const entry of islands) {
    if (entry.geometry !== 'baseline-polygon') continue;
    try {
      baselineRings.push({
        type: 'Feature',
        properties: {},
        geometry: { type: 'Polygon', coordinates: [islandRing(entry, baselines)] },
      });
    } catch {
      // 岛面生成失败由其他门报错；这里不重复报。
    }
  }

  for (const entry of islands) {
    if (!entry.point) continue;
    const at = `$.islands:${entry.id}`;
    const location = {
      type: 'Feature' as const,
      properties: {},
      geometry: { type: 'Point' as const, coordinates: entry.point },
    };
    const insideCountry = country.some((feature) => booleanPointInPolygon(location, feature));
    const nearBaseline = baselineRings.some(
      (feature) =>
        booleanPointInPolygon(location, feature) ||
        pointToPolygonDistance(location, feature, { units: 'kilometers' }) <=
          BASELINE_RING_TOLERANCE_KM,
    );
    const inDisplay = booleanPointInPolygon(location, displayPolygon);
    if (!insideCountry && !nearBaseline && !inDisplay) {
      err(islandFile, at, '不在中国面或南海断续线展示范围内');
    }
  }

  return issues;
}

/** 南海断续线展示环：dash 段按 SCS_DASH_ORDER 串联，再沿大陆领海基点 40→23 闭合。 */
export function scsDisplayRing(
  dash9: Dash9Feature[],
  baselines: BaselinesFile,
): [number, number][] {
  const bySeq = new Map(dash9.map((feature) => [feature.properties.seq, feature]));
  const ring: [number, number][] = [];
  for (const [index, seq] of SCS_DASH_ORDER.entries()) {
    const feature = bySeq.get(seq) ?? dash9.find((item) => item.properties.id === `dash:${seq}`);
    if (!feature) throw new Error(`缺少 dash:${seq} 段`);
    const coordinates = feature.geometry.coordinates as [number, number][];
    const first = coordinates[0];
    const last = coordinates[coordinates.length - 1];
    if (index === 0) {
      if (first[1] >= last[1]) ring.push(first, last);
      else ring.push(last, first);
      continue;
    }
    const current = ring[ring.length - 1];
    const firstDistance = (first[0] - current[0]) ** 2 + (first[1] - current[1]) ** 2;
    const lastDistance = (last[0] - current[0]) ** 2 + (last[1] - current[1]) ** 2;
    if (firstDistance <= lastDistance) ring.push(first, last);
    else ring.push(last, first);
  }

  const mainland = baselines.declarations
    .find((declaration) => declaration.id === 'prc-1996-baselines')
    ?.groups.find((group) => group.id === 'mainland');
  if (!mainland) throw new Error('缺少 prc-1996-baselines/mainland 基线组');
  for (let seq = SCS_MAINLAND_SEQ_FROM; seq >= SCS_MAINLAND_SEQ_TO; seq -= 1) {
    const point = mainland.points.find((item) => item.seq === seq);
    if (!point) throw new Error(`缺少 mainland 基点 seq ${seq}`);
    ring.push([point.lon, point.lat]);
  }
  ring.push(ring[0]);
  return ring;
}

/** SHA-256 helper over raw bytes. */
function sha256(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/** 公告逐行转录快照（按 yaml 中顺序），用于锁定人工转录结果。 */
function announcementRowsSha256(points: readonly IslandAnnouncementPoint[]): string {
  const rows = points.map((point) => [
    point.seq,
    point.name,
    point.latDM,
    point.lonDM,
    point.archipelago,
  ]);
  return createHash('sha256').update(JSON.stringify(rows), 'utf8').digest('hex');
}

/** Offline file/snapshot checks (C1–C3). */
export function checkIslandSourceFiles(
  sources: IslandSourcesFile,
  root: string = ROOT_DIR,
): Issue[] {
  const issues: Issue[] = [];
  const file = ISLAND_SOURCES_FILE;
  const err = (path: string, message: string) => {
    issues.push({ level: 'error', file, path, message });
  };
  const read = (relative: string): Buffer | undefined => {
    try {
      return readFileSync(join(root, relative));
    } catch {
      return undefined;
    }
  };

  for (const source of sources.sources) {
    const at = `$.sources:${source.id}`;
    if (source.kind === 'announcement') {
      const snapshot = read(source.snapshot);
      if (!snapshot) err(`${at}.snapshot`, '快照文件缺失');
      else if (sha256(snapshot) !== source.sha256) err(`${at}.snapshot`, '快照 sha256 不符');
      if (source.table) {
        const table = read(source.table.snapshot);
        if (!table) err(`${at}.table.snapshot`, '快照文件缺失');
        else if (sha256(table) !== source.table.sha256) {
          err(`${at}.table.snapshot`, '快照 sha256 不符');
        }
      }
      continue;
    }
    if (source.kind === 'names') {
      const textBytes = read(source.text);
      if (!textBytes) {
        err(`${at}.text`, '快照文件缺失');
        continue;
      }
      if (sha256(textBytes) !== source.textSha256) err(`${at}.text`, '快照 sha256 不符');
      const text = textBytes.toString('utf8').replace(/\s/g, '');
      for (const entry of sources.standardNames) {
        if (entry.source !== source.id) continue;
        if (!text.includes(entry.name.replace(/\s/g, ''))) {
          err(`$.standardNames:${entry.name}`, '标准地名在来源中找不到');
        }
      }
      continue;
    }
    if (source.kind === 'standard-map') {
      const checkReview = (relative: string, readoutName: string, expected: [number, number]) => {
        const bytes = read(relative);
        if (!bytes) {
          err(`${at}.review`, '复核文件缺失');
          return;
        }
        let parsed: unknown;
        try {
          parsed = JSON.parse(bytes.toString('utf8')) as unknown;
        } catch {
          err(`${at}.review`, '与复核记录不符');
          return;
        }
        const result = isRecord(parsed) && isRecord(parsed.result) ? parsed.result : undefined;
        const value = result?.[readoutName];
        if (
          !Array.isArray(value) ||
          value.length !== 2 ||
          !value.every((item) => typeof item === 'number' && Number.isFinite(item)) ||
          !sameCoord([value[0] as number, value[1] as number], expected)
        ) {
          err(`${at}.review`, '与复核记录不符');
        }
      };
      for (const readout of source.readouts) {
        checkReview(source.review, readout.name, [readout.lon, readout.lat]);
        if (source.crossCheckReview && readout.crossCheck) {
          checkReview(source.crossCheckReview, readout.name, readout.crossCheck);
        }
      }
    }
  }

  return issues;
}

/**
 * 代表点省级归属门（TR-18 ③，纯函数）：ISLAND_PROVINCE_LOCKS 中每个岛须存在、有代表点，
 * 且代表点落在锁定 code 的省级面内。
 */
export function checkIslandProvinceLocks(
  islands: IslandEntry[],
  province: Feature<Polygon | MultiPolygon, { code?: unknown }>[],
  locks: Readonly<Record<string, string>> = ISLAND_PROVINCE_LOCKS,
): Issue[] {
  const issues: Issue[] = [];
  const err = (path: string, message: string) => {
    issues.push({ level: 'error', file: ISLANDS_FILE, path, message });
  };
  for (const [id, code] of Object.entries(locks)) {
    const at = `$.islands:${id}`;
    const entry = islands.find((item) => item.id === id);
    if (!entry?.point) {
      err(at, `省级锁定岛屿缺少代表点（须在 ${code} 面内）`);
      continue;
    }
    const location = {
      type: 'Feature' as const,
      properties: {},
      geometry: { type: 'Point' as const, coordinates: entry.point },
    };
    const faces = province.filter((feature) => feature.properties?.code === code);
    if (faces.length === 0) {
      err(at, `省级面缺失：${code}`);
      continue;
    }
    if (!faces.some((feature) => booleanPointInPolygon(location, feature))) {
      const actual = province.find((feature) => booleanPointInPolygon(location, feature));
      const actualCode = actual ? String(actual.properties?.code) : '无';
      err(at, `代表点须在 ${code} 面内（实际：${actualCode}）`);
    }
  }
  return issues;
}
