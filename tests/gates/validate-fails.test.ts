import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stringify } from 'yaml';
import { afterEach, describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../..');
const require = createRequire(import.meta.url);
const tsxCli = require.resolve('tsx/cli');
const validateScript = join(repo, 'scripts', 'validate', 'index.ts');

const roots: string[] = [];

function makeRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'china-history-map-validate-'));
  roots.push(root);

  mkdirSync(join(root, 'data-src', 'lint'), { recursive: true });
  mkdirSync(join(root, 'data-src', 'basemap'), { recursive: true });
  copyFileSync(
    join(repo, 'data-src', 'lint', 'terms.yaml'),
    join(root, 'data-src', 'lint', 'terms.yaml'),
  );
  copyFileSync(
    join(repo, 'data-src', 'bibliography.yaml'),
    join(root, 'data-src', 'bibliography.yaml'),
  );
  copyFileSync(
    join(repo, 'data-src', 'basemap', 'baselines.yaml'),
    join(root, 'data-src', 'basemap', 'baselines.yaml'),
  );
  return root;
}

function writeEntity(root: string, entity: Record<string, unknown>): void {
  mkdirSync(join(root, 'data-src', 'regimes'), { recursive: true });
  writeFileSync(join(root, 'data-src', 'regimes', 'bad.yaml'), stringify([entity]), 'utf8');
}

/**
 * TR-206：正向夹具的干净实体写在 data-src/works/ 下，不创建 data-src/regimes/。
 * capital-site-repaint 只在 VALIDATE_ROOT 夹具缺少 data-src/regimes/ 时跳过（TR-196）；
 * 一旦夹具创建了该目录却没有真实都城/疆域源，就会把仓库常量表里的 10 条隐藏记录判为「误藏」。
 * 实体仍作为内容实体被 schema / ai-label / review 等校验器读取，断言不变。
 */
function writeCleanEntity(root: string, entity: Record<string, unknown>): void {
  mkdirSync(join(root, 'data-src', 'works'), { recursive: true });
  writeFileSync(join(root, 'data-src', 'works', 'clean-entity.yaml'), stringify([entity]), 'utf8');
}

/**
 * TR-206：review 门禁（--min-coverage 1）要求夹具内每个内容实体在夹具自己的 review/ 下有结论记录。
 * 这里只在临时夹具目录写入测试实体 regime:test 的记录，不触碰仓库 review/*.json。
 */
function writeFixtureReview(root: string, entityId: string): void {
  mkdirSync(join(root, 'review'), { recursive: true });
  writeFileSync(
    join(root, 'review', `${entityId}.json`),
    `${JSON.stringify({ entityId, verdict: 'pass' }, null, 2)}\n`,
    'utf8',
  );
}

function runValidate(root: string) {
  // BUILD_KIND=release is enforced by npm run local and CI data gates; these fixtures test the dev-build gates.
  const env: NodeJS.ProcessEnv = { ...process.env, VALIDATE_ROOT: root };
  delete env.BUILD_KIND;
  return spawnSync(process.execPath, [tsxCli, validateScript], {
    cwd: repo,
    env,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('validate index failures', () => {
  it('@m0 fails on a missing AI label and a style violation', () => {
    const root = makeRoot();
    writeEntity(root, {
      id: 'regime:test',
      type: 'regime',
      name: '测试',
      confidence: 'low',
      sources: [{ id: 'songshi', license: 'PD' }],
      note: '抵御外族',
    });

    const result = runValidate(root);
    const output = `${result.stdout}${result.stderr}`;

    expect(result.status).toBe(1);
    expect(output).toContain('style-lint: FAILED');
    expect(output).toContain('ai-label: FAILED');
    // 真实政权目录夹具仍严格执行都城审计与 review 覆盖率门禁。
    expect(output).toContain('capital-site-repaint: FAILED');
    expect(output).toContain('review: FAILED');
  });

  it('@m0 passes a clean, schema-valid entity', () => {
    const root = makeRoot();
    writeCleanEntity(root, {
      id: 'regime:test',
      type: 'regime',
      name: '测试',
      confidence: 'low',
      sources: [{ id: 'songshi', license: 'PD' }],
      aiGenerated: true,
      start: 907,
      end: 1125,
      beginEvent: '建国',
      endEvent: '灭亡',
      capitals: [{ settlementId: 'settlement:test', from: 907, to: 1125 }],
      labels: { polity: 'dynasty', economy: 'agrarian', region: 'zhongyuan' },
      colorKey: 'test',
      claims: [
        {
          id: 'claim:test',
          field: 'note',
          value: '',
          sources: [{ id: 'songshi', license: 'PD' }],
          school: 'cn-mainstream',
          note: '宋辽对峙',
        },
      ],
    });
    writeFixtureReview(root, 'regime:test');

    const result = runValidate(root);
    const output = `${result.stdout}${result.stderr}`;

    expect(result.status, output).toBe(0);
    // 正向夹具必须真正跑过 review 覆盖率，且干净实体确实被计入。
    expect(output).toContain('review coverage: 1/1 (100.00%)');
    expect(output).toContain('review: ok');
    expect(output).toContain('schema: ok');
    expect(output).toContain('capital-site-repaint: 无政权源目录（缺少 data-src/regimes），跳过');
  });

  it('@m0 passes when there is no content data', () => {
    const root = makeRoot();
    const result = runValidate(root);
    const output = `${result.stdout}${result.stderr}`;

    expect(result.status, output).toBe(0);
  });
});
