import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { CLAIM_METHOD, SCHOOL, type ClaimMethod, type School } from '../../schema/enums';
import type { Claim, SourceRef } from '../../schema/types';
import type { EraYearClaims } from '../../src/lib/era';
import { ROOT_DIR, displayPath, isRecord, parseDataFileResult } from '../lib/io';
import type { Issue } from '../lib/issues';
import type { EraTables } from './eras-lib';
import { loadBibliographyIds } from './eras-overrides';
import { loadDatasetLicenses } from '../validate/refs';

export const CLAIMS_PATH = 'data-src/eras/claims.yaml';

export const ERA_CLAIM_FIELDS = ['y', 'start', 'end', 'label'] as const;
export type EraClaimField = (typeof ERA_CLAIM_FIELDS)[number];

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

export type EraClaimTarget =
  { ddbcEraId: number; yearNo: number } | { eraId: string; yearNo: number };

export interface EraClaimsEntry {
  target: EraClaimTarget;
  claims: EraClaimInput[];
}

export function claimTargetEraId(target: EraClaimTarget): string {
  return 'ddbcEraId' in target ? `era:ddbc-${target.ddbcEraId}` : target.eraId;
}

function claimTargetDisplayId(target: EraClaimTarget): string {
  return 'ddbcEraId' in target ? String(target.ddbcEraId) : target.eraId;
}

const LOCAL_ERA_ID_PATTERN = /^era:local-[a-z0-9]+(-[a-z0-9]+)*$/;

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
  datasetIds: Set<string>,
  datasetLicenses: Map<string, string>,
): void {
  if (!isRecord(value)) {
    issues.push(claimIssue(file, path, 'source 必须是对象'));
    return;
  }
  const sourceId = value.id as string | undefined;
  const sourceLicense = value.license as string | undefined;
  if (!nonEmpty(sourceId)) {
    issues.push(claimIssue(file, path, 'source 缺少 id'));
  } else if (!bibliographyIds.has(sourceId) && !datasetIds.has(sourceId)) {
    issues.push(claimIssue(file, path, `source id 不在 bibliography 或 datasets：${sourceId}`));
  }
  if (!nonEmpty(sourceLicense)) {
    issues.push(claimIssue(file, path, 'source license 缺失'));
  } else if (sourceId && datasetIds.has(sourceId) && datasetLicenses.has(sourceId)) {
    const expectedLicense = datasetLicenses.get(sourceId);
    if (expectedLicense !== sourceLicense) {
      issues.push(
        claimIssue(
          file,
          path,
          `source license 许可与 datasets.json 不符：期望 ${expectedLicense}，实际 ${sourceLicense}`,
        ),
      );
    }
  }
  if (nonEmpty(value.quote as string | undefined) && !validQuoteLocator(value.locator)) {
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
  datasetLicenses: Map<string, string> = loadDatasetLicenses(),
  file = CLAIMS_PATH,
): EraClaimsValidationResult {
  const issues: Issue[] = [];
  const entries: EraClaimsEntry[] = [];

  const datasetIds = new Set(datasetLicenses.keys());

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
    let eraIdText = '';
    let yearNo = 0;
    let targetValid = false;
    if (!isRecord(target)) {
      issues.push(claimIssue(file, `${path}.target`, 'target 必须是对象'));
    } else {
      const hasDdbcEraId = 'ddbcEraId' in target && target.ddbcEraId !== undefined;
      const hasEraId = 'eraId' in target && target.eraId !== undefined;
      if (hasDdbcEraId === hasEraId) {
        issues.push(
          claimIssue(file, `${path}.target`, 'target 须且仅须给出 ddbcEraId 或 eraId 之一'),
        );
      } else if (hasDdbcEraId) {
        if (!positiveInteger(target.ddbcEraId)) {
          issues.push(claimIssue(file, `${path}.target`, 'target.ddbcEraId 必须是正整数'));
        } else {
          ddbcEraId = target.ddbcEraId;
        }
      } else {
        if (typeof target.eraId !== 'string' || !LOCAL_ERA_ID_PATTERN.test(target.eraId)) {
          issues.push(
            claimIssue(
              file,
              `${path}.target`,
              'target.eraId 必须形如 era:local-<slug>（DDBC 纪年用 ddbcEraId）',
            ),
          );
        } else {
          eraIdText = target.eraId;
        }
      }
      if (!positiveInteger(target.yearNo)) {
        issues.push(claimIssue(file, `${path}.target`, 'target.yearNo 必须是正整数'));
      } else {
        yearNo = target.yearNo;
      }
      targetValid =
        hasDdbcEraId !== hasEraId &&
        yearNo > 0 &&
        (hasDdbcEraId
          ? positiveInteger(target.ddbcEraId)
          : typeof target.eraId === 'string' && LOCAL_ERA_ID_PATTERN.test(target.eraId));
    }

    if (targetValid) {
      const resolvedTarget: EraClaimTarget = eraIdText
        ? { eraId: eraIdText, yearNo }
        : { ddbcEraId, yearNo };
      const key = `${claimTargetEraId(resolvedTarget)}:${yearNo}`;
      if (seenTargets.has(key)) {
        issues.push(
          claimIssue(
            file,
            `${path}.target`,
            `target 重复：${claimTargetDisplayId(resolvedTarget)}/${yearNo}`,
          ),
        );
      } else {
        seenTargets.add(key);
      }
    }

    const claims = raw.claims;
    let claimsValid = false;
    const validatedClaims: EraClaimInput[] = [];
    if (!Array.isArray(claims) || claims.length === 0) {
      issues.push(claimIssue(file, `${path}.claims`, 'claims 不能为空'));
    } else {
      claimsValid = true;
      claims.forEach((claim, claimIndex) => {
        const claimPath = `${path}.claims[${claimIndex}]`;
        let claimHasIssues = false;
        if (!isRecord(claim)) {
          issues.push(claimIssue(file, claimPath, 'claim 必须是对象'));
          return;
        }

        const claimId = claim.id as string | undefined;
        const claimField = claim.field as string | undefined;
        const claimValue = claim.value as unknown;
        const claimSchool = claim.school as string | undefined;
        const claimMethod = claim.method as string | undefined;
        const claimNote = claim.note as string | undefined;
        const claimSources = claim.sources as unknown;

        if (!nonEmpty(claimId)) {
          issues.push(claimIssue(file, claimPath, 'claim 缺少 id'));
          claimHasIssues = true;
        } else if (!/^[a-z0-9-]+$/.test(claimId)) {
          issues.push(claimIssue(file, claimPath, 'claim id 只能包含小写字母、数字和连字符'));
          claimHasIssues = true;
        } else if (seenClaimIds.has(claimId)) {
          issues.push(claimIssue(file, claimPath, `claim id 重复：${claimId}`));
          claimHasIssues = true;
        } else {
          seenClaimIds.add(claimId);
        }

        let field: EraClaimField | null = null;
        if (!ERA_CLAIM_FIELDS.includes(claimField as EraClaimField)) {
          issues.push(claimIssue(file, claimPath, 'field 仅支持 y / start / end / label'));
          claimHasIssues = true;
        } else {
          field = claimField as EraClaimField;
          if (field === 'y') {
            if (!nonZeroInteger(claimValue)) {
              issues.push(claimIssue(file, claimPath, 'value 必须是非零整数'));
              claimHasIssues = true;
            }
          } else {
            if (typeof claimValue !== 'string' || claimValue.trim().length === 0) {
              issues.push(claimIssue(file, claimPath, `field ${field} 的 value 必须是非空字符串`));
              claimHasIssues = true;
            }
            if (typeof claimNote !== 'string' || claimNote.trim().length === 0) {
              issues.push(claimIssue(file, claimPath, `field ${field} 必须写 note 说明异说`));
              claimHasIssues = true;
            }
          }
        }
        if (!SCHOOL.includes(claimSchool as School)) {
          issues.push(claimIssue(file, claimPath, `school 非法：${String(claimSchool)}`));
          claimHasIssues = true;
        }
        if (!CLAIM_METHOD.includes(claimMethod as ClaimMethod)) {
          issues.push(claimIssue(file, claimPath, `method 非法或缺失：${String(claimMethod)}`));
          claimHasIssues = true;
        }

        if (!Array.isArray(claimSources) || claimSources.length === 0) {
          issues.push(claimIssue(file, `${claimPath}.sources`, 'sources 不能为空'));
          claimHasIssues = true;
        } else {
          claimSources.forEach((source, sourceIndex) => {
            const issuesBefore = issues.length;
            validateSource(
              source,
              issues,
              file,
              `${claimPath}.sources[${sourceIndex}]`,
              bibliographyIds,
              datasetIds,
              datasetLicenses,
            );
            if (issues.length > issuesBefore) {
              claimHasIssues = true;
            }
          });
        }

        if (!claimHasIssues && field !== null) {
          const validatedClaim: EraClaimInput = {
            id: claimId!,
            field,
            value: claimValue,
            school: claimSchool as School,
            method: claimMethod as ClaimMethod,
            note: claimNote as string | undefined,
            sources: claimSources as EraClaimSource[],
          };
          validatedClaims.push(validatedClaim);
        } else {
          claimsValid = false;
        }
      });
    }

    if (targetValid && claimsValid && validatedClaims.length > 0) {
      entries.push({
        target: eraIdText ? { eraId: eraIdText, yearNo } : { ddbcEraId, yearNo },
        claims: validatedClaims,
      });
    }
  });

  return { entries, issues };
}

