import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { EraTables } from '../../scripts/build/eras-lib';
import {
  applyEraOverrides,
  CHEN_YUAN_SHUORUN,
  loadBibliographyIds,
  loadEraOverrides,
  validateEraNameOverrides,
  validateEraOverridesData,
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
    expect(result.overrides).toHaveLength(8);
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

  it('@m1 rejects add-era without a slug', () => {
    expect(
      validateBad('add-era-no-slug.yaml')
        .issues.map((issue) => issue.message)
        .join('\n'),
    ).toMatch(/需要 era\.slug/);
  });

  it('@m1 rejects add-era with a malformed slug', () => {
    expect(
      validateBad('add-era-bad-slug.yaml')
        .issues.map((issue) => issue.message)
        .join('\n'),
    ).toMatch(/需要 era\.slug/);
  });

  it('@m1 applies add-era as era:local-<slug> and ruler:local-<slug>', () => {
    const validation = validateEraOverridesFile(
      resolve(repo, 'tests/fixtures/good/eras-overrides.yaml'),
      bibliographyIds,
      repo,
    );
    expect(validation.issues).toEqual([]);
    const tables: EraTables = {
      regimes: [],
      rulers: [],
      eras: [],
      eraYears: [],
      eraNames: {},
      droppedProlepsis: 0,
      anchorGanzhiMismatch: 0,
      warnings: [],
    };
    const added = validation.overrides.filter((override) => override.op === 'add-era');
    const result = applyEraOverrides(tables, added);
    expect(result.issues).toEqual([]);
    expect(tables.eras.map((era) => era.id)).toContain('era:local-fake-jia-yuan');
    expect(tables.rulers.map((ruler) => ruler.id)).toContain('ruler:local-fake-jia-yuan');
  });

  const messages = (name: string) =>
    validateBad(name)
      .issues.map((issue) => issue.message)
      .join('\n');

  it('@m1 rejects a 朔闰表 citation without a page', () => {
    expect(messages('sha1-no-page.yaml')).toMatch(/朔闰表引文须有 page（1–242）/);
  });

  it('@m1 pins the 朔闰表 sha1 exactly (a different 40-hex hash fails)', () => {
    expect(CHEN_YUAN_SHUORUN.sha1).toBe('6b3c72dddde02d3f79cf255b424d62627d6a348a');
    expect(messages('sha1-wrong.yaml')).toMatch(/sha1 必须是勵耘書屋本/);
  });

  it('@m1 rejects a 朔闰表 locator without the pinned sha1', () => {
    expect(messages('shuorun-no-sha1.yaml')).toMatch(/sha1 必须是勵耘書屋本/);
  });

  it('@m1 rejects a 朔闰表 page outside 1–242', () => {
    expect(messages('shuorun-page-out-of-range.yaml')).toMatch(/page（1–242）/);
  });

  it('@m1 rejects pageVerified:false without textBasis', () => {
    expect(messages('page-unverified-no-text-basis.yaml')).toMatch(
      /pageVerified:false 的出处必须带 textBasis/,
    );
  });

  it('@m1 rejects patch-month with an empty set', () => {
    expect(messages('patch-month-empty-set.yaml')).toMatch(/patch-month 的 set 至少需要一个字段/);
  });

  it('@m1 rejects patch-month with an invalid date', () => {
    expect(messages('patch-month-bad-date.yaml')).toMatch(/patch-month firstDay 不是有效日期/);
  });

  it('@m1 rejects renumber-year with year zero', () => {
    expect(messages('renumber-year-zero.yaml')).toMatch(/set\.yearNo 必须是非零整数/);
  });

  it('@m1 rejects add-months without months', () => {
    expect(messages('add-months-empty.yaml')).toMatch(/add-months 至少需要一个 months 条目/);
  });

  it('@m1 rejects add-months with month 13', () => {
    expect(messages('add-months-bad-month.yaml')).toMatch(/months\[0\]\.month 非法/);
  });

  it('@m1 rejects name-era with an empty set', () => {
    expect(messages('name-era-empty-set.yaml')).toMatch(/name-era 的 set 至少需要一个字段/);
  });

  it('@m1 rejects add-months with more than 999 months', () => {
    const months = Array.from({ length: 1000 }, () => ({
      yearNo: 1,
      month: 1,
      monthNameTrad: '正',
      firstDay: '0001-01-01',
      lastDay: '0001-01-29',
    }));
    const result = validateEraOverridesData(
      {
        version: 1,
        overrides: [
          {
            id: 'add-months-too-many',
            op: 'add-months',
            reason: '合成测试',
            sources: [
              {
                id: 'zizhi-tongjian',
                locator: '合成测试卷第八页',
                textBasis: 'wikisource@7908334',
              },
            ],
            target: { ddbcEraId: 999999 },
            months,
          },
        ],
      },
      bibliographyIds,
    );
    expect(result.issues.map((issue) => issue.message).join('\n')).toMatch(/最多 999 个月/);
  });

  it('@m1 rejects name-era when DDBC already names the era', () => {
    const issues = validateEraNameOverrides(
      [
        {
          id: 'name-era-existing',
          op: 'name-era',
          reason: 'test',
          sources: [],
          target: { ddbcEraId: 7 },
          set: { name: '新名' },
        },
      ],
      new Map([[7, { emperor_id: 3 }]]),
      new Map([[7, '旧名']]),
      new Map([[3, '旧帝']]),
    );
    expect(issues.map((issue) => issue.message).join('\n')).toMatch(/DDBC 已有，请改用 patch-era/);
  });

  it('@m1 rejects a gregorian add-era with leap flags', () => {
    expect(messages('add-era-gregorian-leap.yaml')).toMatch(
      /gregorian 年不能有 firstLeap\/lastLeap/,
    );
  });

  it('@m1 keeps the shipped overrides file byte-parseable', () => {
    expect(readFileSync(resolve(repo, 'data-src/eras/overrides.yaml'), 'utf8')).toContain(
      'overrides: []',
    );
  });
});
