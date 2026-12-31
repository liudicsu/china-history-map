/**
 * TR-174：关隘构建。data-src/passes/*.yaml → public/data/core/passes.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';
import { reportIssues } from '../lib/issues';
import { upsertBundleSourcesRecord } from '../lib/sources-json';
import { PASSES_BUNDLE, buildPassesBundle, loadPasses } from '../lib/passes';

export function runPassesBuild(rootDir: string = ROOT_DIR): void {
  const { passes, issues } = loadPasses(rootDir);
  const errors = issues.filter((item) => item.level === 'error');
  if (errors.length > 0) {
    reportIssues('passes-build', issues);
    throw new Error('passes: 校验未通过，未写出 passes.json');
  }
  if (issues.length > 0) reportIssues('passes-build', issues);
  const bundle = buildPassesBundle(passes);
  const out = join(rootDir, PASSES_BUNDLE);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(bundle, null, 2)}\n`, 'utf8');
  upsertBundleSourcesRecord(
    join(dirname(out), 'SOURCES.json'),
    'core/passes.json',
    bundle,
    'scripts/build/passes.ts',
  );
  console.log(`passes: wrote ${bundle.passes.length} → ${PASSES_BUNDLE}`);
}

if (isMain(import.meta.url)) {
  try {
    runPassesBuild();
  } catch (error: unknown) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
