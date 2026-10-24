import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Confidence, EraSpan, EraYear } from '../../schema/types';
import { dateToJdn, formatJdn, jdnToDate } from '../../src/lib/era/calendar';
import type { EraNameRecord, EraRegime, EraRuler } from '../../src/lib/era';
import { ganzhi } from '../../src/lib/era/year';
import { ROOT_DIR, displayPath, isRecord, parseDataFileResult } from '../lib/io';
import { reportIssues, type Issue } from '../lib/issues';
import {
  type EraMonthRow,
  type EraTables,
  monthName,
  recomputeEraYearLabels,
  recomputeFollows,
  recomputePrimary,
  setEraYearLabelSuffix,
  toSimplified,
} from './eras-lib';
import { ddbcDynastyOf, loadRegimeIdIndex, validateOverrideRegimeRefs } from './eras-regime-ids';

export const OVERRIDES_PATH = 'data-src/eras/overrides.yaml';

/** 陈垣《二十史朔闰表》勵耘書屋本 scan on Wikimedia Commons (Q4). */
export const CHEN_YUAN_SHUORUN = {
  commonsFile: 'File:SSID-12410173 二十史朔閏表.pdf',
  sha1: '6b3c72dddde02d3f79cf255b424d62627d6a348a',
  pages: 242,
} as const;
const CHEN_YUAN_LOCATOR = /SSID-12410173|勵耘書屋本|励耘书屋本|朔閏表|朔闰表/u;
const BIBLIOGRAPHY_PATH = 'data-src/bibliography.yaml';
const CONFIDENCE = new Set<Confidence>(['high', 'medium', 'low', 'none']);
const PATCH_MONTH_KEYS = ['firstDay', 'lastDay', 'startFrom', 'yearNo', 'month', 'leap'] as const;
const STEMS = '甲乙丙丁戊己庚辛壬癸';
const BRANCHES = '子丑寅卯辰巳午未申酉戌亥';

function nextGanzhi(value: string): string | undefined {
  if (value.length !== 2) return undefined;
  const stem = STEMS.indexOf(value[0]!);
  const branch = BRANCHES.indexOf(value[1]!);
  if (stem < 0 || branch < 0 || stem % 2 !== branch % 2) return undefined;
  return `${STEMS[(stem + 1) % STEMS.length]}${BRANCHES[(branch + 1) % BRANCHES.length]}`;
}

export interface EraOverrideSource {
  id: string;
  locator: string;
  textBasis?: string;
  quote?: string;
  pageVerified?: boolean;
  sha1?: string;
  page?: string;
  accessed?: string;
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
  labelSuffix?: string;
}

export interface AddEraMonth {
  yearOrdinal: number;
  month: number;
  leap: boolean;
  monthNameTrad?: string;
  firstDay: string;
  lastDay: string;
  startFrom?: number;
}

/** Derive era years from another regime's calendar (eraYears give the year boundaries). */
export interface AddEraYearsAuto {
  calendarRegime: string | string[];
  firstY: number;
  lastY: number;
  firstOrdinal?: number;
  firstDay?: string;
  lastDay?: string;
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
    followsEraOf?: string;
    retroactive?: boolean;
    approx?: boolean;
  };
  years?: AddEraYear[];
  yearsAuto?: AddEraYearsAuto;
  crossCheckDynasty?: number;
  calendar?: 'gregorian';
  months?: AddEraMonth[];
}

export interface PatchMonthOverride extends OverrideBase {
  op: 'patch-month';
  target: { monthId: number };
  was: {
    firstDay?: string;
    lastDay?: string;
    startFrom?: number;
    yearNo?: number;
    month?: number;
    leap?: boolean;
  };
  set: {
    firstDay?: string;
    lastDay?: string;
    startFrom?: number;
    yearNo?: number;
    month?: number;
    leap?: boolean;
  };
}

export interface RenumberYearOverride extends OverrideBase {
  op: 'renumber-year';
  target: { ddbcEraId: number; yearNo: number };
  set: { yearNo: number };
}

export interface AddMonthsMonth {
  yearNo: number;
  month: number;
  leap?: boolean;
  monthNameTrad: string;
  firstDay: string;
  lastDay: string;
  startFrom?: number;
}

export interface AddMonthsOverride extends OverrideBase {
  op: 'add-months';
  target: { ddbcEraId: number };
  months: AddMonthsMonth[];
}

export interface NameEraOverride extends OverrideBase {
  op: 'name-era';
  target: { ddbcEraId: number };
  set: { name?: string; rulerName?: string };
}

export interface MergeEraOverride extends OverrideBase {
  op: 'merge-era';
  target: { ddbcEraId: number };
  into: { ddbcEraId: number };
}

export interface FollowErasOverride extends OverrideBase {
  op: 'follow-eras';
  regime: { id: string; name: string };
  rulerName: string;
  follows: { ddbcEraIds?: number[]; regimeId?: string };
  from: string;
  to: string;
  confidence?: Confidence;
  note?: string;
}

export type EraOverride =
  | PatchEraOverride
  | DropMonthsOverride
  | AddEraOverride
  | PatchMonthOverride
  | RenumberYearOverride
  | AddMonthsOverride
  | NameEraOverride
  | MergeEraOverride
  | FollowErasOverride;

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

export interface MonthOverridesResult {
  rows: EraMonthRow[];
  applied: number;
  issues: Issue[];
}

export interface MergeErasResult {
  rows: EraMonthRow[];
  applied: number;
  issues: Issue[];
  aliases: Map<string, string>;
}

