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
import { loadDatasetLicenses } from '../../scripts/validate/refs';
import { parseDataFileResult } from '../../scripts/lib/io';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const bibliographyIds = loadBibliographyIds(repo);
const datasetLicenses = loadDatasetLicenses();

function validateFixture(relativePath: string) {
  const parsed = parseDataFileResult(resolve(repo, relativePath), repo);
  if (parsed.issue) throw new Error(parsed.issue.message);
  return validateEraClaimsData(parsed.data, bibliographyIds, datasetLicenses, relativePath);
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
    expect(result.entries[0]?.claims).toHaveLength(4);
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

  it('@m1 rejects a source id outside bibliography and datasets', () => {
    expect(
      validateBad('unknown-bibliography.yaml')
        .issues.map((issue) => issue.message)
        .join('\n'),
    ).toMatch(/不在 bibliography 或 datasets/);
  });

  it('@m1 rejects a dataset source with mismatched license', () => {
    const result = validateBad('dataset-license-mismatch.yaml');
    expect(result.issues.map((i) => i.message).join('\n')).toMatch(/许可与 datasets.json 不符/);
    expect(result.entries).toHaveLength(0);
  });

  it('@m1 accepts a dataset id (ddbc-time) as a claim source', () => {
    const result = validateFixture('tests/fixtures/good/eras-claims.yaml');
    expect(result.issues).toEqual([]);
    const startClaim = result.entries[0]!.claims.find((c) => c.field === 'start');
    const ddbcTimeSource = startClaim?.sources.find((s) => s.id === 'ddbc-time');
    expect(ddbcTimeSource).toBeDefined();
    expect(ddbcTimeSource?.license).toBe('CC-BY-SA-3.0');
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

  it('@m1 rejects unknown field', () => {
    const result = validateBad('field-unknown.yaml');
    expect(result.issues.map((i) => i.message).join('\n')).toMatch(
      /field 仅支持 y \/ start \/ end \/ label/,
    );
    expect(result.entries).toHaveLength(0);
  });

  it('@m1 rejects label field with number value', () => {
    const result = validateBad('label-number.yaml');
    expect(result.issues.map((i) => i.message).join('\n')).toMatch(
      /field label 的 value 必须是非空字符串/,
    );
    expect(result.entries).toHaveLength(0);
  });

  it('@m1 rejects start field without note', () => {
    const result = validateBad('start-no-note.yaml');
    expect(result.issues.map((i) => i.message).join('\n')).toMatch(
      /field start 必须写 note 说明异说/,
    );
    expect(result.entries).toHaveLength(0);
  });

  it('@m1 applies all claim fields onto a matching era-year', () => {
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
    const claims = result.eraYearClaims[0]!.claims;
    const startClaim = claims.find((c) => c.field === 'start');
    const endClaim = claims.find((c) => c.field === 'end');
    const labelClaim = claims.find((c) => c.field === 'label');
    expect(startClaim).toMatchObject({
      field: 'start',
      value: '正月',
      note: '《通鉴》作正月改元，建构采用《后汉书》三月',
    });
    expect(endClaim).toMatchObject({
      field: 'end',
      value: '220-12-11（辛未）',
      note: '《通鉴》作辛未始，建构采用庚午',
    });
    expect(labelClaim).toMatchObject({
      field: 'label',
      value: '元德八年',
      note: '《宋史》称1127为元德八年，建构不采用',
    });
    const ddbcTimeSource = claims.flatMap((c) => c.sources).find((s) => s.id === 'ddbc-time');
    expect(ddbcTimeSource?.license).toBe('CC-BY-SA-3.0');
    expect([...result.sourceIds]).toEqual(['zizhi-tongjian', 'ddbc-time', 'songshi']);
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

describe('@m1 era-year claims with local era targets', () => {
  const claim = (id: string) => ({
    id,
    field: 'y',
    value: 762,
    school: 'cn-mainstream',
    method: 'recorded',
    sources: [{ id: 'zizhi-tongjian', license: 'PD' }],
  });

  function validateData(target: unknown) {
    return validateEraClaimsData(
      { version: 1, eraYears: [{ target, claims: [claim('era-local-test-y')] }] },
      bibliographyIds,
      datasetLicenses,
    );
  }

  function localTables(): EraTables {
    return {
      regimes: [],
      rulers: [],
      eras: [
        {
          id: 'era:local-test-a',
          regimeId: 'regime:fake-local',
          rulerId: 'ruler:fake-local',
          kind: 'nianhao',
          name: '甲元',
          startJdn: 2450000,
          endJdn: 2450300,
          startYear: 762,
          endYear: 762,
          firstYearNumber: 1,
          confidence: 'high',
          sources: [],
        },
      ],
      eraYears: [
        {
          y: 762,
          eraId: 'era:local-test-a',
          ordinal: 1,
          label: '甲元元年',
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

  it('@m1 accepts and applies a claim targeting a local era-year', () => {
    const result = validateData({ eraId: 'era:local-test-a', yearNo: 1 });
    expect(result.issues).toEqual([]);
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0]?.target).toEqual({ eraId: 'era:local-test-a', yearNo: 1 });
    const applied = applyEraClaims(localTables(), result.entries);
    expect(applied.issues).toEqual([]);
    expect(applied.eraYearClaims).toHaveLength(1);
    expect(applied.eraYearClaims[0]).toMatchObject({
      eraId: 'era:local-test-a',
      ordinal: 1,
      y: 762,
    });
  });

  it('@m1 requires exactly one of ddbcEraId or eraId in the target', () => {
    const message = 'target 须且仅须给出 ddbcEraId 或 eraId 之一';
    const both = validateData({ ddbcEraId: 5, eraId: 'era:local-test-a', yearNo: 1 });
    expect(both.issues.map((issue) => issue.message).join('\n')).toMatch(message);
    expect(both.entries).toHaveLength(0);
    const neither = validateData({ yearNo: 1 });
    expect(neither.issues.map((issue) => issue.message).join('\n')).toMatch(message);
    expect(neither.entries).toHaveLength(0);
  });

  it('@m1 rejects eraId values that are not local era ids', () => {
    const expectEraIdError = (eraId: string) =>
      expect(
        validateData({ eraId, yearNo: 1 })
          .issues.map((issue) => issue.message)
          .join('\n'),
      ).toMatch('target.eraId 必须形如 era:local-<slug>（DDBC 纪年用 ddbcEraId）');
    expectEraIdError('era:ddbc-5');
    expectEraIdError('era:Local_x');
  });

  it('@m1 rejects a duplicate eraId target', () => {
    const result = validateEraClaimsData(
      {
        version: 1,
        eraYears: [
          { target: { eraId: 'era:local-test-a', yearNo: 1 }, claims: [claim('era-local-y-1')] },
          { target: { eraId: 'era:local-test-a', yearNo: 1 }, claims: [claim('era-local-y-2')] },
        ],
      },
      bibliographyIds,
      datasetLicenses,
    );
    expect(result.issues.map((issue) => issue.message).join('\n')).toMatch(
      'target 重复：era:local-test-a/1',
    );
  });

  it('@m1 reports an eraId target missing from the built tables', () => {
    const result = validateData({ eraId: 'era:local-nope', yearNo: 1 });
    expect(result.issues).toEqual([]);
    const applied = applyEraClaims(localTables(), result.entries);
    expect(applied.issues.map((issue) => issue.message).join('\n')).toMatch(
      '找不到目标 erayear：era:local-nope/1',
    );
    expect(applied.eraYearClaims).toEqual([]);
  });
});
