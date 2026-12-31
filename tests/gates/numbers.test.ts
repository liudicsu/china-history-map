import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildReviewDoubtBundle } from '../../scripts/build/review-doubt';
import { checkNumbers } from '../../scripts/validate/numbers';

const here = import.meta.dirname;
const repo = resolve(here, '../..');
const require = createRequire(import.meta.url);
const tsxCli = require.resolve('tsx/cli');
const numbersScript = join(repo, 'scripts', 'validate', 'numbers.ts');
const roots: string[] = [];

function makeRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'china-history-map-numbers-'));
  roots.push(root);
  return root;
}

function writeFile(root: string, relativePath: string, content: string): void {
  const file = join(root, relativePath);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content, 'utf8');
}

function writeJson(root: string, relativePath: string, data: unknown): void {
  writeFile(root, relativePath, `${JSON.stringify(data, null, 2)}\n`);
}

function runNumbers(root: string) {
  const result = spawnSync(process.execPath, [tsxCli, numbersScript], {
    cwd: repo,
    env: { ...process.env, VALIDATE_ROOT: root },
    encoding: 'utf8',
  });
  return { result, output: `${result.stdout}${result.stderr}` };
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function load(path: string): unknown {
  return JSON.parse(readFileSync(resolve(here, '../fixtures', path), 'utf8')) as unknown;
}

describe('numbers gate', () => {
  it('@m0 rejects an Observation without a locator', () => {
    const issues = checkNumbers(load('bad/observation-no-locator.json'), 'fixture.json');
    expect(issues.some((issue) => issue.level === 'error')).toBe(true);
  });

  it('@m0 accepts an Observation with a locator and method', () => {
    const issues = checkNumbers(load('good/observation-locator.json'), 'fixture.json');
    expect(issues.filter((issue) => issue.level === 'error')).toHaveLength(0);
  });

  it('@m1 accepts the structured { book, page, textBasis } locator that quotes.ts uses', () => {
    const claim = {
      value: 1,
      method: 'recorded',
      sources: [
        { id: 'fake', locator: { book: '合成书', page: '合成卷', textBasis: 'wikisource@1' } },
      ],
    };
    expect(checkNumbers(claim, 'fixture.json')).toEqual([]);
  });

  it('@m1 rejects a structured locator without a page or chapter', () => {
    const claim = {
      value: 1,
      method: 'recorded',
      sources: [{ id: 'fake', locator: { book: '合成书' } }],
    };
    expect(checkNumbers(claim, 'fixture.json').some((issue) => issue.level === 'error')).toBe(true);
  });

  it('@m1 ignores the derived review-doubt status index via the numbers CLI', () => {
    const root = makeRoot();
    const bundle = buildReviewDoubtBundle(repo);
    expect(bundle.count).toBe(27);
    writeJson(root, 'public/data/core/review-doubt.json', bundle);

    const { result, output } = runNumbers(root);

    expect(result.status, output).toBe(0);
    expect(output).toContain('numbers: 0 error(s), 0 warning(s)');
  });

  it('@m1 still rejects historical number claims outside the excluded index', () => {
    const root = makeRoot();
    writeJson(root, 'public/data/core/review-doubt.json', buildReviewDoubtBundle(repo));
    const files = [
      'public/data/core/other.json',
      'data-src/historical.json',
      'public/data/core/nested/review-doubt.json',
      'data-src/data/core/review-doubt.json',
    ];
    for (const file of files) writeJson(root, file, { count: 27 });

    const { result, output } = runNumbers(root);

    expect(result.status, output).toBe(1);
    for (const file of files) {
      expect(output).toContain(`ERROR ${file}:$: 数字声明缺少 locator`);
      expect(output).toContain(`ERROR ${file}:$: 数字声明缺少 method`);
    }
  });

  it('@m1 preserves JSON parse errors for the derived review-doubt index', () => {
    const root = makeRoot();
    writeFile(root, 'public/data/core/review-doubt.json', '{ "version": 1, "count": 27, ');

    const { result, output } = runNumbers(root);

    expect(result.status, output).toBe(1);
    expect(output).toContain('public/data/core/review-doubt.json');
    expect(output).toContain('JSON 解析失败');
  });
});
