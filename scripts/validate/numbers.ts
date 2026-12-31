/**
 * Number claims must be traceable and explicit.
 *
 * A "number claim" is any object carrying a numeric `value`, `raw`, `lo`, `hi`,
 * `count`, `troops` or `strength`, or an Observation-like object whose
 * `value.raw` is numeric. Every such object must have a non-empty `locator` on
 * itself, its `source`, or its `sources[]`; and it must have a `method` on the
 * object, its parent entity, or its `valueMetric`.
 *
 * Geometry and coordinate fields (lng, lat, vf, vt, validFrom, validTo, y,
 * start, end, fid, zoom, pitch, bearing, at, ordinal, firstYearNumber, jdn) are
 * deliberately not treated as number claims.
 */
import { isMain } from '../lib/cli';
import { contentDocumentsWithIssues, isRecord } from '../lib/io';
import { reportIssues, type Issue } from '../lib/issues';

const NUMBER_KEYS = ['value', 'raw', 'lo', 'hi', 'count', 'troops', 'strength'] as const;

/**
 * 派生公开审查状态索引（scripts/build/review-doubt.ts 生成）不是历史数字声明。
 * 仅按仓库根相对路径精确排除这三个规范位置，避免误伤 data-src 或其他同名文件。
 */
const DERIVED_REVIEW_DOUBT_PATHS = new Set([
  'public/data/core/review-doubt.json',
  'data/core/review-doubt.json',
  'core/review-doubt.json',
]);

export function isDerivedReviewDoubtPath(file: string): boolean {
  const normalized = file.replaceAll('\\', '/').replace(/^(?:\.\/)+/, '');
  return DERIVED_REVIEW_DOUBT_PATHS.has(normalized);
}

function isNumeric(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNumberClaim(node: Record<string, unknown>): boolean {
  if (NUMBER_KEYS.some((key) => isNumeric(node[key]))) return true;
  const value = node.value;
  return isRecord(value) && isNumeric(value.raw);
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/** A string locator, or the structured `{ book, page | chapter }` form quotes.ts also accepts. */
function isLocator(value: unknown): boolean {
  if (nonEmptyString(value)) return true;
  return (
    isRecord(value) &&
    nonEmptyString(value.book) &&
    (nonEmptyString(value.page) || nonEmptyString(value.chapter))
  );
}

function hasLocator(node: Record<string, unknown>): boolean {
  if (isLocator(node.locator)) return true;
  if (isRecord(node.source) && isLocator(node.source.locator)) return true;
  // 顶层来源登记既可能是 sources[]，也可能是 baselineDeclarations[]（领海基线声明）。
  for (const key of ['sources', 'baselineDeclarations']) {
    const registry = node[key];
    if (
      Array.isArray(registry) &&
      registry.some((source) => isRecord(source) && isLocator(source.locator))
    ) {
      return true;
    }
  }
  return false;
}

function hasMethod(chain: Record<string, unknown>[]): boolean {
  return chain.some((node) => {
    if (nonEmptyString(node.method)) return true;
    return isRecord(node.valueMetric) && nonEmptyString(node.valueMetric.method);
  });
}

function visit(
  node: unknown,
  file: string,
  path: string,
  ancestors: Record<string, unknown>[],
  issues: Issue[],
): void {
  if (Array.isArray(node)) {
    node.forEach((item, index) => visit(item, file, `${path}[${index}]`, ancestors, issues));
    return;
  }
  if (!isRecord(node)) return;

  const chain = [node, ...ancestors];
  if (isNumberClaim(node)) {
    if (!chain.some((item) => hasLocator(item))) {
      issues.push({
        level: 'error',
        file,
        path,
        message: '数字声明缺少 locator（须在对象、source 或 sources[] 中注明出处）',
      });
    }
    if (!hasMethod(chain)) {
      issues.push({
        level: 'error',
        file,
        path,
        message: '数字声明缺少 method（须在对象、父实体或 valueMetric 中注明）',
      });
    }
  }

  for (const [key, child] of Object.entries(node)) {
    visit(child, file, `${path}.${key}`, chain, issues);
  }
}

export function checkNumbers(entity: unknown, file = ''): Issue[] {
  const issues: Issue[] = [];
  visit(entity, file, '$', [], issues);
  return issues;
}

export function main(): void {
  const { documents, issues } = contentDocumentsWithIssues();
  issues.push(
    ...documents
      .filter((document) => !isDerivedReviewDoubtPath(document.file))
      .flatMap((document) => checkNumbers(document.data, document.file)),
  );
  reportIssues('numbers', issues);
}

if (isMain(import.meta.url)) main();
