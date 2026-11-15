/**
 * Allowlist for the DDBC month-table continuity checks (eras-continuity.ts).
 *
 * Every finding (start_from vs first; gaps and overlaps inside one DDBC dynasty) must be either
 * fixed with data overrides or listed here with a reason; any UNLISTED finding fails the build.
 * The format is documented in data-src/eras/continuity.yaml. This file only implements the
 * mechanism (validation + matching against a ContinuityReport), not real entries.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type ContinuityReport, continuityWarnings } from './eras-continuity';
import { type EraOverrideSource, loadBibliographyIds, validateSource } from './eras-overrides';
import { ROOT_DIR, displayPath, isRecord, parseDataFileResult } from '../lib/io';
import type { Issue } from '../lib/issues';
import { MVP_JDN_RANGE } from '../validate/regimes';

export const CONTINUITY_ALLOW_PATH = 'data-src/eras/continuity.yaml';
export const OPEN_ISSUES_PATH = 'docs/OPEN_ISSUES.md';

export const CONTINUITY_CATEGORIES = [
  'rival-claimants',
  'nominal-suzerain-era',
  'no-own-era',
  'same-era-split-by-ruler',
  'ddbc-duplicate-rows',
  'calendar-differs',
  'ddbc-omission-open',
  'ddbc-months-missing',
] as const;
export type ContinuityCategory = (typeof CONTINUITY_CATEGORIES)[number];

export type ContinuityFindingKind = 'start-from' | 'gap' | 'overlap';

const CATEGORY_KINDS: Record<ContinuityCategory, readonly ContinuityFindingKind[]> = {
  'rival-claimants': ['overlap'],
  'nominal-suzerain-era': ['overlap'],
  'no-own-era': ['gap'],
  'same-era-split-by-ruler': ['start-from', 'gap', 'overlap'],
  'ddbc-duplicate-rows': ['overlap'],
  'calendar-differs': ['start-from'],
  'ddbc-omission-open': ['start-from', 'gap', 'overlap'],
  'ddbc-months-missing': ['gap'],
};

const FINDING_FIELDS: Record<ContinuityFindingKind, readonly string[]> = {
  'start-from': ['kind', 'monthId', 'offset'],
  gap: ['kind', 'dynasty', 'afterMonthId', 'beforeMonthId', 'days'],
  overlap: ['kind', 'dynasty', 'eraIds', 'days'],
};

const CATEGORY_SOURCES_REQUIRED = new Set<ContinuityCategory>([
  'rival-claimants',
  'nominal-suzerain-era',
  'no-own-era',
  'calendar-differs',
  'ddbc-months-missing',
]);

export interface ContinuityAllowFinding {
  kind: ContinuityFindingKind;
  /** start-from: the row's month id. */
  monthId?: number;
  /** gap / overlap: the DDBC dynasty. */
  dynasty?: number;
  afterMonthId?: number;
  beforeMonthId?: number;
  eraIds?: [number, number];
  /** start-from: impliedNewMoon - referenceNewMoon. */
  offset?: number;
  /** gap / overlap: days affected. */
  days?: number;
}

export interface ContinuityAllowEntry {
  id: string;
  category: ContinuityCategory;
  reason: string;
  openIssue?: string;
  sources: EraOverrideSource[];
  findings: ContinuityAllowFinding[];
}

export interface ContinuityAllowUncheckedItem {
  monthId: number;
  conclusion: string;
  sources?: EraOverrideSource[];
}

export interface ContinuityAllowValidationResult {
  allow: ContinuityAllowEntry[];
  unchecked: ContinuityAllowUncheckedItem[];
  issues: Issue[];
}

export interface ContinuityAllowMatchResult {
  issues: Issue[];
  /** Number of reported findings successfully covered by the allowlist. */
  allowed: number;
}

function entryIssue(file: string, path: string, id: string, message: string): Issue {
  const label = id.length > 0 ? id : path;
  return { level: 'error', file, path, message: `条目 ${label}: ${message}` };
}

