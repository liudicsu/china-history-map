import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  loadNotImported,
  matchNotImported,
  validateNotImportedData,
  type NotImportedEntry,
} from '../../scripts/build/eras-not-imported';
import { displayPath, parseDataFileResult } from '../../scripts/lib/io';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const goodDir = resolve(repo, 'tests/fixtures/good/eras-not-imported');
const badDir = resolve(repo, 'tests/fixtures/bad/eras-not-imported');

function validateFixture(filePath: string) {
  const result = parseDataFileResult(filePath, repo);
  if (result.issue) throw new Error(result.issue.message);
  return validateNotImportedData(result.data, displayPath(filePath, repo));
}

function messages(result: { issues: { message: string }[] }): string {
  return result.issues.map((issue) => issue.message).join('\n');
}

describe('validateNotImportedData', () => {
  it('@m1 accepts the good fixture', () => {
    const result = validateFixture(resolve(goodDir, 'not-imported.yaml'));
    expect(result.issues).toEqual([]);
    expect(result.entries).toEqual([
      { ddbcEraId: 798, reason: '合成测试：DDBC 重复纪年', duplicateOf: 1507 },
      { ddbcEraId: 999, reason: '合成测试：DDBC 缺少名称' },
    ]);
  });

  it('@m1 rejects a bad version', () => {
    const result = validateFixture(resolve(badDir, 'bad-version.yaml'));
    expect(messages(result)).toContain('version 必须为 1');
    expect(result.entries).toEqual([]);
  });

  it('@m1 rejects a non-integer id', () => {
    const result = validateFixture(resolve(badDir, 'non-integer-id.yaml'));
    expect(messages(result)).toContain('ddbcEraId 必须是正整数');
    expect(result.entries).toEqual([]);
  });

  it('@m1 rejects a duplicate id', () => {
    const result = validateFixture(resolve(badDir, 'duplicate-id.yaml'));
    expect(messages(result)).toContain('ddbcEraId 798 重复');
    expect(result.entries).toEqual([{ ddbcEraId: 798, reason: '合成测试' }]);
  });

  it('@m1 rejects a blank reason', () => {
    const result = validateFixture(resolve(badDir, 'blank-reason.yaml'));
    expect(messages(result)).toContain('reason 必须是非空字符串');
    expect(result.entries).toEqual([]);
  });

  it('@m1 rejects duplicateOf equal to ddbcEraId', () => {
    const result = validateFixture(resolve(badDir, 'duplicate-of-self.yaml'));
    expect(messages(result)).toContain('duplicateOf 必须是正整数且不能等于 ddbcEraId');
    expect(result.entries).toEqual([]);
  });

  it('@m1 rejects unknown keys', () => {
    const result = validateFixture(resolve(badDir, 'unknown-key.yaml'));
    expect(messages(result)).toContain('条目含未知字段：note');
    expect(result.entries).toEqual([]);
  });

  it('@m1 rejects a non-object top level', () => {
    const result = validateFixture(resolve(badDir, 'non-object.yaml'));
    expect(messages(result)).toContain('数据必须是对象');
    expect(result.entries).toEqual([]);
  });

  it('@m1 rejects a non-array eras field', () => {
    const result = validateFixture(resolve(badDir, 'non-array-eras.yaml'));
    expect(messages(result)).toContain('eras 必须是数组');
    expect(result.entries).toEqual([]);
  });

  it('@m1 rejects a non-integer duplicateOf', () => {
    const result = validateFixture(resolve(badDir, 'duplicate-of-string.yaml'));
    expect(messages(result)).toContain('duplicateOf 必须是正整数且不能等于 ddbcEraId');
    expect(result.entries).toEqual([]);
  });

  it('@m1 rejects a duplicate id after an earlier invalid occurrence', () => {
    const result = validateFixture(resolve(badDir, 'duplicate-after-invalid.yaml'));
    expect(messages(result)).toContain('ddbcEraId 798 重复');
    expect(result.entries).toEqual([]);
  });
});

describe('loadNotImported', () => {
  it('@m1 treats a missing file as an empty list', () => {
    const root = mkdtempSync(join(tmpdir(), 'eras-not-imported-'));
    try {
      expect(loadNotImported(root)).toEqual({ entries: [], issues: [] });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('matchNotImported', () => {
  const entries: NotImportedEntry[] = [
    { ddbcEraId: 798, reason: '重复纪年', duplicateOf: 1507 },
    { ddbcEraId: 999, reason: '缺少名称' },
  ];

  it('@m1 suppresses warnings for listed eras and counts them', () => {
    const result = matchNotImported(new Map([[798, 't_era 记录']]), [entries[0]]);
    expect(result.warnings).toEqual([]);
    expect(result.issues).toEqual([]);
    expect(result.known).toBe(1);
  });

  it('@m1 warns for unlisted eras with the exact text, sorted by id', () => {
    const result = matchNotImported(
      new Map([
        [42, '年号名（language_id=1）'],
        [798, 't_era 记录'],
      ]),
      entries,
    );
    expect(result.warnings).toEqual(['DDBC era 42 缺年号名（language_id=1），未导入']);
    expect(result.known).toBe(1);
  });

  it('@m1 reports listed eras that are no longer skipped as stale', () => {
    const result = matchNotImported(new Map([[798, 't_era 记录']]), entries);
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0].message).toBe(
      '条目 ddbcEraId 999 已失效：该 era 已能导入或不存在，请从 not-imported.yaml 删除',
    );
  });

  it('@m1 reports a duplicateOf target that is also skipped', () => {
    const result = matchNotImported(
      new Map([
        [798, 't_era 记录'],
        [1507, 't_era 记录'],
      ]),
      [entries[0]],
    );
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0].message).toContain('duplicateOf 1507 也在未导入列表');
  });
});
