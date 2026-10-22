import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { CLAIM_METHOD, SCHOOL, type ClaimMethod, type School } from '../../schema/enums';
import type { Claim, SourceRef } from '../../schema/types';
import type { EraYearClaims } from '../../src/lib/era';
import { ROOT_DIR, displayPath, isRecord, parseDataFileResult } from '../lib/io';
import type { Issue } from '../lib/issues';
import type { EraTables } from './eras-lib';
import { loadBibliographyIds } from './eras-overrides';

export const CLAIMS_PATH = 'data-src/eras/claims.yaml';

export interface EraClaimLocator {
  book: string;
  page: string;
  textBasis?: string;
}

export interface EraClaimSource {
  id: string;
  license: string;
  kind?: SourceRef['kind'];
  locator?: string | EraClaimLocator;
  quote?: string;
}

export interface EraClaimInput {
  id: string;
  field: string;
  value: unknown;
  school: School;
  /** DATA numbers gate: every numeric claim names its method (schema/enums.ts CLAIM_METHOD, ADR 0005). */
  method: ClaimMethod;
  note?: string;
  sources: EraClaimSource[];
}

export interface EraClaimsEntry {
  target: { ddbcEraId: number; yearNo: number };
  claims: EraClaimInput[];
}

export interface EraClaimsValidationResult {
  entries: EraClaimsEntry[];
  issues: Issue[];
}

export interface ApplyEraClaimsResult {
  eraYearClaims: EraYearClaims[];
  issues: Issue[];
  sourceIds: Set<string>;
}

function nonEmpty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function positiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function nonZeroInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value !== 0;
}

function claimIssue(file: string, path: string, message: string): Issue {
  return { level: 'error', file, path, message };
}

function validQuoteLocator(value: unknown): boolean {
  return (
    isRecord(value) &&
    nonEmpty(value.book) &&
    nonEmpty(value.page) &&
    typeof value.textBasis === 'string' &&
    /^wikisource@\d+$/.test(value.textBasis)
  );
}

function validateSource(
  value: unknown,
  issues: Issue[],
  file: string,
  path: string,
  bibliographyIds: Set<string>,
): void {
  if (!isRecord(value)) {
    issues.push(claimIssue(file, path, 'source 必须是对象'));
    return;
  }
  if (!nonEmpty(value.id)) {
    issues.push(claimIssue(file, path, 'source 缺少 id'));
  } else if (!bibliographyIds.has(value.id)) {
    issues.push(claimIssue(file, path, `source id 不在 bibliography：${value.id}`));
  }
  if (!nonEmpty(value.license)) {
    issues.push(claimIssue(file, path, 'source license 缺失'));
  }
  if (nonEmpty(value.quote) && !validQuoteLocator(value.locator)) {
    issues.push(
      claimIssue(
        file,
        path,
        'quote 必须配合 {book, page, textBasis: wikisource@<revid>} 形式的 locator',
      ),
    );
  }
}

export function validateEraClaimsData(
  data: unknown,
  bibliographyIds: Set<string>,
  file = CLAIMS_PATH,
): EraClaimsValidationResult {
  const issues: Issue[] = [];
  const entries: EraClaimsEntry[] = [];

  if (!isRecord(data)) {
    issues.push(claimIssue(file, '$', '纪年 claims 文件必须是对象'));
    return { entries, issues };
  }
  if (data.version !== 1) {
    issues.push(claimIssue(file, '$.version', 'version 必须为 1'));
  }
  if (!Array.isArray(data.eraYears)) {
    issues.push(claimIssue(file, '$.eraYears', 'eraYears 必须是数组'));
    return { entries, issues };
  }

  const seenTargets = new Set<string>();
  const seenClaimIds = new Set<string>();

  data.eraYears.forEach((raw, index) => {
    const path = `eraYears[${index}]`;
    if (!isRecord(raw)) {
      issues.push(claimIssue(file, path, '条目必须是对象'));
      return;
    }

    const target = raw.target;
    let ddbcEraId = 0;
    let yearNo = 0;
    let targetValid = false;
    if (!isRecord(target)) {
      issues.push(claimIssue(file, `${path}.target`, 'target 必须是对象'));
    } else {
      if (!positiveInteger(target.ddbcEraId)) {
        issues.push(claimIssue(file, `${path}.target`, 'target.ddbcEraId 必须是正整数'));
      } else {
        ddbcEraId = target.ddbcEraId;
      }
      if (!positiveInteger(target.yearNo)) {
        issues.push(claimIssue(file, `${path}.target`, 'target.yearNo 必须是正整数'));
      } else {
        yearNo = target.yearNo;
      }
      targetValid = positiveInteger(target.ddbcEraId) && positiveInteger(target.yearNo);
    }

    if (targetValid) {
      const key = `${ddbcEraId}:${yearNo}`;
      if (seenTargets.has(key)) {
        issues.push(claimIssue(file, `${path}.target`, `target 重复：${ddbcEraId}/${yearNo}`));
      } else {
        seenTargets.add(key);
      }
    }

    const claims = raw.claims;
    let claimsValid = false;
    if (!Array.isArray(claims) || claims.length === 0) {
      issues.push(claimIssue(file, `${path}.claims`, 'claims 不能为空'));
    } else {
      claimsValid = true;
      claims.forEach((claim, claimIndex) => {
        const claimPath = `${path}.claims[${claimIndex}]`;
        if (!isRecord(claim)) {
          issues.push(claimIssue(file, claimPath, 'claim 必须是对象'));
          return;
        }

        if (!nonEmpty(claim.id)) {
          issues.push(claimIssue(file, claimPath, 'claim 缺少 id'));
        } else if (!/^[a-z0-9-]+$/.test(claim.id)) {
          issues.push(claimIssue(file, claimPath, 'claim id 只能包含小写字母、数字和连字符'));
        } else if (seenClaimIds.has(claim.id)) {
          issues.push(claimIssue(file, claimPath, `claim id 重复：${claim.id}`));
        } else {
          seenClaimIds.add(claim.id);
        }

        if (claim.field !== 'y') {
          issues.push(claimIssue(file, claimPath, "field 仅支持 'y'"));
        }
        if (!nonZeroInteger(claim.value)) {
          issues.push(claimIssue(file, claimPath, 'value 必须是非零整数'));
        }
        if (!SCHOOL.includes(claim.school as School)) {
          issues.push(claimIssue(file, claimPath, `school 非法：${String(claim.school)}`));
        }
        if (!CLAIM_METHOD.includes(claim.method as ClaimMethod)) {
          issues.push(claimIssue(file, claimPath, `method 非法或缺失：${String(claim.method)}`));
        }

        const sources = claim.sources;
        if (!Array.isArray(sources) || sources.length === 0) {
          issues.push(claimIssue(file, `${claimPath}.sources`, 'sources 不能为空'));
        } else {
          sources.forEach((source, sourceIndex) => {
            validateSource(
              source,
              issues,
              file,
              `${claimPath}.sources[${sourceIndex}]`,
              bibliographyIds,
            );
          });
        }
      });
    }

    if (targetValid && claimsValid) {
      entries.push(raw as unknown as EraClaimsEntry);
    }
  });

  return { entries, issues };
}