function nonEmpty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isCategory(value: string): value is ContinuityCategory {
  return (CONTINUITY_CATEGORIES as readonly string[]).includes(value);
}

function integer(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value);
}

function nonZeroInteger(value: unknown): value is number {
  return integer(value) && value !== 0;
}

function positiveInteger(value: unknown): value is number {
  return integer(value) && value > 0;
}

function findingKey(
  finding: Pick<
    ContinuityAllowFinding,
    'kind' | 'monthId' | 'dynasty' | 'afterMonthId' | 'beforeMonthId' | 'eraIds'
  >,
): string {
  if (finding.kind === 'start-from') return `start-from:${finding.monthId}`;
  if (finding.kind === 'gap') {
    return `gap:${finding.dynasty}:${finding.afterMonthId}:${finding.beforeMonthId}`;
  }
  return `overlap:${finding.dynasty}:${finding.eraIds?.[0]}:${finding.eraIds?.[1]}`;
}

function findingLabel(finding: ContinuityAllowFinding): string {
  if (finding.kind === 'start-from') {
    return `start-from t_month ${finding.monthId}（offset ${finding.offset}）`;
  }
  if (finding.kind === 'gap') {
    return `gap dynasty ${finding.dynasty} t_month ${finding.afterMonthId}–${finding.beforeMonthId}（${finding.days} 日）`;
  }
  return `overlap dynasty ${finding.dynasty} era ${finding.eraIds?.join('/')}（${finding.days} 日）`;
}

/** Well-formed finding shape per kind; returns the normalized finding or null (issues pushed). */
function validateFinding(
  raw: Record<string, unknown>,
  issues: Issue[],
  file: string,
  path: string,
  id: string,
): ContinuityAllowFinding | null {
  let ok = true;
  const kind = raw.kind;
  if (kind !== 'start-from' && kind !== 'gap' && kind !== 'overlap') {
    issues.push(entryIssue(file, path, id, `finding kind 非法：${String(kind)}`));
    return null;
  }
  const unknownKeys = Object.keys(raw).filter((key) => !FINDING_FIELDS[kind].includes(key));
  if (unknownKeys.length > 0) {
    issues.push(entryIssue(file, path, id, `finding 含未知字段：${unknownKeys.join('、')}`));
    return null;
  }
  const finding: ContinuityAllowFinding = { kind };
  if (kind === 'start-from') {
    if (!integer(raw.monthId)) {
      issues.push(entryIssue(file, `${path}.monthId`, id, 'monthId 必须是整数'));
      ok = false;
    } else {
      finding.monthId = raw.monthId;
    }
    if (!nonZeroInteger(raw.offset)) {
      issues.push(entryIssue(file, `${path}.offset`, id, 'offset 必须是非零整数'));
      ok = false;
    } else {
      finding.offset = raw.offset;
    }
  } else {
    if (!integer(raw.dynasty)) {
      issues.push(entryIssue(file, `${path}.dynasty`, id, 'dynasty 必须是整数'));
      ok = false;
    } else {
      finding.dynasty = raw.dynasty;
    }
    if (kind === 'gap') {
      for (const key of ['afterMonthId', 'beforeMonthId'] as const) {
        if (!integer(raw[key])) {
          issues.push(entryIssue(file, `${path}.${key}`, id, `${key} 必须是整数`));
          ok = false;
        } else {
          finding[key] = raw[key];
        }
      }
      if (ok && finding.afterMonthId === finding.beforeMonthId) {
        issues.push(
          entryIssue(file, `${path}.beforeMonthId`, id, 'afterMonthId 与 beforeMonthId 不能相同'),
        );
        ok = false;
      }
    } else if (
      Array.isArray(raw.eraIds) &&
      raw.eraIds.length === 2 &&
      integer(raw.eraIds[0]) &&
      integer(raw.eraIds[1]) &&
      raw.eraIds[0] <= raw.eraIds[1]
    ) {
      finding.eraIds = [raw.eraIds[0], raw.eraIds[1]];
    } else {
      issues.push(entryIssue(file, `${path}.eraIds`, id, 'eraIds 必须是两个升序整数'));
      ok = false;
    }
    if (!positiveInteger(raw.days)) {
      issues.push(entryIssue(file, `${path}.days`, id, 'days 必须是正整数'));
      ok = false;
    } else {
      finding.days = raw.days;
    }
  }
  return ok ? finding : null;
}