export interface EraNameOverrides {
  eraNames: Map<number, string>;
  rulerNames: Map<number, string>;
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

function sourcesCiteChenYuan(sources: unknown[]): boolean {
  if (!Array.isArray(sources)) return false;
  for (const source of sources) {
    if (!isRecord(source)) continue;
    const locatorText = typeof source.locator === 'string' ? source.locator : '';
    if (CHEN_YUAN_LOCATOR.test(locatorText)) {
      if (
        source.sha1 === CHEN_YUAN_SHUORUN.sha1 &&
        source.page !== undefined &&
        source.page !== null
      ) {
        const page = typeof source.page === 'number' ? source.page : Number(source.page);
        if (Number.isInteger(page) && page >= 1 && page <= CHEN_YUAN_SHUORUN.pages) {
          return true;
        }
      }
    }
  }
  return false;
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

function issue(
  file: string,
  index: number,
  id: string,
  message: string,
  pathPrefix = 'overrides',
): Issue {
  const label = id.length > 0 ? id : `#${index + 1}`;
  return {
    level: 'error',
    file,
    path: `${pathPrefix}[${index}]`,
    message: `条目 ${label}: ${message}`,
  };
}

/** 网页出处：locator 以 http:// 或 https:// 开头（DESIGN 丁组，无法逐字核对，不带 quote）。 */
function isWebLocator(value: unknown): value is string {
  return typeof value === 'string' && /^https?:\/\//i.test(value.trim());
}

function isGovHost(hostname: string): boolean {
  return hostname === 'gov.cn' || hostname.endsWith('.gov.cn');
}

function isGregorianDateText(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number) as [number, number, number];
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

export function validateSource(
  value: unknown,
  issues: Issue[],
  file: string,
  index: number,
  id: string,
  bibliographyIds: Set<string>,
  prefix: string,
  pathPrefix = 'overrides',
  bibliographyGroups?: Map<string, string>,
): value is EraOverrideSource {
  const sourceIssue = (message: string) => issue(file, index, id, message, pathPrefix);
  if (!isRecord(value)) {
    issues.push(sourceIssue(`${prefix} 必须是对象`));
    return false;
  }
  let ok = true;
  const sourceId = value.id;
  if (!nonEmpty(sourceId)) {
    issues.push(sourceIssue(`${prefix} 缺少 id`));
    ok = false;
  } else if (!bibliographyIds.has(sourceId)) {
    issues.push(sourceIssue(`source id 不在 bibliography：${sourceId}`));
    ok = false;
  }
  if (!nonEmpty(value.locator)) {
    issues.push(sourceIssue(`${prefix} 缺少 locator`));
    ok = false;
  }
  const locatorText = typeof value.locator === 'string' ? value.locator : '';
  if (isWebLocator(locatorText)) {
    const webLocator = locatorText.trim();
    if (value.accessed === undefined) {
      issues.push(sourceIssue('网页出处需要 accessed（YYYY-MM-DD）'));
      ok = false;
    } else if (typeof value.accessed !== 'string') {
      issues.push(sourceIssue('accessed 必须是 YYYY-MM-DD 字符串'));
      ok = false;
    } else if (!isGregorianDateText(value.accessed)) {
      issues.push(sourceIssue(`accessed 不是有效日期（YYYY-MM-DD）：${value.accessed}`));
      ok = false;
    }
    const hostname = (() => {
      try {
        return new URL(webLocator).hostname;
      } catch {
        return '';
      }
    })();
    if (!isGovHost(hostname)) {
      issues.push(sourceIssue(`网页出处必须是政府网站域名（gov.cn）：${hostname || webLocator}`));
      ok = false;
    }
    if (
      value.quote !== undefined ||
      value.textBasis !== undefined ||
      value.sha1 !== undefined ||
      value.page !== undefined ||
      value.pageVerified !== undefined
    ) {
      issues.push(
        sourceIssue('网页出处不能带 quote/textBasis/sha1/page/pageVerified（无法逐字核对）'),
      );
      ok = false;
    }
    if (bibliographyGroups !== undefined) {
      const group = nonEmpty(sourceId) ? bibliographyGroups.get(sourceId) : undefined;
      if (group !== '丁') {
        issues.push(sourceIssue('网页出处只限书目丁组（1912 年后国内权威来源）'));
        ok = false;
      }
    }
    // 网页出处即满足「缺少 textBasis 或 sha1+page」的要求（无法逐字核对，故不带）。
    return ok;
  }
  if (value.accessed !== undefined) {
    issues.push(sourceIssue('accessed 只用于网页出处'));
    ok = false;
  }
  if (
    value.textBasis !== undefined &&
    !(typeof value.textBasis === 'string' && /^wikisource@\d+$/.test(value.textBasis))
  ) {
    issues.push(sourceIssue(`${prefix} textBasis 格式错误（应如 wikisource@123）`));
    ok = false;
  }
  const citesShuorun = CHEN_YUAN_LOCATOR.test(locatorText);
  if (value.sha1 !== undefined || citesShuorun) {
    // Q4 / lead review item 4: the only scan we cite by sha1 is 陈垣《二十史朔闰表》勵耘書屋本,
    // Commons File:SSID-12410173 二十史朔閏表.pdf (242 pages). Pin the exact hash.
    if (value.sha1 !== CHEN_YUAN_SHUORUN.sha1) {
      issues.push(
        sourceIssue(
          `${prefix} sha1 必须是勵耘書屋本《二十史朔閏表》（Commons SSID-12410173）的 ${CHEN_YUAN_SHUORUN.sha1}`,
        ),
      );
      ok = false;
    }
    const page = typeof value.page === 'number' ? value.page : Number(value.page);
    if (!Number.isInteger(page) || page < 1 || page > CHEN_YUAN_SHUORUN.pages) {
      issues.push(sourceIssue(`${prefix} 朔闰表引文须有 page（1–${CHEN_YUAN_SHUORUN.pages}）`));
      ok = false;
    }
  }
  if (value.pageVerified !== undefined && typeof value.pageVerified !== 'boolean') {
    issues.push(sourceIssue(`${prefix} pageVerified 必须是布尔值`));
    ok = false;
  }
  const hasTextBasis = nonEmpty(value.textBasis) || /wikisource@\d+/.test(locatorText);
  const hasShaPage =
    nonEmpty(value.sha1) && (nonEmpty(value.page) || typeof value.page === 'number');
  if (value.pageVerified === false && !hasTextBasis) {
    issues.push(
      sourceIssue(`${prefix} pageVerified:false 的出处必须带 textBasis（wikisource@<revid>）`),
    );
    ok = false;
  } else if (!hasTextBasis && !hasShaPage) {
    issues.push(sourceIssue(`${prefix} 缺少 textBasis（wikisource@<revid>）或 sha1+page`));
    ok = false;
  }
  return ok;
}

export function validateEraOverridesData(
  data: unknown,
  bibliographyIds: Set<string>,
  file = OVERRIDES_PATH,
  bibliographyGroups?: Map<string, string>,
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
  const followWindows: { id: string; regimeId: string; from: number; to: number }[] = [];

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
        validateSource(
          source,
          issues,
          file,
          index,
          id,
          bibliographyIds,
          `sources[${sourceIndex}]`,
          'overrides',
          bibliographyGroups,
        );
        if (isRecord(source) && nonEmpty(source.id)) sourceIds.add(source.id);
      });
      if (raw.sources.every((source) => isRecord(source) && isWebLocator(source.locator))) {
        issues.push(issue(file, index, id, '至少需要一条可逐字核对的出处（维基文库或陈垣）'));
      }
    }

    const op = raw.op;
    if (
      op !== 'patch-era' &&
      op !== 'drop-months' &&
      op !== 'add-era' &&
      op !== 'patch-month' &&
      op !== 'renumber-year' &&
      op !== 'add-months' &&
      op !== 'name-era' &&
      op !== 'merge-era' &&
      op !== 'follow-eras'
    ) {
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
        for (const key of ['name', 'regimeName', 'rulerName'] as const) {
          if (raw.set[key] !== undefined && !nonEmpty(raw.set[key])) {
            issues.push(issue(file, index, id, `patch-era ${key} 不能为空`));
          }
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

    if (op === 'patch-month') {
      const target = raw.target;
      if (!isRecord(target) || !integer(target.monthId)) {
        issues.push(issue(file, index, id, 'patch-month 缺少 target.monthId'));
      }
      const set = raw.set;
      if (!isRecord(set) || Object.keys(set).length === 0) {
        issues.push(issue(file, index, id, 'patch-month 的 set 至少需要一个字段'));
      } else {
        for (const key of ['firstDay', 'lastDay'] as const) {
          const value = set[key];
          if (value === undefined) continue;
          if (!isDateText(value) || !parseCalendarDate(value)) {
            issues.push(issue(file, index, id, `patch-month ${key} 不是有效日期`));
          }
        }
        if (set.startFrom !== undefined && (!integer(set.startFrom) || set.startFrom < 1)) {
          issues.push(issue(file, index, id, 'patch-month startFrom 必须是 ≥1 的整数'));
        }
        if (set.yearNo !== undefined && (!integer(set.yearNo) || set.yearNo === 0)) {
          issues.push(issue(file, index, id, 'patch-month yearNo 必须是非零整数'));
        }
        if (set.month !== undefined && (!integer(set.month) || set.month < 1 || set.month > 12)) {
          issues.push(issue(file, index, id, 'patch-month month 须为 1–12 的整数'));
        }
        if (set.leap !== undefined && typeof set.leap !== 'boolean') {
          issues.push(issue(file, index, id, 'patch-month leap 须为布尔值'));
        }
        const first = isDateText(set.firstDay) ? parseCalendarDate(set.firstDay) : null;
        const last = isDateText(set.lastDay) ? parseCalendarDate(set.lastDay) : null;
        if (first && last && first.jdn > last.jdn) {
          issues.push(issue(file, index, id, 'patch-month 结果 first 晚于 last'));
        }
      }
      const was = raw.was;
      if (!isRecord(was)) {
        issues.push(issue(file, index, id, 'patch-month 缺少 was（DDBC 原值）'));
      }
      if (isRecord(set) && isRecord(was)) {
        const setKeys = Object.keys(set);
        const wasKeys = Object.keys(was);
        for (const key of setKeys) {
          if (!wasKeys.includes(key)) {
            issues.push(issue(file, index, id, `patch-month was 缺少字段：${key}`));
          }
        }
        for (const key of wasKeys) {
          if (!setKeys.includes(key)) {
            issues.push(issue(file, index, id, `patch-month was 有多余字段：${key}`));
          }
        }
        for (const key of PATCH_MONTH_KEYS) {
          const wasValue = was[key];
          if (wasValue === undefined) continue;
          if (key === 'firstDay' || key === 'lastDay') {
            if (!isDateText(wasValue) || !parseCalendarDate(wasValue)) {
              issues.push(issue(file, index, id, `patch-month was ${key} 不是有效日期`));
            }
          } else if (key === 'startFrom') {
            if (!integer(wasValue) || wasValue < 1) {
              issues.push(issue(file, index, id, 'patch-month was startFrom 必须是 ≥1 的整数'));
            }
          } else if (key === 'yearNo') {
            if (!integer(wasValue) || wasValue === 0) {
              issues.push(issue(file, index, id, 'patch-month was yearNo 必须是非零整数'));
            }
          } else if (key === 'month') {
            if (!integer(wasValue) || wasValue < 1 || wasValue > 12) {
              issues.push(issue(file, index, id, 'patch-month was month 须为 1–12 的整数'));
            }
          } else {
            if (typeof wasValue !== 'boolean') {
              issues.push(issue(file, index, id, 'patch-month was leap 须为布尔值'));
            }
          }
          if (set[key] === undefined) continue;
          if (key === 'firstDay' || key === 'lastDay') {
            const wasDate = isDateText(wasValue) ? parseCalendarDate(wasValue) : null;
            const setDate = isDateText(set[key]) ? parseCalendarDate(set[key]) : null;
            if (wasDate && setDate && wasDate.jdn === setDate.jdn) {
              issues.push(
                issue(file, index, id, `patch-month ${key} 的 was 与 set 相同，覆写无效`),
              );
            }
          } else if (wasValue === set[key]) {
            issues.push(issue(file, index, id, `patch-month ${key} 的 was 与 set 相同，覆写无效`));
          }
        }
      }
      overrides.push(raw as unknown as PatchMonthOverride);
      return;
    }

    if (op === 'renumber-year') {
      const target = raw.target;
      if (!isRecord(target) || !integer(target.ddbcEraId)) {
        issues.push(issue(file, index, id, 'renumber-year 缺少 target.ddbcEraId'));
      }
      if (!isRecord(target) || !integer(target.yearNo) || target.yearNo === 0) {
        issues.push(issue(file, index, id, 'renumber-year 的 target.yearNo 必须是非零整数'));
      }
      if (!isRecord(raw.set) || !integer(raw.set.yearNo) || raw.set.yearNo === 0) {
        issues.push(issue(file, index, id, 'renumber-year 的 set.yearNo 必须是非零整数'));
      }
      overrides.push(raw as unknown as RenumberYearOverride);
      return;
    }

    if (op === 'add-months') {
      const target = raw.target;
      if (!isRecord(target) || !integer(target.ddbcEraId)) {
        issues.push(issue(file, index, id, 'add-months 缺少 target.ddbcEraId'));
      }
      if (!Array.isArray(raw.months) || raw.months.length === 0) {
        issues.push(issue(file, index, id, 'add-months 至少需要一个 months 条目'));
      } else {
        if (raw.months.length > 999) {
          issues.push(issue(file, index, id, 'add-months 最多 999 个月'));
        }
        raw.months.forEach((month, monthIndex) => {
          if (!isRecord(month)) {
            issues.push(issue(file, index, id, `months[${monthIndex}] 必须是对象`));
            return;
          }
          if (!integer(month.yearNo) || month.yearNo === 0) {
            issues.push(issue(file, index, id, `months[${monthIndex}].yearNo 必须是非零整数`));
          }
          if (!integer(month.month) || month.month < 1 || month.month > 12) {
            issues.push(issue(file, index, id, `months[${monthIndex}].month 非法`));
          }
          if (month.leap !== undefined && typeof month.leap !== 'boolean') {
            issues.push(issue(file, index, id, `months[${monthIndex}].leap 必须是布尔值`));
          }
          if (!nonEmpty(month.monthNameTrad)) {
            issues.push(issue(file, index, id, `months[${monthIndex}].monthNameTrad 不能为空`));
          }
          if (month.startFrom !== undefined && (!integer(month.startFrom) || month.startFrom < 1)) {
            issues.push(issue(file, index, id, `months[${monthIndex}].startFrom 必须是 ≥1 的整数`));
          }
          const first = isDateText(month.firstDay) ? parseCalendarDate(month.firstDay) : null;
          const last = isDateText(month.lastDay) ? parseCalendarDate(month.lastDay) : null;
          if (!first) {
            issues.push(issue(file, index, id, `months[${monthIndex}].firstDay 不是有效日期`));
          }
          if (!last) {
            issues.push(issue(file, index, id, `months[${monthIndex}].lastDay 不是有效日期`));
          }
          if (first && last && first.jdn > last.jdn) {
            issues.push(issue(file, index, id, `months[${monthIndex}] firstDay 晚于 lastDay`));
          }
        });
      }
      overrides.push(raw as unknown as AddMonthsOverride);
      return;
    }

    if (op === 'name-era') {
      const target = raw.target;
      if (!isRecord(target) || !integer(target.ddbcEraId)) {
        issues.push(issue(file, index, id, 'name-era 缺少 target.ddbcEraId'));
      }
      if (!isRecord(raw.set) || Object.keys(raw.set).length === 0) {
        issues.push(issue(file, index, id, 'name-era 的 set 至少需要一个字段'));
      } else {
        for (const key of ['name', 'rulerName'] as const) {
          if (raw.set[key] !== undefined && !nonEmpty(raw.set[key])) {
            issues.push(issue(file, index, id, `name-era ${key} 不能为空`));
          }
        }
      }
      overrides.push(raw as unknown as NameEraOverride);
      return;
    }

    if (op === 'merge-era') {
      const target = raw.target;
      const into = raw.into;
      const targetOk =
        isRecord(target) && integer(target.ddbcEraId) && (target.ddbcEraId as number) > 0;
      const intoOk = isRecord(into) && integer(into.ddbcEraId) && (into.ddbcEraId as number) > 0;
      if (!targetOk) {
        issues.push(issue(file, index, id, 'merge-era 缺少 target.ddbcEraId'));
      }
      if (!intoOk) {
        issues.push(issue(file, index, id, 'merge-era 缺少 into.ddbcEraId'));
      }
      if (targetOk && intoOk && (target.ddbcEraId as number) === (into.ddbcEraId as number)) {
        issues.push(issue(file, index, id, 'merge-era target 与 into 不能相同'));
      }
      overrides.push(raw as unknown as MergeEraOverride);
      return;
    }

    if (op === 'follow-eras') {
      const regime = raw.regime;
      if (!isRecord(regime)) {
        issues.push(issue(file, index, id, 'follow-eras 缺少 regime'));
      } else {
        if (!nonEmpty(regime.id)) {
          issues.push(issue(file, index, id, 'follow-eras 缺少 regime.id'));
        } else if (!/^regime:[a-z0-9]+(-[a-z0-9]+)*$/.test(regime.id)) {
          issues.push(
            issue(
              file,
              index,
              id,
              'follow-eras 的 regime.id 必须形如 regime:<小写字母、数字、连字符>',
            ),
          );
        } else if (/^regime:ddbc-/.test(regime.id)) {
          issues.push(
            issue(
              file,
              index,
              id,
              'follow-eras 的 regime.id 不能是 DDBC 政权 id（regime:ddbc-*），须用 PR #16 政权 id',
            ),
          );
        }
        if (!nonEmpty(regime.name)) {
          issues.push(issue(file, index, id, 'follow-eras 缺少 regime.name'));
        }
      }
      if (!nonEmpty(raw.rulerName)) {
        issues.push(issue(file, index, id, 'follow-eras 缺少 rulerName'));
      }
      const follows = raw.follows;
      let followsOk = false;
      if (!isRecord(follows)) {
        issues.push(issue(file, index, id, 'follow-eras 缺少 follows'));
      } else {
        const hasIds = follows.ddbcEraIds !== undefined;
        const hasRegime = follows.regimeId !== undefined;
        if (hasIds === hasRegime) {
          issues.push(
            issue(
              file,
              index,
              id,
              'follow-eras 的 follows 必须且只能提供 ddbcEraIds 或 regimeId（不能两者都有或都无）',
            ),
          );
        } else if (hasIds) {
          if (
            !Array.isArray(follows.ddbcEraIds) ||
            follows.ddbcEraIds.length === 0 ||
            !follows.ddbcEraIds.every((value) => integer(value))
          ) {
            issues.push(
              issue(file, index, id, 'follow-eras 的 follows.ddbcEraIds 必须是非空整数数组'),
            );
          } else {
            followsOk = true;
          }
        } else if (!nonEmpty(follows.regimeId)) {
          issues.push(issue(file, index, id, 'follow-eras 的 follows.regimeId 不能为空'));
        } else {
          followsOk = true;
        }
      }
      const from = typeof raw.from === 'string' ? parseCalendarDate(raw.from) : null;
      const to = typeof raw.to === 'string' ? parseCalendarDate(raw.to) : null;
      if (!from) issues.push(issue(file, index, id, 'follow-eras from 不是有效日期'));
      if (!to) issues.push(issue(file, index, id, 'follow-eras to 不是有效日期'));
      if (from && to && from.jdn > to.jdn) {
        issues.push(issue(file, index, id, 'follow-eras from 晚于 to'));
      }
      if (raw.confidence !== undefined && !CONFIDENCE.has(raw.confidence as Confidence)) {
        issues.push(issue(file, index, id, 'follow-eras confidence 非法'));
      }
      if (raw.note !== undefined && typeof raw.note !== 'string') {
        issues.push(issue(file, index, id, 'follow-eras note 必须是字符串'));
      }
      if (followsOk && isRecord(regime) && nonEmpty(regime.id) && from && to) {
        const overlap = followWindows.find(
          (window) =>
            window.regimeId === regime.id && window.from <= to.jdn && from.jdn <= window.to,
        );
        if (overlap) {
          issues.push(
            issue(
              file,
              index,
              id,
              `follow-eras 同一政权 ${regime.id} 的窗口重叠（与 ${overlap.id}）`,
            ),
          );
        }
        followWindows.push({ id, regimeId: regime.id, from: from.jdn, to: to.jdn });
      }
      overrides.push(raw as unknown as FollowErasOverride);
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
      if (era.followsEraOf !== undefined && !nonEmpty(era.followsEraOf)) {
        issues.push(issue(file, index, id, 'add-era era.followsEraOf 必须是非空字符串'));
      }
      if (era.retroactive !== undefined && typeof era.retroactive !== 'boolean') {
        issues.push(issue(file, index, id, 'add-era era.retroactive 必须是布尔值'));
      }
      if (era.approx !== undefined && typeof era.approx !== 'boolean') {
        issues.push(issue(file, index, id, 'add-era era.approx 必须是布尔值'));
      }
    }
    if (raw.calendar !== undefined && raw.calendar !== 'gregorian') {
      issues.push(issue(file, index, id, "add-era calendar 只能是 'gregorian'"));
    }
    const gregorian = raw.calendar === 'gregorian';

    const yearsPresent = raw.years !== undefined;
    const yearsAutoPresent = raw.yearsAuto !== undefined;
    if (yearsPresent === yearsAutoPresent) {
      issues.push(issue(file, index, id, 'add-era 须且只能有 years 或 yearsAuto 之一'));
    }
    const yearsAuto = isRecord(raw.yearsAuto) ? raw.yearsAuto : null;
    if (gregorian && yearsAutoPresent) {
      issues.push(issue(file, index, id, '公历 add-era 不得带 yearsAuto'));
    }
    if (yearsAutoPresent && raw.months !== undefined) {
      issues.push(issue(file, index, id, 'add-era yearsAuto 不得带 months'));
    }

    if (Array.isArray(raw.years) && raw.years.length > 0) {
      const yearOrdinals = new Set<number>();
      raw.years.forEach((year, yearIndex) => {
        if (!isRecord(year)) {
          issues.push(issue(file, index, id, `years[${yearIndex}] 必须是对象`));
          return;
        }
        if (!integer(year.ordinal) || year.ordinal <= 0) {
          issues.push(issue(file, index, id, `years[${yearIndex}].ordinal 必须是正整数`));
        } else {
          yearOrdinals.add(year.ordinal);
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
        if (year.labelSuffix !== undefined && !nonEmpty(year.labelSuffix)) {
          issues.push(issue(file, index, id, `years[${yearIndex}].labelSuffix 必须是非空字符串`));
        }
        if (gregorian && (year.firstLeap !== undefined || year.lastLeap !== undefined)) {
          issues.push(
            issue(file, index, id, `years[${yearIndex}] gregorian 年不能有 firstLeap/lastLeap`),
          );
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

      if (raw.months !== undefined) {
        if (!Array.isArray(raw.months)) {
          issues.push(issue(file, index, id, 'months 必须是数组'));
        } else {
          if (gregorian) {
            issues.push(issue(file, index, id, '公历 add-era 不得带 months'));
          }
          const citesChen = sourcesCiteChenYuan(Array.isArray(raw.sources) ? raw.sources : []);
          if (!citesChen) {
            issues.push(issue(file, index, id, 'add-era months 须引陈垣朔闰表（sha1+page）'));
          }
          const monthEntries = raw.months as unknown[];
          const seenMonthKeys = new Set<string>();
          const flatMonths: Array<{
            first: NonNullable<ReturnType<typeof parseCalendarDate>>;
            last: NonNullable<ReturnType<typeof parseCalendarDate>>;
          }> = [];
          const monthsByYear = new Map<
            number,
            Array<{
              first: ReturnType<typeof parseCalendarDate>;
              last: ReturnType<typeof parseCalendarDate>;
              startFrom: number;
              index: number;
            }>
          >();
          monthEntries.forEach((monthRaw, monthIndex) => {
            if (!isRecord(monthRaw)) {
              issues.push(issue(file, index, id, `months[${monthIndex}] 必须是对象`));
              return;
            }
            const allowed = new Set([
              'yearOrdinal',
              'month',
              'leap',
              'monthNameTrad',
              'firstDay',
              'lastDay',
              'startFrom',
            ]);
            for (const key of Object.keys(monthRaw)) {
              if (!allowed.has(key)) {
                issues.push(issue(file, index, id, `months[${monthIndex}] 含未知字段：${key}`));
              }
            }
            if (!integer(monthRaw.yearOrdinal) || !yearOrdinals.has(monthRaw.yearOrdinal)) {
              issues.push(
                issue(file, index, id, `months[${monthIndex}].yearOrdinal 不在 years 中`),
              );
            }
            if (!integer(monthRaw.month) || monthRaw.month < 1 || monthRaw.month > 12) {
              issues.push(issue(file, index, id, `months[${monthIndex}].month 非法`));
            }
            if (typeof monthRaw.leap !== 'boolean') {
              issues.push(issue(file, index, id, `months[${monthIndex}].leap 非法`));
            }
            if (monthRaw.monthNameTrad !== undefined && !nonEmpty(monthRaw.monthNameTrad)) {
              issues.push(issue(file, index, id, `months[${monthIndex}].monthNameTrad 不能为空`));
            }
            const startFrom = monthRaw.startFrom === undefined ? 1 : monthRaw.startFrom;
            if (!integer(startFrom) || startFrom < 1) {
              issues.push(
                issue(file, index, id, `months[${monthIndex}].startFrom 必须是 ≥1 的整数`),
              );
            }
            const first = isDateText(monthRaw.firstDay)
              ? parseCalendarDate(monthRaw.firstDay)
              : null;
            const last = isDateText(monthRaw.lastDay) ? parseCalendarDate(monthRaw.lastDay) : null;
            if (!first)
              issues.push(issue(file, index, id, `months[${monthIndex}].firstDay 不是有效日期`));
            if (!last)
              issues.push(issue(file, index, id, `months[${monthIndex}].lastDay 不是有效日期`));
            if (first && last && first.jdn > last.jdn) {
              issues.push(issue(file, index, id, `months[${monthIndex}] firstDay 晚于 lastDay`));
            }
            if (first && last && integer(startFrom) && startFrom >= 1) {
              if (last.jdn - first.jdn + 1 + (startFrom - 1) > 30) {
                issues.push(
                  issue(file, index, id, `months[${monthIndex}] 日数加 startFrom−1 超过 30`),
                );
              }
            }
            if (integer(monthRaw.yearOrdinal) && integer(monthRaw.month)) {
              const key = `${monthRaw.yearOrdinal}:${monthRaw.month}:${monthRaw.leap ? 1 : 0}`;
              if (seenMonthKeys.has(key)) {
                issues.push(issue(file, index, id, `months[${monthIndex}] 重复`));
              }
              seenMonthKeys.add(key);
              if (first && last) {
                flatMonths.push({ first, last });
                const list = monthsByYear.get(monthRaw.yearOrdinal) ?? [];
                list.push({
                  first,
                  last,
                  startFrom: integer(startFrom) ? startFrom : 1,
                  index: monthIndex,
                });
                monthsByYear.set(monthRaw.yearOrdinal, list);
              }
            }
            const yearsArr2 = Array.isArray(raw.years) ? raw.years : [];
            const yearEntry = yearsArr2.find(
              (y) => isRecord(y) && (y as Record<string, unknown>).ordinal === monthRaw.yearOrdinal,
            ) as Record<string, unknown> | undefined;
            if (yearEntry && first && last) {
              const yFirst = isDateText(yearEntry.firstDay)
                ? parseCalendarDate(yearEntry.firstDay)
                : null;
              const yLast = isDateText(yearEntry.lastDay)
                ? parseCalendarDate(yearEntry.lastDay)
                : null;
              if (yFirst && yLast) {
                if (first.jdn < yFirst.jdn || last.jdn > yLast.jdn) {
                  issues.push(
                    issue(file, index, id, `months[${monthIndex}] 超出该年 firstDay..lastDay`),
                  );
                }
              }
            }
            if (yearEntry && integer(monthRaw.month)) {
              const yFirstMonth = yearEntry.firstMonth;
              const yLastMonth = yearEntry.lastMonth;
              if (
                integer(yFirstMonth) &&
                integer(yLastMonth) &&
                (monthRaw.month < yFirstMonth || monthRaw.month > yLastMonth)
              ) {
                issues.push(
                  issue(
                    file,
                    index,
                    id,
                    `months[${monthIndex}].month 超出该年 firstMonth..lastMonth`,
                  ),
                );
              }
            }
          });
          for (let i = 1; i < flatMonths.length; i += 1) {
            if (flatMonths[i]!.first.jdn !== flatMonths[i - 1]!.last.jdn + 1) {
              issues.push(issue(file, index, id, 'months 未按序或不相接（须前月 lastDay+1）'));
              break;
            }
          }
          for (const [yearOrdinal, list] of monthsByYear) {
            if (list.length === 0) continue;
            const yearsArr = Array.isArray(raw.years) ? raw.years : [];
            const yearEntry = yearsArr.find((y) => isRecord(y) && y.ordinal === yearOrdinal) as
              Record<string, unknown> | undefined;
            if (yearEntry) {
              const yFirst = isDateText(yearEntry.firstDay)
                ? parseCalendarDate(yearEntry.firstDay)
                : null;
              const yLast = isDateText(yearEntry.lastDay)
                ? parseCalendarDate(yearEntry.lastDay)
                : null;
              const s0 = list[0];
              const sLast = list.at(-1);
              if (
                (yFirst && s0?.first && s0.first.jdn !== yFirst.jdn) ||
                (yLast && sLast?.last && sLast.last.jdn !== yLast.jdn)
              ) {
                issues.push(issue(file, index, id, 'months 须恰好覆盖有月行的年份'));
              }
            }
          }
        }
      }
    } else if (yearsAutoPresent) {
      if (!yearsAuto) {
        issues.push(issue(file, index, id, 'add-era yearsAuto 必须是对象'));
      } else {
        const calRegime = yearsAuto.calendarRegime;
        if (Array.isArray(calRegime)) {
          if (calRegime.length === 0) {
            issues.push(
              issue(file, index, id, 'add-era yearsAuto calendarRegime 须为字符串或非空字符串数组'),
            );
          } else {
            for (const regime of calRegime) {
              if (!nonEmpty(regime) || !/^regime:[a-z0-9-]+$/.test(regime)) {
                issues.push(
                  issue(
                    file,
                    index,
                    id,
                    'add-era yearsAuto calendarRegime 须为字符串或非空字符串数组',
                  ),
                );
                break;
              }
            }
          }
        } else if (!nonEmpty(calRegime)) {
          issues.push(issue(file, index, id, 'add-era yearsAuto 缺少 calendarRegime'));
        } else if (!/^regime:[a-z0-9-]+$/.test(String(calRegime))) {
          issues.push(
            issue(
              file,
              index,
              id,
              'add-era yearsAuto calendarRegime 必须形如 regime:<小写字母、数字、连字符>',
            ),
          );
        }
        for (const key of ['firstY', 'lastY'] as const) {
          if (!integer(yearsAuto[key]) || yearsAuto[key] === 0) {
            issues.push(issue(file, index, id, `add-era yearsAuto ${key} 必须是非零整数`));
          }
        }
        if (
          integer(yearsAuto.firstY) &&
          integer(yearsAuto.lastY) &&
          yearsAuto.firstY > yearsAuto.lastY
        ) {
          issues.push(issue(file, index, id, 'add-era yearsAuto firstY 晚于 lastY'));
        }
        if (
          yearsAuto.firstOrdinal !== undefined &&
          (!integer(yearsAuto.firstOrdinal) || yearsAuto.firstOrdinal <= 0)
        ) {
          issues.push(issue(file, index, id, 'add-era yearsAuto firstOrdinal 必须是正整数'));
        }
        for (const key of ['firstDay', 'lastDay'] as const) {
          const value = yearsAuto[key];
          if (value === undefined) continue;
          if (!isDateText(value) || !parseCalendarDate(value)) {
            issues.push(issue(file, index, id, `add-era yearsAuto ${key} 不是有效日期`));
          }
        }
      }
    } else if (yearsPresent) {
      issues.push(issue(file, index, id, 'add-era 至少需要一个 years 条目'));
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

/** 书目 id → 组（甲/乙/丙/丁…）。网页出处只限丁组（1912 年后国内权威来源）。 */
export function loadBibliographyGroups(rootDir: string = ROOT_DIR): Map<string, string> {
  const path = join(rootDir, BIBLIOGRAPHY_PATH);
  const groups = new Map<string, string>();
  if (!existsSync(path)) return groups;
  const result = parseDataFileResult(path, rootDir);
  if (result.issue) throw new Error(result.issue.message);
  if (!Array.isArray(result.data)) return groups;
  for (const item of result.data) {
    if (isRecord(item) && nonEmpty(item.id) && nonEmpty(item.group)) {
      groups.set(item.id, item.group);
    }
  }
  return groups;
}

export function loadEraOverrides(
  rootDir: string = ROOT_DIR,
  bibliographyIds: Set<string> = loadBibliographyIds(rootDir),
  bibliographyGroups: Map<string, string> = loadBibliographyGroups(rootDir),
): OverrideValidationResult {
  const path = join(rootDir, OVERRIDES_PATH);
  if (!existsSync(path)) {
    return { overrides: [], issues: [], sourceIds: new Set() };
  }
  const result = parseDataFileResult(path, rootDir);
  if (result.issue) {
    return { overrides: [], issues: [result.issue], sourceIds: new Set() };
  }
  const file = displayPath(path, rootDir);
  const validated = validateEraOverridesData(
    result.data,
    bibliographyIds,
    file,
    bibliographyGroups,
  );
  const regimeIds = loadRegimeIdIndex(rootDir);
  validated.issues.push(
    ...regimeIds.issues,
    ...validateOverrideRegimeRefs(validated.overrides, regimeIds.index, file),
  );
  return validated;
}

export function validateEraOverridesFile(
  filePath: string,
  bibliographyIds: Set<string>,
  rootDir: string = ROOT_DIR,
  bibliographyGroups?: Map<string, string>,
): OverrideValidationResult {
  const result = parseDataFileResult(filePath, rootDir);
  if (result.issue) {
    return { overrides: [], issues: [result.issue], sourceIds: new Set() };
  }
  return validateEraOverridesData(
    result.data,
    bibliographyIds,
    displayPath(filePath, rootDir),
    bibliographyGroups,
  );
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

export function remapMergeEraRows(rows: EraMonthRow[], overrides: EraOverride[]): EraMonthRow[] {
  let current = rows;
  for (const override of overrides) {
    if (override.op !== 'merge-era') continue;
    const target = override.target.ddbcEraId;
    const into = override.into.ddbcEraId;
    current = current.map((row) => (row.eraId === target ? { ...row, eraId: into } : row));
  }
  return current;
}

export function applyMergeEras(
  rows: EraMonthRow[],
  overrides: EraOverride[],
  file = OVERRIDES_PATH,
): MergeErasResult {
  let current = rows;
  const issues: Issue[] = [];
  const aliases = new Map<string, string>();
  let applied = 0;

  overrides.forEach((override, index) => {
    if (override.op !== 'merge-era') return;
    const target = override.target.ddbcEraId;
    const into = override.into.ddbcEraId;
    let matched = 0;
    current = current.map((row) => {
      if (row.eraId !== target) return row;
      matched += 1;
      return { ...row, eraId: into };
    });
    if (matched === 0) {
      issues.push(issue(file, index, override.id, `找不到目标 era 月行：${target}`));
      return;
    }
    aliases.set(`era:ddbc-${target}`, `era:ddbc-${into}`);
    applied += 1;
  });

  return { rows: current, applied, issues, aliases };
}

export function applyMonthOverrides(
  rows: EraMonthRow[],
  overrides: EraOverride[],
  file = OVERRIDES_PATH,
): MonthOverridesResult {
  let current = rows;
  const issues: Issue[] = [];
  let applied = 0;

  overrides.forEach((override, index) => {
    if (override.op !== 'patch-month') return;
    const rowIndex = current.findIndex((row) => row.monthId === override.target.monthId);
    if (rowIndex === -1) {
      issues.push(
        issue(file, index, override.id, `找不到目标 monthId：${override.target.monthId}`),
      );
      return;
    }

    const row = current[rowIndex]!;
    const wasRecord: unknown = override.was;
    if (!isRecord(wasRecord)) {
      issues.push(issue(file, index, override.id, 'patch-month 缺少 was（DDBC 原值）'));
      return;
    }
    const setRecord: unknown = override.set;
    if (!isRecord(setRecord)) {
      issues.push(issue(file, index, override.id, 'patch-month 缺少 set（待覆写字段）'));
      return;
    }
    const wasKeyList = Object.keys(wasRecord);
    const setKeyList = Object.keys(setRecord);
    const missingKeys = setKeyList.filter((key) => !wasKeyList.includes(key));
    const extraKeys = wasKeyList.filter((key) => !setKeyList.includes(key));
    if (missingKeys.length > 0 || extraKeys.length > 0) {
      for (const key of missingKeys) {
        issues.push(issue(file, index, override.id, `patch-month was 缺少字段：${key}`));
      }
      for (const key of extraKeys) {
        issues.push(issue(file, index, override.id, `patch-month was 有多余字段：${key}`));
      }
      return;
    }
    let wasMismatched = false;
    for (const key of PATCH_MONTH_KEYS) {
      const wasValue = wasRecord[key];
      if (wasValue === undefined) continue;
      if (key === 'firstDay' || key === 'lastDay') {
        const wasDate = typeof wasValue === 'string' ? parseCalendarDate(wasValue) : null;
        if (!wasDate) {
          issues.push(
            issue(
              file,
              index,
              override.id,
              `patch-month was ${key} 不是有效日期：${String(wasValue)}`,
            ),
          );
          return;
        }
        const actual = key === 'firstDay' ? row.first : row.last;
        if (wasDate.jdn !== actual) {
          wasMismatched = true;
          issues.push(
            issue(
              file,
              index,
              override.id,
              `patch-month ${key} 的 was（${String(wasValue)}）与 DDBC 原值（${formatJdn(actual)}）不符`,
            ),
          );
        }
      } else if (key === 'month') {
        if (wasValue !== row.month) {
          wasMismatched = true;
          issues.push(
            issue(
              file,
              index,
              override.id,
              `patch-month ${key} 的 was（${String(wasValue)}）与 DDBC 原值（${String(row.month)}）不符`,
            ),
          );
        }
      } else if (key === 'leap') {
        if (wasValue !== row.leap) {
          wasMismatched = true;
          issues.push(
            issue(
              file,
              index,
              override.id,
              `patch-month ${key} 的 was（${String(wasValue)}）与 DDBC 原值（${String(row.leap)}）不符`,
            ),
          );
        }
      } else {
        const actual = key === 'startFrom' ? row.startFrom : row.year;
        if (wasValue !== actual) {
          wasMismatched = true;
          issues.push(
            issue(
              file,
              index,
              override.id,
              `patch-month ${key} 的 was（${String(wasValue)}）与 DDBC 原值（${String(actual)}）不符`,
            ),
          );
        }
      }
    }
    if (wasMismatched) return;

    const first =
      override.set.firstDay !== undefined ? parseCalendarDate(override.set.firstDay) : null;
    const last =
      override.set.lastDay !== undefined ? parseCalendarDate(override.set.lastDay) : null;
    if (override.set.firstDay !== undefined && !first) {
      issues.push(
        issue(
          file,
          index,
          override.id,
          `patch-month firstDay 不是有效日期：${override.set.firstDay}`,
        ),
      );
      return;
    }
    if (override.set.lastDay !== undefined && !last) {
      issues.push(
        issue(
          file,
          index,
          override.id,
          `patch-month lastDay 不是有效日期：${override.set.lastDay}`,
        ),
      );
      return;
    }

    const firstJdn = first ? first.jdn : row.first;
    const lastJdn = last ? last.jdn : row.last;
    if (firstJdn > lastJdn) {
      issues.push(
        issue(
          file,
          index,
          override.id,
          `patch-month 结果 first 晚于 last（${firstJdn} > ${lastJdn}）`,
        ),
      );
      return;
    }

    const newStartFrom = override.set.startFrom ?? row.startFrom;
    const newMonth = override.set.month ?? row.month;
    const newLeap = override.set.leap ?? row.leap;
    const monthOrLeapChanged =
      (override.set.month !== undefined && newMonth !== row.month) ||
      (override.set.leap !== undefined && newLeap !== row.leap);
    const impliedNewMoonBefore = row.first - row.startFrom + 1;
    const impliedNewMoonAfter = firstJdn - newStartFrom + 1;
    if (impliedNewMoonBefore !== impliedNewMoonAfter) {
      if (!sourcesCiteChenYuan(override.sources)) {
        issues.push(
          issue(
            file,
            index,
            override.id,
            `patch-month 改动朔日须引陈垣朔闰表（sha1+page）：${override.id}`,
          ),
        );
        return;
      }
    }

    current = current.map((item, itemIndex) =>
      itemIndex === rowIndex
        ? {
            ...item,
            first: firstJdn,
            last: lastJdn,
            startFrom: newStartFrom,
            year: override.set.yearNo ?? item.year,
            month: newMonth,
            leap: newLeap,
            monthNameTrad: monthOrLeapChanged
              ? monthName(newMonth, newLeap).replace(/^闰/, '閏').replace(/月$/, '')
              : item.monthNameTrad,
          }
        : item,
    );
    applied += 1;
  });

  overrides.forEach((override, index) => {
    if (override.op !== 'renumber-year') return;
    let matched = 0;
    current = current.map((row) => {
      if (row.eraId !== override.target.ddbcEraId || row.year !== override.target.yearNo) {
        return row;
      }
      matched += 1;
      return { ...row, year: override.set.yearNo };
    });
    if (matched === 0) {
      issues.push(
        issue(
          file,
          index,
          override.id,
          `renumber-year 找不到目标 era-year：${override.target.ddbcEraId}/${override.target.yearNo}`,
        ),
      );
      return;
    }
    applied += 1;
  });

  overrides.forEach((override, index) => {
    if (override.op !== 'add-months') return;
    const template = current.find((row) => row.eraId === override.target.ddbcEraId);
    if (!template) {
      issues.push(
        issue(
          file,
          index,
          override.id,
          `add-months 找不到 era ${override.target.ddbcEraId} 的现有月行`,
        ),
      );
      return;
    }

    const additions: EraMonthRow[] = [];
    let failed = false;
    override.months.forEach((month, monthIndex) => {
      const ganzhiRow = current.find(
        (row) => row.eraId === override.target.ddbcEraId && row.year === month.yearNo,
      );
      const previousYearRows = ganzhiRow
        ? []
        : current.filter(
            (row) => row.eraId === override.target.ddbcEraId && row.year === month.yearNo - 1,
          );
      if (!ganzhiRow && previousYearRows.length === 0) {
        issues.push(
          issue(
            file,
            index,
            override.id,
            `add-months 需该年已有行以取年干支：${override.target.ddbcEraId}/${month.yearNo}`,
          ),
        );
        failed = true;
        return;
      }
      let derivedGanzhi: string | undefined;
      if (!ganzhiRow) {
        const previousGanzhis = [...new Set(previousYearRows.map((row) => row.ganzhi))];
        if (previousGanzhis.length > 1) {
          issues.push(
            issue(
              file,
              index,
              override.id,
              `add-months 上一年各行年干支不一致：${override.target.ddbcEraId}/${month.yearNo - 1}（${previousGanzhis.join('、')}）`,
            ),
          );
          failed = true;
          return;
        }
        derivedGanzhi = nextGanzhi(previousGanzhis[0]!);
        if (!derivedGanzhi) {
          issues.push(
            issue(
              file,
              index,
              override.id,
              `add-months 上一年年干支无法顺推：${override.target.ddbcEraId}/${month.yearNo - 1}（${previousGanzhis[0]}）`,
            ),
          );
          failed = true;
          return;
        }
      }
      const first = parseCalendarDate(month.firstDay);
      const last = parseCalendarDate(month.lastDay);
      if (!first || !last) {
        issues.push(issue(file, index, override.id, `add-months months[${monthIndex}] 日期非法`));
        failed = true;
        return;
      }
      if (first.jdn > last.jdn) {
        issues.push(
          issue(file, index, override.id, `add-months months[${monthIndex}] firstDay 晚于 lastDay`),
        );
        failed = true;
        return;
      }
      if (!ganzhiRow) {
        const previousLast = Math.max(...previousYearRows.map((row) => row.last));
        if (first.jdn <= previousLast) {
          issues.push(
            issue(
              file,
              index,
              override.id,
              `add-months 新开年份 ${override.target.ddbcEraId}/${month.yearNo} 的月份须在上一年末月之后`,
            ),
          );
          failed = true;
          return;
        }
      }

      additions.push({
        monthId: -(1000 * (index + 1) + monthIndex + 1),
        eraId: template.eraId,
        eraName: template.eraName,
        eraAltNames: [...(template.eraAltNames ?? [])],
        emperorId: template.emperorId,
        emperorName: template.emperorName,
        emperorAltNames: [...(template.emperorAltNames ?? [])],
        dynastyId: template.dynastyId,
        dynastyName: template.dynastyName,
        year: month.yearNo,
        month: month.month,
        leap: Boolean(month.leap),
        monthNameTrad: month.monthNameTrad,
        first: first.jdn,
        last: last.jdn,
        ganzhi: ganzhiRow ? ganzhiRow.ganzhi : derivedGanzhi!,
        startFrom: month.startFrom ?? 1,
        status: 'S',
      });
    });

    if (failed) return;
    if (additions.length > 0) {
      current = [...current, ...additions];
      applied += 1;
    }
  });

  return { rows: current, applied, issues };
}

export interface AddEraMonthsResult {
  rows: EraMonthRow[];
  /** Stable synthetic negative month ids for the continuity allowlist. */
  monthIds: Map<string, number>;
  /**
   * DDBC dynasty the local era's month rows belong to, resolved from the regime id by
   * `dynastyOf` (default: regime:ddbc-N → N).
   */
  dynastyByEraId: Map<string, number>;
  issues: Issue[];
}

/**
 * M1: build month rows for `add-era` `months` entries.
 *
 * Synthetic month ids are negative so that continuity.yaml allowlist entries can reference them:
 *   monthId = -(1_000_000 + overrideIndexInFile*1000 + monthIndex)
 * where overrideIndexInFile is the index in data-src/eras/overrides.yaml and monthIndex is the
 * position within that override's `months` array.
 *
 * Each local era also gets its own synthetic negative eraId:
 *   eraId = -(1_000_000 + overrideIndexInFile)
 * so that two local eras in the same DDBC dynasty are not merged into one span by continuity.
 * `eraIdText` keeps the output id `era:local-<slug>` for months.json.
 */
export function buildAddEraMonthRows(
  overrides: EraOverride[],
  file = OVERRIDES_PATH,
  dynastyOf: (regimeId: string) => number = (regimeId) => ddbcDynastyOf(regimeId),
): AddEraMonthsResult {
  const rows: EraMonthRow[] = [];
  const monthIds = new Map<string, number>();
  const dynastyByEraId = new Map<string, number>();
  const issues: Issue[] = [];

  overrides.forEach((override, overrideIndex) => {
    if (override.op !== 'add-era' || !override.months || override.months.length === 0) return;
    const eraIdText = `era:local-${override.era.slug}`;
    const eraId = -(1_000_000 + overrideIndex);
    const yearByOrdinal = new Map((override.years ?? []).map((year) => [year.ordinal, year]));
    const monthDynasty = dynastyOf(override.era.regimeId);
    if (monthDynasty > 0) dynastyByEraId.set(eraIdText, monthDynasty);

    override.months.forEach((month, monthIndex) => {
      const year = yearByOrdinal.get(month.yearOrdinal);
      const first = isDateText(month.firstDay) ? parseCalendarDate(month.firstDay) : null;
      const last = isDateText(month.lastDay) ? parseCalendarDate(month.lastDay) : null;
      if (!year || !first || !last) {
        issues.push(
          issue(file, overrideIndex, override.id, `add-era months[${monthIndex}] 无法构造月行`),
        );
        return;
      }
      const monthId = -(1_000_000 + overrideIndex * 1000 + monthIndex);
      monthIds.set(
        `${eraIdText}:${month.yearOrdinal}:${month.month}:${month.leap ? 1 : 0}`,
        monthId,
      );
      rows.push({
        monthId,
        eraId,
        eraIdText,
        eraName: override.era.name,
        eraAltNames: [],
        emperorId: 0,
        emperorName: override.era.rulerName,
        emperorAltNames: [],
        dynastyId: monthDynasty,
        dynastyName: override.era.regimeName,
        year: month.yearOrdinal,
        month: month.month,
        leap: month.leap,
        monthNameTrad: month.monthNameTrad ?? monthName(month.month, month.leap).replace(/月$/, ''),
        first: first.jdn,
        last: last.jdn,
        ganzhi: ganzhi(year.y),
        startFrom: month.startFrom ?? 1,
        status: 'S',
      });
    });
  });

  return { rows, monthIds, dynastyByEraId, issues };
}

export function eraNameOverrides(overrides: EraOverride[]): EraNameOverrides {
  const eraNames = new Map<number, string>();
  const rulerNames = new Map<number, string>();
  for (const override of overrides) {
    if (override.op !== 'name-era') continue;
    if (override.set.name !== undefined) {
      eraNames.set(override.target.ddbcEraId, override.set.name);
    }
    if (override.set.rulerName !== undefined) {
      rulerNames.set(override.target.ddbcEraId, override.set.rulerName);
    }
  }
  return { eraNames, rulerNames };
}

export function validateEraNameOverrides(
  overrides: EraOverride[],
  eraDb: Map<number, { emperor_id: number }>,
  eraNames: Map<number, string>,
  emperorNames: Map<number, string>,
  file = OVERRIDES_PATH,
): Issue[] {
  const issues: Issue[] = [];
  overrides.forEach((override, index) => {
    if (override.op !== 'name-era') return;
    const targetEra = eraDb.get(override.target.ddbcEraId);
    if (!targetEra) {
      issues.push(
        issue(file, index, override.id, `name-era 找不到目标 era：${override.target.ddbcEraId}`),
      );
      return;
    }
    if (override.set.name !== undefined && eraNames.has(override.target.ddbcEraId)) {
      issues.push(
        issue(file, index, override.id, 'name-era 提供的年号名 DDBC 已有，请改用 patch-era'),
      );
    }
    if (override.set.rulerName !== undefined && emperorNames.has(targetEra.emperor_id)) {
      issues.push(
        issue(file, index, override.id, 'name-era 提供的帝王名 DDBC 已有，请改用 patch-era'),
      );
    }
  });
  return issues;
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

function ensureRuler(
  tables: EraTables,
  id: string,
  regimeId: string,
  name: string,
  nameTrad: string,
): EraRuler {
  const existing = tables.rulers.find((ruler) => ruler.id === id);
  if (existing) {
    existing.name = name;
    existing.nameTrad = nameTrad;
    existing.regimeId = regimeId;
    return existing;
  }
  const created: EraRuler = {
    id,
    regimeId,
    name,
    nameTrad,
    altNames: [],
    ddbcEmperorId: null,
  };
  tables.rulers.push(created);
  return created;
}

/**
 * Expand `yearsAuto` into the same `AddEraYear[]` shape as explicit `years`.
 *
 * Year boundaries come from `tables.eraYears` of the era whose `regimeId` equals
 * `calendarRegime` (min startJdn / max endJdn per y). The first/last year may be
 * clipped to `firstDay`/`lastDay`; the clip's month (and leap flag) is taken from
 * a calendar regime's month row containing that date, which requires `monthRows`.
 * If `calendarRegime` is an array, the bounds of each year y are the UNION of the
 * bounds of all listed regimes that have eraYears for y (min startJdn / max endJdn);
 * the clip month row is looked up in any of the listed regimes (list order preferred).
 */
function expandYearsAuto(
  auto: NonNullable<AddEraOverride['yearsAuto']>,
  tables: EraTables,
  eras: Map<string, EraSpan>,
  monthRows: EraMonthRow[] | undefined,
  file: string,
  index: number,
  id: string,
  issues: Issue[],
): AddEraYear[] | null {
  const fail = (message: string): null => {
    issues.push(issue(file, index, id, message));
    return null;
  };
  if (!integer(auto.firstY) || auto.firstY === 0) {
    return fail('add-era yearsAuto firstY 必须是非零整数');
  }
  if (!integer(auto.lastY) || auto.lastY === 0) {
    return fail('add-era yearsAuto lastY 必须是非零整数');
  }
  if (auto.firstY > auto.lastY) {
    return fail('add-era yearsAuto firstY 晚于 lastY');
  }
  const firstOrdinal = auto.firstOrdinal ?? 1;
  if (!integer(firstOrdinal) || firstOrdinal <= 0) {
    return fail('add-era yearsAuto firstOrdinal 必须是正整数');
  }
  const firstClip = auto.firstDay !== undefined ? parseCalendarDate(auto.firstDay) : null;
  if (auto.firstDay !== undefined && !firstClip) {
    return fail(`add-era yearsAuto firstDay 不是有效日期：${auto.firstDay}`);
  }
  const lastClip = auto.lastDay !== undefined ? parseCalendarDate(auto.lastDay) : null;
  if (auto.lastDay !== undefined && !lastClip) {
    return fail(`add-era yearsAuto lastDay 不是有效日期：${auto.lastDay}`);
  }

  const calendarRegimes = Array.isArray(auto.calendarRegime)
    ? auto.calendarRegime
    : [auto.calendarRegime];

  const boundsByY = new Map<number, { startJdn: number; endJdn: number }>();
  for (const eraYear of tables.eraYears) {
    const era = eras.get(eraYear.eraId);
    if (!era || !calendarRegimes.includes(era.regimeId)) continue;
    const current = boundsByY.get(eraYear.y);
    if (!current) {
      boundsByY.set(eraYear.y, { startJdn: eraYear.startJdn, endJdn: eraYear.endJdn });
    } else {
      current.startJdn = Math.min(current.startJdn, eraYear.startJdn);
      current.endJdn = Math.max(current.endJdn, eraYear.endJdn);
    }
  }

  const monthOf = (jdn: number): EraMonthRow | undefined => {
    for (const regime of calendarRegimes) {
      const month = monthRows?.find((row) => {
        const era = eras.get(monthRowEraId(row));
        return era?.regimeId === regime && row.first <= jdn && jdn <= row.last;
      });
      if (month) return month;
    }
    return undefined;
  };

  const expanded: AddEraYear[] = [];
  let ordinalIndex = 0;
  for (let y = auto.firstY; y <= auto.lastY; y += 1) {
    if (y === 0) continue;
    const bounds = boundsByY.get(y);
    if (!bounds) {
      return fail(`yearsAuto 的 calendarRegime 在 ${y} 年无年份`);
    }
    let startJdn = bounds.startJdn;
    let endJdn = bounds.endJdn;
    let firstMonth = 1;
    let lastMonth = 12;
    let firstLeap: boolean | undefined;
    let lastLeap: boolean | undefined;
    if (y === auto.firstY && firstClip) {
      if (firstClip.jdn < bounds.startJdn || firstClip.jdn > bounds.endJdn) {
        return fail(`add-era yearsAuto firstDay 超出 firstY（${y}）年范围`);
      }
      const month = monthOf(firstClip.jdn);
      if (!month) {
        return fail(`add-era yearsAuto 裁剪日期 ${auto.firstDay} 不在 calendarRegime 的月表中`);
      }
      startJdn = firstClip.jdn;
      firstMonth = month.month;
      if (month.leap) firstLeap = true;
    }
    if (y === auto.lastY && lastClip) {
      if (lastClip.jdn < bounds.startJdn || lastClip.jdn > bounds.endJdn) {
        return fail(`add-era yearsAuto lastDay 超出 lastY（${y}）年范围`);
      }
      const month = monthOf(lastClip.jdn);
      if (!month) {
        return fail(`add-era yearsAuto 裁剪日期 ${auto.lastDay} 不在 calendarRegime 的月表中`);
      }
      endJdn = lastClip.jdn;
      lastMonth = month.month;
      if (month.leap) lastLeap = true;
    }
    expanded.push({
      ordinal: firstOrdinal + ordinalIndex,
      y,
      firstMonth,
      lastMonth,
      ...(firstLeap ? { firstLeap } : {}),
      ...(lastLeap ? { lastLeap } : {}),
      firstDay: formatJdn(startJdn),
      lastDay: formatJdn(endJdn),
    });
    ordinalIndex += 1;
  }
  if (expanded.length === 0) {
    return fail('add-era yearsAuto 未产生任何年份');
  }
  return expanded;
}

function monthRowEraId(row: EraMonthRow): string {
  return row.eraIdText ?? `era:ddbc-${row.eraId}`;
}

export function applyEraOverrides(
  tables: EraTables,
  overrides: EraOverride[],
  file = OVERRIDES_PATH,
  monthRows?: EraMonthRow[],
): ApplyOverridesResult {
  const issues: Issue[] = [];
  const warnings: string[] = [];
  const explicitFollows = new Map<string, string>();
  const followWindows: { id: string; regimeId: string; from: number; to: number }[] = [];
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
      const targetName =
        set.regimeName !== undefined
          ? toSimplified(set.regimeName)
          : (currentRegime?.name ?? regimeId);
      const targetTrad =
        set.regimeName !== undefined ? set.regimeName : (currentRegime?.nameTrad ?? targetName);
      ensureRegime(tables, regimeId, targetName, targetTrad);
      era.regimeId = regimeId;
      const oldRulerId = era.rulerId;
      const cloneRulerId = `${oldRulerId}@${regimeId}`;
      if (tables.rulers.some((item) => item.id === cloneRulerId)) {
        era.rulerId = cloneRulerId;
      } else if (
        tables.eras.some(
          (other) =>
            other.id !== era.id && other.rulerId === oldRulerId && other.regimeId !== regimeId,
        )
      ) {
        const original = tables.rulers.find((item) => item.id === oldRulerId);
        if (original) {
          tables.rulers.push({
            id: cloneRulerId,
            regimeId,
            name: original.name,
            nameTrad: original.nameTrad,
            altNames: [...original.altNames],
            ddbcEmperorId: original.ddbcEmperorId,
          });
          era.rulerId = cloneRulerId;
        }
      } else {
        const ruler = tables.rulers.find((item) => item.id === oldRulerId);
        if (ruler) ruler.regimeId = regimeId;
      }
    } else if (set.regimeName) {
      const regime = tables.regimes.find((item) => item.id === era.regimeId);
      if (regime) {
        regime.name = toSimplified(set.regimeName);
        regime.nameTrad = set.regimeName;
      } else {
        ensureRegime(tables, era.regimeId, toSimplified(set.regimeName), set.regimeName);
      }
    }

    if (set.rulerName) {
      ensureRuler(tables, era.rulerId, regimeId, toSimplified(set.rulerName), set.rulerName);
    }
    if (set.name !== undefined) {
      era.name = toSimplified(set.name);
      const nameRecord = tables.eraNames[era.id];
      if (nameRecord) {
        nameRecord.nameTrad = set.name;
      } else {
        tables.eraNames[era.id] = { nameTrad: set.name, altNames: [] };
      }
    }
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
    if (override.era.followsEraOf !== undefined) {
      if (eras.has(override.era.followsEraOf)) {
        explicitFollows.set(id, override.era.followsEraOf);
      } else {
        issues.push(
          issue(
            file,
            index,
            override.id,
            `add-era followsEraOf 指向不存在的纪年：${override.era.followsEraOf}`,
          ),
        );
        return;
      }
    }

    const existingRegime = tables.regimes.find((item) => item.id === override.era.regimeId);
    let regime: EraRegime;
    if (existingRegime) {
      if (toSimplified(override.era.regimeName) !== existingRegime.name) {
        issues.push(
          issue(
            file,
            index,
            override.id,
            `add-era 的 regimeName 与已有政权 ${existingRegime.id} 名称不符`,
          ),
        );
      }
      regime = existingRegime;
    } else {
      regime = ensureRegime(
        tables,
        override.era.regimeId,
        toSimplified(override.era.regimeName),
        override.era.regimeName,
      );
    }
    const rulerId = `ruler:local-${override.era.slug}`;
    ensureRuler(
      tables,
      rulerId,
      regime.id,
      toSimplified(override.era.rulerName),
      override.era.rulerName,
    );

    const sourceYears = override.yearsAuto
      ? expandYearsAuto(
          override.yearsAuto,
          tables,
          eras,
          monthRows,
          file,
          index,
          override.id,
          issues,
        )
      : (override.years ?? []);
    if (sourceYears === null) return;

    const years = sourceYears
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
      name: toSimplified(override.era.name),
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
      ...(override.era.retroactive !== undefined ? { retroactive: override.era.retroactive } : {}),
      ...(override.era.approx !== undefined ? { approx: override.era.approx } : {}),
      sources: [],
    };
    tables.eras.push(era);
    eras.set(id, era);

    const nameRecord: EraNameRecord = { nameTrad: override.era.name, altNames: [] };
    tables.eraNames[id] = nameRecord;

    const displayOrder = override.crossCheckDynasty ?? 9999;
    const gregorian = override.calendar === 'gregorian';
    const labelFor = (month: number, leap?: boolean): string =>
      gregorian ? `${month}月` : monthName(month, leap);
    for (const year of years) {
      const eraYear = {
        y: year.y,
        eraId: id,
        ordinal: year.ordinal,
        label: '',
        firstMonth: year.firstMonth,
        lastMonth: year.lastMonth,
        ...(year.firstMonth !== 1 || year.firstLeap || year.lastMonth !== 12
          ? {
              monthsLabel: `${labelFor(year.firstMonth, year.firstLeap)}–${labelFor(
                year.lastMonth,
                year.lastLeap,
              )}`,
            }
          : {}),
        startJdn: year.startJdn,
        endJdn: year.endJdn,
        primary: false,
        displayOrder,
      };
      if (year.labelSuffix !== undefined) setEraYearLabelSuffix(eraYear, year.labelSuffix);
      tables.eraYears.push(eraYear);
    }

    applied += 1;
    explicitSource(override);
  });

  overrides.forEach((override, index) => {
    if (override.op !== 'follow-eras') return;
    const from = parseCalendarDate(override.from);
    const to = parseCalendarDate(override.to);
    if (!from || !to) return;

    const overlappingWindow = followWindows.find(
      (window) =>
        window.regimeId === override.regime.id && window.from <= to.jdn && from.jdn <= window.to,
    );
    if (overlappingWindow) {
      issues.push(
        issue(
          file,
          index,
          override.id,
          `follow-eras 同一政权 ${override.regime.id} 的窗口重叠（与 ${overlappingWindow.id}）`,
        ),
      );
      return;
    }
    followWindows.push({
      id: override.id,
      regimeId: override.regime.id,
      from: from.jdn,
      to: to.jdn,
    });

    const followed: EraSpan[] = [];
    let unknownDdbc = false;
    if (override.follows.ddbcEraIds !== undefined) {
      for (const ddbcEraId of new Set(override.follows.ddbcEraIds)) {
        const followedEra = eras.get(`era:ddbc-${ddbcEraId}`);
        if (!followedEra) {
          unknownDdbc = true;
          issues.push(issue(file, index, override.id, `follow-eras 未知 ddbcEraId：${ddbcEraId}`));
          continue;
        }
        followed.push(followedEra);
      }
    } else if (override.follows.regimeId !== undefined) {
      for (const era of tables.eras) {
        if (era.regimeId === override.follows.regimeId) followed.push(era);
      }
    }

    const sortedFollowed = [...followed].sort(
      (a, b) => a.startJdn - b.startJdn || a.id.localeCompare(b.id),
    );
    const followedIndex = new Map(sortedFollowed.map((era, position) => [era.id, position]));
    const intersecting = sortedFollowed.filter(
      (era) => era.startJdn <= to.jdn && era.endJdn >= from.jdn,
    );
    if (intersecting.length === 0) {
      if (followed.length > 0 || !unknownDdbc) {
        issues.push(
          issue(
            file,
            index,
            override.id,
            `follow-eras 的窗口与所奉年号无交集：${override.from}..${override.to}`,
          ),
        );
      }
      return;
    }

    const existingRegime = tables.regimes.find((item) => item.id === override.regime.id);
    let regime: EraRegime;
    if (existingRegime) {
      if (toSimplified(override.regime.name) !== existingRegime.name) {
        issues.push(
          issue(
            file,
            index,
            override.id,
            `follow-eras 的 regimeName 与已有政权 ${existingRegime.id} 名称不符`,
          ),
        );
      }
      regime = existingRegime;
    } else {
      regime = ensureRegime(
        tables,
        override.regime.id,
        toSimplified(override.regime.name),
        override.regime.name,
      );
    }
    const rulerId = `ruler:local-${override.id}`;
    ensureRuler(tables, rulerId, regime.id, toSimplified(override.rulerName), override.rulerName);

    let created = 0;
    for (const followedEra of intersecting) {
      const ddbcMatch = /^era:ddbc-(\d+)$/.exec(followedEra.id);
      const suffix = ddbcMatch ? ddbcMatch[1]! : String(followedIndex.get(followedEra.id) ?? 0);
      const newId = `era:local-${override.id}-${suffix}`;
      if (eras.has(newId)) {
        issues.push(issue(file, index, override.id, `follow-eras 生成的 era id 重复：${newId}`));
        continue;
      }

      const sourceYears = tables.eraYears
        .filter((eraYear) => eraYear.eraId === followedEra.id)
        .sort((a, b) => a.startJdn - b.startJdn || a.ordinal - b.ordinal);
      const copiedYears: EraYear[] = [];
      const leapByYear = new Map<number, { firstLeap: boolean; lastLeap: boolean }>();

      for (const sourceYear of sourceYears) {
        if (sourceYear.startJdn > to.jdn || sourceYear.endJdn < from.jdn) continue;
        const startJdn = Math.max(sourceYear.startJdn, from.jdn);
        const endJdn = Math.min(sourceYear.endJdn, to.jdn);
        const clipped = startJdn !== sourceYear.startJdn || endJdn !== sourceYear.endJdn;
        let firstMonth = sourceYear.firstMonth;
        let lastMonth = sourceYear.lastMonth;
        let monthsLabel = sourceYear.monthsLabel;

        if (monthRows === undefined) {
          if (clipped) {
            warnings.push(
              `${override.id}: 未提供月行，无法重算裁剪年份 ${sourceYear.ordinal} 的月份范围`,
            );
          }
        } else {
          const rows = monthRows.filter(
            (row) =>
              monthRowEraId(row) === followedEra.id &&
              row.year === sourceYear.ordinal &&
              row.last >= startJdn &&
              row.first <= endJdn,
          );
          if (rows.length === 0) {
            if (clipped) {
              warnings.push(
                `${override.id}: 找不到 ${followedEra.id} ${sourceYear.ordinal} 年的月行，保留原月份范围`,
              );
            }
          } else {
            const firstRow = [...rows].sort(
              (a, b) => a.first - b.first || a.month - b.month || Number(a.leap) - Number(b.leap),
            )[0]!;
            const lastRow = [...rows].sort(
              (a, b) => b.last - a.last || b.month - a.month || Number(b.leap) - Number(a.leap),
            )[0]!;
            const firstLeap = firstRow.leap;
            const lastLeap = lastRow.leap;
            leapByYear.set(sourceYear.y, { firstLeap, lastLeap });
            if (clipped) {
              firstMonth = firstRow.month;
              lastMonth = lastRow.month;
              monthsLabel =
                firstMonth !== 1 || firstLeap || lastMonth !== 12
                  ? `${monthName(firstMonth, firstLeap)}–${monthName(lastMonth, lastLeap)}`
                  : undefined;
            }
          }
        }

        const copied: EraYear = {
          ...sourceYear,
          eraId: newId,
          startJdn,
          endJdn,
          firstMonth,
          lastMonth,
          primary: false,
          displayOrder: 9999,
        };
        if (monthsLabel === undefined) delete copied.monthsLabel;
        else copied.monthsLabel = monthsLabel;
        copiedYears.push(copied);
      }

      const earliest = copiedYears[0];
      const latest = copiedYears.at(-1);
      const startJdn = earliest?.startJdn ?? Math.max(followedEra.startJdn, from.jdn);
      const endJdn = latest?.endJdn ?? Math.min(followedEra.endJdn, to.jdn);
      const startLeap = earliest
        ? (leapByYear.get(earliest.y)?.firstLeap ??
          (earliest.y === followedEra.startYear && earliest.ordinal === followedEra.firstYearNumber
            ? followedEra.startLeap
            : undefined))
        : followedEra.startLeap;
      const sourceName = tables.eraNames[followedEra.id];
      const newEra: EraSpan = {
        id: newId,
        regimeId: regime.id,
        rulerId,
        kind: followedEra.kind,
        name: followedEra.name,
        startJdn,
        endJdn,
        startYear: earliest?.y ?? followedEra.startYear,
        startMonth: earliest?.firstMonth ?? followedEra.startMonth,
        ...(startLeap ? { startLeap: true } : {}),
        endYear: latest?.y ?? followedEra.endYear,
        endMonth: latest?.lastMonth ?? followedEra.endMonth,
        firstYearNumber: earliest?.ordinal ?? followedEra.firstYearNumber,
        confidence: override.confidence ?? 'high',
        ...(override.note ? { note: override.note } : {}),
        sources: [],
      };
      tables.eras.push(newEra);
      eras.set(newId, newEra);
      tables.eraYears.push(...copiedYears);
      tables.eraNames[newId] = {
        nameTrad: sourceName?.nameTrad ?? followedEra.name,
        altNames: [...(sourceName?.altNames ?? [])],
      };
      explicitFollows.set(newId, followedEra.id);
      created += 1;
    }

    if (created > 0) {
      applied += 1;
      explicitSource(override);
    }
  });

  recomputeEraYearLabels(tables.eraYears, tables.eras);
  const ddbcOrder = new Map<string, number>(
    tables.regimes.map((regime): [string, number] => [regime.id, regime.ddbcDynastyId ?? 0]),
  );
  recomputeFollows(tables.eras, ddbcOrder);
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
