import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../..');
const require = createRequire(import.meta.url);
const tsxCli = require.resolve('tsx/cli');
const validateIndex = join(repo, 'scripts', 'validate', 'index.ts');
const baselines = join(repo, 'data-src', 'basemap', 'baselines.yaml');

const roots: string[] = [];

function makeRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'china-history-map-review-release-'));
  roots.push(root);
  mkdirSync(join(root, 'data-src', 'basemap'), { recursive: true });
  copyFileSync(baselines, join(root, 'data-src', 'basemap', 'baselines.yaml'));
  return root;
}

function runValidate(root: string) {
  return spawnSync(process.execPath, [tsxCli, validateIndex], {
    cwd: repo,
    env: {
      ...process.env,
      VALIDATE_ROOT: root,
      BUILD_KIND: 'release',
      REVIEW_STRICT: '',
    },
    encoding: 'utf8',
  });
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('@m0 release review summary', () => {
  it('@m0 data:validate is repeatable with BUILD_KIND=release and never writes into public/data', () => {
    const root = makeRoot();

    const first = runValidate(root);
    expect(first.status, `${first.stdout}${first.stderr}`).toBe(0);

    const second = runValidate(root);
    expect(second.status, `${second.stdout}${second.stderr}`).toBe(0);

    expect(existsSync(join(root, 'public', 'data', 'core', 'review-summary.json'))).toBe(false);
    expect(existsSync(join(root, 'reports', 'review-summary.json'))).toBe(true);
  });
});