export function validateContinuityAllowData(
  data: unknown,
  bibliographyIds: Set<string>,
  openIssueHeadings: Set<string>,
  file = CONTINUITY_ALLOW_PATH,
): ContinuityAllowValidationResult {
  const issues: Issue[] = [];
  const allow: ContinuityAllowEntry[] = [];
  const unchecked: ContinuityAllowUncheckedItem[] = [];

  if (!isRecord(data)) {
    issues.push({
      level: 'error',
      file,
      path: '$',
      message: '纪年连续性 allowlist 文件必须是对象',
    });
    return { allow, unchecked, issues };
  }
  if (data.version !== 1) {
    issues.push({ level: 'error', file, path: '$.version', message: 'version 必须为 1' });
  }
  if (!Array.isArray(data.allow)) {
    issues.push({ level: 'error', file, path: '$.allow', message: 'allow 必须是数组' });
    return { allow, unchecked, issues };
  }
  let uncheckedRaw: unknown[] = [];
  if (!Array.isArray(data.unchecked)) {
    issues.push({ level: 'error', file, path: '$.unchecked', message: 'unchecked 必须是数组' });
  } else {
    uncheckedRaw = data.unchecked;
  }

  const seenIds = new Set<string>();
  const seenFindings = new Set<string>();
  let anyOmissionOpen = false;

  data.allow.forEach((raw, index) => {
    const basePath = `allow[${index}]`;
    if (!isRecord(raw)) {
      issues.push(entryIssue(file, basePath, '', '条目必须是对象'));
      return;
    }

    const id = nonEmpty(raw.id) ? raw.id : '';
    if (id.length === 0) {
      issues.push(entryIssue(file, `${basePath}.id`, '', '缺少 id'));
    } else if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) {
      issues.push(entryIssue(file, `${basePath}.id`, id, 'id 只能包含小写字母、数字和连字符'));
    } else if (seenIds.has(id)) {
      issues.push(entryIssue(file, `${basePath}.id`, id, 'id 重复'));
    } else {
      seenIds.add(id);
    }

    const category = raw.category;
    if (typeof category !== 'string' || !isCategory(category)) {
      issues.push(
        entryIssue(file, `${basePath}.category`, id, `category 非法：${String(category)}`),
      );
      return;
    }

    if (!nonEmpty(raw.reason))
      issues.push(entryIssue(file, `${basePath}.reason`, id, '缺少 reason'));

    const openIssue = raw.openIssue;
    if (category === 'ddbc-omission-open' || category === 'ddbc-months-missing') {
      if (!nonEmpty(openIssue)) {
        issues.push(entryIssue(file, `${basePath}.openIssue`, id, `${category} 需要 openIssue`));
      } else {
        anyOmissionOpen = true;
        if (openIssueHeadings.size > 0 && !openIssueHeadings.has(openIssue)) {
          issues.push(
            entryIssue(
              file,
              `${basePath}.openIssue`,
              id,
              `openIssue 不是 ${OPEN_ISSUES_PATH} 的标题：${openIssue}`,
            ),
          );
        }
      }
    } else if (openIssue !== undefined) {
      issues.push(
        entryIssue(
          file,
          `${basePath}.openIssue`,
          id,
          '只有 ddbc-omission-open/ddbc-months-missing 类别可设 openIssue',
        ),
      );
    }

    const sourcesRequired = CATEGORY_SOURCES_REQUIRED.has(category);
    const sources = raw.sources;
    if (!Array.isArray(sources)) {
      if (sources !== undefined) {
        issues.push(entryIssue(file, `${basePath}.sources`, id, 'sources 必须是数组'));
      } else if (sourcesRequired) {
        issues.push(entryIssue(file, `${basePath}.sources`, id, '缺少 sources'));
      }
    } else if (sources.length === 0 && sourcesRequired) {
      issues.push(entryIssue(file, `${basePath}.sources`, id, '缺少 sources'));
    } else {
      sources.forEach((source, sourceIndex) => {
        validateSource(
          source,
          issues,
          file,
          sourceIndex,
          id,
          bibliographyIds,
          `sources[${sourceIndex}]`,
          `${basePath}.sources`,
        );
      });
    }

    const findings = raw.findings;
    if (!Array.isArray(findings) || findings.length === 0) {
      issues.push(entryIssue(file, `${basePath}.findings`, id, 'findings 不能为空'));
      return;
    }
    const entryFindings: ContinuityAllowFinding[] = [];
    findings.forEach((finding, findingIndex) => {
      const findingPath = `${basePath}.findings[${findingIndex}]`;
      if (!isRecord(finding)) {
        issues.push(entryIssue(file, findingPath, id, 'finding 必须是对象'));
        return;
      }
      const parsed = validateFinding(finding, issues, file, findingPath, id);
      if (!parsed) return;
      const allowedKinds = CATEGORY_KINDS[category];
      if (!allowedKinds.includes(parsed.kind)) {
        issues.push(
          entryIssue(
            file,
            `${findingPath}.kind`,
            id,
            `category ${category} 不允许 kind ${parsed.kind}`,
          ),
        );
      }
      if (category === 'ddbc-duplicate-rows' && parsed.eraIds) {
        if (parsed.eraIds[0] !== parsed.eraIds[1]) {
          issues.push(
            entryIssue(
              file,
              `${findingPath}.eraIds`,
              id,
              `ddbc-duplicate-rows 类别要求 ${findingLabel(parsed)} 的 eraIds 两值相同`,
            ),
          );
        }
      }
      const key = findingKey(parsed);
      if (seenFindings.has(key)) {
        issues.push(entryIssue(file, findingPath, id, `finding 重复：${key}`));
      } else {
        seenFindings.add(key);
      }
      entryFindings.push(parsed);
    });

    const entry: ContinuityAllowEntry = {
      id,
      category,
      reason: nonEmpty(raw.reason) ? raw.reason : '',
      sources: [],
      findings: entryFindings,
    };
    if (nonEmpty(openIssue)) entry.openIssue = openIssue;
    if (Array.isArray(sources)) entry.sources = sources as EraOverrideSource[];
    allow.push(entry);
  });

  if (anyOmissionOpen && openIssueHeadings.size === 0) {
    issues.push({
      level: 'error',
      file,
      path: '$.allow',
      message: `${OPEN_ISSUES_PATH} 缺失或无标题，无法校验 ddbc-omission-open/ddbc-months-missing 条目`,
    });
  }

  const seenMonthIds = new Set<number>();
  uncheckedRaw.forEach((raw, index) => {
    const basePath = `unchecked[${index}]`;
    if (!isRecord(raw)) {
      issues.push(entryIssue(file, basePath, '', '条目必须是对象'));
      return;
    }
    if (!integer(raw.monthId)) {
      issues.push(entryIssue(file, `${basePath}.monthId`, '', 'monthId 必须是整数'));
      return;
    }
    if (seenMonthIds.has(raw.monthId)) {
      issues.push(entryIssue(file, `${basePath}.monthId`, '', `monthId 重复：${raw.monthId}`));
      return;
    }
    if (!nonEmpty(raw.conclusion)) {
      issues.push(entryIssue(file, `${basePath}.conclusion`, '', '缺少 conclusion'));
    }
    const item: ContinuityAllowUncheckedItem = {
      monthId: raw.monthId,
      conclusion: nonEmpty(raw.conclusion) ? raw.conclusion : '',
    };
    const sources = raw.sources;
    if (!Array.isArray(sources) && sources !== undefined) {
      issues.push(entryIssue(file, `${basePath}.sources`, '', 'sources 必须是数组'));
    } else if (Array.isArray(sources)) {
      item.sources = sources as EraOverrideSource[];
      sources.forEach((source, sourceIndex) => {
        validateSource(
          source,
          issues,
          file,
          sourceIndex,
          basePath,
          bibliographyIds,
          `sources[${sourceIndex}]`,
          `${basePath}.sources`,
        );
      });
    }
    seenMonthIds.add(item.monthId);
    unchecked.push(item);
  });

  return { allow, unchecked, issues };
}

