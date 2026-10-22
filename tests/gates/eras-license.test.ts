import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const license = readFileSync(resolve(repo, 'public/data/eras/LICENSE.md'), 'utf8');
const datasets = JSON.parse(
  readFileSync(resolve(repo, 'scripts/validate/datasets.json'), 'utf8'),
) as Record<string, { license: string }>;

describe('eras package metadata (B5)', () => {
  it('@m1 LICENSE.md declares CC-BY-SA-4.0 on its first line', () => {
    expect(license.split(/\r?\n/, 1)[0]).toBe('SPDX-License-Identifier: CC-BY-SA-4.0');
  });

  it('@m1 credits DDBC / DILA, links the original BY-SA 3.0 Unported licence, says modified, pins a commit', () => {
    expect(license).toMatch(/DDBC/);
    expect(license).toMatch(/法鼓文理學院/);
    expect(license).toContain('https://creativecommons.org/licenses/by-sa/3.0/');
    expect(license).toMatch(/3\.0 Unported/);
    expect(license).toContain('已修改');
    expect(license).toMatch(/`[0-9a-f]{40}`/);
  });

  it('@m1 describes the real import: SQL dump, all 923 eras, no 907–1279 subset', () => {
    expect(license).toMatch(/SQL 转储/);
    expect(license).toContain('authority_time_chinese.sql');
    expect(license).toMatch(/全部 923 个年号/);
    expect(license).not.toMatch(/筛选 907/);
    expect(license).not.toMatch(/上游 XML/);
  });

  it('@m1 ddbc-time keeps its source licence CC-BY-SA-3.0 (not the package licence)', () => {
    expect(datasets['ddbc-time'].license).toBe('CC-BY-SA-3.0');
  });
});
