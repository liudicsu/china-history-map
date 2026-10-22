import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Confidence } from '../../schema/types';
import { dateToJdn, jdnToDate } from '../../src/lib/era/calendar';
import type { EraNameRecord, EraRegime, EraRuler } from '../../src/lib/era';
import { ROOT_DIR, displayPath, isRecord, parseDataFileResult } from '../lib/io';
import { reportIssues, type Issue } from '../lib/issues';
import {
  type EraMonthRow,
  type EraTables,
  monthName,
  recomputeEraYearLabels,
  recomputeFollows,
  recomputePrimary,
} from './eras-lib';

const OVERRIDES_PATH = 'data-src/eras/overrides.yaml';

/** 陈垣《二十史朔闰表》勵耘書屋本 scan on Wikimedia Commons (Q4). */
export const CHEN_YUAN_SHUORUN = {
  commonsFile: 'File:SSID-12410173 二十史朔閏表.pdf',
  sha1: '6b3c72dddde02d3f79cf255b424d62627d6a348a',
  pages: 242,
} as const;
const CHEN_YUAN_LOCATOR = /SSID-12410173|勵耘書屋本|励耘书屋本|朔閏表|朔闰表/u;
const BIBLIOGRAPHY_PATH = 'data-src/bibliography.yaml';
const CONFIDENCE = new Set<Confidence>(['high', 'medium', 'low', 'none']);

export interface EraOverrideSource {
  id: string;
  locator: string;
  textBasis?: string;
  quote?: string;
  pageVerified?: boolean;
  sha1?: string;
  page?: string;
}

interface OverrideBase {
  id: string;
  reason: string;
  sources: EraOverrideSource[];
}

export interface PatchEraOverride extends OverrideBase {
  op: 'patch-era';
  target: { ddbcEraId: number };
  set: {
    regimeId?: string;
    regimeName?: string;
    rulerName?: string;
    name?: string;
    followsEraOf?: string;
    retroactive?: boolean;
    confidence?: Confidence;
    note?: string;
  };
}

export interface DropMonthsOverride extends OverrideBase {
  op: 'drop-months';
  target: {
    ddbcEraId: number;
    yearNo: number;
    months?: { month: number; leap?: boolean }[];
  };
}

export interface AddEraYear {
  ordinal: number;
  y: number;
  firstMonth: number;
  lastMonth: number;
  firstLeap?: boolean;
  lastLeap?: boolean;
  firstDay: string;
  lastDay: string;
}

export interface AddEraOverride extends OverrideBase {
  op: 'add-era';
  era: {
    slug: string;
    regimeId: string;
    regimeName: string;
    rulerName: string;
    name: string;
    kind: 'nianhao' | 'regnal';
    confidence: Confidence;
    note?: string;
  };
  years: AddEraYear[];
  crossCheckDynasty?: number;
}

export type EraOverride = PatchEraOverride | DropMonthsOverride | AddEraOverride;

export interface OverrideValidationResult {
  overrides: EraOverride[];
  issues: Issue[];
  sourceIds: Set<string>;
}

export interface DropMonthsResult {
  rows: EraMonthRow[];
  applied: number;
  warnings: string[];
  issues: Issue[];
}

export interface ApplyOverridesResult {
  applied: number;
  warnings: string[];
  issues: Issue[];
  sourceIds: Set<string>;
}

function nonEmpty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function integer(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value);
}

function isDateText(value: unknown): value is string {
  return typeof value === 'string' && /^-?\d{1,6}-\d{2}-\d{2}$/.test(value);
}

function parseCalendarDate(
  value: string,
): { jdn: number; year: number; month: number; day: number } | null {
  const match = /^(-?\d{1,6})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isInteger(year) || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const jdn = dateToJdn(year, month, day);
  const check = jdnToDate(jdn);
  if (check.year !== year || check.month !== month || check.day !== day) return null;
  return { jdn, year, month, day };
}

function issue(file: string, index: number, id: string, message: string): Issue {
  const label = id.length > 0 ? id : `#${index + 1}`;
  return {
    level: 'error',
    file,
    path: `overrides[${index}]`,
    message: `条目 ${label}: ${message}`,
  };
}

