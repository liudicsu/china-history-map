import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { findJsonDuplicateKeys, findYamlDuplicateKeys } from '../../scripts/lib/duplicate-keys';
import { ROOT_DIR } from '../../scripts/lib/io';
import {
  DATASETS_FILE,
  checkDuplicateKeys,
  duplicateKeyTargets,
} from '../../scripts/validate/duplicate-keys';

const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function makeRoot(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'duplicate-keys-'));
  roots.push(root);
  for (const [relative, text] of Object.entries(files)) {
    const target = join(root, relative);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text);
  }
  return root;
}

const datasetsText = readFileSync(join(ROOT_DIR, DATASETS_FILE), 'utf8');

describe('duplicate-key gate (TR-18)', () => {
  it('@m1 the real repository has no duplicate keys in datasets.json or data-src config', () => {
    const targets = duplicateKeyTargets();
    expect(targets).toContain(join(ROOT_DIR, DATASETS_FILE));
    expect(targets.some((file) => file.endsWith(join('basemap', 'islands.yaml')))).toBe(true);
    expect(targets.some((file) => file.endsWith(join('basemap', 'island-sources.yaml')))).toBe(
      true,
    );
    expect(checkDuplicateKeys(targets)).toEqual([]);
  });

  it('@m1 datasets.json registers chgis-v6 exactly once', () => {
    expect(datasetsText.match(/"chgis-v6"\s*:/g)).toHaveLength(1);
  });

  it('@m1 rejects a duplicated dataset key in datasets.json (the former chgis-v6 shape)', () => {
    const duplicated = datasetsText.replace(
      /"chgis-v6"\s*:/,
      '"chgis-v6": { "url": "https://example.invalid/old" },\n  "chgis-v6":',
    );
    expect(duplicated).not.toBe(datasetsText);
    const root = makeRoot({ [DATASETS_FILE]: duplicated });
    const issues = checkDuplicateKeys(duplicateKeyTargets(root, join(root, DATASETS_FILE)), root);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ level: 'error', file: 'scripts/validate/datasets.json' });
    expect(issues[0]!.message).toContain('重复键 "chgis-v6"');
  });

  it('@m1 rejects a nested duplicate key in a data-src JSON/GeoJSON file', () => {
    const root = makeRoot({
      [DATASETS_FILE]: '{}',
      'data-src/basemap/x.geojson':
        '{"type":"FeatureCollection","features":[{"properties":{"id":1,"id":2}}]}',
    });
    const issues = checkDuplicateKeys(duplicateKeyTargets(root, join(root, DATASETS_FILE)), root);
    expect(issues).toHaveLength(1);
    expect(issues[0]!.file).toBe('data-src/basemap/x.geojson');
    expect(issues[0]!.path).toContain('$.features[0].properties');
  });

  it('@m1 rejects a duplicate key in a data-src YAML file (top level and nested)', () => {
    const root = makeRoot({
      [DATASETS_FILE]: '{}',
      'data-src/regimes/a.yaml': 'id: a\nname: x\nid: b\n',
      'data-src/basemap/b.yml': 'islands:\n  - id: c\n    point: [1, 2]\n    point: [3, 4]\n',
    });
    const issues = checkDuplicateKeys(duplicateKeyTargets(root, join(root, DATASETS_FILE)), root);
    expect(issues.map((issue) => issue.file).sort()).toEqual([
      'data-src/basemap/b.yml',
      'data-src/regimes/a.yaml',
    ]);
    expect(issues.every((issue) => issue.message.includes('重复键'))).toBe(true);
  });

  it('@m1 skips byte-pinned archive directories but scans everything else under data-src', () => {
    const root = makeRoot({
      [DATASETS_FILE]: '{}',
      'data-src/basemap/declarations/x.json': '{"a":1,"a":2}',
      'data-src/deep/nested/c.json': '{"a":1,"a":2}',
    });
    const issues = checkDuplicateKeys(duplicateKeyTargets(root, join(root, DATASETS_FILE)), root);
    expect(issues.map((issue) => issue.file)).toEqual(['data-src/deep/nested/c.json']);
  });

  it('@m1 reports a missing datasets.json as an error', () => {
    const root = makeRoot({});
    const issues = checkDuplicateKeys(duplicateKeyTargets(root, join(root, DATASETS_FILE)), root);
    expect(issues).toEqual([
      expect.objectContaining({ file: 'scripts/validate/datasets.json', message: '读取失败' }),
    ]);
  });

  it('@m1 finds JSON duplicates with escaped keys and keeps line numbers', () => {
    expect(findJsonDuplicateKeys('{\n "a\\"b": 1,\n "a\\u0022b": 2\n}')).toEqual([
      { path: '$', key: 'a"b', line: 3, firstLine: 2 },
    ]);
    expect(findJsonDuplicateKeys('{"a":{"x":1},"b":{"x":1}}')).toEqual([]);
    expect(() => findJsonDuplicateKeys('{"a":1,}')).toThrow(/JSON 解析失败/);
  });

  it('@m1 finds YAML duplicates and reports their line', () => {
    expect(findYamlDuplicateKeys('a: 1\nb:\n  x: 1\n  x: 2\n')).toEqual([
      { path: '$', key: 'x', line: 4 },
    ]);
    expect(findYamlDuplicateKeys('a: 1\nb: {x: 1}\nc: {x: 1}\n')).toEqual([]);
  });
});
