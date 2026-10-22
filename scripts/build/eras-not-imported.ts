/**
 * Explicit list of DDBC eras that are known to be un-importable (missing record or name).
 * Any not-imported era NOT listed here still produces a build warning; listed entries that
 * become importable again (or disappear) are stale and fail the build.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT_DIR, displayPath, isRecord, parseDataFileResult } from '../lib/io';
import type { Issue } from '../lib/issues';

export const NOT_IMPORTED_PATH = 'data-src/eras/not-imported.yaml';

export interface NotImportedEntry {
  ddbcEraId: number;
  reason: string;
  duplicateOf?: number;
}

export interface NotImportedValidationResult {
  entries: NotImportedEntry[];
  issues: Issue[];
}

export interface NotImportedMatchResult {
  warnings: string[];
  issues: Issue[];
  known: number;
}

const ENTRY_FIELDS = new Set(['ddbcEraId', 'reason', 'duplicateOf']);

function positiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function nonEmpty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function validateNotImportedData(data: unknown, file: string): NotImportedValidationResult {
  const entries: NotImportedEntry[] = [];
  const issues: Issue[] = [];

  if (!isRecord(data)) {
    return {
      entries,
      issues: [{ level: 'error', file, path: '$', message: '数据必须是对象' }],
    };
  }
  if (data.version !== 1) {
    issues.push({ level: 'error', file, path: 'version', message: 'version 必须为 1' });
  }
  if (!Array.isArray(data.eras)) {
    issues.push({ level: 'error', file, path: 'eras', message: 'eras 必须是数组' });
    return { entries, issues };
  }

  const seen = new Set<number>();
  data.eras.forEach((raw, index) => {
    const path = `eras[${index}]`;
    if (!isRecord(raw)) {
      issues.push({ level: 'error', file, path, message: '条目必须是对象' });
      return;
    }

    let ok = true;
    const id = raw.ddbcEraId;
    if (!positiveInteger(id)) {
      issues.push({
        level: 'error',
        file,
        path: `${path}.ddbcEraId`,
        message: 'ddbcEraId 必须是正整数',
      });
      ok = false;
    } else {
      if (seen.has(id)) {
        issues.push({
          level: 'error',
          file,
          path: `${path}.ddbcEraId`,
          message: `ddbcEraId ${id} 重复`,
        });
        ok = false;
      }
      seen.add(id);
    }

    if (!nonEmpty(raw.reason)) {
      issues.push({
        level: 'error',
        file,
        path: `${path}.reason`,
        message: 'reason 必须是非空字符串',
      });
      ok = false;
    }

    let duplicateOf: number | undefined;
    if (raw.duplicateOf !== undefined) {
      if (!positiveInteger(raw.duplicateOf) || raw.duplicateOf === id) {
        issues.push({
          level: 'error',
          file,
          path: `${path}.duplicateOf`,
          message: 'duplicateOf 必须是正整数且不能等于 ddbcEraId',
        });
        ok = false;
      } else {
        duplicateOf = raw.duplicateOf;
      }
    }

    const unknownKeys = Object.keys(raw).filter((key) => !ENTRY_FIELDS.has(key));
    if (unknownKeys.length > 0) {
      issues.push({
        level: 'error',
        file,
        path,
        message: `条目含未知字段：${unknownKeys.join('、')}`,
      });
      ok = false;
    }

    if (!ok || !positiveInteger(id) || !nonEmpty(raw.reason)) return;
    entries.push(
      duplicateOf === undefined
        ? { ddbcEraId: id, reason: raw.reason }
        : { ddbcEraId: id, reason: raw.reason, duplicateOf },
    );
  });

  return { entries, issues };
}

export function loadNotImported(rootDir: string = ROOT_DIR): NotImportedValidationResult {
  const path = join(rootDir, NOT_IMPORTED_PATH);
  if (!existsSync(path)) {
    return { entries: [], issues: [] };
  }
  const result = parseDataFileResult(path, rootDir);
  if (result.issue) {
    return { entries: [], issues: [result.issue] };
  }
  return validateNotImportedData(result.data, displayPath(path, rootDir));
}

export function matchNotImported(
  skipped: Map<number, string>,
  entries: readonly NotImportedEntry[],
  file: string = NOT_IMPORTED_PATH,
): NotImportedMatchResult {
  const warnings: string[] = [];
  const issues: Issue[] = [];
  const byId = new Map(entries.map((entry, index) => [entry.ddbcEraId, { entry, index }]));
  let known = 0;

  for (const [id, missing] of [...skipped].sort((a, b) => a[0] - b[0])) {
    if (byId.has(id)) known += 1;
    else warnings.push(`DDBC era ${id} 缺${missing}，未导入`);
  }

  for (const [id, { index }] of byId) {
    if (!skipped.has(id)) {
      issues.push({
        level: 'error',
        file,
        path: `eras[${index}]`,
        message: `条目 ddbcEraId ${id} 已失效：该 era 已能导入或不存在，请从 not-imported.yaml 删除`,
      });
    }
  }

  for (const [id, { entry, index }] of byId) {
    if (entry.duplicateOf !== undefined && skipped.has(entry.duplicateOf)) {
      issues.push({
        level: 'error',
        file,
        path: `eras[${index}].duplicateOf`,
        message: `条目 ddbcEraId ${id} 的 duplicateOf ${entry.duplicateOf} 也在未导入列表：保留的重复条目必须实际导入`,
      });
    }
  }

  return { warnings, issues, known };
}