function validateSource(
  value: unknown,
  issues: Issue[],
  file: string,
  index: number,
  id: string,
  bibliographyIds: Set<string>,
  prefix: string,
): value is EraOverrideSource {
  if (!isRecord(value)) {
    issues.push(issue(file, index, id, `${prefix} 必须是对象`));
    return false;
  }
  let ok = true;
  const sourceId = value.id;
  if (!nonEmpty(sourceId)) {
    issues.push(issue(file, index, id, `${prefix} 缺少 id`));
    ok = false;
  } else if (!bibliographyIds.has(sourceId)) {
    issues.push(issue(file, index, id, `source id 不在 bibliography：${sourceId}`));
    ok = false;
  }
  if (!nonEmpty(value.locator)) {
    issues.push(issue(file, index, id, `${prefix} 缺少 locator`));
    ok = false;
  }
  if (
    value.textBasis !== undefined &&
    !(typeof value.textBasis === 'string' && /^wikisource@\d+$/.test(value.textBasis))
  ) {
    issues.push(issue(file, index, id, `${prefix} textBasis 格式错误（应如 wikisource@123）`));
    ok = false;
  }
  const locatorText = typeof value.locator === 'string' ? value.locator : '';
  const citesShuorun = CHEN_YUAN_LOCATOR.test(locatorText);
  if (value.sha1 !== undefined || citesShuorun) {
    // Q4 / lead review item 4: the only scan we cite by sha1 is 陈垣《二十史朔闰表》勵耘書屋本,
    // Commons File:SSID-12410173 二十史朔閏表.pdf (242 pages). Pin the exact hash.
    if (value.sha1 !== CHEN_YUAN_SHUORUN.sha1) {
      issues.push(
        issue(
          file,
          index,
          id,
          `${prefix} sha1 必须是勵耘書屋本《二十史朔閏表》（Commons SSID-12410173）的 ${CHEN_YUAN_SHUORUN.sha1}`,
        ),
      );
      ok = false;
    }
    const page = typeof value.page === 'number' ? value.page : Number(value.page);
    if (!Number.isInteger(page) || page < 1 || page > CHEN_YUAN_SHUORUN.pages) {
      issues.push(
        issue(file, index, id, `${prefix} 朔闰表引文须有 page（1–${CHEN_YUAN_SHUORUN.pages}）`),
      );
      ok = false;
    }
  }
  if (value.pageVerified !== undefined && typeof value.pageVerified !== 'boolean') {
    issues.push(issue(file, index, id, `${prefix} pageVerified 必须是布尔值`));
    ok = false;
  }
  const hasTextBasis = nonEmpty(value.textBasis) || /wikisource@\d+/.test(locatorText);
  const hasShaPage =
    nonEmpty(value.sha1) && (nonEmpty(value.page) || typeof value.page === 'number');
  if (value.pageVerified === false && !hasTextBasis) {
    issues.push(
      issue(
        file,
        index,
        id,
        `${prefix} pageVerified:false 的出处必须带 textBasis（wikisource@<revid>）`,
      ),
    );
    ok = false;
  } else if (!hasTextBasis && !hasShaPage) {
    issues.push(
      issue(file, index, id, `${prefix} 缺少 textBasis（wikisource@<revid>）或 sha1+page`),
    );
    ok = false;
  }
  return ok;
}

