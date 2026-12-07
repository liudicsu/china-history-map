/**
 * M2 coverage gate (DATA §3.3 item 6): ADM2 2,391 × years 907–1279
 * seat|within share. Southeast seven provinces threshold ≥ 80% is WARN in
 * default data:validate when the live corpus is short (do not invent fills).
 * National rate is reported with no threshold. Strict ≥80% assertions live in
 * tests/unit/coverage-rate.test.ts.
 */
import { isMain } from '../lib/cli';
import {
  computeAdm2CoverageRate,
  coverageIssuesFromResult,
  meetsSoutheastThreshold,
  REPORT_REL,
  SE_SEVEN_THRESHOLD,
} from '../lib/coverage-rate';
import { ROOT_DIR } from '../lib/io';
import { reportIssues } from '../lib/issues';

export function main(): void {
  const result = computeAdm2CoverageRate({ rootDir: ROOT_DIR, writeReport: true });
  if (result.skipped) {
    console.log(`coverage: skipped (${result.skipReason})`);
  } else {
    const sePct = (result.southeast.rate * 100).toFixed(3);
    const natPct = (result.national.rate * 100).toFixed(3);
    console.log(
      `coverage: ADM2=${result.adm2Bricks} years=[${result.yearFrom},${result.yearToInclusive}] ` +
        `SE ${result.southeast.numerator}/${result.southeast.denominator}=${sePct}% ` +
        `(threshold ${(SE_SEVEN_THRESHOLD * 100).toFixed(0)}%, ${meetsSoutheastThreshold(result.southeast.rate) ? 'ok' : 'below'}) ` +
        `national ${result.national.numerator}/${result.national.denominator}=${natPct}% (no threshold) ` +
        `report=${REPORT_REL}`,
    );
  }
  reportIssues('coverage', coverageIssuesFromResult(result));
}

if (isMain(import.meta.url)) main();
