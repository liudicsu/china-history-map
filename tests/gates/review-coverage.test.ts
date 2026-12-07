import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  buildReviewReport,
  collectReviewEntityIds,
  collectReviewTargets,
  formatCoverage,
  reviewCoverage,
} from '../../scripts/lib/review-coverage';

const here = import.meta.dirname;
const repo = resolve(here, '../..');
const scripts = join(repo, 'scripts');

function scriptFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...scriptFiles(path));
    else if (entry.isFile() && entry.name.endsWith('.ts')) files.push(path);
  }
  return files;
}

describe('shared review coverage @m0', () => {
  it('has exactly one exported reviewCoverage implementation', () => {
    const matches = scriptFiles(scripts).filter((file) =>
      /export\s+function\s+reviewCoverage\b/.test(readFileSync(file, 'utf8')),
    );
    expect(matches).toHaveLength(1);
    expect(matches[0]).toBe(join(scripts, 'lib', 'review-coverage.ts'));
  });

  it('formats every percentage with exactly two decimals', () => {
    expect(formatCoverage(1)).toBe('100.00%');
    expect(formatCoverage(0.5)).toBe('50.00%');
    expect(formatCoverage(1 / 3)).toBe('33.33%');
  });

  it('formats only through formatCoverage in ai-label and review', () => {
    for (const file of ['validate/ai-label.ts', 'validate/review.ts']) {
      expect(readFileSync(join(scripts, file), 'utf8')).not.toContain('toFixed(');
    }
  });

  it('ignores entity.review.status without a review record', () => {
    const report = buildReviewReport(['regime:test'], []);
    expect(report.reviewed).toBe(0);
    expect(report.coverage).toBe(0);
    expect(reviewCoverage(report)).toBe(0);
  });

  it('treats zero entities as full coverage', () => {
    const report = buildReviewReport([], []);
    expect(report.coverage).toBe(100);
    expect(reviewCoverage(report)).toBe(1);
    expect(formatCoverage(reviewCoverage(report))).toBe('100.00%');
  });
});

describe('review-only lesson/story denominator @m3', () => {
  const roots: string[] = [];
  afterEach(() => {
    for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
  });

  function makeRoot(): string {
    const root = mkdtempSync(join(tmpdir(), 'china-history-map-review-extra-'));
    roots.push(root);
    return root;
  }

  it('counts lessons, quizzes, stories, and chapters that lack type', () => {
    const root = makeRoot();
    mkdirSync(join(root, 'data-src', 'lessons'), { recursive: true });
    mkdirSync(join(root, 'data-src', 'stories'), { recursive: true });
    writeFileSync(
      join(root, 'data-src', 'lessons', 'demo.yaml'),
      [
        'id: demo-lesson',
        'title: Demo',
        'aiGenerated: true',
        'paragraphs: []',
        'quiz:',
        '  - id: q1',
        '    kind: which-regime',
        '    prompt: x',
        '    options: [a, b]',
        '    answer: 0',
        '    explanation: e',
        '    cites: [c1]',
        'citations:',
        '  - key: c1',
        '    quote: 测试引文',
        '    locator: { book: 宋史, page: 卷001, textBasis: wikisource@1 }',
        '',
      ].join('\n'),
      'utf8',
    );
    writeFileSync(
      join(root, 'data-src', 'stories', 'demo-story.yaml'),
      [
        'id: demo-story',
        'title: Demo Story',
        'aiGenerated: true',
        'chapters:',
        '  - id: ch-a',
        '    t: 1000',
        '    title: A',
        '    text: body',
        '    aiGenerated: true',
        '',
      ].join('\n'),
      'utf8',
    );

    const ids = collectReviewEntityIds(root);
    expect(ids).toEqual([
      'lesson:demo-lesson',
      'lesson:demo-lesson:q1',
      'story:demo-story',
      'story:demo-story:ch-a',
    ]);
    const { targets } = collectReviewTargets(root);
    expect(targets.map((t) => t.type)).toEqual(['lesson', 'lesson-quiz', 'story', 'story-chapter']);
  });

  it('leaves coverage at 0% for lesson ids until a review record exists', () => {
    const root = makeRoot();
    mkdirSync(join(root, 'data-src', 'lessons'), { recursive: true });
    writeFileSync(
      join(root, 'data-src', 'lessons', 'alone.yaml'),
      ['id: alone', 'title: Alone', 'aiGenerated: true', 'quiz: []', 'citations: []', ''].join(
        '\n',
      ),
      'utf8',
    );
    const ids = collectReviewEntityIds(root);
    expect(ids).toContain('lesson:alone');
    const report = buildReviewReport(ids, []);
    expect(report.entities).toBeGreaterThan(0);
    expect(report.reviewed).toBe(0);
    expect(reviewCoverage(report)).toBe(0);
  });
});
