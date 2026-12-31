/**
 * 专题构建（DESIGN §8.2、TASKS 3.3；TR-166）：data-src/stories/*.yaml → public/data/core/stories.json。
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';
import { reportIssues } from '../lib/issues';
import { upsertBundleSourcesRecord } from '../lib/sources-json';
import { STORIES_BUNDLE, buildStoriesBundle, loadStories } from '../lib/stories';
import { runStoryGeomsBuild } from './story-geoms';

export function runStoriesBuild(rootDir: string = ROOT_DIR): void {
  const { stories, issues } = loadStories(rootDir);
  const errors = issues.filter((item) => item.level === 'error');
  if (errors.length > 0) {
    reportIssues('stories-build', issues);
    throw new Error('stories: 校验未通过，未写出 stories.json');
  }
  if (issues.length > 0) reportIssues('stories-build', issues);
  const bundle = buildStoriesBundle(stories);
  const out = join(rootDir, STORIES_BUNDLE);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(bundle, null, 2)}\n`, 'utf8');
  upsertBundleSourcesRecord(
    join(dirname(out), 'SOURCES.json'),
    'core/stories.json',
    bundle,
    'scripts/build/stories.ts',
  );
  console.log(`stories: wrote ${bundle.stories.length} → ${STORIES_BUNDLE}`);
  runStoryGeomsBuild(rootDir);
}

if (isMain(import.meta.url)) {
  try {
    runStoriesBuild();
  } catch (error: unknown) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
