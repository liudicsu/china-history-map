import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type {
  ContinuityReport,
  MonthGap,
  MonthOverlap,
  StartFromMismatch,
} from '../../scripts/build/eras-continuity';
import {
  CONTINUITY_CATEGORIES,
  loadContinuityAllow,
  loadOpenIssueHeadings,
  matchContinuityAllowlist,
  validateContinuityAllowData,
  validateContinuityAllowFile,
  type ContinuityAllowEntry,
  type ContinuityAllowUncheckedItem,
} from '../../scripts/build/eras-continuity-allow';
import { loadBibliographyIds } from '../../scripts/build/eras-overrides';
import { MVP_JDN_RANGE } from '../../scripts/validate/regimes';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const bibliographyIds = loadBibliographyIds(repo);
const openIssueHeadings = new Set(['合成测试缺行']);
const badDir = resolve(repo, 'tests/fixtures/bad/eras-continuity');

function validateFile(filePath: string) {
  return validateContinuityAllowFile(filePath, bibliographyIds, openIssueHeadings, repo);
}

function validateBad(name: string) {
  return validateFile(resolve(badDir, name));
}

function messages(result: { issues: { message: string }[] }): string {
  return result.issues.map((issue) => issue.message).join('\n');
}

const mismatch: StartFromMismatch = {
  monthId: 86194,
  dynastyId: 999001,
  eraId: 279,
  year: 1,
  month: 4,
  leap: false,
  first: 2451545,
  startFrom: 15,
  impliedNewMoon: 2451531,
  referenceNewMoon: 2451529,
  referenceMonthId: 86000,
  referenceSameRegime: true,
  offset: 2,
};

const gap: MonthGap = {
  dynastyId: 999001,
  afterMonthId: 52782,
  beforeMonthId: 52783,
  from: 100,
  to: 192,
  days: 93,
};

const overlap: MonthOverlap = {
  dynastyId: 999001,
  eraIds: [279, 280],
  from: 100,
  to: 128,
  days: 29,
  rows: 2,
};

const goodAllow: ContinuityAllowEntry[] = [
  {
    id: 'a-start',
    category: 'same-era-split-by-ruler',
    reason: '合成测试：同一纪年被不同君主拆用',
    sources: [],
    findings: [{ kind: 'start-from', monthId: 86194, offset: 2 }],
  },
  {
    id: 'a-gap',
    category: 'no-own-era',
    reason: '合成测试：该主无从自纪年',
    sources: [],
    findings: [
      { kind: 'gap', dynasty: 999001, afterMonthId: 52782, beforeMonthId: 52783, days: 93 },
    ],
  },
  {
    id: 'a-overlap',
    category: 'rival-claimants',
    reason: '合成测试：两说并立',
    sources: [],
    findings: [{ kind: 'overlap', dynasty: 999001, eraIds: [279, 280], days: 29 }],
  },
];

const goodUnchecked: ContinuityAllowUncheckedItem[] = [
  { monthId: 900001, conclusion: '合成测试结论：该行无可参照的日一行。' },
];

const fullReport: ContinuityReport = {
  startFrom: [mismatch],
  startFromUnchecked: 1,
  startFromUncheckedRows: [900001],
  gaps: [gap],
  overlaps: [overlap],
};

