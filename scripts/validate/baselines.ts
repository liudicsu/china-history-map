/**
 * Base-point table gate (DATA §1.3, B3): counts match the original
 * declarations, decimal degrees match the transcribed 度分, every point keeps
 * its raw line, and unverified features carry no coordinates.
 */
import { checkBaselines, loadBaselines } from '../lib/baselines';
import { isMain } from '../lib/cli';
import { reportIssues } from '../lib/issues';

export function main(): void {
  const { data, issues } = loadBaselines();
  if (data) issues.push(...checkBaselines(data));
  reportIssues('baselines', issues);
}

if (isMain(import.meta.url)) main();
