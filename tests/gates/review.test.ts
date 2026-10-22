import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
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
});
