import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  applyEraClaims,
  loadEraClaims,
  validateEraClaimsData,
} from '../../scripts/build/eras-claims';
import type { EraTables } from '../../scripts/build/eras-lib';
import { loadBibliographyIds } from '../../scripts/build/eras-overrides';
import { parseDataFileResult } from '../../scripts/lib/io';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const bibliographyIds = loadBibliographyIds(repo);

function validateFixture(relativePath: string) {
  const parsed = parseDataFileResult(resolve(repo, relativePath), repo);
  if (parsed.issue) throw new Error(parsed.issue.message);
  return validateEraClaimsData(parsed.data, bibliographyIds, relativePath);
}

function validateBad(name: string) {
  return validateFixture(`tests/fixtures/bad/eras-claims/${name}`);
}

function tablesWithYear(y: number): EraTables {
  return {
    regimes: [],
    rulers: [],
    eras: [
      {
        id: 'era:ddbc-999999',
        regimeId: 'regime:fake-jia',
        rulerId: 'ruler:fake-jia',
        kind: 'nianhao',
        name: '甲元',
        startJdn: 2450000,
        endJdn: 2450300,
        startYear: y,
        endYear: y,
        firstYearNumber: 1,
        confidence: 'high',
        sources: [],
      },
    ],
    eraYears: [
      {
        y,
        eraId: 'era:ddbc-999999',
        ordinal: 2,
        label: '甲元二年',
        firstMonth: 1,
        lastMonth: 12,
        startJdn: 2450030,
        endJdn: 2450060,
        primary: true,
        displayOrder: 1,
      },
    ],
    eraNames: {},
    droppedProlepsis: 0,
    anchorGanzhiMismatch: 0,
    warnings: [],
  };
}

describe('@m1 era-year claims', () => {
  it('@m1 ships a valid claims file', () => {
    const result = loadEraClaims(repo, bibliographyIds);
    expect(result.issues).toEqual([]);
  });

  it('@m1 accepts the synthetic good fixture', () => {
    const result = validateFixture('tests/fixtures/good/eras-claims.yaml');
    expect(result.issues).toEqual([]);
    expect(result.entries).toHaveLength(1);
  });

  it('@m1 rejects duplicate claim ids', () => {
    expect(
      validateBad('duplicate-claim-id.yaml')
        .issues.map((issue) => issue.message)
        .join('\n'),
    ).toMatch(/id 重复/);
  });

  it('@m1 rejects an unknown school', () => {
    expect(
      validateBad('unknown-school.yaml')
        .issues.map((issue) => issue.message)
        .join('\n'),
    ).toMatch(/school 非法/);
  });

  it('@m1 rejects a geometry method on a claim', () => {
    const issues = validateBad('geometry-method.yaml').issues;
    expect(issues).toHaveLength(1);
    expect(issues.map((issue) => issue.message).join('\n')).toMatch(/method 非法或缺失/);
  });

  it('@m1 rejects a zero claim value', () => {
    expect(
      validateBad('value-zero.yaml')
        .issues.map((issue) => issue.message)
        .join('\n'),
    ).toMatch(/value 必须是非零整数/);
  });

  it('@m1 rejects a source id outside the bibliography', () => {
    expect(
      validateBad('unknown-bibliography.yaml')
        .issues.map((issue) => issue.message)
        .join('\n'),
    ).toMatch(/不在 bibliography/);
  });

  it('@m1 rejects a quote with a string locator', () => {
    expect(
      validateBad('quote-string-locator.yaml')
        .issues.map((issue) => issue.message)
        .join('\n'),
    ).toMatch(/textBasis/);
  });

  it('@m1 rejects missing sources', () => {
    expect(
      validateBad('missing-sources.yaml')
        .issues.map((issue) => issue.message)
        .join('\n'),
    ).toMatch(/sources 不能为空/);
  });

  it('@m1 applies a matching y claim', () => {
    const good = validateFixture('tests/fixtures/good/eras-claims.yaml');
    const result = applyEraClaims(tablesWithYear(762), good.entries);
    expect(result.issues).toEqual([]);
    expect(result.eraYearClaims).toHaveLength(1);
    expect(result.eraYearClaims[0]).toMatchObject({
      eraId: 'era:ddbc-999999',
      ordinal: 2,
      y: 762,
    });
    expect(result.eraYearClaims[0]?.claims[0]?.sources[0]).toMatchObject({
      id: 'zizhi-tongjian',
      license: 'PD',
      quote: '合成测试引文',
    });
    expect([...result.sourceIds]).toEqual(['zizhi-tongjian']);
  });

  it('@m1 rejects a y claim that disagrees with the built year', () => {
    const good = validateFixture('tests/fixtures/good/eras-claims.yaml');
    const result = applyEraClaims(tablesWithYear(761), good.entries);
    expect(result.issues.map((issue) => issue.message).join('\n')).toMatch(
      /构建所得公元年 761 与 claims 值 762 不符/,
    );
  });

  it('@m1 rejects a claim whose target era-year does not exist', () => {
    const good = validateFixture('tests/fixtures/good/eras-claims.yaml');
    const result = applyEraClaims(tablesWithYear(762), [
      {
        target: { ddbcEraId: 123456, yearNo: 1 },
        claims: good.entries[0]!.claims,
      },
    ]);
    expect(result.issues.map((issue) => issue.message).join('\n')).toMatch(/找不到目标 erayear/);
    expect(result.eraYearClaims).toEqual([]);
  });
});
