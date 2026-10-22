import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildReviewReport,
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