export function loadEraClaims(
  rootDir: string = ROOT_DIR,
  bibliographyIds: Set<string> = loadBibliographyIds(rootDir),
  datasetLicenses?: Map<string, string>,
): EraClaimsValidationResult {
  const path = join(rootDir, CLAIMS_PATH);
  if (!existsSync(path)) {
    return { entries: [], issues: [] };
  }
  const result = parseDataFileResult(path, rootDir);
  if (result.issue) {
    return { entries: [], issues: [result.issue] };
  }
  let licenses = datasetLicenses;
  if (!licenses) {
    try {
      licenses = loadDatasetLicenses(join(rootDir, 'scripts', 'validate', 'datasets.json'));
    } catch {
      licenses = new Map();
    }
  }
  return validateEraClaimsData(result.data, bibliographyIds, licenses, displayPath(path, rootDir));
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
    const eraId = claimTargetEraId(entry.target);
    const displayId = claimTargetDisplayId(entry.target);
    const matches = tables.eraYears.filter(
      (eraYear) => eraYear.eraId === eraId && eraYear.ordinal === entry.target.yearNo,
    );

    if (!eras.has(eraId) || matches.length === 0) {
      issues.push(
        claimIssue(file, path, `找不到目标 erayear：${displayId}/${entry.target.yearNo}`),
      );
      return;
    }
    if (matches.length > 1) {
      issues.push(
        claimIssue(file, path, `目标 erayear 不唯一：${displayId}/${entry.target.yearNo}`),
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