export function validateEraOverridesData(
  data: unknown,
  bibliographyIds: Set<string>,
  file = OVERRIDES_PATH,
): OverrideValidationResult {
  const issues: Issue[] = [];
  const overrides: EraOverride[] = [];
  const sourceIds = new Set<string>();

  if (!isRecord(data)) {
    issues.push({ level: 'error', file, path: '$', message: '纪年覆写文件必须是对象' });
    return { overrides, issues, sourceIds };
  }
  if (data.version !== 1) {
    issues.push({ level: 'error', file, path: '$.version', message: 'version 必须为 1' });
  }
  if (!Array.isArray(data.overrides)) {
    issues.push({ level: 'error', file, path: '$.overrides', message: 'overrides 必须是数组' });
    return { overrides, issues, sourceIds };
  }

  const seen = new Set<string>();
  const seenSlugs = new Set<string>();

  data.overrides.forEach((raw, index) => {
    if (!isRecord(raw)) {
      issues.push(issue(file, index, '', '条目必须是对象'));
      return;
    }
    const id = nonEmpty(raw.id) ? raw.id : '';
    if (id.length === 0) {
      issues.push(issue(file, index, id, '缺少 id'));
    } else if (!/^[a-z0-9-]+$/.test(id)) {
      issues.push(issue(file, index, id, 'id 只能包含小写字母、数字和连字符'));
    } else if (seen.has(id)) {
      issues.push(issue(file, index, id, 'id 重复'));
    } else {
      seen.add(id);
    }

    if (!nonEmpty(raw.reason)) issues.push(issue(file, index, id, '缺少 reason'));
    if (!Array.isArray(raw.sources) || raw.sources.length === 0) {
      issues.push(issue(file, index, id, '缺少 sources'));
    } else {
      raw.sources.forEach((source, sourceIndex) => {
        validateSource(source, issues, file, index, id, bibliographyIds, `sources[${sourceIndex}]`);
        if (isRecord(source) && nonEmpty(source.id)) sourceIds.add(source.id);
      });
    }

    const op = raw.op;
    if (op !== 'patch-era' && op !== 'drop-months' && op !== 'add-era') {
      issues.push(issue(file, index, id, `未知 op：${String(op)}`));
      return;
    }

    if (op === 'patch-era') {
      if (!isRecord(raw.target) || !integer(raw.target.ddbcEraId)) {
        issues.push(issue(file, index, id, 'patch-era 缺少 target.ddbcEraId'));
      }
      if (!isRecord(raw.set) || Object.keys(raw.set).length === 0) {
        issues.push(issue(file, index, id, 'patch-era 的 set 至少需要一个字段'));
      } else {
        if (raw.set.confidence !== undefined && !CONFIDENCE.has(raw.set.confidence as Confidence)) {
          issues.push(issue(file, index, id, 'patch-era confidence 非法'));
        }
        if (raw.set.followsEraOf !== undefined && typeof raw.set.followsEraOf !== 'string') {
          issues.push(issue(file, index, id, 'patch-era followsEraOf 必须是字符串'));
        }
        if (raw.set.retroactive !== undefined && typeof raw.set.retroactive !== 'boolean') {
          issues.push(issue(file, index, id, 'patch-era retroactive 必须是布尔值'));
        }
      }
      overrides.push(raw as unknown as PatchEraOverride);
      return;
    }

    if (op === 'drop-months') {
      const target = raw.target;
      if (!isRecord(target) || !integer(target.ddbcEraId)) {
        issues.push(issue(file, index, id, 'drop-months 缺少 target.ddbcEraId'));
      }
      if (!isRecord(target) || !integer(target.yearNo) || target.yearNo === 0) {
        issues.push(issue(file, index, id, 'drop-months 的 yearNo 必须是非零整数'));
      }
      if (isRecord(target) && target.months !== undefined) {
        if (!Array.isArray(target.months)) {
          issues.push(issue(file, index, id, 'drop-months 的 months 必须是数组'));
        } else {
          target.months.forEach((month, monthIndex) => {
            if (
              !isRecord(month) ||
              !integer(month.month) ||
              month.month < 1 ||
              month.month > 12 ||
              (month.leap !== undefined && typeof month.leap !== 'boolean')
            ) {
              issues.push(issue(file, index, id, `months[${monthIndex}] 非法`));
            }
          });
        }
      }
      overrides.push(raw as unknown as DropMonthsOverride);
      return;
    }

    const era = raw.era;
    if (!isRecord(era)) {
      issues.push(issue(file, index, id, 'add-era 缺少 era'));
    } else {
      for (const key of ['regimeId', 'regimeName', 'rulerName', 'name'] as const) {
        if (!nonEmpty(era[key])) issues.push(issue(file, index, id, `add-era era.${key} 不能为空`));
      }
      const slug = era.slug;
      if (!nonEmpty(slug) || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
        issues.push(issue(file, index, id, 'add-era 需要 era.slug（小写字母、数字、连字符）'));
      } else if (seenSlugs.has(slug)) {
        issues.push(issue(file, index, id, `add-era era.slug 重复：${slug}`));
      } else {
        seenSlugs.add(slug);
      }
      if (nonEmpty(era.regimeId) && !/^regime:[a-z0-9-]+$/.test(era.regimeId)) {
        issues.push(
          issue(file, index, id, 'add-era regimeId 必须形如 regime:<小写字母、数字、连字符>'),
        );
      }
      if (era.kind !== 'nianhao' && era.kind !== 'regnal') {
        issues.push(issue(file, index, id, 'add-era era.kind 必须是 nianhao 或 regnal'));
      }
      if (!CONFIDENCE.has(era.confidence as Confidence)) {
        issues.push(issue(file, index, id, 'add-era era.confidence 非法'));
      }
    }

    if (!Array.isArray(raw.years) || raw.years.length === 0) {
      issues.push(issue(file, index, id, 'add-era 至少需要一个 years 条目'));
    } else {
      raw.years.forEach((year, yearIndex) => {
        if (!isRecord(year)) {
          issues.push(issue(file, index, id, `years[${yearIndex}] 必须是对象`));
          return;
        }
        if (!integer(year.ordinal) || year.ordinal <= 0) {
          issues.push(issue(file, index, id, `years[${yearIndex}].ordinal 必须是正整数`));
        }
        if (!integer(year.y) || year.y === 0) {
          issues.push(issue(file, index, id, `years[${yearIndex}].y 不能为 0`));
        }
        if (!integer(year.firstMonth) || year.firstMonth < 1 || year.firstMonth > 12) {
          issues.push(issue(file, index, id, `years[${yearIndex}].firstMonth 非法`));
        }
        if (!integer(year.lastMonth) || year.lastMonth < 1 || year.lastMonth > 12) {
          issues.push(issue(file, index, id, `years[${yearIndex}].lastMonth 非法`));
        }
        for (const key of ['firstLeap', 'lastLeap'] as const) {
          if (year[key] !== undefined && typeof year[key] !== 'boolean') {
            issues.push(issue(file, index, id, `years[${yearIndex}].${key} 必须是布尔值`));
          }
        }
        const first = isDateText(year.firstDay) ? parseCalendarDate(year.firstDay) : null;
        const last = isDateText(year.lastDay) ? parseCalendarDate(year.lastDay) : null;
        if (!first)
          issues.push(issue(file, index, id, `years[${yearIndex}].firstDay 不是有效日期`));
        if (!last) issues.push(issue(file, index, id, `years[${yearIndex}].lastDay 不是有效日期`));
        if (first && last && first.jdn > last.jdn) {
          issues.push(issue(file, index, id, `years[${yearIndex}] firstDay 晚于 lastDay`));
        }
      });
    }
    if (raw.crossCheckDynasty !== undefined && !integer(raw.crossCheckDynasty)) {
      issues.push(issue(file, index, id, 'crossCheckDynasty 必须是整数'));
    }
    overrides.push(raw as unknown as AddEraOverride);
  });

  return { overrides, issues, sourceIds };
}

