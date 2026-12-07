import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../..');
const require = createRequire(import.meta.url);
const tsxCli = require.resolve('tsx/cli');
const reviewScript = join(repo, 'scripts', 'validate', 'review.ts');

const roots: string[] = [];

function makeEmptyRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'china-history-map-review-'));
  roots.push(root);
  return root;
}

function writeEntity(root: string, id = 'regime:test'): void {
  mkdirSync(join(root, 'data-src', 'regimes'), { recursive: true });
  writeFileSync(
    join(root, 'data-src', 'regimes', 'test.yaml'),
    [
      `- id: ${id}`,
      '  type: regime',
      '  name: 测试',
      '  confidence: low',
      '  sources:',
      '    - id: songshi',
      '      license: PD',
      '  aiGenerated: true',
      '',
    ].join('\n'),
    'utf8',
  );
}

function writeReview(root: string, entityId: string, verdict: string): void {
  mkdirSync(join(root, 'review'), { recursive: true });
  writeFileSync(
    join(root, 'review', 'evidence.json'),
    `${JSON.stringify([{ entityId, verdict }], null, 2)}\n`,
    'utf8',
  );
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('review coverage gate', () => {
  it('@m0 exits 0 and writes a deterministic report when there is no data', () => {
    const root = makeEmptyRoot();
    const result = spawnSync(process.execPath, [tsxCli, reviewScript], {
      cwd: repo,
      env: { ...process.env, VALIDATE_ROOT: root, REVIEW_STRICT: '' },
      encoding: 'utf8',
    });

    expect(result.status, `${result.stdout}${result.stderr}`).toBe(0);

    const reportPath = join(root, 'reports', 'review-coverage.json');
    const report = JSON.parse(readFileSync(reportPath, 'utf8')) as Record<string, unknown>;
    expect(report).toMatchObject({
      generatedBy: 'scripts/validate/review.ts',
      entities: 0,
      reviewed: 0,
      pass: 0,
      doubt: 0,
      fail: 0,
      coverage: 100,
    });
    expect(report).not.toHaveProperty('generatedAt');
    expect(report).not.toHaveProperty('timestamp');
    expect(report).not.toHaveProperty('date');
  });

  it('@m0 treats zero entities as 100% coverage for --min-coverage 1', () => {
    const root = makeEmptyRoot();
    const result = spawnSync(process.execPath, [tsxCli, reviewScript, '--min-coverage', '1'], {
      cwd: repo,
      env: { ...process.env, VALIDATE_ROOT: root, REVIEW_STRICT: '' },
      encoding: 'utf8',
    });

    expect(result.status, `${result.stdout}${result.stderr}`).toBe(0);
    expect(`${result.stdout}${result.stderr}`).toContain('0/0 (100.00%)');

    const report = JSON.parse(
      readFileSync(join(root, 'reports', 'review-coverage.json'), 'utf8'),
    ) as Record<string, unknown>;
    expect(report.coverage).toBe(100);
  });

  it('@m0 fails when coverage is below --min-coverage', () => {
    const root = makeEmptyRoot();
    writeEntity(root);
    const result = spawnSync(process.execPath, [tsxCli, reviewScript, '--min-coverage', '1'], {
      cwd: repo,
      env: { ...process.env, VALIDATE_ROOT: root, REVIEW_STRICT: '' },
      encoding: 'utf8',
    });

    expect(result.status, `${result.stdout}${result.stderr}`).toBe(1);
    expect(`${result.stdout}${result.stderr}`).toContain('--min-coverage');
  });

  it('@m0 fails when fail count exceeds --max-fail', () => {
    const root = makeEmptyRoot();
    writeEntity(root);
    writeReview(root, 'regime:test', 'fail');
    const result = spawnSync(process.execPath, [tsxCli, reviewScript, '--max-fail', '0'], {
      cwd: repo,
      env: { ...process.env, VALIDATE_ROOT: root, REVIEW_STRICT: '' },
      encoding: 'utf8',
    });

    expect(result.status, `${result.stdout}${result.stderr}`).toBe(1);
    expect(`${result.stdout}${result.stderr}`).toContain('--max-fail');
  });

  it('@m0 writes a deterministic review summary in release mode', () => {
    const root = makeEmptyRoot();
    writeEntity(root);
    writeReview(root, 'regime:test', 'pass');
    const result = spawnSync(process.execPath, [tsxCli, reviewScript], {
      cwd: repo,
      env: {
        ...process.env,
        VALIDATE_ROOT: root,
        REVIEW_STRICT: '',
        BUILD_KIND: 'release',
      },
      encoding: 'utf8',
    });

    expect(result.status, `${result.stdout}${result.stderr}`).toBe(0);
    const summaryPath = join(root, 'reports', 'review-summary.json');
    expect(existsSync(summaryPath)).toBe(true);
    expect(existsSync(join(root, 'public', 'data', 'core', 'review-summary.json'))).toBe(false);
    const summary = JSON.parse(readFileSync(summaryPath, 'utf8')) as Record<string, unknown>;
    expect(summary).toMatchObject({
      generatedBy: 'scripts/validate/review.ts',
      entities: 1,
      reviewed: 1,
      pass: 1,
      doubt: 0,
      fail: 0,
      coverage: 100,
    });
    expect(summary).not.toHaveProperty('generatedAt');
    expect(summary).not.toHaveProperty('timestamp');
  });
  it('@m3 fails --min-coverage 1 when a lesson has no review record', () => {
    const root = makeEmptyRoot();
    mkdirSync(join(root, 'data-src', 'lessons'), { recursive: true });
    writeFileSync(
      join(root, 'data-src', 'lessons', 'gap.yaml'),
      ['id: gap-lesson', 'title: Gap', 'aiGenerated: true', 'quiz: []', 'citations: []', ''].join(
        '\n',
      ),
      'utf8',
    );
    const result = spawnSync(process.execPath, [tsxCli, reviewScript, '--min-coverage', '1'], {
      cwd: repo,
      env: { ...process.env, VALIDATE_ROOT: root, REVIEW_STRICT: '' },
      encoding: 'utf8',
    });
    expect(result.status, `${result.stdout}${result.stderr}`).toBe(1);
    expect(`${result.stdout}${result.stderr}`).toContain('--min-coverage');
    expect(`${result.stdout}${result.stderr}`).toMatch(/0\/1|coverage/);
  });
});
