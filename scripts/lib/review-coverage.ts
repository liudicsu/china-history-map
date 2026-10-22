/**
 * Review coverage, shared by the validation gates and the release build.
 *
 * `review/*.json` is the source of truth: an entity counts as reviewed only
 * when it has a verdict record there. `entity.review.status` in the data is
 * never consulted.
 *
 * The report keeps a percent number rounded to 2 decimals for compatibility
 * (tests and dist/review-summary.json read it). All human-facing percentages
 * must go through `formatCoverage`.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  ROOT_DIR,
  collectContentEntitiesWithIssues,
  isRecord,
  parseDataFileResult,
  walkFiles,
} from './io';
import type { Issue } from './issues';

export type ReviewVerdict = 'pass' | 'doubt' | 'fail';

export interface VerdictRecord {
  entityId: string;
  verdict: ReviewVerdict;
}

export interface ReviewCoverageReport {
  generatedBy: string;
  entities: number;
  reviewed: number;
  pass: number;
  doubt: number;
  fail: number;
  coverage: number;
}

function isVerdict(value: unknown): value is ReviewVerdict {
  return value === 'pass' || value === 'doubt' || value === 'fail';
}

interface ReviewFileResult {
  records: VerdictRecord[];
  issue?: Issue;
}

function readReviewFile(filePath: string, rootDir: string): ReviewFileResult {
  const result = parseDataFileResult(filePath, rootDir);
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

export function loadReviews(
  rootDir: string = ROOT_DIR,
): { records: VerdictRecord[]; issues: Issue[] } {
  const reviewDir = join(rootDir, 'review');
  if (!existsSync(reviewDir)) return { records: [], issues: [] };

  const records: VerdictRecord[] = [];
  const issues: Issue[] = [];
  for (const filePath of walkFiles(reviewDir).filter((filePath) =>
    filePath.toLowerCase().endsWith('.json'),
  )) {
    const result = readReviewFile(filePath, rootDir);
    records.push(...result.records);
    if (result.issue) issues.push(result.issue);
  }
  return { records, issues };
}

export function reviewCoverage(
  report: Pick<ReviewCoverageReport, 'entities' | 'reviewed'>,
): number {
  return report.entities === 0 ? 1 : report.reviewed / report.entities;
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
  const coverage = Math.round(reviewCoverage({ entities, reviewed }) * 10000) / 100;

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

/**
 * Builds the same deterministic report that the review gate writes, for the
 * release build plugin. `rootDir` is explicit so importing this module from
 * vite.config.ts cannot accidentally use the config file's directory.
 */
export function buildReviewReportForRoot(
  rootDir: string = ROOT_DIR,
): ReviewCoverageReport {
  const { entities } = collectContentEntitiesWithIssues(rootDir);
  const reviews = loadReviews(rootDir);
  return buildReviewReport(
    entities.map(({ entity }) => entity.id as string),
    reviews.records,
  );
}

/** The single percentage formatter: two decimals, e.g. 1/3 -> '33.33%'. */
export function formatCoverage(ratio: number): string {
  return `${(ratio * 100).toFixed(2)}%`;
}
