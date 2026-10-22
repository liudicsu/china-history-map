import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  loadBibliographyIds,
  loadEraOverrides,
  validateEraOverridesFile,
} from '../../scripts/build/eras-overrides';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const bibliographyIds = loadBibliographyIds(repo);
const badDir = resolve(repo, 'tests/fixtures/bad/eras-overrides');

function validateBad(name: string) {
  return validateEraOverridesFile(resolve(badDir, name), bibliographyIds, repo);
}

describe('@m1 eras overrides', () => {
  it('@m1 ships an empty valid overrides file', () => {
    const result = loadEraOverrides(repo, bibliographyIds);
    expect(result.issues).toEqual([]);
    expect(result.overrides).toEqual([]);
  });

  it('@m1 accepts one entry per operation plus the 朔闰表 citation form', () => {
    const result = validateEraOverridesFile(
      resolve(repo, 'tests/fixtures/good/eras-overrides.yaml'),
      bibliographyIds,
      repo,
    );
    expect(result.issues).toEqual([]);
    expect(result.overrides).toHaveLength(4);
    expect([...result.sourceIds]).toContain('zizhi-tongjian');
  });

  it('@m1 rejects duplicate ids', () => {
    expect(
      validateBad('duplicate-id.yaml')
        .issues.map((issue) => issue.message)
        .join('\n'),
    ).toMatch(/id 重复/);
  });

  it('@m1 rejects missing sources', () => {
    expect(
      validateBad('missing-sources.yaml')
        .issues.map((issue) => issue.message)
        .join('\n'),
    ).toMatch(/缺少 sources/);
  });

  it('@m1 rejects malformed textBasis', () => {
    expect(
      validateBad('bad-text-basis.yaml')
        .issues.map((issue) => issue.message)
        .join('\n'),
    ).toMatch(/textBasis 格式错误/);
  });

  it('@m1 rejects unknown operations', () => {
    expect(
      validateBad('unknown-op.yaml')
        .issues.map((issue) => issue.message)
        .join('\n'),
    ).toMatch(/未知 op/);
  });

  it('@m1 rejects year zero', () => {
    expect(
      validateBad('year-zero.yaml')
        .issues.map((issue) => issue.message)
        .join('\n'),
    ).toMatch(/不能为 0/);
  });

  it('@m1 rejects bibliography ids that do not exist', () => {
    expect(
      validateBad('unknown-bibliography.yaml')
        .issues.map((issue) => issue.message)
        .join('\n'),
    ).toMatch(/不在 bibliography/);
  });

  it('@m1 rejects a sha1 citation without a page', () => {
    expect(
      validateBad('sha1-no-page.yaml')
        .issues.map((issue) => issue.message)
        .join('\n'),
    ).toMatch(/缺少 textBasis、sha1\+page/);
  });

  it('@m1 keeps the shipped overrides file byte-parseable', () => {
    expect(readFileSync(resolve(repo, 'data-src/eras/overrides.yaml'), 'utf8')).toContain(
      'overrides: []',
    );
  });
});
