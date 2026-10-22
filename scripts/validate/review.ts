/**
 * Review coverage gate, TASKS 0.7 / M3.
 *
 * Reads `review/*.json` (one object or an array per file) and reports how many
 * published content entities have a review verdict. The report is deterministic:
 * no timestamps, sorted inputs, fixed key order.
 *
 * Coverage is `reviewCoverage(report)`: reviewed/entities, or 1 (100%) when
 * there are no published entities. The same function feeds the printed report
 * and the `--min-coverage` check, so `--min-coverage 1` passes with zero
 * entities.
 *
 * Exit status:
 * - 0 when there is no review data and no explicit threshold (M0);
 * - 1 when `--min-coverage` / `--max-fail` are not met;
 * - 1 with REVIEW_STRICT=1 when a published entity verdict is doubt/fail.
 *
 * Output lives under `reports/` only. `BUILD_KIND=release` additionally writes
 * `reports/review-summary.json`; vite.config.ts copies that report into
 * `dist/review-summary.json` at build time. This file must never write into
 * `public/data/<pkg>/`, because those directories are license packages and a
 * stray data file breaks the licenses gate.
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

function loadReviews(rootDir: string = ROOT_DIR): { records: VerdictRecord[]; issues: Issue[] } {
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
 * Builds the same deterministic report that `main` writes, for the release
 * build plugin. `rootDir` is explicit so importing this module from
 * vite.config.ts cannot accidentally use the config file's directory.
 */
export function buildReviewReportForRoot(rootDir: string = ROOT_DIR): ReviewCoverageReport {
  const { entities } = collectContentEntitiesWithIssues(rootDir);
  const reviews = loadReviews(rootDir);
  return buildReviewReport(
    entities.map(({ entity }) => entity.id as string),
    reviews.records,
  );
}

interface ReviewArgs {
  minCoverage?: number;
  maxFail?: number;
  issue?: Issue;
}

function readNumberArg(raw: string | undefined, name: string): { value?: number; issue?: Issue } {
  if (raw === undefined || raw === '') {
    return {
      issue: {
        level: 'error',
        file: 'scripts/validate/review.ts',
        path: '$',
        message: `${name} 需要一个数值参数`,
      },
    };
  }
  const value = Number(raw);
  if (!Number.isFinite(value)) {
    return {
      issue: {
        level: 'error',
        file: 'scripts/validate/review.ts',
        path: '$',
        message: `${name} 参数不是有效数字：${raw}`,
      },
    };
  }
  return { value };
}

function parseArgs(argv: string[]): ReviewArgs {
  const args: ReviewArgs = {};

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const [name, inline] = arg.includes('=') ? arg.split(/=(.*)/s, 2) : [arg, undefined];

    if (name !== '--min-coverage' && name !== '--max-fail') continue;

    const raw = inline ?? argv[index + 1];
    if (inline === undefined) index += 1;
    const parsed = readNumberArg(raw, name);
    if (parsed.issue) return { issue: parsed.issue };

    if (name === '--min-coverage') {
      if (parsed.value === undefined || parsed.value < 0 || parsed.value > 1) {
        return {
          issue: {
            level: 'error',
            file: 'scripts/validate/review.ts',
            path: '$',
            message: '--min-coverage 必须在 0..1 之间',
          },
        };
      }
      args.minCoverage = parsed.value;
    } else {
      if (
        parsed.value === undefined ||
        !Number.isInteger(parsed.value) ||
        parsed.value < 0
      ) {
        return {
          issue: {
            level: 'error',
            file: 'scripts/validate/review.ts',
            path: '$',
            message: '--max-fail 必须是非负整数',
          },
        };
      }
      args.maxFail = parsed.value;
    }
  }

  return args;
}

export function main(): void {
  const args = parseArgs(process.argv.slice(2));
  if (args.issue) {
    reportIssues('review', [args.issue]);
    return;
  }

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

  if (process.env.BUILD_KIND === 'release') {
    writeFileSync(
      join(reportsDir, 'review-summary.json'),
      `${JSON.stringify(report, null, 2)}\n`,
      'utf8',
    );
  }

  console.log(
    `review coverage: ${report.reviewed}/${report.entities} (${report.coverage}%) ` +
      `[pass=${report.pass}, doubt=${report.doubt}, fail=${report.fail}]`,
  );

  reportIssues('review', issues);

  const coverage = reviewCoverage(report);
  const belowCoverage =
    args.minCoverage !== undefined && coverage < args.minCoverage;
  const tooManyFailures = args.maxFail !== undefined && report.fail > args.maxFail;

  if (belowCoverage) {
    console.log(
      `review: coverage ${report.coverage}% is below --min-coverage ${args.minCoverage}`,
    );
  }
  if (tooManyFailures) {
    console.log(`review: fail count ${report.fail} exceeds --max-fail ${args.maxFail}`);
  }
  if (belowCoverage || tooManyFailures) {
    process.exitCode = 1;
  }

  if (process.env.REVIEW_STRICT === '1' && (report.doubt > 0 || report.fail > 0)) {
    process.exitCode = 1;
  }
}

if (isMain(import.meta.url)) main();