export function loadEraClaims(
  rootDir: string = ROOT_DIR,
  bibliographyIds: Set<string> = loadBibliographyIds(rootDir),
): EraClaimsValidationResult {
  const path = join(rootDir, CLAIMS_PATH);
  if (!existsSync(path)) {
    return { entries: [], issues: [] };
  }
  const result = parseDataFileResult(path, rootDir);
  if (result.issue) {
    return { entries: [], issues: [result.issue] };
  }
  return validateEraClaimsData(result.data, bibliographyIds, displayPath(path, rootDir));
}

function locatorText(locator: unknown): string | undefined {
  if (typeof locator === 'string') return locator.length > 0 ? locator : undefined;
  if (!isRecord(locator)) return undefined;
  const book = typeof locator.book === 'string' ? locator.book : '';
  const page = typeof locator.page === 'string' ? locator.page : '';
  const parts = [book, page].filter((part) => part.length > 0);
  return parts.length > 0 ? parts.join('·') : undefined;
}

function toSourceRef(source: EraClaimSource, sourceIds: Set<string>): SourceRef {
  const ref: SourceRef = { id: source.id, license: source.license };
  if (source.kind !== undefined) ref.kind = source.kind;
  if (typeof source.quote === 'string') ref.quote = source.quote;
  const locator = locatorText(source.locator);
  if (locator !== undefined) ref.locator = locator;
  sourceIds.add(source.id);
  return ref;
}

export function applyEraClaims(
  tables: EraTables,
  entries: EraClaimsEntry[],
  file = CLAIMS_PATH,
): ApplyEraClaimsResult {
  const issues: Issue[] = [];
  const eraYearClaims: EraYearClaims[] = [];
  const sourceIds = new Set<string>();

  const eras = new Set(tables.eras.map((era) => era.id));

  entries.forEach((entry, index) => {
    const path = `eraYears[${index}]`;
    const eraId = `era:ddbc-${entry.target.ddbcEraId}`;
    const matches = tables.eraYears.filter(
      (eraYear) => eraYear.eraId === eraId && eraYear.ordinal === entry.target.yearNo,
    );

    if (!eras.has(eraId) || matches.length === 0) {
      issues.push(
        claimIssue(
          file,
          path,
          `找不到目标 erayear：${entry.target.ddbcEraId}/${entry.target.yearNo}`,
        ),
      );
      return;
    }
    if (matches.length > 1) {
      issues.push(
        claimIssue(
          file,
          path,
          `目标 erayear 不唯一：${entry.target.ddbcEraId}/${entry.target.yearNo}`,
        ),
      );
      return;
    }

    const eraYear = matches[0]!;
    const claims: Claim[] = entry.claims.map((claim) => {
      if (claim.field === 'y' && eraYear.y !== claim.value) {
        issues.push(
          claimIssue(
            file,
            path,
            `构建所得公元年 ${eraYear.y} 与 claims 值 ${String(claim.value)} 不符`,
          ),
        );
      }
      const result: Claim = {
        id: claim.id,
        field: claim.field,
        value: claim.value,
        method: claim.method,
        sources: (claim.sources ?? []).map((source) => toSourceRef(source, sourceIds)),
        school: claim.school,
      };
      if (claim.note !== undefined) result.note = claim.note;
      return result;
    });

    eraYearClaims.push({
      eraId,
      ordinal: eraYear.ordinal,
      y: eraYear.y,
      claims,
    });
  });

  eraYearClaims.sort(
    (a, b) => a.y - b.y || a.eraId.localeCompare(b.eraId) || a.ordinal - b.ordinal,
  );

  return { eraYearClaims, issues, sourceIds };
}