export function loadBibliographyIds(rootDir: string = ROOT_DIR): Set<string> {
  const path = join(rootDir, BIBLIOGRAPHY_PATH);
  if (!existsSync(path)) return new Set();
  const result = parseDataFileResult(path, rootDir);
  if (result.issue) throw new Error(result.issue.message);
  if (!Array.isArray(result.data)) return new Set();
  const ids = new Set<string>();
  for (const item of result.data) {
    if (isRecord(item) && nonEmpty(item.id)) ids.add(item.id);
  }
  return ids;
}

export function loadEraOverrides(
  rootDir: string = ROOT_DIR,
  bibliographyIds: Set<string> = loadBibliographyIds(rootDir),
): OverrideValidationResult {
  const path = join(rootDir, OVERRIDES_PATH);
  if (!existsSync(path)) {
    return { overrides: [], issues: [], sourceIds: new Set() };
  }
  const result = parseDataFileResult(path, rootDir);
  if (result.issue) {
    return { overrides: [], issues: [result.issue], sourceIds: new Set() };
  }
  return validateEraOverridesData(result.data, bibliographyIds, displayPath(path, rootDir));
}

export function validateEraOverridesFile(
  filePath: string,
  bibliographyIds: Set<string>,
  rootDir: string = ROOT_DIR,
): OverrideValidationResult {
  const result = parseDataFileResult(filePath, rootDir);
  if (result.issue) {
    return { overrides: [], issues: [result.issue], sourceIds: new Set() };
  }
  return validateEraOverridesData(result.data, bibliographyIds, displayPath(filePath, rootDir));
}