export function loadOpenIssueHeadings(rootDir: string = ROOT_DIR): Set<string> {
  const path = join(rootDir, OPEN_ISSUES_PATH);
  if (!existsSync(path)) return new Set();
  const headings = new Set<string>();
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const text = line.trimStart();
    if (!text.startsWith('#')) continue;
    headings.add(text.replace(/^#+/, '').trim());
  }
  return headings;
}

export function loadContinuityAllow(
  rootDir: string = ROOT_DIR,
  bibliographyIds: Set<string> = loadBibliographyIds(rootDir),
): ContinuityAllowValidationResult {
  const path = join(rootDir, CONTINUITY_ALLOW_PATH);
  if (!existsSync(path)) {
    return { allow: [], unchecked: [], issues: [] };
  }
  const result = parseDataFileResult(path, rootDir);
  if (result.issue) {
    return { allow: [], unchecked: [], issues: [result.issue] };
  }
  return validateContinuityAllowData(
    result.data,
    bibliographyIds,
    loadOpenIssueHeadings(rootDir),
    displayPath(path, rootDir),
  );
}

export function validateContinuityAllowFile(
  filePath: string,
  bibliographyIds: Set<string>,
  openIssueHeadings: Set<string>,
  rootDir: string = ROOT_DIR,
): ContinuityAllowValidationResult {
  const result = parseDataFileResult(filePath, rootDir);
  if (result.issue) {
    return { allow: [], unchecked: [], issues: [result.issue] };
  }
  return validateContinuityAllowData(
    result.data,
    bibliographyIds,
    openIssueHeadings,
    displayPath(filePath, rootDir),
  );
}

export function matchContinuityAllowlist(
  report: ContinuityReport,
  allow: readonly ContinuityAllowEntry[],
  unchecked: readonly ContinuityAllowUncheckedItem[],
  file: string = CONTINUITY_ALLOW_PATH,
): ContinuityAllowMatchResult {
  const issues: Issue[] = [];
  const lines = continuityWarnings(report);
  const base = report.startFrom.length;
  const gapBase = base + report.gaps.length;

  interface AllowFindingRef {
    entry: ContinuityAllowEntry;
    finding: ContinuityAllowFinding;
  }
  const allowByKey = new Map<string, AllowFindingRef[]>();
  for (const entry of allow) {
    for (const finding of entry.findings) {
      const key = findingKey(finding);
      const list = allowByKey.get(key);
      if (list) list.push({ entry, finding });
      else allowByKey.set(key, [{ entry, finding }]);
    }
  }
  const matched = new Set<AllowFindingRef>();
  let allowed = 0;

  report.startFrom.forEach((item, index) => {
    const matches = allowByKey.get(`start-from:${item.monthId}`) ?? [];
    const line = lines[index] ?? '';
    if (matches.length === 0) {
      issues.push({
        level: 'error',
        file,
        path: 'allow',
        message: `纪年连续性发现未登记（请在 ${CONTINUITY_ALLOW_PATH} 的 allow 中登记）：${line}`,
      });
      return;
    }
    const ref = matches[0]!;
    matched.add(ref);
    if (ref.finding.offset !== item.offset) {
      issues.push({
        level: 'error',
        file,
        path: 'allow',
        message: `offset 数值不符：t_month ${item.monthId} 实为 ${item.offset}，allow 为 ${String(ref.finding.offset)}：${line}`,
      });
      return;
    }
    allowed += 1;
  });

  report.gaps.forEach((gap, index) => {
    const key = `gap:${gap.dynastyId}:${gap.afterMonthId}:${gap.beforeMonthId}`;
    const matches = allowByKey.get(key) ?? [];
    const line = lines[base + index] ?? '';
    if (matches.length === 0) {
      issues.push({
        level: 'error',
        file,
        path: 'allow',
        message: `纪年连续性发现未登记（请在 ${CONTINUITY_ALLOW_PATH} 的 allow 中登记）：${line}`,
      });
      return;
    }
    const ref = matches[0]!;
    matched.add(ref);
    if (ref.finding.days !== gap.days) {
      issues.push({
        level: 'error',
        file,
        path: 'allow',
        message: `days 数值不符：${findingLabel(ref.finding)} 实为 ${gap.days} 日：${line}`,
      });
      return;
    }
    // MVP 范围内（907-01-01 .. 1369-01-01，儒略历）的月表缺口不得列入白名单（须补月行），
    // 唯一例外是 category 为 no-own-era 的条目。
    const intersectsMvp = gap.to >= MVP_JDN_RANGE[0] && gap.from < MVP_JDN_RANGE[1];
    if (intersectsMvp && ref.entry.category !== 'no-own-era') {
      issues.push({
        level: 'error',
        file,
        path: `allow.${ref.entry.id}`,
        message: `MVP 范围内的月表缺口不得列入白名单（须补月行）：${ref.entry.id}`,
      });
      return;
    }
    allowed += 1;
  });

  report.overlaps.forEach((overlap, index) => {
    const key = `overlap:${overlap.dynastyId}:${overlap.eraIds[0]}:${overlap.eraIds[1]}`;
    const matches = allowByKey.get(key) ?? [];
    const line = lines[gapBase + index] ?? '';
    if (matches.length === 0) {
      issues.push({
        level: 'error',
        file,
        path: 'allow',
        message: `纪年连续性发现未登记（请在 ${CONTINUITY_ALLOW_PATH} 的 allow 中登记）：${line}`,
      });
      return;
    }
    const ref = matches[0]!;
    matched.add(ref);
    if (ref.finding.days !== overlap.days) {
      issues.push({
        level: 'error',
        file,
        path: 'allow',
        message: `days 数值不符：${findingLabel(ref.finding)} 实为 ${overlap.days} 日：${line}`,
      });
      return;
    }
    allowed += 1;
  });

  for (const [key, refs] of allowByKey) {
    for (const ref of refs) {
      if (matched.has(ref)) continue;
      issues.push({
        level: 'error',
        file,
        path: `allow.${ref.entry.id}`,
        message: `条目 ${ref.entry.id} 的 finding 已失效（数据已修正，请删除）：${key} ${findingLabel(ref.finding)}`,
      });
    }
  }

  const reportedUnchecked = new Set(report.startFromUncheckedRows);
  const listedUnchecked = new Map<number, number>();
  unchecked.forEach((item, index) => {
    listedUnchecked.set(item.monthId, index);
  });
  for (const monthId of report.startFromUncheckedRows) {
    if (listedUnchecked.has(monthId)) continue;
    issues.push({
      level: 'error',
      file,
      path: 'unchecked',
      message: `t_month ${monthId} 的 start_from 行缺少参照行，未给结论（请在 ${CONTINUITY_ALLOW_PATH} 的 unchecked 登记结论）`,
    });
  }
  for (const [monthId, index] of listedUnchecked) {
    if (reportedUnchecked.has(monthId)) continue;
    issues.push({
      level: 'error',
      file,
      path: `unchecked[${index}]`,
      message: `unchecked 条目 t_month ${monthId} 已失效（数据已修正，请删除）`,
    });
  }

  return { issues, allowed };
}
