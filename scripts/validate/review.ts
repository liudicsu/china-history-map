/**
 * Review coverage gate, TASKS 0.7 / M3.
 *
 * Reads `review/*.json` (one object or an array per file) and reports how many
 * published content entities have a review verdict. The report is deterministic:
 * no timestamps, sorted inputs, fixed key order.
 *
 * Exit status:
 * - 0 when there is no review data (M0) or no published entity is doubt/fail;
 * - 1 only with REVIEW_STRICT=1 and a published entity verdict is doubt/fail.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isMain } from '../lib/cli';
import {
  ROOT_DIR,
  collectContentEntitiesWithIssues,
  isRecord,
  parseDataFileResult,
  walkFiles,
} from '../lib/io';
import { reportIssues, type Issue } from '../lib/issues';

export type ReviewVerdict = 'pass' | 'doubt' | 'fail';

export interface ReviewCoverageReport {
  generatedBy: string;
  entities: number;
  reviewed: number;
  pass: number;
  doubt: number;
  fail: number;
  coverage: number;
}

interface VerdictRecord {
  entityId: string;
  verdict: ReviewVerdict;
}

function isVerdict(value: unknown): value is ReviewVerdict {
  return value === 'pass' || value === 'doubt' || value === 'fail';
}

interface ReviewFileResult {
  records: VerdictRecord[];
  issue?: Issue;
}

function readReviewFile(filePath: string): ReviewFileResult {
  const result = parseDataFileResult(filePath);
  if (result.issue) return { records: [], issue: result.issue };

  const parsed = result.data;
  const entries = Array.isArray(parsed) ? parsed : [parsed];
  return {
    records: entries.flatMap((entry) => {
      if (!isRecord(entry)) return [];
      if (typeof entry.entityId !== 'string' || !isVerdict(entry.verdict)) return [];
      return [{ entityId: entry.entityId, verdict: entry.verdict }];
    }),
  };
}

function loadReviews(): { records: VerdictRecord[]; issues: Issue[] } {
  const reviewDir = join(ROOT_DIR, 'review');
  if (!existsSync(reviewDir)) return { records: [], issues: [] };

  const records: VerdictRecord[] = [];
  const issues: Issue[] = [];
  for (const filePath of walkFiles(reviewDir).filter((filePath) =>
    filePath.toLowerCase().endsWith('.json'),
  )) {
    const result = readReviewFile(filePath);
    records.push(...result.records);
    if (result.issue) issues.push(result.issue);
  }
  return { records, issues };
}

export function buildReviewReport(
  entityIds: Iterable<string>,
  records: VerdictRecord[],
): ReviewCoverageReport {
  const published = new Set(entityIds);
  const verdictByEntity = new Map<string, ReviewVerdict>();

  for (const record of records) {
    if (!published.has(record.entityId)) continue;
    verdictByEntity.set(record.entityId, record.verdict);
  }

  let pass = 0;
  let doubt = 0;
  let fail = 0;
  for (const verdict of verdictByEntity.values()) {
    if (verdict === 'pass') pass += 1;
    else if (verdict === 'doubt') doubt += 1;
    else fail += 1;
  }

  const entities = published.size;
  const reviewed = verdictByEntity.size;
  const coverage =
    entities === 0 ? 100 : Math.round((reviewed / entities) * 10000) / 100;

  return {
    generatedBy: 'scripts/validate/review.ts',
    entities,
    reviewed,
    pass,
    doubt,
    fail,
    coverage,
  };
}

export function main(): void {
  const { entities: located, issues } = collectContentEntitiesWithIssues();
  const reviews = loadReviews();
  issues.push(...reviews.issues);
  const report = buildReviewReport(
    located.map(({ entity }) => entity.id as string),
    reviews.records,
  );

  const reportsDir = join(ROOT_DIR, 'reports');
  mkdirSync(reportsDir, { recursive: true });
  writeFileSync(
    join(reportsDir, 'review-coverage.json'),
    `${JSON.stringify(report, null, 2)}\n`,
    'utf8',
  );

  console.log(
    `review coverage: ${report.reviewed}/${report.entities} (${report.coverage}%) ` +
      `[pass=${report.pass}, doubt=${report.doubt}, fail=${report.fail}]`,
  );

  reportIssues('review', issues);

  if (process.env.REVIEW_STRICT === '1' && (report.doubt > 0 || report.fail > 0)) {
    process.exitCode = 1;
  }
}

if (isMain(import.meta.url)) main();
