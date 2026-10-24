import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// 刘豫齐旧 id，lead 2026-10-23 定为 regime:liu-qi。
const RETIRED = [`regime:${['qi', 'liuyu'].join('-')}`];

const REPO_ROOT = fileURLToPath(new URL('../..', import.meta.url));

const BINARY_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.pdf',
  '.pmtiles',
  '.ico',
  '.woff',
  '.woff2',
  '.sqlite',
  '.gz',
  '.zip',
]);

function findHits(text: string, retired: string[]): string[] {
  const hits: string[] = [];
  text.split(/\r?\n/).forEach((line, index) => {
    if (retired.some((id) => line.includes(id))) {
      hits.push(`${index + 1}: ${line.trim()}`);
    }
  });
  return hits;
}

describe('@m1 retired regime ids', () => {
  it('@m1 retired regime ids are absent from the repo', () => {
    const files = execFileSync('git', ['ls-files', '-z'], { cwd: REPO_ROOT, encoding: 'utf8' })
      .split('\0')
      .filter((file) => file.length > 0)
      .filter((file) => file !== 'docs/OPEN_ISSUES.md')
      .filter((file) => !BINARY_EXTENSIONS.has(extname(file).toLowerCase()));

    const failures: string[] = [];
    for (const file of files) {
      const text = readFileSync(join(REPO_ROOT, file), 'utf8');
      for (const hit of findHits(text, RETIRED)) failures.push(`${file}:${hit}`);
    }
    expect(failures).toEqual([]);
  });

  it('@m1 findHits detects a retired id', () => {
    const text = `old id: ${RETIRED[0]}\nnew id: regime:liu-qi`;
    expect(findHits(text, RETIRED).length).toBeGreaterThan(0);
    expect(findHits('regime:liu-qi', RETIRED)).toEqual([]);
  });
});
