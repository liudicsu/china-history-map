import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkSize, parseSizeArgs, summarizeSize } from '../../scripts/validate/size';

const roots: string[] = [];

function makeDist(): string {
  const root = mkdtempSync(join(tmpdir(), 'china-history-map-size-'));
  roots.push(root);
  writeFileSync(join(root, 'small.txt'), 'hello world');
  return root;
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('size gate', () => {
  it('@m0 accepts a small dist directory', () => {
    expect(checkSize(makeDist()).filter((issue) => issue.level === 'error')).toHaveLength(0);
  });

  it('@m0 rejects a file over the configured per-file limit', () => {
    const issues = checkSize(makeDist(), { maxFileMB: 0.000001 });
    expect(issues.some((issue) => issue.level === 'error')).toBe(true);
  });

  it('@m0 rejects total size over maxTotalMB', () => {
    const issues = checkSize(makeDist(), { maxTotalMB: 0.000001 });
    expect(issues.some((issue) => issue.level === 'error' && issue.message.includes('总量'))).toBe(
      true,
    );
  });

  it('@m0 summarizes total size and top-level directory breakdown', () => {
    const root = makeDist();
    mkdirSync(join(root, 'data', 'core'), { recursive: true });
    mkdirSync(join(root, 'assets'), { recursive: true });
    writeFileSync(join(root, 'data', 'core', 'big.bin'), Buffer.alloc(1024, 1));
    writeFileSync(join(root, 'assets', 'app.js'), Buffer.alloc(256, 2));

    const summary = summarizeSize(root);
    expect(summary.fileCount).toBe(3);
    expect(summary.totalBytes).toBe(1024 + 256 + 11);
    expect(summary.maxFile?.file).toBe(join('data', 'core', 'big.bin'));
    expect(summary.byDir[0]?.dir).toBe('data/');
    expect(summary.byDir[0]?.bytes).toBe(1024);
    expect(summary.byDir[1]?.dir).toBe('assets/');
    expect(summary.byDir[2]?.dir).toBe('(root)');
  });

  it('@m0 parses --dir arguments and rejects missing value', () => {
    const parsedSpace = parseSizeArgs(['--dir', 'tmp/out'], '/default/dist');
    expect(parsedSpace.issue).toBeUndefined();
    expect(parsedSpace.explicitDir).toBe(true);
    expect(parsedSpace.dir).toBe(resolve('tmp/out'));

    const parsedEq = parseSizeArgs(['--dir=/tmp/release-dir'], '/default/dist');
    expect(parsedEq.issue).toBeUndefined();
    expect(parsedEq.dir).toBe(resolve('/tmp/release-dir'));

    const parsedMissing = parseSizeArgs(['--dir'], '/default/dist');
    expect(parsedMissing.issue?.level).toBe('error');
  });
});
