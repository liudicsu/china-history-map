import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkSize } from '../../scripts/validate/size';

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
});
