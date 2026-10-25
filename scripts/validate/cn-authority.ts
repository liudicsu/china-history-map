import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMain } from '../lib/cli';
import { ROOT_DIR, displayPath, isRecord, parseDataFileResult } from '../lib/io';
import { reportIssues, type Issue } from '../lib/issues';
import { loadRegimes } from '../lib/regimes';
import { loadBibliographyEntriesWithIssues, type BibliographyEntry } from './refs';

/**
 * 中国权威来源门禁（ADR 0007）：
 * - 每条书目与数据集须声明布尔 cnAuthority；
 * - 甲组（国际通行参考）cnAuthority 必须为 false，且不得作为政权主值来源；
 * - school 为 cn-mainstream / cn-official 的 claim 至少要引一条 cnAuthority: true 的来源；
 * - 有冲突/异说（claims 非空）的政权，主值 sources 至少要引一条 cnAuthority: true 的来源。
 *   （书目 group 丙 的域外史籍 dayue-shiji-quanshu、goryeosa 为 false。）
 */

export interface CnAuthorityMapResult {
  map: Map<string, boolean>;
  issues: Issue[];
}

const CN_SCHOOL_NAMES = new Set(['cn-mainstream', 'cn-official']);

function hasBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean';
}

function sourceIds(sources: unknown): string[] {
  if (!Array.isArray(sources)) return [];
  return sources
    .map((source) => (isRecord(source) && typeof source.id === 'string' ? source.id : null))
    .filter((id): id is string => id !== null);
}

export function loadCnAuthorityMap(
  bibPath: string = join(ROOT_DIR, 'data-src', 'bibliography.yaml'),
  datasetsPath: string = join(dirname(fileURLToPath(import.meta.url)), 'datasets.json'),
): CnAuthorityMapResult {
  const map = new Map<string, boolean>();
  const issues: Issue[] = [];
  const bibFile = displayPath(bibPath);
  const datasetsFile = displayPath(datasetsPath);

  // 与 refs.ts loadBibliographyEntriesWithIssues 惯例一致：文件不存在则跳过该部分，不报错。
  if (existsSync(bibPath)) {
    const bib = parseDataFileResult(bibPath);
    if (bib.issue) {
      issues.push(bib.issue);
    } else {
      const rawEntries = Array.isArray(bib.data)
        ? bib.data
        : isRecord(bib.data) && Array.isArray(bib.data.entries)
          ? bib.data.entries
          : [];
      rawEntries.forEach((raw, index) => {
        if (!isRecord(raw) || typeof raw.id !== 'string') return;
        const cnAuthority = raw.cnAuthority;
        if (!hasBoolean(cnAuthority)) {
          issues.push({
            level: 'error',
            file: bibFile,
            path: `$[${index}].cnAuthority`,
            message: `书目 ${raw.id} 缺少布尔 cnAuthority`,
          });
          return;
        }
        if (raw.group === '甲' && cnAuthority) {
          issues.push({
            level: 'error',
            file: bibFile,
            path: `$[${index}].cnAuthority`,
            message: `书目 ${raw.id} 属甲组（国际通行参考），cnAuthority 必须为 false`,
          });
        }
        map.set(raw.id, cnAuthority);
      });
    }
  }

  if (existsSync(datasetsPath)) {
    const datasets = parseDataFileResult(datasetsPath);
    if (datasets.issue) {
      issues.push(datasets.issue);
    } else {
      const registry =
        isRecord(datasets.data) && isRecord(datasets.data.datasets)
          ? datasets.data.datasets
          : datasets.data;
      if (isRecord(registry)) {
        for (const [id, entry] of Object.entries(registry)) {
          const cnAuthority = isRecord(entry) ? entry.cnAuthority : undefined;
          if (!hasBoolean(cnAuthority)) {
            issues.push({
              level: 'error',
              file: datasetsFile,
              path: `$${id}.cnAuthority`,
              message: `数据集 ${id} 缺少布尔 cnAuthority`,
            });
            continue;
          }
          map.set(id, cnAuthority);
        }
      }
    }
  }

  return { map, issues };
}