describe('@m1 eras continuity allowlist', () => {
  it('@m1 ships a valid continuity allowlist', () => {
    const result = loadContinuityAllow(repo, bibliographyIds);
    expect(result.issues).toEqual([]);
    expect(result.allow.length).toBeGreaterThan(0);
    expect(new Set(result.allow.map((entry) => entry.id)).size).toBe(result.allow.length);
    expect(result.unchecked.length).toBeGreaterThan(0);
    const headings = loadOpenIssueHeadings(repo);
    for (const entry of result.allow) {
      if (entry.category === 'ddbc-omission-open') {
        const { openIssue } = entry;
        expect(openIssue).toBeTruthy();
        if (openIssue) {
          expect(headings.has(openIssue)).toBe(true);
        }
      }
    }
  });

  it('@m1 accepts the synthetic good fixture with one entry per category', () => {
    const result = validateFile(resolve(repo, 'tests/fixtures/good/eras-continuity.yaml'));
    expect(result.issues).toEqual([]);
    expect(result.allow).toHaveLength(CONTINUITY_CATEGORIES.length);
    expect(new Set(result.allow.map((entry) => entry.category))).toEqual(
      new Set<string>(CONTINUITY_CATEGORIES),
    );
    expect(result.unchecked).toHaveLength(1);
  });

  it('@m1 rejects an unknown category', () => {
    expect(messages(validateBad('unknown-category.yaml'))).toMatch(/category 非法/);
  });

  it('@m1 rejects a gap finding under rival-claimants', () => {
    expect(messages(validateBad('kind-not-allowed.yaml'))).toMatch(
      /category rival-claimants 不允许 kind gap/,
    );
  });

  it('@m1 rejects no-own-era without sources', () => {
    expect(messages(validateBad('missing-sources.yaml'))).toMatch(/缺少 sources/);
  });

  it('@m1 rejects an openIssue that is not a heading of OPEN_ISSUES.md', () => {
    expect(messages(validateBad('open-issue-missing.yaml'))).toMatch(
      /openIssue 不是 docs\/OPEN_ISSUES\.md 的标题/,
    );
  });

  it('@m1 rejects the same finding listed twice', () => {
    expect(messages(validateBad('duplicate-finding.yaml'))).toMatch(/finding 重复/);
  });

  it('@m1 rejects an entry without a reason', () => {
    expect(messages(validateBad('empty-reason.yaml'))).toMatch(/缺少 reason/);
  });

  it('@m1 rejects ddbc-duplicate-rows with two different eras', () => {
    expect(messages(validateBad('duplicate-rows-different-eras.yaml'))).toMatch(/eraIds 两值相同/);
  });

  it('@m1 rejects an unchecked item without a conclusion', () => {
    expect(messages(validateBad('unchecked-empty-conclusion.yaml'))).toMatch(/缺少 conclusion/);
  });

  it('@m1 rejects a finding with keys unknown to its kind', () => {
    expect(messages(validateBad('finding-unknown-key.yaml'))).toMatch(/finding 含未知字段/);
  });

  it('@m1 rejects a gap finding whose two month ids are equal', () => {
    expect(messages(validateBad('gap-equal-month-ids.yaml'))).toMatch(
      /afterMonthId 与 beforeMonthId 不能相同/,
    );
  });

  it('@m1 reports missing OPEN_ISSUES.md headings once for ddbc-omission-open entries', () => {
    const result = validateContinuityAllowFile(
      resolve(badDir, 'omission-open-no-open-issues.yaml'),
      bibliographyIds,
      new Set(),
      repo,
    );
    expect(messages(result)).toMatch(/docs\/OPEN_ISSUES\.md 缺失或无标题/);
    expect(result.issues.filter((issue) => issue.message.includes('缺失或无标题'))).toHaveLength(1);
    expect(messages(result)).not.toMatch(/openIssue 不是/);
  });

  it('@m1 rejects a gap finding whose days is not a positive integer', () => {
    expect(messages(validateBad('days-not-positive.yaml'))).toMatch(/days 必须是正整数/);
  });

  it('@m1 accepts a fully covered report without issues', () => {
    const result = matchContinuityAllowlist(fullReport, goodAllow, goodUnchecked);
    expect(result.issues).toEqual([]);
    expect(result.allowed).toBe(3);
  });

  it('@m1 fails an unlisted finding with its continuityWarnings line', () => {
    const report: ContinuityReport = {
      startFrom: [mismatch],
      startFromUnchecked: 1,
      startFromUncheckedRows: [900001],
      gaps: [
        { dynastyId: 999099, afterMonthId: 1, beforeMonthId: 2, from: 100, to: 199, days: 100 },
      ],
      overlaps: [],
    };
    const result = matchContinuityAllowlist(report, goodAllow, goodUnchecked);
    expect(result.issues.map((issue) => issue.message).join('\n')).toMatch(/未登记[\s\S]*月表缺口/);
    expect(result.allowed).toBe(1);
  });

  it('@m1 fails numbers that do not agree with the report', () => {
    const wrongGap = gap.days + 1;
    const wrong = goodAllow.map((entry) =>
      entry.id === 'a-gap'
        ? {
            ...entry,
            findings: entry.findings.map((finding) => ({ ...finding, days: wrongGap })),
          }
        : entry,
    );
    const result = matchContinuityAllowlist(fullReport, wrong, goodUnchecked);
    expect(messages(result)).toMatch(/数值不符[\s\S]*月表缺口/);
  });

  it('@m1 fails a stale allow finding the data no longer shows', () => {
    const stale: ContinuityAllowEntry = {
      id: 'a-stale',
      category: 'same-era-split-by-ruler',
      reason: '合成测试：数据已修正',
      sources: [],
      findings: [{ kind: 'start-from', monthId: 89999, offset: -3 }],
    };
    const result = matchContinuityAllowlist(fullReport, [...goodAllow, stale], goodUnchecked);
    expect(messages(result)).toMatch(/条目 a-stale 的 finding 已失效/);
  });

  it('@m1 fails unchecked rows that lack a conclusion entry', () => {
    const result = matchContinuityAllowlist(fullReport, goodAllow, []);
    expect(messages(result)).toMatch(/t_month 900001[\s\S]*未给结论/);
  });

  it('@m1 fails stale unchecked entries for rows that now have a reference', () => {
    const extra: ContinuityAllowUncheckedItem[] = [
      ...goodUnchecked,
      { monthId: 900002, conclusion: '合成测试结论：现已能比对，应删除。' },
    ];
    const result = matchContinuityAllowlist(fullReport, goodAllow, extra);
    expect(messages(result)).toMatch(/unchecked 条目 t_month 900002 已失效/);
  });

  it('@m1 reads OPEN_ISSUES.md headings after the leading hashes', () => {
    // The parser strips the leading hashes: "## x" → "x".
    const headings = loadOpenIssueHeadings(repo);
    expect(headings.has('纪年：DDBC 秦汉至南北朝月表缺口与重叠待核')).toBe(true);
    for (const heading of headings) {
      expect(heading.startsWith('#')).toBe(false);
    }
  });

  it('@m1 parses OPEN_ISSUES.md headings (## 甲, ### 乙 丙) in a temp dir and gates openIssue', () => {
    const dir = mkdtempSync(join(tmpdir(), 'chm-continuity-open-issues-'));
    try {
      mkdirSync(join(dir, 'docs'), { recursive: true });
      writeFileSync(
        join(dir, 'docs', 'OPEN_ISSUES.md'),
        '前言一行，不是标题。\n\n## 甲\n\n### 乙 丙\n',
      );
      const headings = loadOpenIssueHeadings(dir);
      expect([...headings].sort()).toEqual(['乙 丙', '甲']);

      const entry = {
        id: 'omission-open-heading-fake',
        category: 'ddbc-omission-open',
        reason: '合成测试：openIssue 命中标题',
        openIssue: '甲',
        sources: [],
        findings: [{ kind: 'gap', dynasty: 999003, afterMonthId: 1, beforeMonthId: 2, days: 5 }],
      };
      expect(
        validateContinuityAllowData(
          { version: 1, allow: [entry], unchecked: [] },
          bibliographyIds,
          headings,
        ).issues,
      ).toEqual([]);
      const bad = {
        version: 1,
        allow: [{ ...entry, openIssue: '不存在的标题' }],
        unchecked: [],
      };
      expect(messages(validateContinuityAllowData(bad, bibliographyIds, headings))).toMatch(
        /openIssue 不是 docs\/OPEN_ISSUES\.md 的标题/,
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('@m1 fails a start-from finding listed with the wrong offset', () => {
    const wrong = goodAllow.map((entry) =>
      entry.id === 'a-start'
        ? { ...entry, findings: [{ kind: 'start-from' as const, monthId: 86194, offset: 3 }] }
        : entry,
    );
    const result = matchContinuityAllowlist(fullReport, wrong, goodUnchecked);
    expect(messages(result)).toMatch(/offset 数值不符[\s\S]*t_month 86194/);
  });

  it('@m1 fails an overlap finding listed with the wrong days', () => {
    const wrong = goodAllow.map((entry) =>
      entry.id === 'a-overlap'
        ? {
            ...entry,
            findings: [
              {
                kind: 'overlap' as const,
                dynasty: 999001,
                eraIds: [279, 280] as [number, number],
                days: 30,
              },
            ],
          }
        : entry,
    );
    const result = matchContinuityAllowlist(fullReport, wrong, goodUnchecked);
    expect(messages(result)).toMatch(/数值不符[\s\S]*月表重叠/);
  });

  it('@m1 rejects the same finding listed in two different entries', () => {
    const data = {
      version: 1,
      allow: [
        {
          id: 'dup-entry-one-fake',
          category: 'same-era-split-by-ruler',
          reason: '合成测试：同一条 finding 由两个条目登记',
          findings: [{ kind: 'start-from', monthId: 86194, offset: 2 }],
        },
        {
          id: 'dup-entry-two-fake',
          category: 'same-era-split-by-ruler',
          reason: '合成测试：同一条 finding 由两个条目登记',
          findings: [{ kind: 'start-from', monthId: 86194, offset: 2 }],
        },
      ],
      unchecked: [],
    };
    const result = validateContinuityAllowData(data, bibliographyIds, new Set());
    expect(messages(result)).toMatch(/finding 重复/);
  });

  it('@m1 reports an unchecked item with a bad monthId and does not return it', () => {
    const data = {
      version: 1,
      allow: [],
      unchecked: [
        { monthId: '合成测试', conclusion: '合成测试结论。' },
        { monthId: 900001, conclusion: '合成测试结论。' },
        { monthId: 900001, conclusion: '另一条结论。' },
      ],
    };
    const result = validateContinuityAllowData(data, bibliographyIds, new Set());
    expect(messages(result)).toMatch(/monthId 必须是整数/);
    expect(messages(result)).toMatch(/monthId 重复：900001/);
    expect(result.unchecked).toEqual([{ monthId: 900001, conclusion: '合成测试结论。' }]);
  });

  it('@m1 fails an unchecked item citing an unknown bibliography id', () => {
    const data = {
      version: 1,
      allow: [],
      unchecked: [
        {
          monthId: 900001,
          conclusion: '合成测试结论。',
          sources: [{ id: '不在书目里的书', locator: '合成测试页一', textBasis: 'wikisource@123' }],
        },
      ],
    };
    const result = validateContinuityAllowData(data, bibliographyIds, new Set());
    expect(messages(result)).toMatch(/source id 不在 bibliography：不在书目里的书/);
  });

  it('@m1 rejects an allow entry whose sources is a string', () => {
    const data = {
      version: 1,
      allow: [
        {
          id: 'sources-string-fake',
          category: 'same-era-split-by-ruler',
          reason: '合成测试：sources 误写成一个字符串',
          sources: 'foo',
          findings: [{ kind: 'start-from', monthId: 86194, offset: 2 }],
        },
      ],
      unchecked: [],
    };
    const result = validateContinuityAllowData(data, bibliographyIds, new Set());
    expect(messages(result)).toMatch(/sources 必须是数组/);
  });

  it('@m1 rejects ddbc-months-missing without openIssue', () => {
    expect(messages(validateBad('ddbc-months-missing-no-open-issue.yaml'))).toMatch(
      /ddbc-months-missing 需要 openIssue/,
    );
  });

  it('@m1 accepts ddbc-months-missing with an openIssue heading', () => {
    const data = {
      version: 1,
      allow: [
        {
          id: 'ddbc-months-missing-open-fake',
          category: 'ddbc-months-missing',
          reason: '合成测试：月行缺失待补',
          openIssue: '合成测试缺行',
          sources: [
            {
              id: 'zizhi-tongjian',
              locator: '合成测试卷第一',
              textBasis: 'wikisource@7908334',
            },
          ],
          findings: [
            { kind: 'gap', dynasty: 999003, afterMonthId: 70000, beforeMonthId: 70001, days: 5 },
          ],
        },
      ],
      unchecked: [],
    };
    expect(messages(validateContinuityAllowData(data, bibliographyIds, openIssueHeadings))).toBe(
      '',
    );
  });

  function mvpGapReport(gap: MonthGap): ContinuityReport {
    return {
      startFrom: [],
      startFromUnchecked: 0,
      startFromUncheckedRows: [],
      gaps: [gap],
      overlaps: [],
    };
  }

  function gapEntry(
    id: string,
    category: ContinuityAllowEntry['category'],
    gap: MonthGap,
  ): ContinuityAllowEntry {
    return {
      id,
      category,
      reason: '合成测试：MVP 月表缺口',
      sources: [],
      findings: [
        {
          kind: 'gap',
          dynasty: gap.dynastyId,
          afterMonthId: gap.afterMonthId,
          beforeMonthId: gap.beforeMonthId,
          days: gap.days,
        },
      ],
    };
  }

  it('@m1 rejects an MVP-range gap allowlisted under a category other than no-own-era', () => {
    const gap: MonthGap = {
      dynastyId: 999001,
      afterMonthId: 1,
      beforeMonthId: 2,
      from: MVP_JDN_RANGE[0],
      to: MVP_JDN_RANGE[0] + 5,
      days: 6,
    };
    const entry = gapEntry('mvp-gap-fake', 'ddbc-months-missing', gap);
    const result = matchContinuityAllowlist(mvpGapReport(gap), [entry], []);
    expect(messages(result)).toMatch(
      /MVP 范围内的月表缺口不得列入白名单（须补月行）：mvp-gap-fake/,
    );
    expect(result.allowed).toBe(0);
  });

  it('@m1 allows an MVP-range gap only under no-own-era', () => {
    const gap: MonthGap = {
      dynastyId: 999001,
      afterMonthId: 3,
      beforeMonthId: 4,
      from: MVP_JDN_RANGE[0],
      to: MVP_JDN_RANGE[0] + 5,
      days: 6,
    };
    const entry = gapEntry('mvp-gap-no-own-era-fake', 'no-own-era', gap);
    const result = matchContinuityAllowlist(mvpGapReport(gap), [entry], []);
    expect(result.issues).toEqual([]);
    expect(result.allowed).toBe(1);
  });

  it('@m1 allows a gap outside the MVP range under ddbc-months-missing', () => {
    const gap: MonthGap = {
      dynastyId: 999001,
      afterMonthId: 5,
      beforeMonthId: 6,
      from: 1,
      to: 5,
      days: 5,
    };
    const entry = gapEntry('outside-mvp-gap-fake', 'ddbc-months-missing', gap);
    const result = matchContinuityAllowlist(mvpGapReport(gap), [entry], []);
    expect(result.issues).toEqual([]);
    expect(result.allowed).toBe(1);
  });
});
