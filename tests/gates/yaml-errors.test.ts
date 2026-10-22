import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { parseDataFileResult } from '../../scripts/lib/io';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../..');
const require = createRequire(import.meta.url);
const tsxCli = require.resolve('tsx/cli');
const validateScript = join(repo, 'scripts', 'validate', 'index.ts');
const brokenYaml = '- id: regime:x\n  name: [unclosed\n';
const roots: string[] = [];

function makeRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'china-history-map-yaml-errors-'));
  roots.push(root);
  mkdirSync(join(root, 'data-src', 'lint'), { recursive: true });
  mkdirSync(join(root, 'data-src', 'regimes'), { recursive: true });
  copyFileSync(
    join(repo, 'data-src', 'lint', 'terms.yaml'),
    join(root, 'data-src', 'lint', 'terms.yaml'),
  );
  copyFileSync(
    join(repo, 'data-src', 'bibliography.yaml'),
    join(root, 'data-src', 'bibliography.yaml'),
  );
  writeFileSync(join(root, 'data-src', 'regimes', 'broken.yaml'), brokenYaml, 'utf8');
  return root;
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('data parse errors', () => {
  it('@m0 returns a structured issue with line and column for broken YAML', () => {
    const root = makeRoot();
    const result = parseDataFileResult(join(root, 'data-src', 'regimes', 'broken.yaml'));

    expect(result.issue?.level).toBe('error');
    expect(result.issue?.file).toContain('broken.yaml');
    expect(result.issue?.path).toBe('line 3, column 1');
    expect(result.issue?.message).toContain('YAML 解析失败');
  });

  it('@m0 exits 1 on broken YAML without an uncaught stack trace', () => {
    const root = makeRoot();
    const result = spawnSync(process.execPath, [tsxCli, validateScript], {
      cwd: repo,
      env: { ...process.env, VALIDATE_ROOT: root },
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
    });
    const output = `${result.stdout}${result.stderr}`;

    expect(result.status, output).toBe(1);
    expect(output).toContain('broken.yaml');
    expect(output).toMatch(/line \d+/);
    expect(output).not.toContain('Error:');
    expect(output).not.toMatch(/^\s+at /m);
  });
});
