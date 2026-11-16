/**
 * 课程构建（DESIGN §18、TASKS 3.6；TR-97）：data-src/lessons/*.yaml → public/data/core/lessons.json。
 * 先跑与 scripts/validate/lessons.ts 相同的校验，任何 error 都中止，不写半成品。
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';
import { reportIssues } from '../lib/issues';
import { upsertSourcesRecords } from '../lib/sources-json';
import { LESSONS_BUNDLE, loadLessons } from '../lib/lessons';
import type { LessonsBundle } from '../../schema/lesson';

export function runLessonsBuild(rootDir: string = ROOT_DIR): LessonsBundle {
  const { lessons, issues } = loadLessons(rootDir);
  if (issues.some((issue) => issue.level === 'error')) {
    reportIssues('lessons-build', issues);
    throw new Error('lessons: 校验未通过，未写出 lessons.json');
  }
  const bundle: LessonsBundle = { aiGenerated: true, lessons };
  const outPath = join(rootDir, LESSONS_BUNDLE);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, `${JSON.stringify(bundle, null, 2)}\n`, 'utf8');
  // 包内 SOURCES.json 登记课程用到的全部来源（licenses 门禁：实体来源须在 SOURCES.json 登记）。
  const seen = new Set<string>();
  const sources = lessons
    .flatMap((lesson) => lesson.sources)
    .filter((source) => (seen.has(source.id) ? false : (seen.add(source.id), true)))
    .map((source) => ({ id: source.id, license: source.license, kind: source.kind }));
  upsertSourcesRecords(join(dirname(outPath), 'SOURCES.json'), [
    {
      file: 'core/lessons.json',
      sources,
      builtAt: new Date().toISOString(),
      script: 'scripts/build/lessons.ts',
    },
  ]);
  console.log(`lessons: wrote ${lessons.length} lesson(s) → ${LESSONS_BUNDLE}`);
  return bundle;
}

if (isMain(import.meta.url)) runLessonsBuild();
