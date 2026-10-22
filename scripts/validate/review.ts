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
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isMain } from '../lib/cli';
import { ROOT_DIR, collectContentEntitiesWithIssues } from '../lib/io';
import { reportIssues, type Issue } from '../lib/issues';
import {
  buildReviewReport,
  buildReviewReportForRoot,
  formatCoverage,
  loadReviews,
  reviewCoverage,
} from '../lib/review-coverage';

export type {
  ReviewCoverageReport,
  ReviewVerdict,
  VerdictRecord,
} from '../lib/review-coverage';
export { buildReviewReportForRoot, reviewCoverage };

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

  const coverage = reviewCoverage(report);
  console.log(
    `review coverage: ${report.reviewed}/${report.entities} (${formatCoverage(coverage)}) ` +
      `[pass=${report.pass}, doubt=${report.doubt}, fail=${report.fail}]`,
  );

  reportIssues('review', issues);

  const belowCoverage =
    args.minCoverage !== undefined && coverage < args.minCoverage;
  const tooManyFailures = args.maxFail !== undefined && report.fail > args.maxFail;

  if (belowCoverage && args.minCoverage !== undefined) {
    console.log(
      `review: coverage ${formatCoverage(coverage)} is below --min-coverage ${formatCoverage(args.minCoverage)}`,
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