export function applyDropMonths(
  rows: EraMonthRow[],
  overrides: EraOverride[],
  file = OVERRIDES_PATH,
): DropMonthsResult {
  let current = rows;
  const issues: Issue[] = [];
  const warnings: string[] = [];
  let applied = 0;

  overrides.forEach((override, index) => {
    if (override.op !== 'drop-months') return;
    const targetEraId = `era:ddbc-${override.target.ddbcEraId}`;
    const before = current.length;
    const matched = current.filter(
      (row) => row.eraId === override.target.ddbcEraId && row.year === override.target.yearNo,
    );
    if (matched.length === 0) {
      issues.push(
        issue(
          file,
          index,
          override.id,
          `找不到目标 erayear：${override.target.ddbcEraId}/${override.target.yearNo}`,
        ),
      );
      return;
    }

    const months = override.target.months;
    current = current.filter((row) => {
      if (row.eraId !== override.target.ddbcEraId || row.year !== override.target.yearNo)
        return true;
      if (!months) return false;
      return !months.some((month) => month.month === row.month && Boolean(month.leap) === row.leap);
    });

    const removed = before - current.length;
    if (removed === 0) {
      warnings.push(`${override.id}: ${targetEraId}/${override.target.yearNo} 没有匹配的月份`);
    } else {
      applied += 1;
    }
  });

  return { rows: current, applied, warnings, issues };
}

function ensureRegime(tables: EraTables, id: string, name: string, nameTrad: string): EraRegime {
  const existing = tables.regimes.find((regime) => regime.id === id);
  if (existing) {
    existing.name = name;
    existing.nameTrad = nameTrad;
    return existing;
  }
  const created: EraRegime = { id, name, nameTrad, ddbcDynastyId: null };
  tables.regimes.push(created);
  return created;
}

function ensureRuler(tables: EraTables, id: string, regimeId: string, name: string): EraRuler {
  const existing = tables.rulers.find((ruler) => ruler.id === id);
  if (existing) {
    existing.name = name;
    existing.nameTrad = name;
    existing.regimeId = regimeId;
    return existing;
  }
  const created: EraRuler = {
    id,
    regimeId,
    name,
    nameTrad: name,
    altNames: [],
    ddbcEmperorId: null,
  };
  tables.rulers.push(created);
  return created;
}