export function buildGroupById(entries: BibliographyEntry[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const entry of entries) {
    if (typeof entry.group === 'string') map.set(entry.id, entry.group);
  }
  return map;
}

export function checkClaimsCnAuthority(
  claims: unknown,
  file: string,
  map: Map<string, boolean>,
): Issue[] {
  const issues: Issue[] = [];
  const list = Array.isArray(claims) ? claims : [];

  list.forEach((raw, index) => {
    if (!isRecord(raw)) return;
    const school = raw.school;
    if (typeof school !== 'string' || !CN_SCHOOL_NAMES.has(school)) return;

    const hasCnAuthoritySource = sourceIds(raw.sources).some((id) => map.get(id) === true);
    if (!hasCnAuthoritySource) {
      issues.push({
        level: 'error',
        file,
        path: `$[${index}]`,
        message: `claim ${String(raw.id)}（school: ${school}）所引来源均不是中国权威来源；至少须引一条 cnAuthority: true 的来源（ADR 0007）`,
      });
    }
  });

  return issues;
}

export function checkRegimesCnAuthority(
  regimes: unknown,
  file: string,
  map: Map<string, boolean>,
  groupById: Map<string, string> = new Map(),
): Issue[] {
  const issues: Issue[] = [];
  const list = Array.isArray(regimes) ? regimes : [];

  list.forEach((raw, index) => {
    if (!isRecord(raw) || typeof raw.id !== 'string') return;
    const regimeId = raw.id;
    const sources = sourceIds(raw.sources);
    const claims = Array.isArray(raw.claims) ? raw.claims : [];

    if (claims.length > 0 && !sources.some((id) => map.get(id) === true)) {
      issues.push({
        level: 'error',
        file,
        path: `$[${index}]`,
        message: `政权 ${regimeId} 存在冲突/异说（claims 非空），但主值 sources 均不是中国权威来源；至少须引一条 cnAuthority: true 的来源（ADR 0007）`,
      });
    }

    sources.forEach((sourceId, sourceIndex) => {
      const group = groupById.get(sourceId);
      if (group === '甲') {
        issues.push({
          level: 'error',
          file,
          path: `$[${index}].sources[${sourceIndex}].id`,
          message: `政权 ${regimeId} 主值 sources 引用甲组来源 ${sourceId}；甲组（国际通行参考）仅可出现在 claims 的 sources 里（ADR 0007）`,
        });
      }
    });

    issues.push(...checkClaimsCnAuthority(claims, file, map));
  });

  return issues;
}

interface LocatedEraClaims {
  claims: unknown[];
}

function loadEraClaimsGroups(data: unknown): LocatedEraClaims[] {
  const entries = Array.isArray(data)
    ? data
    : isRecord(data) && Array.isArray(data.eraYears)
      ? data.eraYears
      : [];
  return entries
    .filter((entry): entry is Record<string, unknown> => isRecord(entry))
    .map((entry) => ({ claims: Array.isArray(entry.claims) ? entry.claims : [] }));
}

export function main(): void {
  const bib = loadBibliographyEntriesWithIssues();
  const { map, issues } = loadCnAuthorityMap();
  const groupById = buildGroupById(bib.entries);

  const regimes = loadRegimes();
  const regimeList = regimes.items.map((item) => item.value);
  issues.push(...checkRegimesCnAuthority(regimeList, 'data-src/regimes', map, groupById));

  const claimsPath = join(ROOT_DIR, 'data-src', 'eras', 'claims.yaml');
  if (existsSync(claimsPath)) {
    const claimsResult = parseDataFileResult(claimsPath);
    if (claimsResult.issue) {
      issues.push(claimsResult.issue);
    } else {
      for (const group of loadEraClaimsGroups(claimsResult.data)) {
        issues.push(...checkClaimsCnAuthority(group.claims, 'data-src/eras/claims.yaml', map));
      }
    }
  }

  reportIssues('cn-authority', issues);
}

if (isMain(import.meta.url)) main();
