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
 *
 * Coverage denominator (TR-170 QC): UNION of
 *   (a) collectContentEntitiesWithIssues (id+type objects), and
 *   (b) review-only extras — lessons, lesson quizzes, stories, story chapters.
 * Do NOT fold (b) into findContentEntities / collectContentEntitiesWithIssues
 * (those feed ai-label and other gates).
 */
import { existsSync, readdirSync } from 'node:fs';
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

/** One published unit counted by the review gate (and reviewed by run.ts). */
export interface ReviewTarget {
  entityId: string;
  type: string;
  file: string;
  /** Source object used to extract quotes (lesson/story/quiz/chapter/content entity). */
  data: Record<string, unknown>;
  /** Lesson citation map for quiz cite key resolution. */
  citationsByKey?: Map<string, Record<string, unknown>>;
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

export function loadReviews(rootDir: string = ROOT_DIR): {
  records: VerdictRecord[];
  issues: Issue[];
} {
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

function loadYamlDir(
  rootDir: string,
  relativeDir: string,
): { file: string; data: Record<string, unknown> }[] {
  const abs = join(rootDir, relativeDir);
  if (!existsSync(abs)) return [];
  const out: { file: string; data: Record<string, unknown> }[] = [];
  for (const name of readdirSync(abs).sort()) {
    if (!/\.(ya?ml)$/i.test(name)) continue;
    const absPath = join(abs, name);
    const result = parseDataFileResult(absPath, rootDir);
    if (result.issue || !isRecord(result.data)) continue;
    if (typeof result.data.id !== 'string' || !result.data.id) continue;
    out.push({
      file: `${relativeDir}/${name}`,
      data: result.data,
    });
  }
  return out;
}

function citationMap(lesson: Record<string, unknown>): Map<string, Record<string, unknown>> {
  const map = new Map<string, Record<string, unknown>>();
  if (!Array.isArray(lesson.citations)) return map;
  for (const entry of lesson.citations) {
    if (!isRecord(entry) || typeof entry.key !== 'string') continue;
    map.set(entry.key, entry);
  }
  return map;
}

function lessonQuizzes(lesson: Record<string, unknown>): Record<string, unknown>[] {
  const quizzes: Record<string, unknown>[] = [];
  if (Array.isArray(lesson.quiz)) {
    for (const item of lesson.quiz) {
      if (isRecord(item) && typeof item.id === 'string') quizzes.push(item);
    }
  }
  if (Array.isArray(lesson.chapters)) {
    for (const chapter of lesson.chapters) {
      if (!isRecord(chapter) || !isRecord(chapter.quiz)) continue;
      if (typeof chapter.quiz.id === 'string') quizzes.push(chapter.quiz);
    }
  }
  return quizzes;
}

/**
 * Review-path-only published set: content entities ∪ lessons ∪ quizzes ∪
 * stories ∪ story chapters. Stable unique ids (quiz/chapter ids are local).
 */
export function collectReviewTargets(rootDir: string = ROOT_DIR): {
  targets: ReviewTarget[];
  issues: Issue[];
} {
  const { entities, issues } = collectContentEntitiesWithIssues(rootDir);
  const targets: ReviewTarget[] = [];
  const seen = new Set<string>();

  const push = (target: ReviewTarget): void => {
    if (seen.has(target.entityId)) return;
    seen.add(target.entityId);
    targets.push(target);
  };

  for (const { entity, file } of entities) {
    push({
      entityId: String(entity.id),
      type: String(entity.type),
      file,
      data: entity,
    });
  }

  for (const { file, data } of loadYamlDir(rootDir, 'data-src/lessons')) {
    const lessonId = String(data.id);
    const cites = citationMap(data);
    push({
      entityId: `lesson:${lessonId}`,
      type: 'lesson',
      file,
      data,
      citationsByKey: cites,
    });
    for (const quiz of lessonQuizzes(data)) {
      push({
        entityId: `lesson:${lessonId}:${String(quiz.id)}`,
        type: 'lesson-quiz',
        file,
        data: quiz,
        citationsByKey: cites,
      });
    }
  }

  for (const { file, data } of loadYamlDir(rootDir, 'data-src/stories')) {
    const storyId = String(data.id);
    push({
      entityId: `story:${storyId}`,
      type: 'story',
      file,
      data,
    });
    if (Array.isArray(data.chapters)) {
      for (const chapter of data.chapters) {
        if (!isRecord(chapter) || typeof chapter.id !== 'string') continue;
        push({
          entityId: `story:${storyId}:${chapter.id}`,
          type: 'story-chapter',
          file,
          data: chapter,
        });
      }
    }
  }

  targets.sort((a, b) => a.entityId.localeCompare(b.entityId));
  return { targets, issues };
}

export function collectReviewEntityIds(rootDir: string = ROOT_DIR): string[] {
  return collectReviewTargets(rootDir).targets.map((target) => target.entityId);
}

/**
 * Builds the same deterministic report that the review gate writes, for the
 * release build plugin. `rootDir` is explicit so importing this module from
 * vite.config.ts cannot accidentally use the config file's directory.
 */
export function buildReviewReportForRoot(rootDir: string = ROOT_DIR): ReviewCoverageReport {
  const entityIds = collectReviewEntityIds(rootDir);
  const reviews = loadReviews(rootDir);
  return buildReviewReport(entityIds, reviews.records);
}

/** The single percentage formatter: two decimals, e.g. 1/3 -> '33.33%'. */
export function formatCoverage(ratio: number): string {
  return `${(ratio * 100).toFixed(2)}%`;
}