export function applyEraOverrides(
  tables: EraTables,
  overrides: EraOverride[],
  file = OVERRIDES_PATH,
): ApplyOverridesResult {
  const issues: Issue[] = [];
  const warnings: string[] = [];
  const explicitFollows = new Map<string, string>();
  const sourceIds = new Set<string>();
  let applied = 0;

  const eras = new Map(tables.eras.map((era) => [era.id, era]));
  const explicitSource = (override: EraOverride): void => {
    for (const source of override.sources) sourceIds.add(source.id);
  };

  overrides.forEach((override, index) => {
    if (override.op !== 'patch-era') return;
    const era = eras.get(`era:ddbc-${override.target.ddbcEraId}`);
    if (!era) {
      issues.push(issue(file, index, override.id, `找不到目标 era：${override.target.ddbcEraId}`));
      return;
    }

    const set = override.set;
    let regimeId = era.regimeId;
    if (set.regimeId) {
      regimeId = set.regimeId;
      const currentRegime = tables.regimes.find((regime) => regime.id === era.regimeId);
      const targetName = set.regimeName ?? currentRegime?.name ?? regimeId;
      const targetTrad = set.regimeName ?? currentRegime?.nameTrad ?? targetName;
      ensureRegime(tables, regimeId, targetName, targetTrad);
      era.regimeId = regimeId;
      const ruler = tables.rulers.find((item) => item.id === era.rulerId);
      if (ruler) ruler.regimeId = regimeId;
    } else if (set.regimeName) {
      const regime = tables.regimes.find((item) => item.id === era.regimeId);
      if (regime) {
        regime.name = set.regimeName;
        regime.nameTrad = set.regimeName;
      } else {
        ensureRegime(tables, era.regimeId, set.regimeName, set.regimeName);
      }
    }

    if (set.rulerName) ensureRuler(tables, era.rulerId, regimeId, set.rulerName);
    if (set.name !== undefined) era.name = set.name;
    if (set.retroactive !== undefined) era.retroactive = set.retroactive;
    if (set.confidence !== undefined) era.confidence = set.confidence;
    if (set.note !== undefined) era.note = set.note;
    if (set.followsEraOf !== undefined) explicitFollows.set(era.id, set.followsEraOf);

    applied += 1;
    explicitSource(override);
  });

  overrides.forEach((override, index) => {
    if (override.op !== 'add-era') return;
    const id = `era:local-${override.era.slug}`;
    if (eras.has(id)) {
      issues.push(issue(file, index, override.id, `add-era 生成的 era id 重复：${id}`));
      return;
    }

    const regime = ensureRegime(
      tables,
      override.era.regimeId,
      override.era.regimeName,
      override.era.regimeName,
    );
    const rulerId = `ruler:local-${override.era.slug}`;
    ensureRuler(tables, rulerId, regime.id, override.era.rulerName);

    const years = override.years
      .map((year) => {
        const first = parseCalendarDate(year.firstDay);
        const last = parseCalendarDate(year.lastDay);
        if (!first || !last || first.jdn > last.jdn) {
          issues.push(
            issue(
              file,
              index,
              override.id,
              `add-era 年份日期非法：${year.firstDay}/${year.lastDay}`,
            ),
          );
          return null;
        }
        return { ...year, startJdn: first.jdn, endJdn: last.jdn };
      })
      .filter((year): year is AddEraYear & { startJdn: number; endJdn: number } => year !== null)
      .sort((a, b) => a.y - b.y || a.startJdn - b.startJdn);

    if (years.length === 0) return;
    const firstYear = years[0]!;
    const lastYear = years.at(-1)!;

    const era = {
      id,
      regimeId: regime.id,
      rulerId,
      kind: override.era.kind,
      name: override.era.name,
      startJdn: firstYear.startJdn,
      endJdn: lastYear.endJdn,
      startYear: firstYear.y,
      startMonth: firstYear.firstMonth,
      ...(firstYear.firstLeap ? { startLeap: true } : {}),
      endYear: lastYear.y,
      endMonth: lastYear.lastMonth,
      firstYearNumber: firstYear.ordinal,
      confidence: override.era.confidence,
      ...(override.era.note ? { note: override.era.note } : {}),
      sources: [],
    };
    tables.eras.push(era);
    eras.set(id, era);

    const nameRecord: EraNameRecord = { nameTrad: override.era.name, altNames: [] };
    tables.eraNames[id] = nameRecord;

    const displayOrder = override.crossCheckDynasty ?? 9999;
    for (const year of years) {
      tables.eraYears.push({
        y: year.y,
        eraId: id,
        ordinal: year.ordinal,
        label: '',
        firstMonth: year.firstMonth,
        lastMonth: year.lastMonth,
        ...(year.firstMonth !== 1 || year.firstLeap || year.lastMonth !== 12
          ? {
              monthsLabel: `${monthName(year.firstMonth, year.firstLeap)}–${monthName(
                year.lastMonth,
                year.lastLeap,
              )}`,
            }
          : {}),
        startJdn: year.startJdn,
        endJdn: year.endJdn,
        primary: false,
        displayOrder,
      });
    }

    applied += 1;
    explicitSource(override);
  });

  recomputeEraYearLabels(tables.eraYears, tables.eras);
  recomputeFollows(tables.eras);
  for (const [eraId, follows] of explicitFollows) {
    const era = eras.get(eraId);
    if (era) era.followsEraOf = follows;
  }
  recomputePrimary(tables.eraYears, tables.eras);

  tables.eraYears.sort(
    (a, b) => a.y - b.y || a.displayOrder - b.displayOrder || a.startJdn - b.startJdn,
  );

  warnings.push(...tables.warnings);
  tables.warnings = warnings;

  return { applied, warnings, issues, sourceIds };
}

export function reportOverrideIssues(result: OverrideValidationResult): void {
  reportIssues('eras-overrides', result.issues);
}

export function readOverridesText(): string {
  return readFileSync(join(ROOT_DIR, OVERRIDES_PATH), 'utf8');
}
