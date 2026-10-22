/**
 * Base-point table gate (DATA §1.3, B3): counts match the original
 * declarations, decimal degrees match the transcribed 度分, every point keeps
 * its raw line, and unverified features carry no coordinates.
 */
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkBaselines, checkDeclarationTexts, loadBaselines } from '../lib/baselines';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';
import { reportIssues } from '../lib/issues';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

/**
 * Fixture roots may contain only `baselines.yaml`; the archived declaration
 * files always live in the repository, so fall back to them when a fixture
 * root has no declarations directory.
 */
function declarationsRoot(): string {
  return existsSync(join(ROOT_DIR, 'data-src', 'basemap', 'declarations')) ? ROOT_DIR : REPO_ROOT;
}

export function main(): void {
  const { data, issues } = loadBaselines();
  if (data) {
    issues.push(...checkBaselines(data));
    issues.push(...checkDeclarationTexts(data, declarationsRoot()));
  }
  reportIssues('baselines', issues);
}

if (isMain(import.meta.url)) main();
